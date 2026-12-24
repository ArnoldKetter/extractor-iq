import { pageSize } from './protocol'
import Papa from 'papaparse'
import { exportCsv, type Lead } from './batch'
import { dnsLimit, health, RateLimit, type Health } from './dns'
import { hydrate, ingest, type Dataset, type Stored } from './engine'
import { snapshot, restoreSnapshot } from './snapshot'
import { checkpoint } from './recovery'
import { saveProject } from './projects'
import { openBatch } from './storage'
import { bits, exclusions, exportable, filters, matches, quality, reasons, rulesFrom, suggestion, type Filter } from './quality'
import type { Request, Response, Preview } from './protocol'

const send = (message: Response) => self.postMessage(message)
let checks = new Map<number, Health>()
let result: Dataset
let paused = false,
  stopped = false,
  started = 0,
  last = 0
const pauseFor = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function progress(stage: string, fraction: number) {
  if (performance.now() - last >= 120 || !fraction) {
    last = performance.now()
    const seconds = fraction ? Math.ceil((((last - started) / 1000) * (1 - fraction)) / fraction) : 0
    send({ stage, fraction, seconds })
    await pauseFor(0)
  }
  if (paused) {
    const from = performance.now()
    while (paused) await pauseFor(100)
    started += performance.now() - from
  }
}

const histogram = new Map<number, number>()
const totals = new Map<Filter, number>()
let selected: Filter | undefined
let positions: number[] = []
function recount() {
  histogram.clear()
  for (const block of result.blocks) {
    for (const mask of block.flags) histogram.set(mask, (histogram.get(mask) ?? 0) + 1)
  }
  selected = undefined
  for (const filter of filters) {
    let count = 0
    for (const [mask, number] of histogram) if (matches(mask, filter)) count += number
    totals.set(filter, count)
  }
}
function candidates() {
  const pending: string[] = [],
    expired: string[] = []
  for (const [domain, id] of result.domains) {
    const check = checks.get(id)
    if (!check) pending.push(domain)
    else if (check.expires <= Date.now() && expired.length < dnsLimit) expired.push(domain)
    if (pending.length === dnsLimit) break
  }
  return { candidates: pending.length ? pending : expired, expired: !pending.length && !!expired.length }
}
async function preview(filter: Filter, requested: number) {
  if (selected !== filter) {
    positions = result.blocks.map(({ flags }) => {
      let count = 0
      for (let i = 0; i < flags.length; i++) if (matches(flags[i], filter)) count++
      return count
    })
    selected = filter
  }
  const total = totals.get(filter)!
  const page = Math.max(0, Math.min(requested, Math.ceil(total / pageSize) - 1))
  let skip = page * pageSize
  const rows: Preview[] = []
  for (const [i, block] of result.blocks.entries()) {
    if (rows.length >= pageSize) break
    if (skip >= positions[i]) {
      skip -= positions[i]
      continue
    }
    const data = await result.db.read<Stored[]>('page/' + i)
    for (let k = 0; k < data.length && rows.length < pageSize; k++) {
      const mask = block.flags[k]
      if (!matches(mask, filter)) continue
      if (skip > 0) {
        skip--
        continue
      }
      rows.push({ key: [i, k], email: data[k][0], mask, health: checks.get(block.ids[k]) })
    }
  }
  send({
    rows,
    total,
    filter,
    page,
    kept: totals.get('All')!,
    removed: totals.get('Removed')!,
    review: totals.get('Review')!,
    checked: checks.size,
    ...exclusions(histogram, filter),
    ...candidates(),
  })
}

const extraColumns = [
  'quality_score',
  'flags',
  'suggested_email',
  'list_status',
  'mx_status',
  'spf_record',
  'dmarc_record',
  'dns_checked_at',
]
async function download(filter: Filter, includeMatches: boolean, handle?: FileSystemFileHandle) {
  const stream = await handle?.createWritable()
  const parts: Blob[] = []
  let first = true
  try {
    for (const [i, block] of result.blocks.entries()) {
      await progress('Exporting CSV', i / result.blocks.length)
      if (stopped) break
      if (filter === selected && !positions[i]) continue
      const data = await result.db.read<Stored[]>('page/' + i)
      const leads: Lead[] = [],
        indexes: number[] = []
      data.forEach((entry, k) => {
        if (!exportable(block.flags[k], filter, includeMatches)) return
        leads.push(hydrate(entry, block.flags[k]))
        indexes.push(k)
      })
      if (!leads.length) continue
      const csv = exportCsv(result.headers, leads, first, extraColumns, (lead, n) => {
        const k = indexes[n]
        const mask = block.flags[k]
        const dns = checks.get(block.ids[k])
        const status =
          mask & bits.Invalid
            ? 'Invalid'
            : mask & bits.Duplicates
              ? 'Duplicate'
              : mask & bits.Removed
                ? 'Removed'
                : 'Kept'
        return [
          quality(mask) ?? '',
          reasons(mask),
          suggestion(lead.email, mask),
          status,
          dns?.mx ?? 'Unchecked',
          dns?.spf ?? 'Unchecked',
          dns?.dmarc ?? 'Unchecked',
          dns?.checked ?? '',
        ]
      })
      const piece = (first ? '\uFEFF' : '\r\n') + csv
      first = false
      if (stream) await stream.write(piece)
      else parts.push(new Blob([piece]))
    }
    if (stopped) {
      await stream?.abort()
      send({ notice: 'Export cancelled.' })
    } else {
      await stream?.close()
      send({ csv: stream ? null : new Blob(parts, { type: 'text/csv;charset=utf-8' }) })
    }
  } catch (error) {
    await stream?.abort().catch(() => {})
    throw error
  }
}
function report() {
  const rows = [
    ['Measure', 'Count'],
    ['Imported', String(result.counts.reduce((sum, c) => sum + c.imported, 0))],
    ['Domains checked', String(checks.size)],
  ]
  for (const [label, value] of totals) rows.push([label === 'All' ? 'Kept' : label, String(value)])
  send({ csv: new Blob([Papa.unparse(rows)], { type: 'text/csv;charset=utf-8' }), report: true })
}
async function checkDomains(names: string[]) {
  let failures = 0
  let notice = ''
  for (const [i, name] of names.slice(0, dnsLimit).entries()) {
    await progress('Checking domain ' + (i + 1) + ' of ' + names.length, i / names.length)
    if (stopped) break
    const id = result.domains.get(name)
    if (!id || (checks.get(id)?.expires ?? 0) > Date.now()) continue
    try {
      const answer = await health(name)
      checks.set(id, answer)
      failures = answer.mx === 'Unknown' ? failures + 1 : 0
      if (failures >= 3) {
        notice = 'DNS paused after three inconclusive lookups. Try again later.'
        break
      }
    } catch (error) {
      if (!(error instanceof RateLimit)) throw error
      notice = 'Google Public DNS has limited requests. Try again later.'
      break
    }
  }
  const dnsFlags = bits['Mail issue'] | bits['MX found'] | bits['DNS unknown'] | bits['No explicit MX']
  for (const { flags, ids } of result.blocks) {
    for (let i = 0; i < flags.length; i++) flags[i] = (flags[i] & ~dnsFlags) | (checks.get(ids[i])?.flag ?? 0)
  }
  return notice
}
async function run(data: Request) {
  started = performance.now()
  last = 0
  paused = stopped = false
  let notice = ''
  switch (data.action) {
    case 'checkpoint': {
      try {
        const saved = Date.now()
        const blob = await snapshot(result, checks, {
          name: 'Recovered session', saved, filter: data.filter, page: data.page,
        }, async () => {})
        const written = await checkpoint({ id: data.id, saved, blob })
        send({ checkpoint: written ? 'saved' : 'disabled' })
      } catch {
        send({ checkpoint: 'failed' })
      }
      return
    }
    case 'save': {
      const saved = Date.now()
      const blob = await snapshot(
        result,
        checks,
        { name: data.title, demo: data.demo, saved, filter: data.filter, page: data.page },
        async (fraction) => {
          await progress('Saving project', fraction)
          if (stopped) throw new Error('Save cancelled.')
        },
      )
      if (stopped) throw new Error('Save cancelled.')
      await saveProject(
        {
          id: crypto.randomUUID(),
          saved,
          name: data.title,
          bytes: blob.size,
          imported: result.counts.reduce((n, c) => n + c.imported, 0),
          invalid: totals.get('Invalid')!,
          duplicates: totals.get('Duplicates')!,
          kept: totals.get('All')!,
          removed: totals.get('Removed')!,
        },
        blob,
      )
      send({ saved: true, notice: 'Saved “' + data.title + '” in History on this browser.' })
      return
    }
    case 'open':
    case 'load': {
      await progress('Preparing temporary storage', 0)
      const db = await openBatch(data.name)
      let filter: Filter = 'All',
        page = 0,
        demo = false,
        project: string | undefined
      if (data.action === 'open') {
        const restored = await restoreSnapshot(data.blob, db, (fraction) =>
          progress('Opening project', fraction),
        )
        result = restored.result
        checks = restored.checks
        filter = restored.filter
        page = restored.page
        project = restored.name
        demo = !!restored.demo
      } else result = await ingest(db, data.sources, rulesFrom(data.rules), progress)
      recount()
      send({
        counts: result.counts,
        columns: result.headers.length,
        domains: result.domains.size,
        truncated: result.truncated,
        project,
        demo,
      })
      return preview(filter, page)
    }
    case 'change': {
      const { key, filter } = data
      if (filter === 'Invalid' || filter === 'Duplicates') return
      for (const [i, { flags }] of result.blocks.entries()) {
        if (key && key[0] !== i) continue
        for (let k = 0; k < flags.length; k++) {
          if ((!key || key[1] === k) && matches(flags[k], filter)) flags[k] ^= bits.Removed
        }
      }
      recount()
      return preview(filter, data.page)
    }
    case 'dns':
      notice = await checkDomains(data.domains)
      recount()
      await preview(data.filter, 0)
      if (notice) send({ notice })
      return
    case 'preview':
      return preview(data.filter, data.page)
    case 'export':
      return download(data.filter, data.includeMatches, data.handle)
    case 'report':
      return report()
  }
}
let pending = Promise.resolve()
self.onmessage = ({ data }: MessageEvent<Request>) => {
  if (data.action === 'pause') {
    paused = true
    return
  }
  if (data.action === 'resume') {
    paused = false
    return
  }
  if (data.action === 'stop') {
    stopped = true
    paused = false
    return
  }
  pending = pending
    .then(() => run(data))
    .catch((error) => {
      const message =
        error instanceof DOMException && error.name === 'QuotaExceededError'
          ? 'Browser storage is full. Free disk space or try a smaller list in a regular browser window.'
          : error instanceof Error
            ? error.message
            : 'Browser storage unavailable. Try a smaller batch.'
      send({ error: message, fatal: data.action === 'load' || data.action === 'open' })
    })
}

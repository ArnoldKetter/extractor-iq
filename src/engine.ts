import { emptyCounts } from './columns'
import { createBatch, type Lead, type Source } from './batch'
import { assess } from './classify'
import { bits, type Rules } from './quality'
import { records } from './reader'
import type { Storage } from './storage'

export type Block = { flags: Uint16Array; ids: Uint32Array }
export type Stored = [string, Record<string, string>]
export type Progress = (stage: string, fraction: number) => Promise<void>
export function hydrate([email, fields]: Stored, mask: number): Lead {
  const disposable = !!(mask & bits.Disposable)
  const domain = mask & bits.Invalid ? '' : email.slice(email.indexOf('@') + 1)
  return {
    email,
    fields,
    domain,
    role: !!(mask & bits['Role-based']),
    disposable,
    type: disposable ? 'Disposable' : mask & bits.Personal ? 'Personal' : 'Other',
  }
}

// Each normalized address always lands in the same partition. Hash collisions
// do not merge distinct addresses because createBatch compares full strings.
function bucket(raw: string, size: number) {
  if (size === 1) return 0
  const key = raw.trim().toLowerCase()
  let hash = 5381
  for (let i = 0; i < key.length; i++) hash = (Math.imul(hash, 33) ^ key.charCodeAt(i)) >>> 0
  return hash % size
}

export async function ingest(db: Storage, sources: Source[], rules: Rules, progress: Progress) {
  const size = sources.reduce((sum, s) => sum + s.file.size, 0)
  const parts = size <= 6_000_000 ? 1 : Math.min(1021, Math.ceil(size / 2800000) | 1)
  const keys: [number, string][][] = Array.from({ length: parts }, () => [])
  const counts = sources.map(emptyCounts)
  const headers = [...new Set(sources.flatMap((s) => s.headers))]
  const blocks: Block[] = []
  const domains = new Map<string, number>()
  let truncated = false
  let offset = 0
  for (const [i, source] of sources.entries()) {
    try {
      const groups: string[][][] = keys.map(() => [])
      async function flush() {
        const entries: [string, string][] = []
        groups.forEach((rows, j) => {
          if (!rows.length) return
          const key = 'raw/' + j + '/' + keys[j].length
          keys[j].push([i, key])
          entries.push([key, JSON.stringify(rows)])
          rows.length = 0
        })
        await db.write(entries)
      }
      let last = 0
      for await (const { rows, end } of records(source)) {
        for (const row of rows) groups[bucket(row[Math.max(0, source.column)] ?? '', parts)].push(row)
        if (end - last >= 8_388_608) {
          await flush()
          last = end
        }
        await progress('Reading file ' + (i + 1) + ' of ' + sources.length, ((offset + end) / size) * 0.35)
      }
      await flush()
      offset += source.file.size
    } catch (e) {
      // Preserve the browser error so the worker can show its storage-specific guidance.
      if (e instanceof DOMException && e.name === 'QuotaExceededError') throw e
      throw new Error(source.file.name + ' — ' + (e instanceof Error ? e.message : 'Unable to read file.'))
    }
  }
  for (const [j, group] of keys.entries()) {
    let rejected: Stored[] = [],
      kinds: number[] = []
    let columns: string[] = []
    const batch = createBatch((kind, raw, row) => {
      rejected.push([raw, Object.fromEntries(columns.map((name, i) => [name, row[i] ?? '']))])
      kinds.push(bits[kind])
    })
    const add = sources.map((s) => batch.startSource(s.headers))
    async function save(rows: Stored[], flags: Uint16Array, ids = new Uint32Array(rows.length)) {
      await db.write([['page/' + blocks.length, JSON.stringify(rows)]])
      blocks.push({ flags, ids })
    }
    for (const [i, key] of group) {
      const rows = await db.read<string[][]>(key)
      const source = sources[i]
      columns = source.headers
      for (const row of rows) {
        add[i](row[Math.max(0, source.column)] ?? '', row)
        if (rejected.length === 4096) {
          await save(rejected, new Uint16Array(kinds))
          rejected = []
          kinds = []
        }
      }
      await progress('Combining lists', 0.35 + (0.65 * j) / parts)
    }
    if (rejected.length) await save(rejected, new Uint16Array(kinds))
    const prefix = 'raw/' + j + '/'
    await db.write([], IDBKeyRange.bound(prefix, prefix + '\uffff'))
    const result = batch.finish()
    result.counts.forEach((c, i) => {
      for (const key of Object.keys(c) as (keyof typeof c)[]) counts[i][key] += c[key]
    })
    for (let start = 0; start < result.leads.length; start += 4096) {
      const slice = result.leads.slice(start, start + 4096)
      const flags = new Uint16Array(slice.length),
        ids = new Uint32Array(slice.length)
      const rows: Stored[] = []
      slice.forEach(({ email, domain, fields }, k) => {
        flags[k] = assess(email, rules)
        let id = domains.get(domain)
        if (!id && domains.size < 100_000) {
          id = domains.size + 1
          domains.set(domain, id)
        }
        if (!id) truncated = true
        ids[k] = id ?? 0
        rows.push([email, fields])
      })
      await save(rows, flags, ids)
      await progress(
        'Scoring addresses',
        0.35 + (0.65 * (j + (start + slice.length) / result.leads.length)) / parts,
      )
    }
  }
  return { db, headers, counts, blocks, domains, truncated }
}
export type Dataset = Awaited<ReturnType<typeof ingest>>

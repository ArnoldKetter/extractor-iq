import type { Counts } from './batch'
import type { Health } from './dns'
import type { Dataset, Stored } from './engine'
import type { Storage } from './storage'
import { audit, bits, filters, type Filter } from './quality.ts'

type Meta = {
  version: 1
  demo?: boolean
  name: string
  saved: number
  counts: Counts[]
  headers: string[]
  truncated: boolean
  domains: string[]
  checks: [number, Health][]
  filter: Filter
  page: number
  blocks: number
}

type Tick = (fraction: number) => Promise<void>
const maxFrame = 128 * 1024 * 1024
function frame(value: unknown) {
  const body = new Blob([JSON.stringify(value)])
  if (body.size > maxFrame)
    throw new Error('A project section is too large. Try fewer columns or a smaller list.')
  const length = new DataView(new ArrayBuffer(4))
  length.setUint32(0, body.size)
  return new Blob([length, body])
}

// Snapshot the reviewed dataset, including audit views, without retaining
// source files, source names or the raw suppression list.
export async function snapshot(
  result: Dataset,
  checks: Map<number, Health>,
  view: Pick<Meta, 'demo' | 'name' | 'saved' | 'filter' | 'page'>,
  tick: Tick,
) {
  const { headers, counts, truncated, domains, blocks } = result
  const meta: Meta = {
    version: 1,
    ...view,
    headers,
    counts,
    truncated,
    domains: [...domains.keys()],
    checks: [...checks],
    blocks: blocks.length,
  }
  const parts = [frame(meta)]
  for (const [i, block] of blocks.entries()) {
    await tick(i / blocks.length)
    const rows = await result.db.read<Stored[]>('page/' + i)
    parts.push(frame([rows, Array.from(block.flags)]))
  }
  return new Blob(parts)
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('This project is damaged or uses an unsupported format.')
}
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0
const string = (s: unknown) => typeof s === 'string'
const strings = (list: unknown) => Array.isArray(list) && list.every(string)

export async function restoreSnapshot(blob: Blob, db: Storage, tick: Tick) {
  let offset = 0
  async function read<T>(): Promise<T> {
    check(offset + 4 <= blob.size)
    const n = new DataView(await blob.slice(offset, offset + 4).arrayBuffer()).getUint32(0)
    offset += 4
    check(n && n <= maxFrame && offset + n <= blob.size)
    const body = blob.slice(offset, offset + n)
    offset += n
    return JSON.parse(await body.text())
  }

  const meta = await read<Meta>()
  check(
    meta?.version === 1 &&
      string(meta.name) &&
      meta.name.trim() &&
      meta.name.length <= 80 &&
      natural(meta.saved),
  )
  const { headers, counts, truncated, filter, page } = meta
  check(
    strings(headers) &&
      typeof truncated === 'boolean' &&
      filters.includes(filter) &&
      natural(page) &&
      natural(meta.blocks),
  )
  check(
    Array.isArray(counts) &&
      counts.length &&
      counts.every(
        (c) =>
          c &&
          [c.imported, c.duplicates, c.invalid, c.clean].every(natural) &&
          c.imported === c.duplicates + c.invalid + c.clean,
      ),
  )
  check(
    strings(meta.domains) &&
      meta.domains.length <= 100000 &&
      meta.domains.every((d) => d.length <= 253 && /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(d)),
  )
  const domains = new Map(meta.domains.map((domain, i) => [domain, i + 1]))
  check(
    Array.isArray(meta.checks) &&
      meta.checks.every(
        ([id, h]) =>
          natural(id) &&
          id > 0 &&
          id <= domains.size &&
          h &&
          [h.mx, h.spf, h.dmarc, h.checked].every(string) &&
          Number.isFinite(h.expires) &&
          [bits['DNS unknown'], bits['Mail issue'], bits['MX found'], bits['No explicit MX']].includes(
            h.flag,
          ),
      ),
  )
  const blocks: Dataset['blocks'] = []
  let invalid = 0,
    duplicates = 0,
    clean = 0
  for (let i = 0; i < meta.blocks; i++) {
    await tick(offset / blob.size)
    const [rows, masks] = await read<[Stored[], number[]]>()
    check(
      Array.isArray(rows) &&
        rows.length > 0 &&
        rows.length <= 4096 &&
        Array.isArray(masks) &&
        masks.length === rows.length,
    )
    const ids = new Uint32Array(rows.length)
    for (const [k, [email, fields]] of rows.entries()) {
      const mask = masks[k]
      check(
        string(email) &&
          fields &&
          typeof fields === 'object' &&
          !Array.isArray(fields) &&
          Object.values(fields).every(string),
      )
      check(natural(mask) && mask < 16384)
      if (mask === bits.Invalid) invalid++
      else if (mask === bits.Duplicates) duplicates++
      else {
        check(!(mask & audit) && email.includes('@'))
        clean++
        ids[k] = domains.get(email.slice(email.indexOf('@') + 1)) ?? 0
        check(ids[k] || truncated)
      }
    }
    await db.write([['page/' + i, JSON.stringify(rows)]])
    blocks.push({ flags: new Uint16Array(masks), ids })
  }
  check(
    offset === blob.size &&
      counts.reduce((n, c) => n + c.invalid, 0) === invalid &&
      counts.reduce((n, c) => n + c.duplicates, 0) === duplicates &&
      counts.reduce((n, c) => n + c.clean, 0) === clean,
  )
  return {
    result: { db, headers, counts, truncated, domains, blocks },
    checks: new Map(meta.checks),
    filter,
    page,
    name: meta.name,
    ...(meta.demo === true ? { demo: true } : {}),
    saved: meta.saved,
  }
}

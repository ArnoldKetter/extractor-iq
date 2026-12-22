import type { Counts } from './batch'
export const emptyCounts = (): Counts => ({ imported: 0, invalid: 0, duplicates: 0, clean: 0 })

export function columnNames(row: string[]) {
  const taken = new Set(row)
  const used = new Set<string>()
  return row.map((value, i) => {
    const base = value.trim() ? value : `Column ${i + 1}`
    let name = base
    let suffix = 2
    while (used.has(name) || (name !== value && taken.has(name))) name = base + '_' + suffix++
    used.add(name)
    return name
  })
}

export function emailColumn(headers: string[]) {
  const labels = headers.map((h) => h.toLowerCase().replace(/[^a-z]/g, ''))
  const exact = labels.findIndex((h) => ['email', 'emailaddress', 'mail'].includes(h))
  if (exact >= 0) return exact
  return labels.findIndex((h) => /email(address)?$/.test(h))
}

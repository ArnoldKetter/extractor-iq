export const typos = new Map(
  Object.entries({
    'gmial.com': 'gmail.com',
    'gamil.com': 'gmail.com',
    'gmai.com': 'gmail.com',
    'gmail.con': 'gmail.com',
    'gmail.co': 'gmail.com',
    'gmaill.com': 'gmail.com',
    'gmail.cm': 'gmail.com',
    'gmail.cmo': 'gmail.com',
    'gnail.com': 'gmail.com',
    'hotmial.com': 'hotmail.com',
    'hotmai.com': 'hotmail.com',
    'hotmal.com': 'hotmail.com',
    'outlok.com': 'outlook.com',
    'outllook.com': 'outlook.com',
    'yaho.com': 'yahoo.com',
    'yahoo.con': 'yahoo.com',
    'yhaoo.com': 'yahoo.com',
    'icloud.con': 'icloud.com',
  }),
)

export const bits = {
  Personal: 1,
  'Role-based': 2,
  Disposable: 4,
  'Possible typo': 8,
  Suspicious: 16,
  Suppressed: 32,
  'Blocked domain': 64,
  'Mail issue': 128,
  Invalid: 256,
  Duplicates: 512,
  Removed: 1024,
  'DNS unknown': 2048,
  'MX found': 4096,
  'No explicit MX': 8192,
}
export const audit = bits.Invalid | bits.Duplicates
export const flags = [
  'Role-based',
  'Disposable',
  'Possible typo',
  'Suspicious',
  'Suppressed',
  'Blocked domain',
  'Mail issue',
  'DNS unknown',
  'No explicit MX',
] as const
const reviewMask = flags.reduce((m, name) => m | bits[name], 0)
export const filters = [
  'All',
  'Review',
  'Score 90–100',
  'Score 60–89',
  'Score 0–59',
  'Other domains',
  'Personal',
  'Role-based',
  'Disposable',
  'Possible typo',
  'Suspicious',
  'Suppressed',
  'Blocked domain',
  'MX found',
  'Mail issue',
  'No explicit MX',
  'DNS unknown',
  'Removed',
  'Invalid',
  'Duplicates',
] as const
export type Filter = (typeof filters)[number]
export type Rules = { emails: Set<string>; domains: Set<string> }

export function rulesFrom(text: string): Rules {
  const emails = new Set<string>(),
    domains = new Set<string>()
  for (const entry of text.toLowerCase().split(/[\s,;"]+/)) {
    const item = entry.replace(/^@/, '')
    if (item.includes('@')) emails.add(item)
    else if (item.includes('.')) domains.add(item)
  }
  return { emails, domains }
}

export function quality(mask: number) {
  if (mask & bits.Invalid) return 0
  if (mask & bits.Duplicates) return null
  let score = 100
  if (mask & bits.Disposable) score -= 65
  if (mask & bits['Possible typo']) score -= 50
  if (mask & bits.Suspicious) score -= 25
  if (mask & bits['Role-based']) score -= 10
  if (mask & bits['Mail issue']) score -= 80
  return Math.max(0, score)
}
export function reasons(mask: number) {
  if (mask & audit) return mask & bits.Invalid ? 'Invalid format' : 'Duplicate'
  return flags.filter((key) => mask & bits[key]).join(' · ')
}
export function suggestion(email: string, mask: number) {
  if (!(mask & bits['Possible typo'])) return ''
  const [local, domain] = email.split('@')
  return local + '@' + typos.get(domain)
}
export function matches(mask: number, filter: Filter) {
  if (filter === 'Invalid' || filter === 'Duplicates') return Boolean(mask & bits[filter])
  if (mask & audit) return false
  if (filter === 'Removed') return Boolean(mask & bits.Removed)
  if (mask & bits.Removed) return false
  if (filter === 'All') return true
  if (filter === 'Review') return Boolean(mask & reviewMask)
  if (filter === 'Score 90–100') return quality(mask)! >= 90
  if (filter === 'Score 60–89') {
    const n = quality(mask)!
    return n >= 60 && n < 90
  }
  if (filter === 'Score 0–59') return quality(mask)! < 60
  if (filter === 'Other domains') return !(mask & (bits.Personal | bits.Disposable))
  return Boolean(mask & bits[filter])
}

// Attribute overlaps to the address rule first, so the two counts add up.
export function exclusions(histogram: Map<number, number>, filter: Filter) {
  let suppressed = 0, blocked = 0
  for (const [mask, count] of histogram) {
    if (!matches(mask, filter) || mask & (audit | bits.Removed)) continue
    if (mask & bits.Suppressed) suppressed += count
    else if (mask & bits['Blocked domain']) blocked += count
  }
  return { suppressed, blocked }
}

export function exportable(mask: number, filter: Filter, includeMatches: boolean) {
  return matches(mask, filter) && (includeMatches || Boolean(mask & (audit | bits.Removed)) ||
    !(mask & (bits.Suppressed | bits['Blocked domain'])))
}

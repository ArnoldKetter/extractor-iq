import Papa from 'papaparse'

export interface Source {
  file: File
  headers: string[]
  column: number
}

export interface Counts {
  imported: number
  invalid: number
  duplicates: number
  clean: number
}

export interface Lead {
  email: string
  fields: Record<string, string>
  domain: string
  type: 'Other' | 'Personal' | 'Disposable'
  role: boolean
  disposable: boolean
}

export interface Batch {
  headers: string[]
  leads: Lead[]
  counts: Counts[]
}

const disposableDomains = new Set([
  'tempmail.com', 'throwawaymail.com', '10minutemail.com', 'mailinator.com',
  'guerrillamail.com', 'sharklasers.com', 'dispostable.com', 'yopmail.com',
])
const roles = new Set([
  'admin', 'support', 'info', 'sales', 'hello', 'contact', 'billing', 'jobs',
  'marketing', 'office', 'webmaster', 'noreply', 'help', 'enquiry',
])
const personal = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com',
  'aol.com', 'protonmail.com', 'zoho.com', 'me.com', 'msn.com',
])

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
  const labels = headers.map(h => h.toLowerCase().replace(/[^a-z]/g, ''))
  const exact = labels.findIndex(h => ['email', 'emailaddress', 'mail'].includes(h))
  if (exact >= 0) return exact
  return labels.findIndex(h => /email(address)?$/.test(h))
}

// Accept common unquoted addresses with DNS-style domain labels.
function validAddress(email: string) {
  const [local, domain, extra] = email.split('@')
  if (extra !== undefined || !domain || email.length > 254 || local.length > 64) return false
  if (!/^[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+)*$/.test(local)) return false
  const labels = domain.split('.')
  return labels.length > 1 && /^[a-z]{2,}$/.test(labels.at(-1)!) &&
    labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
}

export function createBatch() {
  const addresses = new Map<string, Lead>()
  const headers = new Set<string>()
  const counts: Counts[] = []

  function startSource(columns: string[]) {
    columns.forEach(name => headers.add(name))
    const stats = emptyCounts()
    counts.push(stats)
    return (raw: string, row: string[] = []) => {
      stats.imported++
      const email = raw.trim().toLowerCase()
      if (!validAddress(email)) {
        stats.invalid++
        return
      }
      const previous = addresses.get(email)
      const fields: Record<string, string> = previous?.fields ?? Object.create(null)
      // Keep the first nonblank value, including when another list adds metadata.
      columns.forEach((name, i) => {
        if (!fields[name]?.trim()) fields[name] = row[i] ?? ''
      })
      if (previous) {
        stats.duplicates++
        return
      }
      const [local, domain] = email.split('@')
      addresses.set(email, {
        email, fields, domain, type: disposableDomains.has(domain) ? 'Disposable' : personal.has(domain) ? 'Personal' : 'Other',
        role: roles.has(local.split('.')[0]), disposable: disposableDomains.has(domain),
      })
      stats.clean++
    }
  }
  return {
    startSource,
    finish: (): Batch => ({ headers: [...headers], leads: [...addresses.values()], counts }),
  }
}

export function exportCsv(headers: string[], leads: Lead[], includeHeaders = true) {
  const extras = ['extractedEmail', 'domain', 'tld', 'type', 'isDisposable', 'isRoleBased']
  const reserved = new Set(headers)
  const generated = extras.map(key => {
    let name = key
    while (reserved.has(name)) name = 'IQ_' + name
    reserved.add(name)
    return name
  })
  const rows = leads.map(lead => [
    lead.email, ...headers.map(h => Object.hasOwn(lead.fields, h) ? lead.fields[h] : ''),
    lead.domain, lead.domain.split('.').at(-1), lead.type, lead.disposable, lead.role,
  ])
  if (includeHeaders) rows.unshift([generated[0], ...headers, ...generated.slice(1)])
  return Papa.unparse(rows,
    { escapeFormulae: /^[=+\-@\t\r\n]/ })
}

export const filters = ['All', 'Other domains', 'Personal', 'Role-based', 'Disposable'] as const
export type Filter = typeof filters[number]
export const pageSize = 15
export type Preview = Omit<Lead, 'fields'>
export type Request =
  | { action: 'load', sources: Source[] }
  | { action: 'preview', page: number, filter: Filter }
  | { action: 'export', filter: Filter }
export type Response =
  | { index: number }
  | { error: string }
  | { counts: Counts[], columns: number }
  | { rows: Preview[], total: number, page: number, filter: Filter }
  | { csv: Blob }

export function select(leads: Lead[], filter: Filter) {
  switch (filter) {
    case 'All': return leads
    case 'Role-based': return leads.filter(lead => lead.role)
    case 'Disposable': return leads.filter(lead => lead.disposable)
    case 'Other domains': return leads.filter(lead => lead.type === 'Other')
    case 'Personal': return leads.filter(lead => lead.type === 'Personal')
  }
}

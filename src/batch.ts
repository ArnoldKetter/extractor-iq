import { emptyCounts } from './columns.ts'
import { domainType, roleAddress } from './classify.ts'
import Papa from 'papaparse'

export interface Source {
  file: File
  headers: string[]
  column: number
  hasHeader?: boolean
  delimiter?: string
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

// Accept common unquoted addresses with DNS-style domain labels.
export function validAddress(email: string) {
  const [local, domain, extra] = email.split('@')
  if (extra !== undefined || !domain || email.length > 254 || local.length > 64) return false
  if (!/^[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+)*$/.test(local)) return false
  const labels = domain.split('.')
  return (
    labels.length > 1 &&
    /^[a-z]{2,}$/.test(labels.at(-1)!) &&
    labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
  )
}

export function createBatch(reject?: (kind: 'Invalid' | 'Duplicates', raw: string, row: string[]) => void) {
  const addresses = new Map<string, Lead>()
  const headers = new Set<string>()
  const counts: Counts[] = []

  function startSource(columns: string[]) {
    columns.forEach((name) => headers.add(name))
    const stats = emptyCounts()
    counts.push(stats)
    return (raw: string, row: string[] = []) => {
      stats.imported++
      const email = raw.trim().toLowerCase()
      if (!validAddress(email)) {
        stats.invalid++
        reject?.('Invalid', raw, row)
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
        reject?.('Duplicates', raw, row)
        return
      }
      const [local, domain] = email.split('@')
      addresses.set(email, {
        email,
        fields,
        domain,
        type: domainType(domain),
        role: roleAddress(local),
        disposable: domainType(domain) === 'Disposable',
      })
      stats.clean++
    }
  }
  return {
    startSource,
    finish: (): Batch => ({ headers: [...headers], leads: [...addresses.values()], counts }),
  }
}

export function exportCsv(
  headers: string[],
  leads: Lead[],
  includeHeaders = true,
  additional: string[] = [],
  values?: (lead: Lead, index: number) => (string | number)[],
) {
  const extras = ['extractedEmail', 'domain', 'tld', 'type', 'isDisposable', 'isRoleBased', ...additional]
  const reserved = new Set(headers)
  const generated = extras.map((key) => {
    let name = key
    while (reserved.has(name)) name = 'IQ_' + name
    reserved.add(name)
    return name
  })
  const rows = leads.map((lead, i) => [
    lead.email,
    ...headers.map((h) => (Object.hasOwn(lead.fields, h) ? lead.fields[h] : '')),
    lead.domain,
    lead.domain.split('.').at(-1),
    lead.type,
    lead.disposable,
    lead.role,
    ...(values?.(lead, i) ?? []),
  ])
  if (includeHeaders) rows.unshift([generated[0], ...headers, ...generated.slice(1)])
  return Papa.unparse(rows, { escapeFormulae: /^[=+\-@\t\r\n]/ })
}

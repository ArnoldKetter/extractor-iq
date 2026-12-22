import { bits } from './quality.ts'

export interface Health {
  mx: string
  spf: string
  dmarc: string
  checked: string
  expires: number
  flag: number
}

export type Reply = {
  Status: number
  TC?: boolean
  Answer?: { type: number; data: string; TTL: number }[]
}
type Query = (name: string, type: string) => Promise<Reply>
export const dnsLimit = 100
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// The only network destination for validation. Do not send local parts,
// cookies, origin paths, or client-subnet hints for the user.
export async function resolveRecord(name: string, type: string): Promise<Reply> {
  await wait(200)
  const url = new URL('https://dns.google/resolve')
  url.search = new URLSearchParams({ name, type, edns_client_subnet: '0.0.0.0/0' }).toString()
  const response = await fetch(url, {
    signal: AbortSignal.timeout(6500),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    cache: 'no-store',
  })
  if (response.status === 429) throw new RateLimit()
  if (!response.ok) throw new Error('Resolver unavailable')
  return response.json()
}
export class RateLimit extends Error {}

export async function health(domain: string, query: Query = resolveRecord): Promise<Health> {
  if (domain.length > 253 || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(domain)) {
    throw new Error('Invalid domain')
  }
  let ttl = 3600
  async function get(name: string, type: string) {
    try {
      const r = await query(name, type)
      if (r.TC || ![0, 3].includes(r.Status)) {
        ttl = 0
        return null
      }
      if (!r.Answer?.length) ttl = Math.min(ttl, 60)
      for (const entry of r.Answer ?? []) ttl = Math.min(ttl, Math.max(0, entry.TTL || 0))
      return r
    } catch (error) {
      if (error instanceof RateLimit) throw error
      ttl = 0
      return null
    }
  }
  const result = {
    mx: 'Unknown',
    spf: 'Unknown',
    dmarc: 'Unknown',
    checked: new Date().toISOString(),
    expires: 0,
    flag: bits['DNS unknown'],
  }
  const answer = await get(domain, 'MX')
  if (!answer) return result
  const mx = answer.Answer?.filter((a) => a.type === 15) ?? []
  if (answer.Status === 3) {
    result.mx = 'Domain not found'
    result.flag = bits['Mail issue']
  } else {
    if (mx.some((a) => /^\d+\s+[^.\s]/.test(a.data))) {
      result.mx = 'MX found'
      result.flag = bits['MX found']
    } else if (mx.length === 1 && /^0\s+\.$/.test(mx[0].data)) {
      result.mx = 'Null MX'
      result.flag = bits['Mail issue']
    } else if (!mx.length) {
      const a = await get(domain, 'A')
      const hasA = a?.Answer?.some((r) => r.type === 1)
      const aaaa = hasA ? null : await get(domain, 'AAAA')
      if (hasA || aaaa?.Answer?.some((r) => r.type === 28)) {
        result.mx = 'Implicit MX possible'
        result.flag = bits['No explicit MX']
      } else if (a && aaaa) {
        result.mx = 'No mail route'
        result.flag = bits['Mail issue']
      }
    }
    async function txt(name: string, pattern: RegExp) {
      const r = await get(name, 'TXT')
      if (!r) return 'Unknown'
      return r.Answer?.some((a) => a.type === 16 && pattern.test(a.data.replaceAll('"', '')))
        ? 'Found'
        : 'Not found'
    }
    result.spf = await txt(domain, /^v=spf1(?:\s|$)/i)
    result.dmarc = await txt('_dmarc.' + domain, /^v=DMARC1(?:\s*;|$)/i)
  }
  result.expires = Date.now() + ttl * 1000
  return result
}

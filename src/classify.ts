import { bits, typos, type Rules } from './quality.ts'
import providers from 'disposable-email-domains/index.json' with { type: 'json' }

const disposable = new Set([
  ...providers,
  'tempmail.com',
  'throwawaymail.com',
  '10minutemail.com',
  'mailinator.com',
  'guerrillamail.com',
  'sharklasers.com',
  'dispostable.com',
  'yopmail.com',
])
const roles = new Set(
  'admin administrator support info sales hello contact billing jobs marketing office webmaster noreply no-reply help enquiry enquiries careers press privacy legal postmaster abuse team orders accounts hr finance service feedback security reception recruiting customerservice'.split(
    ' ',
  ),
)
const personal = new Set(
  'gmail.com googlemail.com yahoo.com hotmail.com outlook.com icloud.com aol.com protonmail.com zoho.com me.com msn.com live.com mac.com outlook.co.uk yahoo.co.uk hotmail.co.uk proton.me fastmail.com gmx.com gmx.de mail.com yandex.com yahoo.fr yahoo.de orange.fr qq.com 163.com tutanota.com tuta.com mail.ru hey.com hotmail.fr yahoo.co.in yahoo.co.jp'.split(
    ' ',
  ),
)
export function domainType(domain: string) {
  return disposable.has(domain) ? 'Disposable' : personal.has(domain) ? 'Personal' : 'Other'
}
export function roleAddress(local: string) {
  return roles.has(local.split(/[.+_]/, 1)[0])
}
export function assess(email: string, rules: Rules) {
  const at = email.indexOf('@')
  const local = email.slice(0, at),
    domain = email.slice(at + 1)
  const type = domainType(domain)
  let mask = type === 'Other' ? 0 : bits[type]
  if (roleAddress(local)) mask |= bits['Role-based']
  if (typos.has(domain)) mask |= bits['Possible typo']
  if (/^(?:test|dummy|sample|asdf|fake)\d*$|^(.)\1{5,}$|\d{9,}/.test(local)) mask |= bits.Suspicious
  if (rules.emails.has(email)) mask |= bits.Suppressed
  if (rules.domains.has(domain)) mask |= bits['Blocked domain']
  return mask
}

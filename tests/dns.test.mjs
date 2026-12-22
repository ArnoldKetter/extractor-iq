import test from 'node:test'
import assert from 'node:assert/strict'
import { health, RateLimit } from '../src/dns.ts'
import { bits } from '../src/quality.ts'

const success = (type, data, TTL = 120) => ({ Status: 0, Answer: [{ type, data, TTL }] })
const empty = { Status: 0 }

test('domain-only MX and TXT checks use the shortest TTL', async () => {
  const asked = []
  const before = Date.now()
  const info = await health('example.org', async (name, type) => {
    asked.push([name, type])
    if (type === 'MX') return success(15, '10 mx.example.org.')
    return name.startsWith('_') ? success(16, '"v=DMARC1; p=none"', 30) : success(16, 'v=spf1 -all')
  })
  assert.deepEqual(asked, [
    ['example.org', 'MX'],
    ['example.org', 'TXT'],
    ['_dmarc.example.org', 'TXT'],
  ])
  assert.equal(info.spf, 'Found')
  assert.equal(info.dmarc, 'Found')
  assert.equal(info.flag, bits['MX found'])
  assert.ok(info.expires >= before + 30_000 && info.expires <= Date.now() + 30_000)
  await assert.rejects(health('someone@example.org', () => assert.fail('must not query')))
})

test('NXDOMAIN and explicit null MX differ from transient failures', async () => {
  assert.equal((await health('example.org', async () => ({ Status: 3 }))).mx, 'Domain not found')
  assert.equal((await health('example.org', async () => success(15, '0 .'))).mx, 'Null MX')
  for (const query of [
    async () => ({ Status: 2 }),
    async () => {
      throw Error('unavailable')
    },
    async () => ({ Status: 0, TC: true }),
  ]) {
    assert.equal((await health('example.org', query)).flag, bits['DNS unknown'])
  }
  await assert.rejects(
    health('example.org', async () => {
      throw new RateLimit()
    }),
    RateLimit,
  )
})

test('implicit routing is possible without MX and missing TXT does not invalidate recipients', async () => {
  const info = await health('example.org', async (_, t) =>
    t === 'AAAA' ? success(28, '2001:db8::1') : empty,
  )
  assert.equal(info.flag, bits['No explicit MX'])
  assert.equal(info.dmarc, 'Not found')
  assert.equal((await health('example.org', async () => empty)).mx, 'No mail route')
  assert.equal(
    (await health('example.org', async (_, t) => (t === 'A' ? { Status: 2 } : empty))).mx,
    'Unknown',
  )
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { encryptBackup, decryptBackup } from '../src/backup.ts'
import { snapshot, restoreSnapshot } from '../src/snapshot.ts'
import { bits } from '../src/quality.ts'

const passphrase = 'Example backup passphrase'
const noop = async () => {}
function storage() {
  const records = new Map()
  return {
    read: async (key) => JSON.parse(records.get(key)),
    write: async (entries) => entries.forEach(([key, value]) => records.set(key, value)),
  }
}

async function example() {
  const db = storage()
  const rows = [
    ['bad', { Email: 'bad' }],
    ['HI@example.org', { Email: 'HI@example.org' }],
    ['hi@example.org', { Email: 'hi@example.org', City: 'Zürich' }],
  ]
  await db.write([
    ['page/0', JSON.stringify(rows.slice(0, 2))],
    ['page/1', JSON.stringify(rows.slice(2))],
  ])
  const result = {
    db,
    headers: ['Email', 'City'],
    truncated: false,
    counts: [{ imported: 3, invalid: 1, duplicates: 1, clean: 1 }],
    domains: new Map([['example.org', 1]]),
    blocks: [
      { flags: new Uint16Array([bits.Invalid, bits.Duplicates]), ids: new Uint32Array(2) },
      {
        flags: new Uint16Array([bits.Removed | bits.Suppressed | bits['MX found']]),
        ids: new Uint32Array([1]),
      },
    ],
  }
  const checks = new Map([
    [
      1,
      {
        mx: 'MX found',
        checked: '2026-01-01T00:00:00Z',
        flag: bits['MX found'],
        expires: 1,
        spf: 'Found',
        dmarc: 'Unknown',
      },
    ],
  ])
  const view = { name: 'Campaign 1', saved: 123, filter: 'Removed', page: 0 }
  const blob = await snapshot(result, checks, view, noop)
  return { blob, result, checks, view }
}

test('round-trip retains exact reviewed rows, flags, DNS snapshot, counts and selected view', async () => {
  const { blob, result, checks, view } = await example()
  const db = storage()
  const restored = await restoreSnapshot(blob, db, noop)
  assert.deepEqual(restored, { ...view, result: { ...result, db }, checks })
  for (const key of ['page/0', 'page/1']) assert.deepEqual(await db.read(key), await result.db.read(key))
})

test('missing or appended snapshot bytes never produce a valid project', async () => {
  const { blob } = await example()
  for (const bad of [blob.slice(0, -1), new Blob([blob, '!']), new Blob(['123'])]) {
    await assert.rejects(restoreSnapshot(bad, storage(), noop), /damaged/)
  }
})

test('encrypted backups round-trip multiple chunks, with fresh randomness per download', async () => {
  const plain = new Blob([new Uint8Array(4194304), 'End of project'])
  const first = await encryptBackup(plain, passphrase)
  const second = await encryptBackup(plain, passphrase)
  assert.notDeepEqual(await first.slice(0, 40).arrayBuffer(), await second.slice(0, 40).arrayBuffer())
  const copy = await decryptBackup(first, passphrase)
  assert.deepEqual(await copy.arrayBuffer(), await plain.arrayBuffer())
  await assert.rejects(decryptBackup(first.slice(0, 40 + 4194304 + 16), passphrase), /damaged/)
})

test('invalid file, wrong passphrase and changed ciphertext fail before opening results', async () => {
  const { blob } = await example()
  const encrypted = await encryptBackup(blob, passphrase)
  await assert.rejects(decryptBackup(blob, passphrase), /Extractor IQ backup/)
  await assert.rejects(decryptBackup(encrypted, 'different passphrase'), /Incorrect passphrase/)
  const bytes = new Uint8Array(await encrypted.arrayBuffer())
  bytes[bytes.length - 1] ^= 1
  await assert.rejects(decryptBackup(new Blob([bytes]), passphrase), /damaged/)
})

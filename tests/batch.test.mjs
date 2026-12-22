import test from 'node:test'
import assert from 'node:assert/strict'
import Papa from 'papaparse'
import { columnNames, createBatch, emailColumn, exportCsv, select } from '../src/batch.ts'

test('union includes columns from every source and preserves the first nonblank value', () => {
  const batch = createBatch()
  const first = batch.startSource(['Name', 'Email', 'City'])
  first(' ADA@example.org ', ['Ada', ' ADA@example.org ', ''])
  first('', ['missing'])
  const second = batch.startSource(['Work Email', 'City', 'Name', 'Phone'])
  second('ada@example.org', ['ada@example.org', 'Leeds', 'Changed', '01234'])
  second('joe@example.org', ['joe@example.org', 'London', 'Joe'])
  batch.startSource(['Email', 'Notes'])('bad', ['bad', 'Dropped'])
  const { counts, leads, headers } = batch.finish()
  assert.deepEqual(counts, [
    { imported: 2, invalid: 1, duplicates: 0, clean: 1 },
    { imported: 2, invalid: 0, duplicates: 1, clean: 1 },
    { imported: 1, invalid: 1, duplicates: 0, clean: 0 },
  ])
  const rows = Papa.parse(exportCsv(headers, leads)).data
  assert.deepEqual(rows[0].slice(0, 7), ['extractedEmail', 'Name', 'Email', 'City', 'Work Email', 'Phone', 'Notes'])
  assert.deepEqual(rows[1].slice(0, 7), ['ada@example.org', 'Ada', ' ADA@example.org ', 'Leeds', 'ada@example.org', '01234', ''])
  assert.equal(rows[2][1], 'Joe')
  assert.equal(rows[2][2], '')
})

test('header collisions, quoted data and formula-like cells survive safely', () => {
  const batch = createBatch()
  const keys = columnNames(['domain', 'domain', 'domain_2', 'extractedEmail', '', 'type', '__proto__'])
  const add = batch.startSource(keys)
  add('one@example.org', ['A', 'B', 'C', 'D', 'E', '=1+2', 'a,b\n"c"'])
  const { headers, leads } = batch.finish()
  const [names, row] = Papa.parse(exportCsv(headers, leads)).data
  assert.equal(new Set(names).size, 13)
  assert.deepEqual(row.slice(0, 9), ['one@example.org', 'A', 'B', 'C', 'D', 'E', "'=1+2", 'a,b\n"c"', 'example.org'])
})

test('syntax failures are counted before duplicates and flags do not inflate totals', () => {
  const batch = createBatch()
  const add = batch.startSource([])
  for (const value of ['a@b..com','a@b..com','@a.org','a..b@example.com','x@-bad.org','a@x','a@b.org',' A@B.ORG ', 'help@mailinator.com','x+y@gmail.com']) add(value)
  const { counts, leads } = batch.finish()
  assert.deepEqual(counts[0], { imported: 10, invalid: 6, duplicates: 1, clean: 3 })
  assert.equal(select(leads,'Other domains').length, 1)
  assert.equal(select(leads,'Personal').length, 1)
  assert.equal(select(leads,'Role-based')[0].type, 'Disposable')
})

test('mapping prioritizes email over street and status columns', () => {
  assert.equal(emailColumn(['Mailing address', 'Email status', 'Work E-mail']), 2)
  assert.equal(emailColumn(['Street address', 'Mailing list']), -1)
})

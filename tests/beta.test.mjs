import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inspect, mapping } from '../src/import.ts'
import { records } from '../src/reader.ts'
import { bits, exclusions, exportable } from '../src/quality.ts'

async function read(source) {
  const rows = []
  for await (const group of records(source)) rows.push(...group.rows)
  return rows
}

test('headerless single-column CSV retains every address, including a single contact', async () => {
  for (const csv of ['one@example.org', '\uFEFFone@example.org\n\ntwo@example.org\n']) {
    const source = await inspect(new File([csv], 'list.csv'))
    assert.equal(source.confirmHeader, true)
    assert.equal(source.hasHeader, false)
    assert.equal(source.column, 0)
    assert.deepEqual(source.headers, ['Column 1'])
    assert.deepEqual((await read(source)).flat(), csv.trim().split(/\n+/))
  }
})

test('preview respects quoted records and delimiter, supports manual column names', async () => {
  const source = await inspect(new File(['"Last, First";one@example.org\n"two\nlines";two@example.org'], 'leads.csv'))
  assert.equal(source.confirmHeader, true)
  assert.equal(source.column, 1)
  assert.deepEqual(await read(source), [['Last, First', 'one@example.org'], ['two\nlines', 'two@example.org']])
  const custom = await inspect(new File(['Name,Contact\nJean,jean@example.org'], 'custom.csv'))
  assert.equal(custom.confirmHeader, true)
  assert.deepEqual(await read({ ...custom, ...mapping(custom.sample, true) }), [['Jean', 'jean@example.org']])
})

test('standard, ambiguous and text files can be mapped independently', async () => {
  const sources = await Promise.all([
    inspect(new File(['Email,Name\none@example.org,One'], 'standard.csv')),
    inspect(new File(['a@a.org,b@b.org'], 'multi.csv')),
    inspect(new File(['two@example.org'], 'list.txt')),
  ])
  assert.equal(sources[0].confirmHeader, false)
  assert.equal(sources[1].column, -1)
  assert.equal(sources[1].confirmHeader, true)
  assert.deepEqual(await Promise.all(sources.map(read)), [
    [['one@example.org', 'One']], [['a@a.org', 'b@b.org']], [['two@example.org']],
  ])
})

test('export counts overlapping rules once across the selected view and keeps audit views', () => {
  const s = bits.Suppressed, b = bits['Blocked domain'], r = bits.Removed, d = bits.Disposable
  const flags = new Map([[s, 17], [b, 10], [s|b|d, 6], [r|b, 1], [0, 5]])
  assert.deepEqual(exclusions(flags, 'All'), { suppressed: 23, blocked: 10 })
  assert.deepEqual(exclusions(flags, 'Disposable'), { suppressed: 6, blocked: 0 })
  assert.deepEqual(exclusions(flags, 'Removed'), { suppressed: 0, blocked: 0 })
  assert.equal(exportable(s|b, 'All', false), false)
  assert.equal(exportable(s|b, 'All', true), true)
  assert.equal(exportable(s|r, 'All', true), false)
  assert.equal(exportable(s|r, 'Removed', false), true)
  assert.equal(exportable(bits.Invalid, 'Invalid', false), true)
  assert.equal(exportable(bits.Duplicates, 'Duplicates', false), true)
})

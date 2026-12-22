import { test } from 'node:test'
import assert from 'node:assert/strict'
import { records } from '../src/reader.ts'

async function parse(text, headers = ['Email', 'Name']) {
  const file = new File([text], 'contacts.csv')
  const rows = []
  for await (const chunk of records({ file, headers, column: 0 })) rows.push(...chunk.rows)
  return rows
}

test('stream preserves UTF-8, quoted line breaks, doubled quotes and BOM', async () => {
  const prefix = 'Email,Name\r\none@example.com,"'
  const body = 'x'.repeat(1024 * 1024 - prefix.length - 4)
  assert.deepEqual(await parse('\uFEFF' + prefix + body + 'é\n""ok"""\r\ntwo@example.com,B\r\n'), [
    ['one@example.com', body + 'é\n"ok"'],
    ['two@example.com', 'B'],
  ])
})
test('text extraction keeps addresses intact across chunks', async () => {
  const text = ' '.repeat(1024 * 1024 - 4) + 'abc@example.com; bad@x'
  assert.deepEqual(await parse(text, []), [['abc@example.com'], ['bad@x']])
})
test('malformed rows fail instead of silently shifting metadata', async () => {
  await assert.rejects(parse('Email,Name\none@example.com,A,B'))
  await assert.rejects(parse('Email,Name\none@example.com,"broken'))
})

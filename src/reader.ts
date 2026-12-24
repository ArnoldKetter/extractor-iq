import Papa from 'papaparse'
import type { Source } from './batch'

// Decode incrementally to preserve multibyte characters across byte boundaries.
// Split only after complete records, including quoted multiline fields.
export async function* records({ file, headers, hasHeader = true, delimiter: separator }: Source) {
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const step = 1024 * 1024
  let carry = '',
    delimiter = separator ?? '',
    first = true
  for (let start = 0; start < file.size; start += step) {
    const end = Math.min(start + step, file.size)
    const final = end === file.size
    const text = carry + decoder.decode(await file.slice(start, end).arrayBuffer(), { stream: !final })
    let split = text.length
    if (!final) {
      split = 0
      if (headers.length) {
        let quoted = false
        for (let i = 0; i < text.length; i++) {
          const char = text[i]
          if (char === '"') quoted = !quoted
          if (!quoted && (char === '\n' || (char === '\r' && i + 1 < text.length && text[i + 1] !== '\n')))
            split = i + 1
        }
      } else {
        for (let i = text.length - 1; i >= 0; i--) {
          if (/[\s,;<>"]/.test(text[i])) {
            split = i + 1
            break
          }
        }
      }
    }
    carry = text.slice(split)
    if (carry.length > 8 * step) throw new Error('Oversized record or unclosed quote. Check the file.')
    if (!split) continue
    const block = text.slice(0, split)
    if (!headers.length) {
      const rows: string[][] = []
      for (const token of block.split(/[\s,;<>"]+/)) {
        if (token.includes('@')) rows.push([token.replace(/^[([]|[)\].:]+$/g, '')])
      }
      yield { rows, end }
      continue
    }
    const parsed = Papa.parse<string[]>(block, { delimiter, skipEmptyLines: true })
    const error = parsed.errors.find((e) => e.type !== 'Delimiter')
    if (error) throw new Error(error.message)
    if (first && parsed.data.length) {
      if (hasHeader) parsed.data.shift()
      delimiter = parsed.meta.delimiter
      first = false
    }
    if (parsed.data.some((row) => row.length > headers.length)) {
      throw new Error('A row has more fields than the header. Check delimiters and quotes.')
    }
    yield { rows: parsed.data, end }
  }
}

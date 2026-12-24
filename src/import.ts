import Papa from 'papaparse'
import { columnNames, emailColumn } from './columns.ts'
import type { Source } from './batch'

export interface Input extends Source {
  id: string
  error?: string
  loading?: boolean
  sample?: string[][]
  confirmHeader?: boolean
}

export function mapping(sample: string[][], hasHeader: boolean) {
  if (hasHeader) {
    const headers = columnNames(sample[0])
    return { headers, column: emailColumn(headers), hasHeader, confirmHeader: false }
  }
  const width = Math.max(...sample.map(row => row.length))
  const headers = Array.from({ length: width }, (_, i) => 'Column ' + (i + 1))
  const possible = headers.map((_, i) => sample.some(row => row[i]?.includes('@')))
  const column = width === 1 ? 0 : possible.filter(Boolean).length === 1 ? possible.indexOf(true) : -1
  return { headers, column, hasHeader, confirmHeader: false }
}

export async function inspect(file: File): Promise<Omit<Input, 'id'>> {
  if (!file.size) throw new Error('This file is empty.')
  if (/\.txt$/i.test(file.name)) return { file, column: -1, headers: [] }
  if (!/\.csv$/i.test(file.name)) throw new Error('Choose a CSV or TXT file.')

  // Only inspect complete records. Never infer the width from a truncated quoted field.
  let size = 65536
  while (true) {
    const text = await file.slice(0, size).text()
    const { data, meta } = Papa.parse<string[]>(text, { preview: 6, skipEmptyLines: true })
    if (size < file.size) data.pop()
    if (data.length >= 2 || size >= file.size) {
      const sample = data.slice(0, 5)
      if (!sample[0]?.some(cell => cell.trim())) throw new Error('No CSV records found.')
      const looksLikeData = sample[0].some(cell => cell.includes('@'))
      const inferred = mapping(sample, !looksLikeData)
      return {
        file, sample, ...inferred, delimiter: meta.delimiter,
        confirmHeader: looksLikeData || inferred.column < 0,
      }
    }
    if (size >= 16 * 1024 * 1024) throw new Error('Cannot read the first records. Check the CSV quotes and row size.')
    size *= 2
  }
}

export function exampleFiles() {
  return [
    new File(
      [
        'Name,Email,Company\nAri Stone,ari@example.com,Atelier\nIvy Park,ivy.example.com,Oak\nSam Lee,sam@example.org,Studio\nTaylor Wu,taylor@gmail.com,',
      ],
      'Conference leads.csv',
    ),
    new File(
      [
        'Work Email,City,Title\nARI@example.com,Leeds,Founder\nhello@example.net,Bristol,Support\nmorgan@example.net,York,Director\n,Oxford,Manager',
      ],
      'Newsletter.csv',
    ),
  ]
}

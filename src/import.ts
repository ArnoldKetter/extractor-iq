import Papa from 'papaparse'
import { columnNames, emailColumn } from './columns'
import type { Source } from './batch'

export interface Input extends Source {
  id: string
  error?: string
  loading?: boolean
}

export function inspect(file: File): Promise<Source> {
  if (!file.size) return Promise.reject(new Error('This file is empty.'))
  if (/\.txt$/i.test(file.name)) return Promise.resolve({ file, column: -1, headers: [] })
  if (!/\.csv$/i.test(file.name)) return Promise.reject(new Error('Choose a CSV or TXT file.'))
  return new Promise((resolve, reject) => {
    Papa.parse<string[]>(file, {
      preview: 1,
      chunkSize: 65536,
      skipEmptyLines: true,
      complete({ data }) {
        if (!data[0]?.some((h) => h.trim())) {
          reject(new Error('No header row found.'))
          return
        }
        const headers = columnNames(data[0])
        resolve({ file, headers, column: emailColumn(headers) })
      },
      error: reject,
    })
  })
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

import Papa from 'papaparse'
import { createBatch, exportCsv, pageSize, select, type Batch, type Request, type Source } from './batch'

function parseCsv(source: Source, add: (email: string, row: string[]) => void) {
  const { file, headers, column } = source
  return new Promise<void>((resolve, reject) => {
    let first = true
    Papa.parse<string[]>(file, {
      skipEmptyLines: true,
      chunk({ data, errors }, parser) {
        const error = errors.find(e => e.type !== 'Delimiter')
        if (error) {
          reject(new Error(error.message))
          parser.abort()
          return
        }
        for (const row of data) {
          if (first) {
            first = false
            continue
          }
          if (row.length > headers.length) {
            reject(new Error('A row has more fields than the header. Check delimiters and quotes.'))
            parser.abort()
            return
          }
          add(row[column] ?? '', row)
        }
      },
      complete: () => resolve(),
      error: reject,
    })
  })
}

async function processFiles(data: Source[]) {
  const batch = createBatch()
  for (const [index, source] of data.entries()) {
    self.postMessage({ index })
    try {
      const add = batch.startSource(source.headers)
      if (source.headers.length) {
        await parseCsv(source, add)
      } else {
        const text = await source.file.text()
        for (const token of text.match(/[^\s,;<>"]+@[^\s,;<>"]*/g) ?? []) {
          add(token.replace(/^[([]|[)\].:]+$/g, ''))
        }
      }
    } catch (error) {
      self.postMessage({ error: source.file.name + ' — ' + (error instanceof Error ? error.message : 'Unable to read file') })
      return
    }
  }
  return batch.finish()
}

// Only the displayed page and finished CSV cross the worker boundary.
let result: Batch | undefined
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if (data.action === 'load') {
      result = await processFiles(data.sources)
      if (result) self.postMessage({ counts: result.counts, columns: result.headers.length })
      return
    }
    if (!result) throw new Error('Import your files first.')
    const leads = select(result.leads, data.filter)
    if (data.action === 'preview') {
      const start = data.page * pageSize
      const rows = leads.slice(start, start + pageSize).map(({ email, domain, type, role, disposable }) =>
        ({ email, domain, type, role, disposable }))
      self.postMessage({ ...data, rows, total: leads.length })
      return
    }
    const parts: BlobPart[] = ['\uFEFF']
    for (let i = 0; i < leads.length; i += 2000) {
      if (i) parts.push('\r\n')
      parts.push(new Blob([exportCsv(result.headers, leads.slice(i, i + 2000), !i)]))
    }
    self.postMessage({ csv: new Blob(parts, { type: 'text/csv;charset=utf-8' }) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'Processing failed.' })
  }
}

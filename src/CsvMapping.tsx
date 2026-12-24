import { mapping, type Input } from './import'

export function CsvMapping({ input, update }: { input: Input; update: (patch: Partial<Input>) => void }) {
  const { sample, file, headers, column, hasHeader, confirmHeader } = input
  if (!sample) return null
  return (
    <div className="mapping">
      {confirmHeader && (
        <div className="firstRows">
          <b>{hasHeader ? 'Check the first row' : 'The first row looks like contact data'}</b>
          {sample.slice(0, 3).map((row, i) => (
            <div key={i}>{i + 1} · {row.slice(0, 6).map(cell => cell.slice(0, 80)).join('  |  ')}</div>
          ))}
        </div>
      )}
      <label>
        First row
        <select
          aria-label={'First row for ' + file.name}
          value={confirmHeader ? '' : hasHeader ? 'header' : 'data'}
          onChange={e => update(mapping(sample, e.target.value === 'header'))}
        >
          {confirmHeader && <option value="" disabled>Choose…</option>}
          <option value="header">Column names</option>
          <option value="data">Contact data</option>
        </select>
      </label>
      {!confirmHeader && (
        <label>
          Email column
          <select
            aria-label={'Email column for ' + file.name}
            value={column}
            onChange={e => update({ column: Number(e.target.value) })}
          >
            <option value={-1}>Select a column</option>
            {headers.map((h, j) => (
              <option key={h} value={j}>{h}{hasHeader ? '' : ' · ' + (sample[0][j] ?? '').slice(0, 50)}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  )
}

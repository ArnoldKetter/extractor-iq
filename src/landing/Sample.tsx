import { useState } from 'react'
import {
  ArrowDownToLine,
  Sheet,
  Square,
  Plus,
  CopyMinus,
  Check,
  Copy,
  Equal,
  Inbox,
  MailCheck,
  MailX,
  Minus,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react'

const metrics = [
  { name: 'Imported', icon: Inbox, color: 'blue' },
  { name: 'Invalid', icon: MailX, color: 'red' },
  { name: 'Duplicates', icon: Copy, color: 'orange' },
  { name: 'Unique emails', icon: MailCheck, color: 'green' },
]
const people = [
  ['Olivia Bennett', 'Northstar', 'London'],
  ['Marcus Chen', 'Forma', 'New York'],
  ['Sofia Rivera', 'Brightline', 'Austin'],
  ['Ethan Brooks', 'Meridian', 'Paris'],
  ['Amara Okafor', 'Summit', 'Toronto'],
  ['Luca Rossi', 'Arc Studio', 'Milan'],
  ['Maya Patel', 'Fieldwork', 'San Francisco'],
  ['Leo Kim', 'Daylight', 'Seoul'],
]
const count = 2200
const duplicates = 216
const invalid = 84
const totals = [count + duplicates + invalid, invalid, duplicates, count]

// A deterministic example using reserved domains only. Preview and download
// share the same rows. The production app still handles all user imports.
function example(
  index: number,
  view: number,
): { name: string; email: string; company: string; city: string; status: number } {
  // Interleave mistakes in the imported view so the first page shows all three outcomes.
  if (view === 0) {
    if (index < invalid * 3) return example(Math.floor(index / 3), [3, 1, 2][index % 3])
    if (index < duplicates * 2 + invalid)
      return example(Math.floor((index - invalid) / 2), (index - invalid) % 2 ? 2 : 3)
    return example(index - invalid - duplicates, 3)
  }
  const i = index
  const status = view
  const [name, company, city] = people[i % people.length]
  const local = name.toLowerCase().replace(' ', '.') + (i >= people.length ? i : '')
  const domain = ['example.com', 'example.org', 'example.net'][i % 3]
  const email = status === 1 ? [local + domain, local + '@', local + '@example'][i % 3] : local + '@' + domain
  return { name, email, company, city, status }
}

function download(view: number) {
  const csv = ['Name,Email,Company,City']
  for (let i = 0; i < totals[view]; i++) {
    const { name, email, company, city } = example(i, view)
    csv.push([name, email, company, city].join(','))
  }
  const url = URL.createObjectURL(new Blob([csv.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'extractor-iq-sample-' + metrics[view].name.toLowerCase().replace(' ', '-') + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export function Sample({
  collapsed,
  setCollapsed,
}: {
  collapsed: boolean
  setCollapsed: (value: boolean) => void
}) {
  const [wide, setWide] = useState(false)
  const [view, setView] = useState(3)
  const [page, setPage] = useState(0)
  const pageSize = wide ? 8 : 4
  const first = page * pageSize
  const end = Math.min(first + pageSize, totals[view])
  const format = (n: number) => n.toLocaleString('en-US')
  return (
    <section className={wide ? 'sample wide' : 'sample'} id="demo" aria-label="Interactive example">
      <div className="titleBar">
        <Sheet /> <span>Extractor IQ &mdash; Sample data</span>
        <button
          aria-label={collapsed ? 'Restore sample' : 'Minimize sample'}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <Plus /> : <Minus />}
        </button>
        <button
          aria-label={wide ? 'Restore sample size' : 'Maximize sample'}
          aria-pressed={wide}
          onClick={() => {
            setPage(Math.floor(first / (wide ? 4 : 8)))
            setWide(!wide)
            setCollapsed(false)
          }}
        >
          {wide ? <CopyMinus /> : <Square />}
        </button>
      </div>
      <div className="windowBody" hidden={collapsed}>
        <div className="sampleHeading">
          <h2>List summary</h2>

          <button
            onClick={() => download(view)}
            title={'Download the current sample view · ' + metrics[view].name}
          >
            <ArrowDownToLine /> Export sample CSV
          </button>
        </div>
        <div className="metrics">
          {metrics.map(({ name, icon: Icon, color }, i) => (
            <button
              key={name}
              aria-pressed={view === i}
              className={color}
              onClick={() => {
                setView(i)
                setPage(0)
              }}
            >
              {!!i && <span className="math">{i === 3 ? <Equal /> : <Minus />}</span>}
              <span className="metricIcon">
                <Icon />
              </span>
              <span>
                {name}
                <strong>{format(totals[i])}</strong>
              </span>
            </button>
          ))}
        </div>
        <div className="demoRows">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email address</th>
                <th>Company</th>
                <th>City</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: end - first }, (_, i) => {
                const { name, email, company, city, status } = example(i + first, view)
                return (
                  <tr key={first + i}>
                    <td>{name}</td>
                    <td>{email}</td>
                    <td>{company}</td>
                    <td>{city}</td>
                    <td>
                      <span className={'status ' + metrics[status].color}>
                        {status === 3 && <Check />}
                        {['', 'Invalid', 'Duplicate', 'Unique'][status]}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="pager">
            <span aria-live="polite">
              {metrics[view].name} · {format(first + 1)}–{format(end)} of {format(totals[view])}
            </span>
            <button disabled={!page} aria-label="Previous sample rows" onClick={() => setPage(page - 1)}>
              <ChevronLeft />
            </button>
            <button
              disabled={end === totals[view]}
              aria-label="Next sample rows"
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

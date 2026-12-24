import { typeIn } from './motion'
import { useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileChartColumn,
  ListChecks,
  Globe,
  MinusCircle,
  RotateCcw,
} from 'lucide-react'
import { audit, bits, filters, quality, reasons, suggestion, type Filter } from './quality'
import type { Page, Request, Summary } from './protocol'
import { pageSize } from './protocol'

type Send = (message: Request) => void
const number = (n: number) => n.toLocaleString('en-US')
const title = (f: Filter) => (f === 'All' ? 'Kept' : f)
const quick = ['All', 'Review', 'Removed', 'Invalid', 'Duplicates'] as const
type Picker = (options: { suggestedName: string }) => Promise<FileSystemFileHandle>

export function Review({
  summary,
  page,
  send,
  disabled,
}: {
  summary: Summary
  page: Page
  send: Send
  disabled: boolean
}) {
  const dnsDialog = useRef<HTMLDialogElement>(null)
  const changeDialog = useRef<HTMLDialogElement>(null)
  const warning = useRef<HTMLDialogElement>(null)
  const [fallback, setFallback] = useState<{ page: Page; includeMatches: boolean } | null>(null)
  const { filter, total } = page
  const change = filter === 'Removed' ? 'Restore' : 'Remove'
  const isAudit = filter === 'Invalid' || filter === 'Duplicates'
  const show = (filter: Filter, page = 0) => send({ action: 'preview', filter, page })
  const subtract = (count: number) => count ? '−' + number(count) : '0'
  const safeTotal = total - page.suppressed - page.blocked
  const download = async (includeMatches: boolean) => {
    warning.current?.close()
    setFallback(null)
    const count = includeMatches ? total : safeTotal
    if (!count) return
    const picker = (window as Window & { showSaveFilePicker?: Picker }).showSaveFilePicker
    if (picker && count >= 50000) {
      try {
        const handle = await picker.call(window, {
          suggestedName: 'extractor-iq-' + title(filter) + '-' + Date.now() + '.csv',
        })
        send({ action: 'export', filter, includeMatches, handle })
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return
        setFallback({ page, includeMatches })
      }
    } else send({ action: 'export', filter, includeMatches })
  }
  return (
    <>
      <div className="domainPanel row">
        <span className="icon">
          <Globe />
        </span>
        <div>
          <h2 ref={typeIn}>Domain health</h2>
          <p>
            {number(page.checked)} of {number(summary.domains)}
            {summary.truncated ? '+' : ''} domains checked · MX, SPF and DMARC
          </p>
          {summary.truncated && (
            <p>DNS checks cover the first 100,000 distinct domains indexed. Local checks cover all rows.</p>
          )}
        </div>
        <button
          disabled={disabled || !summary.domains}
          onClick={() => {
            show(filter, page.page)
            dnsDialog.current?.showModal()
          }}
        >
          Check domains
          <ChevronRight />
        </button>
      </div>
      <dialog ref={dnsDialog} aria-labelledby="dns-title">
        <h2 ref={typeIn} id="dns-title">Optional DNS checks</h2>
        <p>
          Google Public DNS will receive the domains below, including _dmarc lookups, and your network IP.
          Addresses and other columns stay here. This list includes domains from removed rows.
        </p>
        <p>
          We check up to 100 domains per request. Results are timestamped snapshots. DNS cannot confirm that
          an inbox exists.
        </p>
        <div className="domainList">
          {page.candidates.join(', ') || 'All indexed domains have recent results. Check again later.'}
        </div>
        <div className="actions">
          <button onClick={() => dnsDialog.current?.close()}>Close</button>
          {!!page.candidates.length && (
            <button
              className="primary"
              disabled={disabled}
              onClick={() => {
                dnsDialog.current?.close()
                send({ action: 'dns', domains: page.candidates, filter })
              }}
            >
              {page.expired ? 'Recheck' : 'Check'} {page.candidates.length}{' '}
              {page.candidates.length === 1 ? 'domain' : 'domains'}
            </button>
          )}
        </div>
      </dialog>
      <section className="panel review">
        <div className="titleBar">
          <h2>
            <ListChecks />
            <span ref={typeIn}>Email review</span>
          </h2>
        </div>
        <div className="row panelHead">
          <div>
            <h2>
              {number(page.kept)} kept <small>{number(page.review)} flagged</small>
            </h2>
            <p>
              {number(page.removed)} removed by you · {summary.columns} original columns
            </p>
          </div>
          <div className="actions">
            <button disabled={disabled} onClick={() => send({ action: 'report' })}>
              <FileChartColumn />
              Report
            </button>
            <button className="primary" disabled={!total || disabled} onClick={() => {
              setFallback(null)
              if (safeTotal < total) warning.current?.showModal()
              else void download(false)
            }}>
              <Download />
              Export CSV ({number(total)})
            </button>
          </div>
        </div>
        <dialog ref={warning} aria-labelledby="export-title" className="exportWarning">
          <h2 id="export-title">Check suppression matches</h2>
          <p>Some contacts in {title(filter)} match your rules. Excluding them affects only this CSV.</p>
          <dl>
            <dt>Selected across all pages</dt><dd>{number(total)}</dd>
            <dt>Suppressed addresses</dt><dd>{subtract(page.suppressed)}</dd>
            <dt>Other contacts on blocked domains</dt><dd>{subtract(page.blocked)}</dd>
            <dt>Recommended export</dt><dd>{number(safeTotal)}</dd>
          </dl>
          {!safeTotal && <p>Every selected contact matches a rule. Cancel to review your selection.</p>}
          <div className="actions">
            <button className="primary" disabled={!safeTotal} onClick={() => download(false)}>
              Export {number(safeTotal)} {safeTotal === 1 ? 'contact' : 'contacts'}
            </button>
            <button onClick={() => download(true)}>{total === 1 ? 'Include 1 contact' : 'Include all ' + number(total)}</button>
            <button onClick={() => warning.current?.close()}>Cancel</button>
          </div>
        </dialog>
        {fallback?.page === page && (
          <div className="alert">
            Direct saving is unavailable. Download only if this device has enough memory.{' '}
            <button
              disabled={disabled}
              onClick={() => {
                setFallback(null)
                send({ action: 'export', filter, includeMatches: fallback.includeMatches })
              }}
            >
              Download
            </button>
          </div>
        )}
        <div className="filters">
          {quick.map((f) => (
            <button disabled={disabled} key={f} aria-pressed={f === filter} onClick={() => show(f)}>
              {title(f)}
            </button>
          ))}
          <select
            aria-label="Filter results"
            disabled={disabled}
            value={filter}
            onChange={(e) => show(e.target.value as Filter)}
          >
            {filters.map((f) => (
              <option key={f} value={f}>
                {quick.some((q) => q === f) ? 'View · ' : ''}
                {title(f)}
              </option>
            ))}
          </select>
        </div>
        <div className="row listTools">
          <span>
            {title(filter)} · {number(total)} {total === 1 ? 'row' : 'rows'} across all pages
          </span>
          {!isAudit && !!total && (
            <button disabled={disabled} onClick={() => changeDialog.current?.showModal()}>
              {change} matching
            </button>
          )}
        </div>
        {isAudit && (
          <div className="auditNote">
            These source rows are separate from the kept list. Export them here to review or correct them.
          </div>
        )}
        {total ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Email address</th>
                  <th>Score</th>
                  <th>Review flags</th>
                  <th>Domain health</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map(({ email, key, mask, health }) => {
                  const score = quality(mask)
                  const proposed = suggestion(email, mask)
                  return (
                    <tr key={key.join('-')}>
                      <td>
                        {email || '(empty)'}
                        <span className="detail">
                          {mask & audit
                            ? ''
                            : mask & bits.Personal
                              ? 'Personal provider'
                              : mask & bits.Disposable
                                ? 'Disposable provider'
                                : 'Other domain'}
                        </span>
                      </td>
                      <td>
                        <span
                          className={
                            'score ' +
                            (score === null ? 'muted' : score < 60 ? 'low' : score < 90 ? 'mid' : '')
                          }
                        >
                          {score ?? '—'}
                        </span>
                      </td>
                      <td>
                        {reasons(mask) || 'None'}
                        {proposed && <span className="detail">Did you mean {proposed}?</span>}
                      </td>
                      <td>
                        {health ? (
                          <>
                            {health.mx}
                            <span className="detail">
                              SPF {health.spf.toLowerCase()} · DMARC {health.dmarc.toLowerCase()}
                              <br />
                              {new Date(health.checked).toLocaleString()}
                            </span>
                          </>
                        ) : (
                          'Unchecked'
                        )}
                      </td>
                      <td>
                        {!isAudit && (
                          <button
                            className="remove"
                            disabled={disabled}
                            title={change}
                            aria-label={change + ' ' + email}
                            onClick={() => send({ action: 'change', filter, key, page: page.page })}
                          >
                            {change === 'Restore' ? <RotateCcw /> : <MinusCircle />}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p ref={typeIn} className="empty">No addresses in this view.</p>
        )}
        <footer className="row">
          <span>
            {total
              ? number(page.page * pageSize + 1) +
                '–' +
                number(page.page * pageSize + page.rows.length) +
                ' of '
              : ''}
            {number(total)} rows
          </span>
          <div className="actions">
            <button
              aria-label="Previous page"
              disabled={disabled || !page.page}
              onClick={() => show(filter, page.page - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next page"
              disabled={disabled || (page.page + 1) * pageSize >= total}
              onClick={() => show(filter, page.page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </footer>
      </section>
      <dialog ref={changeDialog} aria-labelledby="change-title">
        <h2 id="change-title">
          {change} {number(total)} matching addresses?
        </h2>
        <p>
          This affects every page of the {title(filter)} view. You can restore removed addresses from Removed.
          Your original files stay unchanged.
        </p>
        <div className="actions">
          <button onClick={() => changeDialog.current?.close()}>Cancel</button>
          <button
            className="primary"
            onClick={() => {
              changeDialog.current?.close()
              send({ action: 'change', filter, page: 0 })
            }}
          >
            {change} {number(total)}
          </button>
        </div>
      </dialog>
    </>
  )
}

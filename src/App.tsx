import { useEffect, useRef, useState } from 'react'
import { saveAs } from 'file-saver'
import {
  ArrowRight, ArrowUpFromLine, Check, ChevronLeft, ChevronRight, CircleHelp,
  Clipboard, Copy, Download, Equal, FileSpreadsheet, FileText, FlaskConical,
  Inbox, LoaderCircle, MailCheck, MailX, Minus, Plus, ShieldCheck, X,
} from 'lucide-react'
import { emptyCounts, filters, pageSize, type Counts, type Filter, type Request, type Response } from './batch'
import { exampleFiles, inspect, type Input } from './import'
import './App.css'

const format = (n: number) => n.toLocaleString('en-US')
const filename = (n: number) => n === 1 ? '1 file' : n + ' files'
type Summary = Extract<Response, { counts: Counts[] }>
type Page = Extract<Response, { page: number }>

function SummaryBar({ counts, waiting }: { counts: Counts[], waiting: boolean }) {
  const total = emptyCounts()
  for (const c of counts) {
    total.imported += c.imported
    total.invalid += c.invalid
    total.duplicates += c.duplicates
    total.clean += c.clean
  }
  const metrics = [
    { icon: Inbox, label: 'Imported', value: total.imported },
    { icon: MailX, label: 'Invalid', value: total.invalid },
    { icon: Copy, label: 'Duplicates', value: total.duplicates },
    { icon: MailCheck, label: 'Clean emails', value: total.clean },
  ]
  return <section aria-label="List summary" className="summary" aria-live="polite">
    {metrics.map(({ icon: Icon, label, value }, i) =>
      <div key={label} className={'metric metric' + i}>
        {i > 0 && <span className="operator">{i === 3 ? <Equal/> : <Minus/>}</span>}
        <span className="icon"><Icon/></span>
        <div><span>{label}</span><strong>{waiting ? '—' : format(value)}</strong></div>
      </div>)}
  </section>
}

function Results({ summary, send, page, exporting }: {
  summary: Summary, send: (message: Request) => void, page: Page | null, exporting: boolean
}) {
  const filter = page?.filter ?? 'All'
  const show = (filter: Filter, page = 0) => send({ action: 'preview', filter, page })
  return <section className="panel">
    <div className="row panelHead">
      <div><h2>Clean list</h2><p>{filename(summary.counts.length)} combined · {summary.columns} original columns + 6 analysis columns</p></div>
      <button className="primary" disabled={!page?.total || exporting}
        onClick={() => send({ action: 'export', filter })}><Download/>{exporting ? 'Exporting…' : 'Export CSV'} {page && !exporting && '(' + format(page.total) + ')'}</button>
    </div>
    <div className="filters">{filters.map(f =>
      <button key={f} aria-pressed={f === filter} onClick={() => show(f)}>{f}</button>)}</div>
    <div className="scroll"><table>
      <thead><tr><th>Email address</th><th>Domain</th><th>Type</th><th>Flags</th></tr></thead>
      <tbody>{page?.rows.map(lead => <tr key={lead.email}>
        <td>{lead.email}</td><td>{lead.domain}</td><td>{lead.type}</td>
        <td>{lead.role && <span className="tag">Role-based</span>} {lead.disposable && <span className="tag warning">Disposable</span>}{!lead.role && !lead.disposable && <span className="noFlags">—</span>}</td>
      </tr>)}</tbody>
    </table></div>
    {!page?.rows.length && <p className="empty">{!page ? 'Loading…' : 'No emails in this selection.'}</p>}
    {page && <footer className="row"><span>{page.total ? format(page.page * pageSize + 1) + '–' + format(page.page * pageSize + page.rows.length) + ' of ' : ''}{format(page.total)} emails</span>
      <div className="actions"><button aria-label="Previous page" disabled={!page.page} onClick={() => show(filter, page.page - 1)}><ChevronLeft/></button>
      <button aria-label="Next page" disabled={(page.page + 1) * pageSize >= page.total} onClick={() => show(filter, page.page + 1)}><ChevronRight/></button></div></footer>}
  </section>
}

export default function App() {
  const [inputs, setInputs] = useState<Input[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [page, setPage] = useState<Page | null>(null)
  const [results, setResults] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  const [drag, setDrag] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const paste = useRef<HTMLDialogElement>(null)
  const worker = useRef<Worker | null>(null)
  const nextId = useRef(0)
  const ready = inputs.length > 0 && inputs.every(s => !s.loading && !s.error && (!s.headers.length || s.column >= 0))

  function change(update: (prev: Input[]) => Input[]) {
    worker.current?.terminate()
    worker.current = null
    setInputs(update)
    setSummary(null)
    setPage(null)
    setProgress(0)
    setError('')
    setResults(false)
    setExporting(false)
  }
  function update(id: string, patch: Partial<Input>) {
    change(prev => prev.map(s => s.id === id ? { ...s, ...patch } : s))
  }
  function add(files: File[]) {
    const added = files.map(file => ({
      id: String(++nextId.current), file, headers: [], column: -1, loading: true,
    }))
    change(prev => [...prev, ...added])
    for (const { id, file } of added) {
      inspect(file).then(info => update(id, { ...info, loading: false }),
        e => update(id, { loading: false, error: e.message || 'Cannot read file.' }))
    }
  }
  function send(message: Request) {
    if (message.action === 'export') setExporting(true)
    worker.current?.postMessage(message)
  }
  useEffect(() => {
    if (!ready) return
    const w = new Worker(new URL('./emailWorker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    function fail(message: string) {
      if (worker.current !== w) return
      setError(message)
      setExporting(false)
      setResults(false)
      setSummary(null)
      w.terminate()
    }
    w.onerror = () => fail('Unable to process the list. Try again or remove a file.')
    w.onmessageerror = () => fail('Could not read the results. Try a smaller batch.')
    w.onmessage = ({ data }: MessageEvent<Response>) => {
      if (worker.current !== w) return
      if ('error' in data) fail(data.error)
      if ('index' in data) setProgress(data.index)
      if ('counts' in data) {
        setSummary(data)
        w.postMessage({ action: 'preview', page: 0, filter: 'All' })
      }
      if ('rows' in data) setPage(data)
      if ('csv' in data) {
        setExporting(false)
        saveAs(data.csv, 'extractor-iq-' + Date.now() + '.csv')
      }
    }
    w.postMessage({ action: 'load', sources: inputs })
    return () => w.terminate()
  }, [inputs, ready])

  const busy = !summary && !error && (ready || inputs.some(s => s.loading))
  return <>
    <header><div className="bar">
      <div className="brand"><img src="/extractor-iq.svg" alt=""/>Extractor IQ <small>v1.2</small></div>
      <nav>
        <button aria-current={!results ? 'page' : undefined} onClick={() => setResults(false)}><ArrowUpFromLine/>Import</button>
        <button aria-current={results ? 'page' : undefined} disabled={!summary} onClick={() => setResults(true)}><MailCheck/>Results</button>
      </nav>
      <div className="right"><span className="privacy"><ShieldCheck/>Processed locally</span>
        <button className="help" aria-label="How it works" onClick={() => help.current?.showModal()}><CircleHelp/></button>
      </div>
    </div></header>
    <main>
      <div className="row intro">
        <div><h1>{results ? 'List results' : 'Import email lists'}</h1>
          <p>{results ? 'Review the cleaned addresses and export your combined list.' : 'Combine multiple lists, remove invalid emails and clear duplicates.'}</p>
        </div>
        {results ? <button onClick={() => setResults(false)}><ChevronLeft/>Edit imports</button> :
          inputs.length ? <button onClick={() => change(() => [])}><X/>Clear all</button> :
          <button onClick={() => add(exampleFiles())}><FlaskConical/>Try sample files</button>}
      </div>
      {!results && <>
        <input type="file" ref={picker} accept=".csv,.txt" multiple hidden onChange={e => {
          if (e.target.files?.length) add(Array.from(e.target.files))
          e.target.value = ''
        }}/>
        <section className={'drop' + (drag ? ' dragging' : '') + (inputs.length ? ' compact' : '')}
          onDragOver={e => { e.preventDefault(); setDrag(true) }}
          onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDrag(false) }}
          onDrop={e => { e.preventDefault(); setDrag(false); add(Array.from(e.dataTransfer.files)) }}>
          <img src="/import.svg" alt=""/>
          <div><h2>{drag ? 'Release to add files' : inputs.length ? 'Drop more files here' : 'Drag and drop your files here'}</h2>
          <p>CSV or TXT files · Select multiple files at once</p></div>
          <div className="actions">
            <button className="primary" onClick={() => picker.current?.click()}>{inputs.length ? <Plus/> : <ArrowUpFromLine/>}{inputs.length ? 'Add files' : 'Browse files'}</button>
            <button onClick={() => paste.current?.showModal()}><Clipboard/>Paste text</button>
          </div>
        </section>
        {inputs.length > 0 && <section className="panel queue">
          <div className="row panelHead"><h2>Imported files <small>{inputs.length}</small></h2>
            <span role="status">{busy ? <><LoaderCircle className="spin"/>Reading file {progress + 1} of {inputs.length}</> :
              summary ? <><Check/>Complete</> : 'Check your files'}</span></div>
          {inputs.map((s, i) => {
            const c = summary?.counts[i]
            return <div key={s.id} className="inputRow">
              <span className="fileIcon">{s.headers.length ? <FileSpreadsheet/> : <FileText/>}</span>
              <div className="fileInfo"><b>{s.file.name}</b>
                {s.error ? <span className="error" role="alert">{s.error}</span> :
                  c ? <p>{format(c.imported)} imported · {format(c.invalid)} invalid · {format(c.duplicates)} duplicates · {format(c.clean)} clean</p> :
                  <p>{(s.file.size / 1024).toFixed(1)} KB</p>}</div>
              {!!s.headers.length && <label>Email column<select aria-label={'Email column for ' + s.file.name} value={s.column}
                onChange={e => update(s.id, { column: Number(e.target.value) })}>
                <option value={-1}>Select a column</option>
                {s.headers.map((h, j) => <option key={h} value={j}>{h}</option>)}
              </select></label>}
              <button className="remove" aria-label={'Remove ' + s.file.name} onClick={() => change(prev => prev.filter(f => f.id !== s.id))}><X/></button>
            </div>
          })}
          {error && <div className="row error" role="alert">{error}<button onClick={() => change(prev => [...prev])}>Retry</button></div>}
        </section>}
      </>}
      <div className="row summaryTitle"><h2>List summary</h2>
        {!!summary && !results && <button className="primary" onClick={() => { setResults(true); window.scrollTo(0, 0) }}>View results<ArrowRight/></button>}
      </div>
      <SummaryBar counts={summary?.counts ?? []} waiting={!!inputs.length && !summary}/>
      {results && summary ? <Results summary={summary} send={send} page={page} exporting={exporting}/> :
        <p className="note"><ShieldCheck/>Your files stay in this browser. All original columns are included in the export.</p>}
    </main>
    <dialog ref={paste} aria-labelledby="paste-title">
      <form onSubmit={e => {
        e.preventDefault()
        const text = String(new FormData(e.currentTarget).get('text')).trim()
        if (!text) return
        add([new File([text], 'Pasted list ' + (nextId.current + 1) + '.txt')])
        e.currentTarget.reset()
        paste.current?.close()
      }}>
        <h2 id="paste-title">Paste email addresses</h2>
        <p>Separate addresses with spaces, commas or new lines.</p>
        <textarea required autoFocus name="text" aria-label="Email addresses" placeholder="alex@example.com"/>
        <div className="actions"><button type="button" onClick={() => paste.current?.close()}>Cancel</button><button className="primary">Add list</button></div>
      </form>
    </dialog>
    <dialog ref={help} aria-labelledby="help-title">
      <h2 id="help-title">How it works</h2>
      <p>Choose an email column for each CSV. Each data row counts once, including missing emails. Blank lines are skipped. For pasted text and TXT files, we count words containing @.</p>
      <p>We check address format only. We can’t confirm that a mailbox exists. We flag known personal and disposable providers. Other domains can belong to individuals or companies.</p>
      <p>We compare addresses without regard to case or surrounding spaces. Repeats fill empty fields on the first record. If two values conflict, the first wins.</p>
      <p>Export includes every original column, the normalized extractedEmail and five classification fields. Filters apply to all pages of the export.</p>
      <button className="primary" onClick={() => help.current?.close()}>Got it</button>
    </dialog>
  </>
}

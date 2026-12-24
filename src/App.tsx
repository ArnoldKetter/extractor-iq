import { typeIn } from './motion'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { saveAs } from 'file-saver'
import {
  ArrowRight,
  ArrowUpFromLine,
  Check,
  ChevronLeft,
  CircleHelp,
  Clipboard,
  Copy,
  Equal,
  FileSpreadsheet,
  FolderOpen,
  Sheet,
  FileText,
  FlaskConical,
  FolderClock,
  Save,
  Inbox,
  LoaderCircle,
  MailCheck,
  MailX,
  Minus,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react'
import { emptyCounts } from './columns'
import type { Counts } from './batch'
import { Folder, Illustrations } from './Illustrations'
import { History } from './History'
import { Review } from './Review'
import { Job, RulesPanel } from './Job'
import { CsvMapping } from './CsvMapping'
import { useRecovery } from './useRecovery'
import { batchName, cleanUp, storageWarning } from './storage'
import type { Page, Request, Response, Summary, Task } from './protocol'
import { exampleFiles, inspect, type Input } from './import'
import './App.css'

const format = (n: number) => n.toLocaleString('en-US')
function SummaryBar({ counts, waiting }: { counts: Counts[]; waiting: boolean }) {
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
    { icon: MailCheck, label: 'Unique emails', value: total.clean },
  ]
  return (
    <section aria-label="List summary" className="summary" aria-live="polite">
      {metrics.map(({ icon: Icon, label, value }, i) => (
        <div key={label} className={'metric metric' + i}>
          {i > 0 && <span className="operator">{i === 3 ? <Equal /> : <Minus />}</span>}
          <span className="icon">
            <Icon />
          </span>
          <div className={value >= 1000000 ? 'largeCount' : undefined}>
            <span>{label}</span>
            <strong>{waiting ? '—' : format(value)}</strong>
          </div>
        </div>
      ))}
    </section>
  )
}

export default function App() {
  const [inputs, setInputs] = useState<Input[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [page, setPage] = useState<Page | null>(null)
  const [results, setResults] = useState(false)
  const [task, setTask] = useState<Task | null>(null)
  const [pending, setPending] = useState(false)
  const [rules, setRules] = useState('')
  const [notice, setNotice] = useState('')
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')

  const [history, setHistory] = useState<'save' | 'list' | null>(null)
  const [sample, setSample] = useState(false)
  const [opened, setOpened] = useState<{ blob: Blob; backup: boolean; recovered?: boolean } | null>(null)
  const [drag, setDrag] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const help = useRef<HTMLDialogElement>(null)
  const paste = useRef<HTMLDialogElement>(null)
  const worker = useRef<Worker | null>(null)
  const nextId = useRef(0)
  const currentIds = useRef(new Set<string>())
  const demo = sample || !!summary?.demo
  const recovery = useRecovery(worker, page, pending, demo)
  const ready =
    inputs.length > 0 && inputs.every((s) => !s.loading && !s.error && !s.confirmHeader && (!s.headers.length || s.column >= 0))

  function change(update: (prev: Input[]) => Input[]) {
    worker.current?.terminate()
    worker.current = null
    setOpened(null)
    setInputs(update)
    setSummary(null)
    setPage(null)
    setTask(null)
    setNotice('')
    setError('')
    setResults(false)
    setPending(false)
  }
  function reset() {
    currentIds.current.clear()
    recovery.finish()
    setSample(false)
    change(() => [])
    setRules('')
    setRevision((n) => n + 1)
  }
  function imports() {
    if (!opened) setResults(false)
    else if (
      !recovery.dirty || window.confirm(
        'Close this working copy? Unsaved changes will be lost. Saved projects will stay in History.',
      )
    )
      reset()
  }
  function canRebuild() {
    return !page || (!page.removed && !page.checked) || demo ||
      window.confirm('Rebuild this list? Your manual removals and domain checks will be reset.')
  }
  function edit(id: string, patch: Partial<Input>) {
    if (!canRebuild()) return
    recovery.changed()
    update(id, patch)
  }
  function update(id: string, patch: Partial<Input>) {
    change((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)))
  }
  function add(files: File[], examples = false) {
    if (!files.length || !canRebuild()) return false
    setSample(examples)
    if (!examples) recovery.changed()
    const added = files.map((file) => ({
      id: String(++nextId.current),
      file,
      headers: [],
      column: -1,
      loading: true,
    }))
    change((prev) => demo || examples ? added : [...prev, ...added])
    if (demo || examples) currentIds.current.clear()
    for (const { id, file } of added) {
      currentIds.current.add(id)
      inspect(file).then(
        (info) => { if (currentIds.current.has(id)) update(id, { ...info, loading: false }) },
        (e) => { if (currentIds.current.has(id)) update(id, { loading: false, error: e.message || 'Cannot read file.' }) },
      )
    }
    return true
  }
  function send(message: Request) {
    if (message.action === 'change' || message.action === 'dns') recovery.changed()
    if (!['pause', 'resume', 'stop'].includes(message.action)) {
      setPending(true)
      setNotice('')
    }
    worker.current?.postMessage(message)
  }
  const recoveryEnabled = useEffectEvent(() => recovery.enabled)
  const onSaved = useEffectEvent(() => recovery.finish())
  const onRecovery = useEffectEvent((result: 'saved' | 'failed' | 'disabled') => recovery.completed(result))
  const onOpenFailed = useEffectEvent(() => recovery.finish(false))
  useEffect(() => {
    cleanUp().catch(() => {})
  }, [])
  useEffect(() => {
    if (!ready && !opened) return
    const name = batchName()
    const w = new Worker(new URL('./emailWorker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    function dispose() {
      w.terminate()
      indexedDB.deleteDatabase(name)
    }
    function leave(e: PageTransitionEvent) {
      if (!e.persisted) dispose()
    }
    window.addEventListener('pagehide', leave)
    function fail(message: string) {
      if (worker.current !== w) return
      if (opened) {
        onOpenFailed()
        setOpened(null)
      }
      setPage(null)
      setError(message)
      setTask(null)
      setPending(false)
      setResults(false)
      setSummary(null)
      dispose()
    }
    w.onerror = () => fail('Unable to process your list. Check browser storage or use a smaller file.')
    w.onmessageerror = () => fail('Could not read results. Please retry.')
    w.onmessage = ({ data }: MessageEvent<Response>) => {
      if (worker.current !== w) return
      if ('checkpoint' in data) {
        onRecovery(data.checkpoint)
        return
      }
      if ('stage' in data) {
        setTask(data)
        return
      }
      if ('counts' in data) {
        setSummary(data)
        if (opened) {
          setResults(true)
          setNotice(
            opened.recovered
              ? 'Session restored. Save this project to keep a separate copy.'
              : opened.backup
              ? 'Backup restored. Save this project to keep it in this browser.'
              : 'Working copy opened. Save changes as a new project to keep them.',
          )
        }
        return
      }
      setTask(null)
      setPending(false)
      if ('error' in data) {
        if (data.fatal) fail(data.error)
        else setNotice(data.error)
      }
      if ('notice' in data) {
        if (data.saved) onSaved()
        setNotice(data.notice)
      }
      if ('rows' in data) setPage(data)
      if ('csv' in data) {
        if (data.csv) saveAs(data.csv, 'extractor-iq-' + (data.report ? 'report-' : '') + Date.now() + '.csv')
        else setNotice('CSV saved.')
      }
    }
    if (opened) w.postMessage({ action: 'open', blob: opened.blob, name })
    else {
      const bytes = inputs.reduce((sum, input) => sum + input.file.size, 0)
      storageWarning(bytes, recoveryEnabled()).then(warning => {
        if (worker.current !== w) return
        if (warning && !window.confirm(warning)) {
          fail('Import paused before processing. Remove files or free up space and retry.')
          return
        }
        w.postMessage({ action: 'load', sources: inputs, name, rules })
      })
    }
    return () => {
      window.removeEventListener('pagehide', leave)
      dispose()
    }
  }, [inputs, ready, rules, opened])

  const busy = !summary && !error && (ready || inputs.some((s) => s.loading))
  return (
    <>
      <Illustrations workspace />
      <header>
        <div className="bar">
          <div className="brand">
            <img src="/extractor-iq.svg" alt="" />
            Extractor IQ <small>V2.2 Beta</small>
          </div>
          <nav>
            <button aria-current={!results ? 'page' : undefined} disabled={pending} onClick={imports}>
              <ArrowUpFromLine />
              Import
            </button>
            <button
              aria-current={results ? 'page' : undefined}
              disabled={!page || pending}
              onClick={() => setResults(true)}
            >
              <MailCheck />
              Results
            </button>
            <button disabled={busy || pending} onClick={() => setHistory('list')}>
              <FolderClock />
              History
            </button>
          </nav>
          <div className="tools">
            <span className="privacy">
              <ShieldCheck />
              Local analysis
            </span>
            <button className="help" aria-label="How it works" onClick={() => help.current?.showModal()}>
              <CircleHelp />
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className={'row intro' + (!results && !inputs.length ? ' startScreen' : '')}>
          <div key={results ? 'results' : opened ? 'opening' : 'import'}>
            <h1 ref={typeIn}>
              {results ? (
                (summary?.project ?? 'List results')
              ) : opened ? (
                'Opening project'
              ) : (
                <>
                  Import <span>email lists</span>
                </>
              )}
            </h1>
            <p ref={typeIn}>
              {results
                ? 'Review flags before exporting. Scores don’t confirm mailbox availability.'
                : opened
                  ? 'Loading saved results from this device.'
                  : 'Combine lists, score email quality and review flagged addresses.'}
            </p>
          </div>
          {results ? (
            <div className="actions">
              <button disabled={pending} onClick={imports}>
                <ChevronLeft />
                {opened ? 'New import' : 'Edit imports'}
              </button>
              <button disabled={pending || !page} onClick={() => setHistory('save')}>
                <Save />
                Save project
              </button>
            </div>
          ) : inputs.length ? (
            <button onClick={() => {
              if (!recovery.dirty || window.confirm('Clear this batch and its recovery copy? Saved projects will stay in History.')) reset()
            }}>
              <X />
              Clear all
            </button>
          ) : null}
        </div>
        {demo && (
          <div className="alert caution row">
            <strong>DEMO MODE</strong>
            <span>Your own files or pasted contacts will replace these examples.</span>
            <button onClick={reset}>Exit demo</button>
          </div>
        )}
        {!inputs.length && !opened && recovery.sessions.map(session => (
          <div className="alert row session" key={session.id}>
            <div><strong>Unfinished session</strong><p>{new Date(session.saved).toLocaleString()}</p></div>
            <div className="actions">
              <button className="primary" onClick={() => recovery.access(session.id, blob => {
                setPending(true)
                setOpened({ blob, backup: false, recovered: true })
              })}>Restore session</button>
              <button onClick={() => {
                if (window.confirm('Permanently delete this recovery copy?')) recovery.access(session.id)
              }}>Discard session</button>
            </div>
          </div>
        ))}
        {task && (
          <Job
            task={task}
            send={send}
            cancel={() => {
              if (summary) send({ action: 'stop' })
              else {
                reset()
                setNotice('Import cancelled. Add files to start again.')
              }
            }}
          />
        )}
        {!demo && recovery.status && <div className="recoveryStatus" role="status">{recovery.status}</div>}
        {notice && (
          <div className="alert" role="status">
            <span key={notice} ref={typeIn}>{notice}</span>
          </div>
        )}
        {!results && !!page && (page.removed > 0 || page.checked > 0) && (
          <p className="alert">
            Changing files, rules or column mappings will reset manual removals and domain checks.
          </p>
        )}
        {error && !inputs.length && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {!results && !opened && (
          <>
            <input
              type="file"
              ref={picker}
              accept=".csv,.txt"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) add(Array.from(e.target.files))
                e.target.value = ''
              }}
            />
            <section className="panel importer">
              <div className="titleBar">
                <h2>
                  <FolderOpen />
                  File import
                </h2>
                {!inputs.length && (
                  <button onClick={() => add(exampleFiles(), true)}>
                    <FlaskConical />
                    Try sample files
                  </button>
                )}
              </div>
              <div
                className={'drop' + (drag ? ' dragging' : '') + (inputs.length ? ' compact' : '')}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDrag(true)
                }}
                onDragLeave={(e) => {
                  if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
                    setDrag(false)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  setDrag(false)
                  add(Array.from(e.dataTransfer.files))
                }}
              >
                <Folder />
                <div>
                  <h2>
                    {drag
                      ? 'Release to add files'
                      : inputs.length
                        ? 'Drop more files here'
                        : 'Drag and drop your files here'}
                  </h2>
                  <p>CSV or TXT files · Select multiple files at once</p>
                </div>
                <div className="actions">
                  <button className="primary" onClick={() => picker.current?.click()}>
                    {inputs.length ? <Plus /> : <ArrowUpFromLine />}
                    {inputs.length ? 'Add files' : 'Browse files'}
                  </button>
                  <button onClick={() => paste.current?.showModal()}>
                    <Clipboard />
                    Paste text
                  </button>
                </div>
              </div>
              <RulesPanel
                key={revision}
                rules={rules}
                save={(text) => {
                  if (!canRebuild()) return
                  if (inputs.length) recovery.changed()
                  change((prev) => [...prev])
                  setRules(text)
                }}
              />
              {!demo && (
                <div className="recoveryOption">
                  <label>
                    <input type="checkbox" disabled={recovery.updating} checked={recovery.enabled} onChange={recovery.toggle} />
                    Recover unfinished work
                  </label>
                  <p>Keep an unencrypted copy of completed results and edits in this browser. Use a trusted device.</p>
                </div>
              )}
            </section>
            {inputs.length > 0 && (
              <section className="panel queue">
                <div className="titleBar">
                  <h2>
                    <FileSpreadsheet /> <span ref={typeIn}>Imported files</span> <small>{inputs.length}</small>
                  </h2>
                  <span role="status">
                    {busy ? (
                      <>
                        <LoaderCircle className="spin" />
                        Processing…
                      </>
                    ) : summary ? (
                      <>
                        <Check />
                        <span ref={typeIn}>Complete</span>
                      </>
                    ) : (
                      'Check your files'
                    )}
                  </span>
                </div>
                {inputs.map((s, i) => {
                  const c = summary?.counts[i]
                  return (
                    <div key={s.id} className="inputRow">
                      <span className="fileIcon">
                        {s.headers.length ? <FileSpreadsheet /> : <FileText />}
                      </span>
                      <div className="fileInfo">
                        <b>{s.file.name}</b>
                        {s.error ? (
                          <span className="error" role="alert">
                            {s.error}
                          </span>
                        ) : c ? (
                          <p>
                            {format(c.imported)} imported · {format(c.invalid)} invalid ·{' '}
                            {format(c.duplicates)} duplicates · {format(c.clean)} unique
                          </p>
                        ) : (
                          <p>{(s.file.size / 1024).toFixed(1)} KB</p>
                        )}
                      </div>
                      <CsvMapping input={s} update={patch => edit(s.id, patch)} />
                      <button
                        className="remove"
                        aria-label={'Remove ' + s.file.name}
                        onClick={() => {
                          if (inputs.length === 1) {
                            if (recovery.dirty && !window.confirm('Remove the last file and discard this working session?')) return
                            recovery.finish()
                            setSample(false)
                          } else {
                            if (!canRebuild()) return
                            recovery.changed()
                          }
                          currentIds.current.delete(s.id)
                          change((prev) => prev.filter((f) => f.id !== s.id))
                        }}
                      >
                        <X />
                      </button>
                    </div>
                  )
                })}
                {error && (
                  <div className="row error" role="alert">
                    {error}
                    <button onClick={() => change((prev) => [...prev])}>Retry</button>
                  </div>
                )}
              </section>
            )}
          </>
        )}
        {(!opened || results) && (
          <>
            <div className="panel summaryPanel">
              <div className="titleBar">
                <h2>
                  <Sheet /> List summary
                </h2>
                {!!page && !results && (
                  <button
                    onClick={() => {
                      setResults(true)
                      window.scrollTo(0, 0)
                    }}
                  >
                    View results
                    <ArrowRight />
                  </button>
                )}
              </div>
              <SummaryBar counts={summary?.counts ?? []} waiting={!!inputs.length && !summary} />
            </div>
            {results && summary && page ? (
              <Review summary={summary} send={send} page={page} disabled={pending} />
            ) : (
              <p className="note">
                <ShieldCheck />
                Your lists stay in this browser. Optional DNS checks share domain names with Google Public
                DNS.
              </p>
            )}
          </>
        )}
      </main>
      {history && (
        <History
          mode={history}
          current={summary?.project}
          occupied={!!(inputs.length || opened || rules)}
          close={() => setHistory(null)}
          open={(blob, backup) => {
            reset()
            if (backup) recovery.changed()
            setPending(true)
            setOpened({ blob, backup })
            window.scrollTo(0, 0)
          }}
          save={(title) => {
            if (page) send({ action: 'save', demo, title, filter: page.filter, page: page.page })
          }}
        />
      )}
      <dialog ref={paste} aria-labelledby="paste-title">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const text = String(new FormData(e.currentTarget).get('text')).trim()
            if (!text) return
            if (!add([new File([text], 'Pasted list ' + (nextId.current + 1) + '.txt')])) return
            e.currentTarget.reset()
            paste.current?.close()
          }}
        >
          <h2 ref={typeIn} id="paste-title">Paste email addresses</h2>
          <p ref={typeIn}>Separate addresses with spaces, commas or new lines.</p>
          <textarea
            required
            autoFocus
            name="text"
            aria-label="Email addresses"
            placeholder="alex@example.com"
          />
          <div className="actions">
            <button type="button" onClick={() => paste.current?.close()}>
              Cancel
            </button>
            <button className="primary">Add list</button>
          </div>
        </form>
      </dialog>
      <dialog ref={help} aria-labelledby="help-title">
        <h2 ref={typeIn} id="help-title">How it works</h2>
        <p>
          For each CSV, confirm the first row and email column. Choose Contact data to keep the first row. Each data row counts once, including missing emails. Blank
          lines are skipped. For pasted text and TXT files, we count words containing @.
        </p>
        <p>
          Invalid formats and repeated rows have separate export views. All other flags stay in Kept until you
          remove them. You can exclude suppression and blocked-domain matches at export. We flag known personal and disposable providers. Other domains can belong to
          individuals or companies.
        </p>
        <p>
          We compare addresses without regard to case or surrounding spaces. Repeats fill empty fields on the
          first record. If two values conflict, the first wins.
        </p>
        <p>
          Scores start at 100. We subtract 65 for disposable mail, 50 for likely typos, 25 for unusual
          patterns, 10 for role accounts and 80 for a missing mail route or domain. The minimum is zero. Your
          rules flag matches without changing scores.
        </p>
        <p>
          Domain checks report DNS records observed at the time shown. SPF and DMARC describe sending
          policies. No check confirms a mailbox exists.
        </p>
        <p>
          Export includes every source column across all pages in the active view. Changing files or mappings
          resets removals and DNS results. Keep this tab open. Clear all deletes the temporary batch. It
          leaves saved projects in History. Optional recovery keeps completed results on this device, including removed rows. It cannot resume an incomplete import.
        </p>
        <p>
          Save project keeps a local copy of all results until deleted or browser storage is cleared. History
          lets you reopen, back up or delete saved projects. Reopened copies preserve flags and columns. To
          change the mapping or rules, start a new import with your original files.
        </p>
        <button className="primary" onClick={() => help.current?.close()}>
          Got it
        </button>
      </dialog>
    </>
  )
}

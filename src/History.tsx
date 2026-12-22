import { typeIn } from './motion'
import { useEffect, useRef, useState } from 'react'
import {
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  Download,
  FolderClock,
  FolderOpen,
  LockKeyhole,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { saveAs } from 'file-saver'
import { deleteProject, listProjects, readProject, type Project } from './projects'
import { decryptBackup, encryptBackup } from './backup'

type Screen = { kind: 'list' | 'save' | 'restore' } | { kind: 'backup' | 'delete'; project: Project }
const titles = {
  list: 'Project history',
  save: 'Save project',
  restore: 'Restore backup',
  backup: 'Encrypted backup',
  delete: 'Delete project?',
}

export function History({
  mode,
  close,
  save,
  open,
  current,
  occupied,
}: {
  mode: 'save' | 'list'
  close: () => void
  save: (name: string) => void
  open: (blob: Blob, backup: boolean) => void
  current?: string
  occupied: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [screen, setScreen] = useState<Screen>({ kind: mode })
  const [projects, setProjects] = useState<Project[]>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState('')
  const { kind } = screen

  useEffect(() => {
    dialog.current?.showModal()
    if (mode === 'list')
      listProjects().then(setProjects, () =>
        setError('History is unavailable. Check browser storage permissions.'),
      )
  }, [mode])

  function show(next: Screen) {
    setScreen(next)
    setError('')
    setMessage('')
  }
  async function run(label: string, action: () => Promise<void>) {
    setBusy(label)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Browser storage unavailable.')
    } finally {
      setBusy('')
    }
  }
  function replace(blob: Blob, backup: boolean) {
    if (
      occupied &&
      !window.confirm(
        'Replace the current batch? Unsaved changes will be lost. Saved projects will stay in History.',
      )
    )
      return
    open(blob, backup)
    close()
  }

  async function submit(data: FormData) {
    if (screen.kind === 'save') {
      const name = String(data.get('name')).trim()
      if (!name) return setError('Enter a project name.')
      save(name)
      close()
      return
    }
    if (screen.kind === 'delete') {
      await run('Deleting…', async () => {
        await deleteProject(screen.project.id)
        setProjects((prev) => prev?.filter((p) => p.id !== screen.project.id))
        show({ kind: 'list' })
        setMessage('Project deleted from this browser.')
      })
      return
    }
    const password = String(data.get('password'))
    if (screen.kind === 'backup') {
      if (password !== data.get('repeat')) return setError('The passphrases do not match.')
      await run('Encrypting…', async () => {
        const blob = await readProject(screen.project.id)
        const backup = await encryptBackup(blob, password, (f) =>
          setBusy('Encrypting · ' + Math.round(f * 100) + '%'),
        )
        saveAs(backup, 'extractor-iq-' + screen.project.saved + '.extractoriq')
        show({ kind: 'list' })
        setMessage('Encrypted backup download requested.')
      })
    }
    if (screen.kind === 'restore') {
      await run('Decrypting…', async () => {
        const blob = await decryptBackup(data.get('backup') as File, password, (f) =>
          setBusy('Decrypting · ' + Math.round(f * 100) + '%'),
        )
        replace(blob, true)
      })
    }
  }

  return (
    <dialog
      className={'history ' + (kind === 'list' ? 'wide' : '')}
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      aria-labelledby="history-title"
    >
      <div className="row">
        <h2 key={kind} ref={typeIn} id="history-title">{titles[kind]}</h2>
        <button className="help" disabled={!!busy} aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {kind === 'list' ? (
        <>
          <p>
            Projects stay in this browser on this site. Download an encrypted backup before clearing site data
            or switching devices.
          </p>
          <div className="row historyTools">
            <b>
              {projects
                ? projects.length + (projects.length === 1 ? ' project' : ' projects')
                : 'Local storage'}
            </b>
            <button disabled={!!busy} onClick={() => show({ kind: 'restore' })}>
              <ArchiveRestore />
              Restore backup
            </button>
          </div>
          {projects?.length === 0 && (
            <div className="historyEmpty">
              <FolderClock />
              <h2 ref={typeIn}>No saved projects yet</h2>
              <p>Choose Save project in Results to come back to a list later.</p>
            </div>
          )}
          {projects?.map((p) => (
            <div key={p.id} className="projectItem">
              <div className="fileInfo">
                <b>{p.name}</b>
                <span>
                  {new Date(p.saved).toLocaleString()} ·{' '}
                  {Math.max(1, Math.ceil(p.bytes / 1024)).toLocaleString()} KB
                </span>
                <span>
                  {p.imported.toLocaleString()} imported · {p.invalid.toLocaleString()} invalid ·{' '}
                  {p.duplicates.toLocaleString()} duplicates
                </span>
                <span>
                  {p.kept.toLocaleString()} kept · {p.removed.toLocaleString()} manually removed
                </span>
              </div>
              <div className="actions">
                <button
                  disabled={!!busy}
                  onClick={() => run('Opening…', async () => replace(await readProject(p.id), false))}
                >
                  <FolderOpen />
                  Open
                </button>
                <button disabled={!!busy} onClick={() => show({ kind: 'backup', project: p })}>
                  <Download />
                  Backup
                </button>
                <button
                  disabled={!!busy}
                  aria-label={'Delete ' + p.name}
                  className="danger"
                  onClick={() => show({ kind: 'delete', project: p })}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
          ))}
        </>
      ) : (
        <form
          key={kind}
          onSubmit={(e) => {
            e.preventDefault()
            void submit(new FormData(e.currentTarget))
          }}
        >
          {kind === 'save' && (
            <>
              <p>
                Save all results, including invalid, duplicate and removed rows, review flags and DNS checks.
                Each save creates a new copy.
              </p>
              <label>
                Project name
                <input
                  required
                  autoFocus
                  name="name"
                  maxLength={80}
                  placeholder="e.g. April outreach"
                  defaultValue={current}
                />
              </label>
              <p>Local copies are unencrypted. Anyone with access to this browser profile can open them.</p>
            </>
          )}
          {screen.kind === 'delete' && (
            <p>
              Permanently delete “{screen.project.name}” from this browser? Open working copies and downloaded
              backups will remain.
            </p>
          )}
          {screen.kind === 'backup' && (
            <p>
              Protect “{screen.project.name}” with a passphrase of at least 12 characters. Store it
              separately. Lost passphrases cannot be recovered.
            </p>
          )}
          {kind === 'restore' && (
            <>
              <p>
                Open a trusted .extractoriq file in Results. Save the restored project if you want it in
                History on this browser.
              </p>
              <label>
                Backup file
                <input type="file" name="backup" accept=".extractoriq" required />
              </label>
            </>
          )}
          {(kind === 'backup' || kind === 'restore') && (
            <>
              <label>
                Passphrase
                <input
                  type="password"
                  name="password"
                  required
                  minLength={kind === 'backup' ? 12 : 1}
                  autoComplete="off"
                />
              </label>
              {kind === 'backup' && (
                <label>
                  Confirm passphrase
                  <input type="password" name="repeat" required autoComplete="off" />
                </label>
              )}
            </>
          )}
          <div className="actions">
            {kind === 'save' ? (
              <button disabled={!!busy} type="button" onClick={close}>
                Cancel
              </button>
            ) : (
              <button disabled={!!busy} type="button" onClick={() => show({ kind: 'list' })}>
                <ArrowLeft />
                Back
              </button>
            )}
            <button disabled={!!busy} className={kind === 'delete' ? 'danger' : 'primary'}>
              {kind === 'save' ? (
                <>
                  <Save />
                  Save locally
                </>
              ) : kind === 'delete' ? (
                <>
                  <Trash2 />
                  Delete project
                </>
              ) : kind === 'backup' ? (
                <>
                  <LockKeyhole />
                  Download backup
                </>
              ) : (
                <>
                  Restore
                  <ArrowRight />
                </>
              )}
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {(message || busy) && <p role="status">{busy || message}</p>}
    </dialog>
  )
}

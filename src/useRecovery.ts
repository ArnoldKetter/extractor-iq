import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { discardSession, readRecovery, readSession, reserve, setRecovery, type Session } from './recovery'
import type { Page, Request } from './protocol'

export function useRecovery(worker: RefObject<Worker | null>, page: Page | null, pending: boolean, demo: boolean) {
  const [updating, setUpdating] = useState(true)
  const [enabled, setEnabled] = useState(false)
  const [sessions, setSessions] = useState<Session[]>([])
  const [status, setStatus] = useState('')
  const [revision, setRevision] = useState(0)
  const active = useRef<string | null>(null)
  const release = useRef<(() => void) | null>(null)
  const queued = useRef(0)
  const dirty = revision > 0 && !demo

  const refresh = useCallback(() => {
    readRecovery().then(state => {
      setEnabled(state.enabled)
      setSessions(state.sessions.filter(item => item.id !== active.current))
    }).catch(() => setStatus('Local recovery is unavailable. Check browser storage permissions.'))
      .finally(() => setUpdating(false))
  }, [])

  useEffect(() => {
    refresh()
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [refresh])

  useEffect(() => {
    if (!dirty) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Debounce edits. Changing pages or exporting does not rewrite the snapshot.
  useEffect(() => {
    if (!enabled || !dirty || !page || pending || queued.current === revision) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      if (!worker.current) return
      if (!active.current) {
        const id = crypto.randomUUID()
        const unlock = await reserve(id).catch(() => null)
        if (cancelled) return unlock?.()
        if (!unlock) return setStatus('Recovery storage is unavailable. Save your project manually.')
        active.current = id
        release.current = unlock
      }
      queued.current = revision
      setStatus('Saving recovery copy…')
      worker.current.postMessage({
        action: 'checkpoint', id: active.current, filter: page.filter, page: page.page,
      } satisfies Request)
    }, 700)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [dirty, enabled, revision, page, pending, worker])

  function changed() {
    setRevision(value => value + 1)
    setStatus('')
  }

  async function access(id: string, open?: (blob: Blob) => void) {
    const unlock = await reserve(id).catch(() => null)
    if (!unlock) {
      setStatus('This session is open in another tab.')
      refresh()
      return
    }
    try {
      if (open) {
        const session = await readSession(id)
        if (!session) throw new Error()
        release.current = unlock
        active.current = id
        queued.current = 1
        setRevision(1)
        setSessions(items => items.filter(item => item.id !== id))
        open(session.blob)
      } else {
        await discardSession(id)
        unlock()
        refresh()
      }
    } catch {
      unlock()
      setStatus('Session unavailable. Check browser storage and try again.')
      refresh()
    }
  }

  function finish(discard = true) {
    const unlock = release.current
    const id = active.current
    release.current = null
    active.current = null
    queued.current = 0
    setRevision(0)
    setStatus('')
    if (id && discard) {
      discardSession(id).catch(() => setStatus('Could not delete recovery copy. Try again.'))
        .finally(() => { unlock?.(); refresh() })
    } else {
      unlock?.()
      if (id) refresh()
    }
  }

  async function toggle() {
    if (enabled && !window.confirm('Turn off recovery and delete all recovery copies on this site? Saved projects are unaffected.')) return
    setUpdating(true)
    setEnabled(!enabled)
    try {
      await setRecovery(!enabled)
      queued.current = 0
      setStatus('')
      refresh()
    } catch {
      setEnabled(enabled)
      setUpdating(false)
      setStatus('Could not update recovery. Check available browser storage.')
    }
  }

  function completed(result: 'saved' | 'failed' | 'disabled') {
    if (result === 'disabled') refresh()
    setStatus(result === 'saved' ? 'Recovery copy saved.' : result === 'failed'
      ? 'Recovery update failed. Any previous copy is intact. Check free space and save your project.' : '')
  }

  return { enabled, updating, sessions, dirty, status, changed, finish, access, toggle, completed }
}

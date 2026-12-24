// Separate from manually saved projects. Replacing a session and checking the
// opt-in happen in one transaction, including when another tab turns it off.
export type Session = { id: string; saved: number; blob: Blob }
type Preference = { id: 'enabled'; enabled: true }

async function transact<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore, finish: (result: T) => void) => void,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open('extractor-iq-recovery', 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore('sessions', { keyPath: 'id' })
    opening.onsuccess = () => resolve(opening.result)
    opening.onerror = () => reject(opening.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      let value: T
      const tx = db.transaction('sessions', mode)
      tx.oncomplete = () => resolve(value)
      tx.onabort = () => reject(tx.error)
      run(tx.objectStore('sessions'), result => { value = result })
    })
  } finally {
    db.close()
  }
}

// A tab holds its session lock until it saves, discards, or closes. Lock names
// contain only random IDs. Recheck on restore in case a second tab got there first.
const lockName = (id: string) => 'extractor-iq-recovery-' + id
export async function reserve(id: string) {
  if (!navigator.locks) return () => {}
  return new Promise<(() => void) | null>((resolve, reject) => {
    navigator.locks.request(lockName(id), { ifAvailable: true }, lock => {
      if (!lock) return resolve(null)
      return new Promise<void>(release => resolve(release))
    }).catch(reject)
  })
}

export async function readRecovery() {
  const entries = await transact<(Preference | Session)[]>('readonly', (store, done) => {
    const request = store.getAll()
    request.onsuccess = () => done(request.result)
  })
  const held = new Set((await navigator.locks?.query())?.held?.map(lock => lock.name))
  return {
    enabled: entries.some(item => item.id === 'enabled'),
    sessions: entries.filter((item): item is Session => 'blob' in item && !held.has(lockName(item.id))).sort((a, b) => b.saved - a.saved),
  }
}

export function setRecovery(enabled: boolean) {
  return transact<void>('readwrite', store => {
    if (enabled) store.put({ id: 'enabled', enabled: true })
    else store.clear()
  })
}

export function readSession(id: string) {
  return transact<Session | undefined>('readonly', (store, done) => {
    const request = store.get(id)
    request.onsuccess = () => done(request.result)
  })
}

export function discardSession(id: string) {
  return transact<void>('readwrite', store => { store.delete(id) })
}

export function checkpoint(session: Session) {
  return transact<boolean>('readwrite', (store, done) => {
    const request = store.get('enabled')
    request.onsuccess = () => {
      if (request.result) store.put(session)
      done(Boolean(request.result))
    }
  })
}

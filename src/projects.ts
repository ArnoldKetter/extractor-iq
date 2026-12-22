// Keep the history index separate from the large result blobs. Both stores
// change in one transaction, so a failed save never publishes a partial entry.
export type Project = {
  id: string
  name: string
  saved: number
  imported: number
  invalid: number
  duplicates: number
  kept: number
  removed: number
  bytes: number
}

async function transaction<T>(
  mode: IDBTransactionMode,
  run: (index: IDBObjectStore, data: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('extractor-iq-projects', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('projects', { keyPath: 'id' })
      req.result.createObjectStore('data')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(['projects', 'data'], mode)
      tx.onabort = () => reject(tx.error)
      try {
        const request = run(tx.objectStore('projects'), tx.objectStore('data'))
        tx.oncomplete = () => resolve(request.result)
      } catch (error) {
        tx.abort()
        reject(error)
      }
    })
  } finally {
    db.close()
  }
}

export async function listProjects() {
  const all = await transaction<Project[]>('readonly', (index) => index.getAll())
  return all.sort((a, b) => b.saved - a.saved)
}

export async function readProject(id: string) {
  const blob = await transaction<Blob | undefined>('readonly', (_, data) => data.get(id))
  if (!blob) throw new Error('Project unavailable. Refresh your history or restore a backup.')
  return blob
}

export function saveProject(project: Project, blob: Blob) {
  return transaction('readwrite', (index, data) => {
    data.add(blob, project.id)
    return index.add(project)
  })
}

export function deleteProject(id: string) {
  return transaction('readwrite', (index, data) => {
    data.delete(id)
    return index.delete(id)
  })
}

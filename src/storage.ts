// One short-lived database per batch. A Web Lock protects other active tabs
// when cleaning up after a crash or a forced reload.
const prefix = 'extractor-iq-batch-'
export const batchName = () => prefix + crypto.randomUUID()
export async function cleanUp() {
  if (!indexedDB.databases || !navigator.locks) return
  for (const { name } of await indexedDB.databases()) {
    if (!name?.startsWith(prefix)) continue
    await navigator.locks.request(name, { ifAvailable: true }, (lock) => {
      if (lock) indexedDB.deleteDatabase(name)
    })
  }
}

export async function openBatch(name: string) {
  let release: () => void = () => {}
  if (navigator.locks) {
    await new Promise<void>((resolve, reject) => {
      navigator.locks
        .request(
          name,
          () =>
            new Promise<void>((done) => {
              release = done
              resolve()
            }),
        )
        .catch(reject)
    })
  }
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('blocks')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  db.onversionchange = () => {
    db.close()
    release()
  }
  function write(entries: [string, string][], remove?: IDBKeyRange) {
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('blocks', 'readwrite', { durability: 'relaxed' })
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      const store = tx.objectStore('blocks')
      if (remove) store.delete(remove)
      for (const [key, value] of entries) store.put(value, key)
    })
  }
  function read<T>(key: string) {
    return new Promise<T>((resolve, reject) => {
      const req = db.transaction('blocks').objectStore('blocks').get(key)
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        if (req.result === undefined) reject(new Error('Temporary storage lost. Reimport the files.'))
        else resolve(JSON.parse(req.result))
      }
    })
  }
  return { read, write }
}
export type Storage = Awaited<ReturnType<typeof openBatch>>

// v1: magic + random salt + authenticated, fixed-size AES-GCM records.
// Every file gets a distinct key. The record index is the nonce and the
// full cleartext length is authenticated to detect truncation or extension.
const magic = new TextEncoder().encode('EIQB0001')
const saltLength = 32
const headerSize = magic.length + saltLength
const chunkSize = 4 * 1024 * 1024
const tagSize = 16
type Progress = (fraction: number) => void

async function derive(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  )
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600_000 },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

function algorithm(index: number, size: number) {
  const iv = new DataView(new ArrayBuffer(12))
  iv.setBigUint64(4, BigInt(index))
  const additionalData = new Uint8Array(magic.length + 8)
  additionalData.set(magic)
  new DataView(additionalData.buffer).setBigUint64(magic.length, BigInt(size))
  return { name: 'AES-GCM', iv, additionalData }
}

export async function encryptBackup(data: Blob, password: string, progress: Progress = () => {}) {
  if (!data.size || password.trim().length < 12)
    throw new Error('Use a passphrase of at least 12 characters.')
  const salt = crypto.getRandomValues(new Uint8Array(saltLength))
  const key = await derive(password, salt)
  const parts: Blob[] = [new Blob([magic, salt])]
  for (let i = 0; i * chunkSize < data.size; i++) {
    const bytes = await data.slice(i * chunkSize, (i + 1) * chunkSize).arrayBuffer()
    parts.push(new Blob([await crypto.subtle.encrypt(algorithm(i, data.size), key, bytes)]))
    progress(Math.min(1, ((i + 1) * chunkSize) / data.size))
  }
  return new Blob(parts, { type: 'application/octet-stream' })
}

export async function decryptBackup(file: Blob, password: string, progress: Progress = () => {}) {
  const header = new Uint8Array(await file.slice(0, headerSize).arrayBuffer())
  const stride = chunkSize + tagSize
  const records = Math.ceil((file.size - headerSize) / stride)
  const size = file.size - headerSize - records * tagSize
  if (size <= 0 || !magic.every((b, i) => header[i] === b))
    throw new Error('Choose an Extractor IQ backup (.extractoriq).')
  const key = await derive(password, header.slice(magic.length))
  const parts: Blob[] = []
  for (let i = 0; i < records; i++) {
    const start = headerSize + i * stride
    const bytes = await file.slice(start, start + stride).arrayBuffer()
    try {
      parts.push(new Blob([await crypto.subtle.decrypt(algorithm(i, size), key, bytes)]))
    } catch {
      throw new Error('Incorrect passphrase or damaged backup. Check the file and try again.')
    }
    progress((i + 1) / records)
  }
  return new Blob(parts)
}

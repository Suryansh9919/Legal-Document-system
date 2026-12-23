import type { AppSettings, SessionRecord } from './types'

const DB_NAME = 'purti_local_db'
const DB_VERSION = 1
const STORE_SESSIONS = 'sessions'
const STORE_FILES = 'file_bytes'
const STORE_SETTINGS = 'settings'

const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  retentionDays: 30,
  autoSave: true,
  preferOcrHindiEnglish: true,
}

let dbPromise: Promise<IDBDatabase> | null = null

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is unavailable in this environment.'))
  }

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        const sessionStore = db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' })
        sessionStore.createIndex('updatedAt', 'updatedAt', { unique: false })
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'sessionId' })
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => {
      dbPromise = null
      reject(request.error ?? new Error('Failed to open local document database.'))
    }
  })

  return dbPromise
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed.'))
  })
}

export async function saveSessionRecord(session: SessionRecord): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction(STORE_SESSIONS, 'readwrite')
  tx.objectStore(STORE_SESSIONS).put(session)
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save session.'))
  })
}

export async function getSessionRecord(sessionId: string): Promise<SessionRecord | undefined> {
  const db = await openDatabase()
  const tx = db.transaction(STORE_SESSIONS, 'readonly')
  return requestToPromise<SessionRecord | undefined>(tx.objectStore(STORE_SESSIONS).get(sessionId))
}

export async function listSessionRecords(): Promise<SessionRecord[]> {
  const db = await openDatabase()
  const tx = db.transaction(STORE_SESSIONS, 'readonly')
  const all = await requestToPromise<SessionRecord[]>(tx.objectStore(STORE_SESSIONS).getAll())
  return (all ?? []).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function saveSessionFileBytes(sessionId: string, bytes: Uint8Array): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction(STORE_FILES, 'readwrite')
  // Store ArrayBuffer slice cleanly across browsers
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  tx.objectStore(STORE_FILES).put({
    sessionId,
    buffer,
    sizeBytes: bytes.byteLength,
    savedAt: Date.now(),
  })
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Failed to store document bytes locally.'))
  })
}

export async function getSessionFileBytes(sessionId: string): Promise<Uint8Array | undefined> {
  const db = await openDatabase()
  const tx = db.transaction(STORE_FILES, 'readonly')
  const row = await requestToPromise<{ sessionId: string; buffer: ArrayBuffer } | undefined>(
    tx.objectStore(STORE_FILES).get(sessionId)
  )
  return row ? new Uint8Array(row.buffer) : undefined
}

export async function deleteSessionRecord(sessionId: string): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction([STORE_SESSIONS, STORE_FILES], 'readwrite')
  tx.objectStore(STORE_SESSIONS).delete(sessionId)
  tx.objectStore(STORE_FILES).delete(sessionId)
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete session.'))
  })
}

export async function clearAllLocalData(): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction([STORE_SESSIONS, STORE_FILES, STORE_SETTINGS], 'readwrite')
  tx.objectStore(STORE_SESSIONS).clear()
  tx.objectStore(STORE_FILES).clear()
  tx.objectStore(STORE_SETTINGS).clear()
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear local data.'))
  })
}

export async function loadAppSettings(): Promise<AppSettings> {
  try {
    const db = await openDatabase()
    const tx = db.transaction(STORE_SETTINGS, 'readonly')
    const row = await requestToPromise<{ key: string; value: AppSettings } | undefined>(
      tx.objectStore(STORE_SETTINGS).get('app_settings')
    )
    return row ? { ...DEFAULT_SETTINGS, ...row.value } : DEFAULT_SETTINGS
  } catch {
    return DEFAULT_SETTINGS
  }
}

export async function saveAppSettings(settings: AppSettings): Promise<void> {
  const db = await openDatabase()
  const tx = db.transaction(STORE_SETTINGS, 'readwrite')
  tx.objectStore(STORE_SETTINGS).put({ key: 'app_settings', value: settings })
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save settings.'))
  })
}

/** Delete sessions older than the configured retention period */
export async function enforceRetentionPolicy(retentionDays: AppSettings['retentionDays']): Promise<number> {
  if (!retentionDays || retentionDays <= 0) return 0
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000
  const sessions = await listSessionRecords()
  let removed = 0
  for (const s of sessions) {
    if (s.updatedAt < cutoff) {
      await deleteSessionRecord(s.id)
      removed++
    }
  }
  return removed
}

export interface StorageUsageInfo {
  supported: boolean
  usageBytes: number
  quotaBytes: number
  sessionCount: number
}

export async function getStorageUsageInfo(): Promise<StorageUsageInfo> {
  let sessionCount = 0
  try {
    const sessions = await listSessionRecords()
    sessionCount = sessions.length
  } catch {
    sessionCount = 0
  }

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate()
      return {
        supported: true,
        usageBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
        sessionCount,
      }
    } catch {
      // fall through
    }
  }

  return {
    supported: false,
    usageBytes: 0,
    quotaBytes: 0,
    sessionCount,
  }
}

export { DEFAULT_SETTINGS }

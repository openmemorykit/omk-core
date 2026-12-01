export const KVP_KEYS_MAX = 10_000
const FAILED_SEARCH_HANDLE = -1

export interface KvpNatives {
  set(key: string, value: string): void
  get(key: string): unknown
  remove(key: string): void
  startFind(prefix: string): number
  find(handle: number): unknown
  endFind(handle: number): void
}

export interface KvpStore {
  getString(key: string): string | null
  setString(key: string, value: string): void
  delete(key: string): void
  keysWithPrefix(prefix: string): readonly string[]
}

function isKey(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function collectKeys(natives: KvpNatives, handle: number): readonly string[] {
  const keys: string[] = []
  while (keys.length < KVP_KEYS_MAX) {
    const key = natives.find(handle)
    if (!isKey(key)) break
    keys.push(key)
  }
  return keys
}

export function createKvpStore(natives: KvpNatives): KvpStore {
  return {
    getString(key) {
      const value = natives.get(key)
      return typeof value === 'string' ? value : null
    },
    setString: (key, value) => natives.set(key, value),
    delete: (key) => natives.remove(key),
    keysWithPrefix(prefix) {
      if (prefix.length === 0) throw new RangeError('A KVP search needs a non empty prefix')
      const handle = natives.startFind(prefix)
      if (handle === FAILED_SEARCH_HANDLE) return []
      try {
        return collectKeys(natives, handle)
      } finally {
        natives.endFind(handle)
      }
    },
  }
}

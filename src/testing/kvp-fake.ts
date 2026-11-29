export interface KvpFake {
  setString(key: string, value: string): void
  getString(key: string): string | null
  erase(key: string): void
  failFind(enabled: boolean): void
  openSearches(): number
  readonly natives: {
    readonly SetResourceKvp: (key: string, value: string) => void
    readonly GetResourceKvpString: (key: string) => string | null
    readonly DeleteResourceKvp: (key: string) => void
    readonly StartFindKvp: (prefix: string) => number
    readonly FindKvp: (handle: number) => string | null
    readonly EndFindKvp: (handle: number) => void
  }
}

interface Search {
  readonly keys: readonly string[]
  position: number
}

interface Searches {
  readonly start: (prefix: string) => number
  readonly next: (handle: number) => string | null
  readonly end: (handle: number) => void
  readonly openCount: () => number
  readonly failNext: (enabled: boolean) => void
}

const FIRST_HANDLE = 1

function createSearches(stored: ReadonlyMap<string, string>): Searches {
  const searches = new Map<number, Search>()
  let nextHandle = FIRST_HANDLE
  let nextFails = false
  return {
    start(prefix) {
      const handle = nextHandle
      nextHandle += 1
      searches.set(handle, { keys: [...stored.keys()].filter((key) => key.startsWith(prefix)), position: 0 })
      return handle
    },
    next(handle) {
      if (nextFails) throw new Error('FindKvp failed')
      const search = searches.get(handle)
      if (search === undefined) return null
      const key = search.keys[search.position] ?? null
      search.position += 1
      return key
    },
    end: (handle) => {
      searches.delete(handle)
    },
    openCount: () => searches.size,
    failNext: (enabled) => {
      nextFails = enabled
    },
  }
}

export function createKvpFake(): KvpFake {
  const stored = new Map<string, string>()
  const searches = createSearches(stored)
  const setString = (key: string, value: string): void => {
    stored.set(key, value)
  }
  const getString = (key: string): string | null => stored.get(key) ?? null
  const erase = (key: string): void => {
    stored.delete(key)
  }
  return {
    setString,
    getString,
    erase,
    failFind: searches.failNext,
    openSearches: searches.openCount,
    natives: {
      SetResourceKvp: setString,
      GetResourceKvpString: getString,
      DeleteResourceKvp: erase,
      StartFindKvp: searches.start,
      FindKvp: searches.next,
      EndFindKvp: searches.end,
    },
  }
}

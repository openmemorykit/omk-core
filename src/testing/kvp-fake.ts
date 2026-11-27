export interface KvpFake {
  setString(key: string, value: string): void
  getString(key: string): string | null
  erase(key: string): void
  readonly natives: {
    readonly SetResourceKvp: (key: string, value: string) => void
    readonly GetResourceKvpString: (key: string) => string | null
    readonly DeleteResourceKvp: (key: string) => void
  }
}

export function createKvpFake(): KvpFake {
  const stored = new Map<string, string>()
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
    natives: { SetResourceKvp: setString, GetResourceKvpString: getString, DeleteResourceKvp: erase },
  }
}

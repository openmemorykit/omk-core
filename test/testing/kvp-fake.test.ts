import { afterEach, describe, expect, it } from 'vitest'
import { createKvpFake } from '../../src/testing/kvp-fake'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

const KEY = 'omk:glyphs'
const OTHER_KEY = 'omk:other'

describe('createKvpFake', () => {
  let recorder: NativeRecorder | null = null

  afterEach(() => {
    recorder?.restore()
    recorder = null
  })

  it('reads back a written string', () => {
    const kvp = createKvpFake()
    kvp.setString(KEY, 'value')
    expect(kvp.getString(KEY)).toBe('value')
  })

  it('returns null for a key never written', () => {
    expect(createKvpFake().getString(KEY)).toBeNull()
  })

  it('overwrites an existing value', () => {
    const kvp = createKvpFake()
    kvp.setString(KEY, 'first')
    kvp.setString(KEY, 'second')
    expect(kvp.getString(KEY)).toBe('second')
  })

  it('erases one key and keeps the others', () => {
    const kvp = createKvpFake()
    kvp.setString(KEY, 'one')
    kvp.setString(OTHER_KEY, 'two')
    kvp.erase(KEY)
    expect(kvp.getString(KEY)).toBeNull()
    expect(kvp.getString(OTHER_KEY)).toBe('two')
  })

  it('accepts erasing a key that is absent', () => {
    expect(() => createKvpFake().erase(KEY)).not.toThrow()
  })

  it.each(['__proto__', 'toString', 'constructor'])('stores the key named %s like any other', (key) => {
    const kvp = createKvpFake()
    expect(kvp.getString(key)).toBeNull()
    kvp.setString(key, 'stored')
    expect(kvp.getString(key)).toBe('stored')
  })

  it('keeps two fakes independent', () => {
    const first = createKvpFake()
    const second = createKvpFake()
    first.setString(KEY, 'only first')
    expect(second.getString(KEY)).toBeNull()
  })

  it('serves the three FiveM natives through installNatives', () => {
    const kvp = createKvpFake()
    recorder = installNatives(kvp.natives)
    const call = (name: string, ...args: readonly unknown[]): unknown => (Reflect.get(globalThis, name) as (...inner: readonly unknown[]) => unknown)(...args)
    call('SetResourceKvp', KEY, 'native')
    expect(call('GetResourceKvpString', KEY)).toBe('native')
    expect(kvp.getString(KEY)).toBe('native')
    call('DeleteResourceKvp', KEY)
    expect(call('GetResourceKvpString', KEY)).toBeNull()
    expect(recorder.calls.map((entry) => entry.name)).toEqual(['SetResourceKvp', 'GetResourceKvpString', 'DeleteResourceKvp', 'GetResourceKvpString'])
  })
})

describe('createKvpFake search', () => {
  const PREFIX = 'omk:'

  function findAll(kvp: ReturnType<typeof createKvpFake>, prefix: string): readonly unknown[] {
    const handle = kvp.natives.StartFindKvp(prefix)
    const found: unknown[] = []
    for (let next = kvp.natives.FindKvp(handle); next !== null; next = kvp.natives.FindKvp(handle)) found.push(next)
    kvp.natives.EndFindKvp(handle)
    return found
  }

  it('finds the keys that start with the prefix, in the order they were written', () => {
    const kvp = createKvpFake()
    kvp.setString('omk:one', '1')
    kvp.setString('other:two', '2')
    kvp.setString('omk:three', '3')
    expect(findAll(kvp, PREFIX)).toEqual(['omk:one', 'omk:three'])
  })

  it('does not find an erased key', () => {
    const kvp = createKvpFake()
    kvp.setString('omk:one', '1')
    kvp.erase('omk:one')
    expect(findAll(kvp, PREFIX)).toEqual([])
  })

  it('keeps two searches independent', () => {
    const kvp = createKvpFake()
    kvp.setString('omk:one', '1')
    kvp.setString('omk:two', '2')
    const first = kvp.natives.StartFindKvp(PREFIX)
    const second = kvp.natives.StartFindKvp(PREFIX)
    expect(kvp.natives.FindKvp(first)).toBe('omk:one')
    expect(kvp.natives.FindKvp(second)).toBe('omk:one')
    expect(kvp.natives.FindKvp(first)).toBe('omk:two')
  })

  it('counts the searches still open', () => {
    const kvp = createKvpFake()
    const handle = kvp.natives.StartFindKvp(PREFIX)
    expect(kvp.openSearches()).toBe(1)
    kvp.natives.EndFindKvp(handle)
    expect(kvp.openSearches()).toBe(0)
  })

  it('answers null for a handle that is unknown or already ended', () => {
    const kvp = createKvpFake()
    const handle = kvp.natives.StartFindKvp(PREFIX)
    kvp.natives.EndFindKvp(handle)
    expect(kvp.natives.FindKvp(handle)).toBeNull()
    expect(() => kvp.natives.EndFindKvp(handle)).not.toThrow()
  })

  it('makes FindKvp throw while the failure is switched on, and stops when it is switched off', () => {
    const kvp = createKvpFake()
    kvp.setString('omk:one', '1')
    const handle = kvp.natives.StartFindKvp(PREFIX)
    kvp.failFind(true)
    expect(() => kvp.natives.FindKvp(handle)).toThrow('FindKvp failed')
    kvp.failFind(false)
    expect(kvp.natives.FindKvp(handle)).toBe('omk:one')
  })

  it('keeps erase, setString and getString working next to the search natives', () => {
    const kvp = createKvpFake()
    kvp.setString('omk:one', '1')
    expect(kvp.getString('omk:one')).toBe('1')
    kvp.erase('omk:one')
    expect(kvp.getString('omk:one')).toBeNull()
  })
})

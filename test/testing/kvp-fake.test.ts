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

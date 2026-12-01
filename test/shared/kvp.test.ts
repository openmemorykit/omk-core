import { describe, expect, it, vi } from 'vitest'
import { createKvpStore, KVP_KEYS_MAX, type KvpNatives } from '../../src/shared/kvp'

const KEY = 'player:license:aaaa'
const PREFIX = 'player:'
const HANDLE = 7
const OVERFLOW = 5
const NOT_A_KEY = 3
const FAILED_SEARCH_HANDLE = -1

function nativesOver(overrides: Partial<KvpNatives>): KvpNatives {
  return {
    set: () => undefined,
    get: () => null,
    remove: () => undefined,
    startFind: () => HANDLE,
    find: () => null,
    endFind: () => undefined,
    ...overrides,
  }
}

function findReturning(keys: readonly unknown[]): KvpNatives['find'] {
  let index = 0
  return () => keys[index++]
}

describe('createKvpStore', () => {
  describe('getString', () => {
    it('returns the stored string', () => {
      expect(createKvpStore(nativesOver({ get: () => 'value' })).getString(KEY)).toBe('value')
    })

    it('returns an empty stored string as it is', () => {
      expect(createKvpStore(nativesOver({ get: () => '' })).getString(KEY)).toBe('')
    })

    it.each([[null], [undefined], [1], [true], [{}], [['a']]])('returns null for the absent or non string value %#', (value) => {
      expect(createKvpStore(nativesOver({ get: () => value })).getString(KEY)).toBeNull()
    })

    it('asks the native for the key it was given', () => {
      const get = vi.fn(() => null)
      createKvpStore(nativesOver({ get })).getString(KEY)
      expect(get).toHaveBeenCalledWith(KEY)
    })
  })

  describe('setString and delete', () => {
    it('writes through the set native', () => {
      const set = vi.fn()
      createKvpStore(nativesOver({ set })).setString(KEY, 'value')
      expect(set).toHaveBeenCalledWith(KEY, 'value')
    })

    it('removes through the remove native', () => {
      const remove = vi.fn()
      createKvpStore(nativesOver({ remove })).delete(KEY)
      expect(remove).toHaveBeenCalledWith(KEY)
    })
  })

  describe('keysWithPrefix', () => {
    it('refuses an empty prefix and never starts a search', () => {
      const startFind = vi.fn(() => HANDLE)
      expect(() => createKvpStore(nativesOver({ startFind })).keysWithPrefix('')).toThrow(RangeError)
      expect(startFind).not.toHaveBeenCalled()
    })

    it('collects the keys until the search ends', () => {
      const natives = nativesOver({ find: findReturning(['player:a', 'player:b', null]) })
      expect(createKvpStore(natives).keysWithPrefix(PREFIX)).toEqual(['player:a', 'player:b'])
    })

    it.each([[null], [undefined], [''], [NOT_A_KEY], [{}]])('ends the search on the value %#, which is not a non empty string', (ending) => {
      const natives = nativesOver({ find: findReturning(['player:a', ending, 'player:late']) })
      expect(createKvpStore(natives).keysWithPrefix(PREFIX)).toEqual(['player:a'])
    })

    it('returns nothing when the first answer ends the search', () => {
      expect(createKvpStore(nativesOver({})).keysWithPrefix(PREFIX)).toEqual([])
    })

    it('passes the prefix to startFind and the handle to find and endFind', () => {
      const startFind = vi.fn(() => HANDLE)
      const find = vi.fn(() => null)
      const endFind = vi.fn()
      createKvpStore(nativesOver({ startFind, find, endFind })).keysWithPrefix(PREFIX)
      expect(startFind).toHaveBeenCalledWith(PREFIX)
      expect(find).toHaveBeenCalledWith(HANDLE)
      expect(endFind).toHaveBeenCalledWith(HANDLE)
    })

    it('returns nothing and calls neither find nor endFind when startFind fails with the handle -1', () => {
      const find = vi.fn(() => 'player:a')
      const endFind = vi.fn()
      const natives = nativesOver({ startFind: () => FAILED_SEARCH_HANDLE, find, endFind })
      expect(createKvpStore(natives).keysWithPrefix(PREFIX)).toEqual([])
      expect(find).not.toHaveBeenCalled()
      expect(endFind).not.toHaveBeenCalled()
    })

    it('ends the search once when it finishes normally', () => {
      const endFind = vi.fn()
      createKvpStore(nativesOver({ endFind })).keysWithPrefix(PREFIX)
      expect(endFind).toHaveBeenCalledTimes(1)
    })

    it('ends the search even when find throws, and lets the error through', () => {
      const endFind = vi.fn()
      const find = (): never => {
        throw new Error('native failure')
      }
      expect(() => createKvpStore(nativesOver({ find, endFind })).keysWithPrefix(PREFIX)).toThrow('native failure')
      expect(endFind).toHaveBeenCalledWith(HANDLE)
    })

    it('stops at KVP_KEYS_MAX keys when the search never ends', () => {
      const find = vi.fn(() => 'player:endless')
      const keys = createKvpStore(nativesOver({ find })).keysWithPrefix(PREFIX)
      expect(keys).toHaveLength(KVP_KEYS_MAX)
      expect(find).toHaveBeenCalledTimes(KVP_KEYS_MAX)
    })

    it('ends the search after the bound is reached', () => {
      const endFind = vi.fn()
      createKvpStore(nativesOver({ find: () => 'player:endless', endFind })).keysWithPrefix(PREFIX)
      expect(endFind).toHaveBeenCalledTimes(1)
    })

    it('returns every key when there are exactly KVP_KEYS_MAX', () => {
      const names = Array.from({ length: KVP_KEYS_MAX }, (_unused, index) => `player:${index}`)
      const keys = createKvpStore(nativesOver({ find: findReturning([...names, 'player:over']) })).keysWithPrefix(PREFIX)
      expect(keys).toEqual(names)
    })

    it('bounds a search that holds more keys than the limit', () => {
      const names = Array.from({ length: KVP_KEYS_MAX + OVERFLOW }, (_unused, index) => `player:${index}`)
      expect(createKvpStore(nativesOver({ find: findReturning(names) })).keysWithPrefix(PREFIX)).toHaveLength(KVP_KEYS_MAX)
    })
  })
})

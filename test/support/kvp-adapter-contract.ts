import { afterEach, describe, expect, it } from 'vitest'
import type { KvpStore } from '../../src/shared/kvp'
import { createKvpFake } from '../../src/testing/kvp-fake'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

export function describeFivemKvpAdapter(side: 'client' | 'server', createStore: () => KvpStore): void {
  describe(`createFivemKvpStore (${side})`, () => {
    let recorder: NativeRecorder | null = null
    afterEach(() => {
      recorder?.restore()
      recorder = null
    })

    it('reads, writes and deletes through the resource KVP natives', () => {
      const kvp = createKvpFake()
      recorder = installNatives(kvp.natives)
      const store = createStore()
      store.setString('omk:one', 'value')
      expect(kvp.getString('omk:one')).toBe('value')
      expect(store.getString('omk:one')).toBe('value')
      store.delete('omk:one')
      expect(store.getString('omk:one')).toBeNull()
    })

    it('lists the keys with the prefix and ends the search', () => {
      const kvp = createKvpFake()
      kvp.setString('omk:one', '1')
      kvp.setString('omk:two', '2')
      kvp.setString('other:three', '3')
      recorder = installNatives(kvp.natives)
      expect(createStore().keysWithPrefix('omk:')).toEqual(['omk:one', 'omk:two'])
      expect(kvp.openSearches()).toBe(0)
    })

    it('ends the search when FindKvp throws', () => {
      const kvp = createKvpFake()
      kvp.setString('omk:one', '1')
      kvp.failFind(true)
      recorder = installNatives(kvp.natives)
      expect(() => createStore().keysWithPrefix('omk:')).toThrow('FindKvp failed')
      expect(kvp.openSearches()).toBe(0)
    })

    it('refuses an empty prefix', () => {
      recorder = installNatives(createKvpFake().natives)
      expect(() => createStore().keysWithPrefix('')).toThrow(RangeError)
    })
  })
}

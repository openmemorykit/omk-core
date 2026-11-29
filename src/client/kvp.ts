import { createKvpStore, type KvpStore } from '../shared/kvp'

export function createFivemKvpStore(): KvpStore {
  return createKvpStore({
    set: (key, value) => SetResourceKvp(key, value),
    get: (key) => GetResourceKvpString(key),
    remove: (key) => DeleteResourceKvp(key),
    startFind: (prefix) => StartFindKvp(prefix),
    find: (handle) => FindKvp(handle),
    endFind: (handle) => EndFindKvp(handle),
  })
}

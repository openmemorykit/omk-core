import { decode, encode, ExtensionCodec } from '@msgpack/msgpack'
import type { ValueOf } from '../shared/value-of'

export const EmptyTableShape = { List: 'list', Object: 'object' } as const
export type EmptyTableShape = ValueOf<typeof EmptyTableShape>

export interface FunctionReference {
  (...args: readonly unknown[]): unknown
  readonly calls: readonly (readonly unknown[])[]
}

export type LuaEntry = readonly [number | string, unknown]

export interface LuaTable {
  readonly luaEntries: readonly LuaEntry[]
}

export function luaTable(entries: readonly LuaEntry[]): LuaTable {
  return { luaEntries: entries }
}

export interface SerializationFake {
  cross(value: unknown): unknown
  crossFromLua(table: LuaTable): unknown
  functionReferences(): readonly FunctionReference[]
}

const ExtensionType = { FunctionReference: 0, PlainObject: 1 } as const
const REFERENCE_BYTES = 4
const FIRST_LUA_INDEX = 1

function createFunctionReference(): FunctionReference {
  const calls: (readonly unknown[])[] = []
  const reference = (...args: readonly unknown[]): unknown => {
    calls.push(args)
    return undefined
  }
  return Object.assign(reference, { calls })
}

function isPlainContainer(value: object): boolean {
  const prototype = Object.getPrototypeOf(value) as object | null
  return Array.isArray(value) || ArrayBuffer.isView(value) || prototype === Object.prototype || prototype === null
}

function toPlainObject(value: object): Readonly<Record<string, unknown>> {
  const entries = value instanceof Map ? Array.from(value.entries(), ([key, entry]) => [String(key), entry] as const) : Object.entries(value)
  return Object.fromEntries(entries)
}

function reshapeEmptyTables(value: unknown, emptyTable: EmptyTableShape): unknown {
  if (typeof value !== 'object' || value === null || ArrayBuffer.isView(value)) return value
  if (Array.isArray(value)) {
    return value.length === 0 ? emptyShape(emptyTable) : value.map((item: unknown) => reshapeEmptyTables(item, emptyTable))
  }
  const entries = Object.entries(value)
  if (entries.length === 0) return emptyShape(emptyTable)
  return Object.fromEntries(entries.map(([key, item]) => [key, reshapeEmptyTables(item, emptyTable)]))
}

function emptyShape(emptyTable: EmptyTableShape): unknown {
  return emptyTable === EmptyTableShape.List ? [] : {}
}

function isContiguousList(entries: readonly LuaEntry[]): boolean {
  const keys = entries.map(([key]) => key)
  if (!keys.every((key): key is number => typeof key === 'number')) return false
  const sorted = [...keys].sort((first, second) => first - second)
  return sorted.every((key, position) => key === position + FIRST_LUA_INDEX)
}

function fromLuaEntries(entries: readonly LuaEntry[]): unknown {
  if (isContiguousList(entries)) {
    return [...entries].sort(([first], [second]) => Number(first) - Number(second)).map(([, entry]) => entry)
  }
  return Object.fromEntries(entries.map(([key, entry]) => [String(key), entry]))
}

export function createSerializationFake(emptyTable: EmptyTableShape): SerializationFake {
  const references: FunctionReference[] = []
  const extensionCodec = new ExtensionCodec()
  const options = { extensionCodec }
  extensionCodec.register({
    type: ExtensionType.FunctionReference,
    encode(input) {
      if (typeof input !== 'function') return null
      const bytes = new Uint8Array(REFERENCE_BYTES)
      new DataView(bytes.buffer).setUint32(0, references.length)
      references.push(createFunctionReference())
      return bytes
    },
    decode: (bytes) => references[new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0)],
  })
  extensionCodec.register({
    type: ExtensionType.PlainObject,
    encode: (input) => (typeof input !== 'object' || input === null || isPlainContainer(input) ? null : encode(toPlainObject(input), options)),
    decode: (bytes) => decode(bytes, options),
  })
  const cross = (value: unknown): unknown => reshapeEmptyTables(decode(encode(value, options), options), emptyTable)
  return {
    cross,
    crossFromLua: (table) => cross(fromLuaEntries(table.luaEntries)),
    functionReferences: () => [...references],
  }
}

import { describe, expect, it } from 'vitest'
import { hasOwnKey, isPlainObject, isRecord } from '../../src/shared/guards'

class Point {
  readonly x = 1
}

const NOT_RECORDS: readonly unknown[] = [null, undefined, 1, 'text', true, [], [1], () => undefined]
const INHERITED_NAMES = ['toString', 'constructor', 'hasOwnProperty'] as const

describe('isRecord', () => {
  it.each([[{}], [{ a: 1 }], [Object.create(null)], [new Point()], [new Map()]])('accepts the object %#', (value) => {
    expect(isRecord(value)).toBe(true)
  })

  it.each(NOT_RECORDS.map((value) => [value]))('refuses %#', (value) => {
    expect(isRecord(value)).toBe(false)
  })
})

describe('isPlainObject', () => {
  it.each([[{}], [{ a: 1 }], [Object.create(null)]])('accepts the literal or prototype-less object %#', (value) => {
    expect(isPlainObject(value)).toBe(true)
  })

  it.each([[new Point()], [new Map()], [new Date()], [new Uint8Array(1)]])('refuses the class instance %#', (value) => {
    expect(isPlainObject(value)).toBe(false)
  })

  it.each(NOT_RECORDS.map((value) => [value]))('refuses %#', (value) => {
    expect(isPlainObject(value)).toBe(false)
  })
})

describe('hasOwnKey', () => {
  it('finds an own key, even with an undefined value', () => {
    expect(hasOwnKey({ present: undefined }, 'present')).toBe(true)
  })

  it('refuses a missing key', () => {
    expect(hasOwnKey({}, 'absent')).toBe(false)
  })

  it.each(INHERITED_NAMES)('refuses the inherited name %s', (name) => {
    expect(hasOwnKey({}, name)).toBe(false)
  })

  it('finds an own key named __proto__ made by JSON.parse', () => {
    expect(hasOwnKey(JSON.parse('{"__proto__":1}') as object, '__proto__')).toBe(true)
  })

  it('works on an object without prototype', () => {
    expect(hasOwnKey(Object.assign(Object.create(null) as object, { key: 1 }), 'key')).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { createSerializationFake, EmptyTableShape, luaTable } from '../../src/testing/serialization'

const SECOND = 2
const THIRD = 3
const FLOAT = 1.5

class Sample {
  public readonly label = 'sample'
  public describe(): string {
    return this.label
  }
}

const listFake = (): ReturnType<typeof createSerializationFake> => createSerializationFake(EmptyTableShape.List)
const objectFake = (): ReturnType<typeof createSerializationFake> => createSerializationFake(EmptyTableShape.Object)

describe('serialization fake: functions', () => {
  it('turns a function into a callable reference distinct from the original', () => {
    const fake = listFake()
    const calls: unknown[] = []
    const original = (...args: unknown[]): string => {
      calls.push(args)
      return 'original'
    }
    const received = fake.cross({ handler: original }) as { handler: (...args: unknown[]) => unknown }
    expect(typeof received.handler).toBe('function')
    expect(received.handler).not.toBe(original)
    received.handler(1, 'two')
    expect(calls).toEqual([])
  })

  it('records the references with their calls, in crossing order', () => {
    const fake = listFake()
    const received = fake.cross([() => 1, { nested: () => SECOND }]) as [() => unknown, { nested: () => unknown }]
    const references = fake.functionReferences()
    expect(references).toHaveLength(SECOND)
    expect(references[0]?.calls).toEqual([])
    received[0]()
    received[1].nested()
    received[1].nested()
    expect(references.map((reference) => reference.calls.length)).toEqual([1, SECOND])
    expect(references[0]?.calls).toEqual([[]])
    expect(references[1]?.calls).toEqual([[], []])
  })

  it('keeps the arguments of each call', () => {
    const fake = listFake()
    const received = fake.cross(() => 1) as (...args: unknown[]) => unknown
    received('a', SECOND)
    expect(fake.functionReferences()[0]?.calls).toEqual([['a', SECOND]])
  })

  it('does not share references between fakes', () => {
    const first = listFake()
    const second = listFake()
    first.cross(() => 1)
    expect(second.functionReferences()).toEqual([])
  })
})

describe('serialization fake: absent values', () => {
  it('turns undefined and null into null', () => {
    expect(listFake().cross({ a: undefined, b: null })).toEqual({ a: null, b: null })
    expect(listFake().cross([undefined])).toEqual([null])
    expect(listFake().cross(undefined)).toBeNull()
  })
})

describe('serialization fake: objects', () => {
  it('turns a Map into a plain object', () => {
    expect(listFake().cross(new Map([['k', 1]]))).toEqual({ k: 1 })
    expect(listFake().cross({ inner: new Map([['k', new Map([['deep', SECOND]])]]) })).toEqual({ inner: { k: { deep: SECOND } } })
  })

  it('turns a class instance into a plain object without prototype or method', () => {
    const received = listFake().cross(new Sample()) as Record<string, unknown>
    expect(received).toEqual({ label: 'sample' })
    expect(Object.getPrototypeOf(received)).toBe(Object.prototype)
    expect('describe' in received).toBe(false)
  })

  it('turns a class instance nested in a list into a plain object', () => {
    const received = listFake().cross([new Sample()]) as Record<string, unknown>[]
    expect(received).toEqual([{ label: 'sample' }])
    expect(Object.getPrototypeOf(received[0])).toBe(Object.prototype)
  })
})

describe('serialization fake: empty tables', () => {
  it('returns a list for {} and [] with the list shape', () => {
    expect(listFake().cross({})).toEqual([])
    expect(listFake().cross([])).toEqual([])
    expect(Array.isArray(listFake().cross({}))).toBe(true)
    expect(listFake().cross({ inner: {} })).toEqual({ inner: [] })
  })

  it('returns an object for {} and [] with the object shape', () => {
    expect(objectFake().cross({})).toEqual({})
    expect(objectFake().cross([])).toEqual({})
    expect(Array.isArray(objectFake().cross([]))).toBe(false)
    expect(objectFake().cross({ inner: [] })).toEqual({ inner: {} })
  })

  it('leaves non-empty tables alone', () => {
    expect(listFake().cross({ a: 1 })).toEqual({ a: 1 })
    expect(objectFake().cross([1])).toEqual([1])
  })
})

describe('serialization fake: Lua tables', () => {
  it('turns a table with holes into an object with numeric keys', () => {
    expect(listFake().crossFromLua(luaTable([[1, 'a'], [THIRD, 'c']]))).toEqual({ '1': 'a', [THIRD]: 'c' })
    expect(Array.isArray(listFake().crossFromLua(luaTable([[1, 'a'], [THIRD, 'c']])))).toBe(false)
  })

  it('turns a contiguous table into a list, whatever the order', () => {
    expect(listFake().crossFromLua(luaTable([[1, 'a'], [SECOND, 'b']]))).toEqual(['a', 'b'])
    expect(listFake().crossFromLua(luaTable([[SECOND, 'b'], [1, 'a']]))).toEqual(['a', 'b'])
  })

  it('turns a table that does not start at 1 into an object', () => {
    expect(listFake().crossFromLua(luaTable([[0, 'a'], [1, 'b']]))).toEqual({ '0': 'a', '1': 'b' })
  })

  it('turns a table with string keys into an object', () => {
    expect(listFake().crossFromLua(luaTable([['name', 'x'], [1, 'a']]))).toEqual({ name: 'x', '1': 'a' })
  })

  it('applies the empty-table shape to an empty Lua table', () => {
    expect(listFake().crossFromLua(luaTable([]))).toEqual([])
    expect(objectFake().crossFromLua(luaTable([]))).toEqual({})
  })
})

describe('serialization fake: numbers', () => {
  it('keeps integers and floats as numbers', () => {
    expect(typeof listFake().cross(1)).toBe('number')
    expect(typeof listFake().cross(FLOAT)).toBe('number')
    expect(listFake().cross({ integer: 1, float: FLOAT })).toEqual({ integer: 1, float: FLOAT })
  })
})

describe('serialization fake: plain values', () => {
  it('keeps strings, booleans and nested data unchanged', () => {
    const value = { text: 'é€😀', flag: true, list: [1, 'two', { three: THIRD }] }
    expect(listFake().cross(value)).toEqual(value)
  })

  it('does not modify its input', () => {
    const value = { a: undefined, b: new Map([['k', {}]]) }
    listFake().cross(value)
    expect(value.a).toBeUndefined()
    expect(value.b).toBeInstanceOf(Map)
  })
})

import { describe, expect, it } from 'vitest'
import { inspectShape, serializedByteLength, ShapeRefusal, type ShapeLimits } from '../../src/shared/payload-shape'

const MAX_DEPTH = 16
const MAX_NODES = 131072
const LIMITS: ShapeLimits = { maxDepth: MAX_DEPTH, maxNodes: MAX_NODES }
const WORST_CASE_LEVELS = 100000
const WORST_CASE_KEYS = 200000
const WORST_CASE_BUDGET_MS = 1000
const HUGE_KEYS = 1000000
const HUGE_KEYS_BUDGET_MS = 3000
const HUGE_VIEW_LENGTH = 20000000

function nestArrays(levels: number): unknown {
  let value: unknown = []
  for (let level = 1; level < levels; level += 1) value = [value]
  return value
}

function nestObjects(levels: number): unknown {
  let value: unknown = {}
  for (let level = 1; level < levels; level += 1) value = { child: value }
  return value
}

function flatArray(length: number): readonly number[] {
  return Array.from({ length }, () => 0)
}

function measure(action: () => void): number {
  const start = Date.now()
  action()
  return Date.now() - start
}

describe('inspectShape depth', () => {
  it('accepts 16 nested levels and refuses 17', () => {
    expect(inspectShape(nestArrays(MAX_DEPTH), LIMITS)).toEqual({ ok: true })
    expect(inspectShape(nestArrays(MAX_DEPTH + 1), LIMITS)).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
    expect(inspectShape(nestObjects(MAX_DEPTH), LIMITS)).toEqual({ ok: true })
    expect(inspectShape(nestObjects(MAX_DEPTH + 1), LIMITS)).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
  })

  it('refuses a cycle as too deep without looping', () => {
    const list: unknown[] = []
    list.push(list)
    const record: Record<string, unknown> = {}
    record['self'] = record
    expect(inspectShape(list, LIMITS)).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
    expect(inspectShape(record, LIMITS)).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
  })

  it('refuses a cycle that closes through several levels', () => {
    const inner: Record<string, unknown> = {}
    const outer = { inner: [{ inner }] }
    inner['outer'] = outer
    expect(inspectShape(outer, LIMITS)).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
  })

  it('detects a cycle by identity even when the depth limit is far away', () => {
    const list: unknown[] = []
    list.push(list)
    expect(inspectShape(list, { maxDepth: MAX_NODES, maxNodes: MAX_NODES })).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
  })

  it('accepts a shared reference that is not a cycle', () => {
    const shared = { value: 1 }
    expect(inspectShape({ left: shared, right: shared }, LIMITS)).toEqual({ ok: true })
  })

  it('counts a leaf below the deepest container as part of that container', () => {
    expect(inspectShape(nestObjects(1), { maxDepth: 1, maxNodes: 10 })).toEqual({ ok: true })
    expect(inspectShape({ value: 1 }, { maxDepth: 1, maxNodes: 10 })).toEqual({ ok: true })
    expect(inspectShape({ value: {} }, { maxDepth: 1, maxNodes: 10 })).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
  })
})

describe('inspectShape nodes', () => {
  it('accepts 131072 nodes and refuses 131073', () => {
    expect(inspectShape(flatArray(MAX_NODES - 1), LIMITS)).toEqual({ ok: true })
    expect(inspectShape(flatArray(MAX_NODES), LIMITS)).toEqual({ ok: false, refusal: ShapeRefusal.Nodes })
  })

  it('counts every value, primitives and absent values included', () => {
    const values = [null, undefined, 'text', 1, true]
    const nodesInTotal = values.length + 1
    expect(inspectShape(values, { maxDepth: 4, maxNodes: nodesInTotal })).toEqual({ ok: true })
    expect(inspectShape(values, { maxDepth: 4, maxNodes: nodesInTotal - 1 })).toEqual({ ok: false, refusal: ShapeRefusal.Nodes })
  })

  it('counts a shared reference once per use', () => {
    const shared = ['first', 'second']
    const nodesInTotal = 7
    expect(inspectShape([shared, shared], { maxDepth: 4, maxNodes: nodesInTotal })).toEqual({ ok: true })
    expect(inspectShape([shared, shared], { maxDepth: 4, maxNodes: nodesInTotal - 1 })).toEqual({ ok: false, refusal: ShapeRefusal.Nodes })
  })
})

describe('inspectShape worst cases', () => {
  it('refuses 100000 nested arrays without throwing, within budget', () => {
    const value = nestArrays(WORST_CASE_LEVELS)
    inspectShape(value, LIMITS)
    let verdict = inspectShape(value, LIMITS)
    const elapsed = measure(() => {
      verdict = inspectShape(value, LIMITS)
    })
    expect(verdict).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
    expect(elapsed).toBeLessThan(WORST_CASE_BUDGET_MS)
  })

  it('refuses 100000 nested objects without throwing, within budget', () => {
    const value = nestObjects(WORST_CASE_LEVELS)
    let verdict = inspectShape(value, LIMITS)
    const elapsed = measure(() => {
      verdict = inspectShape(value, LIMITS)
    })
    expect(verdict).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
    expect(elapsed).toBeLessThan(WORST_CASE_BUDGET_MS)
  })

  it('refuses an object of 200000 keys without throwing, within budget', () => {
    const value: Record<string, number> = {}
    for (let key = 0; key < WORST_CASE_KEYS; key += 1) value[`key${key}`] = key
    inspectShape(value, LIMITS)
    let verdict = inspectShape(value, LIMITS)
    const elapsed = measure(() => {
      verdict = inspectShape(value, LIMITS)
    })
    expect(verdict).toEqual({ ok: false, refusal: ShapeRefusal.Nodes })
    expect(elapsed).toBeLessThan(WORST_CASE_BUDGET_MS)
  })

  it('refuses an object of a million keys within budget', () => {
    const value: Record<string, number> = {}
    for (let key = 0; key < HUGE_KEYS; key += 1) value[`key${key}`] = key
    inspectShape(value, LIMITS)
    let verdict = inspectShape(value, LIMITS)
    const elapsed = measure(() => {
      verdict = inspectShape(value, LIMITS)
    })
    expect(verdict).toEqual({ ok: false, refusal: ShapeRefusal.Nodes })
    expect(elapsed).toBeLessThan(HUGE_KEYS_BUDGET_MS)
  })

  it('treats a typed array as one leaf without walking it', () => {
    const view = new Uint8Array(HUGE_VIEW_LENGTH)
    let verdict = inspectShape({ bytes: view }, LIMITS)
    const elapsed = measure(() => {
      verdict = inspectShape({ bytes: view }, LIMITS)
    })
    expect(verdict).toEqual({ ok: true })
    expect(elapsed).toBeLessThan(WORST_CASE_BUDGET_MS)
    expect(inspectShape(new DataView(new ArrayBuffer(HUGE_KEYS)), LIMITS)).toEqual({ ok: true })
  })

  it('counts a typed array as a single node', () => {
    expect(inspectShape([new Uint8Array(HUGE_KEYS)], { maxDepth: 2, maxNodes: 2 })).toEqual({ ok: true })
    expect(inspectShape([new Uint8Array(HUGE_KEYS)], { maxDepth: 2, maxNodes: 1 })).toEqual({ ok: false, refusal: ShapeRefusal.Nodes })
  })

  it('refuses a sparse array of absurd length without allocating it', () => {
    const sparse: unknown[] = []
    sparse.length = 4294967295
    expect(inspectShape(sparse, LIMITS)).toEqual({ ok: false, refusal: ShapeRefusal.Nodes })
  })

  it('refuses a wide and deep mix at the first bound crossed', () => {
    const wide = Array.from({ length: 1000 }, () => nestArrays(MAX_DEPTH))
    expect(inspectShape(wide, LIMITS)).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
  })
})

describe('inspectShape limits', () => {
  it('refuses limits that are negative, fractional or not finite', () => {
    const fraction = 0.5
    const bad = [-1, Number.NaN, Number.POSITIVE_INFINITY, fraction]
    bad.forEach((limit) => {
      expect(() => inspectShape([], { maxDepth: MAX_DEPTH, maxNodes: limit })).toThrow(RangeError)
      expect(() => inspectShape([], { maxDepth: limit, maxNodes: MAX_NODES })).toThrow(RangeError)
    })
  })

  it('accepts zero limits and refuses at once', () => {
    expect(inspectShape(1, { maxDepth: 0, maxNodes: 0 })).toEqual({ ok: false, refusal: ShapeRefusal.Nodes })
    expect(inspectShape([], { maxDepth: 0, maxNodes: 1 })).toEqual({ ok: false, refusal: ShapeRefusal.Depth })
  })
})

describe('inspectShape hostile objects', () => {
  it('lets the exception of a throwing getter, a throwing proxy or a revoked proxy reach the caller', () => {
    const getter = Object.defineProperty({}, 'boom', { enumerable: true, get: () => { throw new Error('getter') } })
    const proxy = new Proxy({}, { ownKeys: () => { throw new Error('proxy') } })
    const revoked = Proxy.revocable({}, {})
    revoked.revoke()
    expect(() => inspectShape(getter, LIMITS)).toThrow('getter')
    expect(() => inspectShape(proxy, LIMITS)).toThrow('proxy')
    expect(() => inspectShape(revoked.proxy, LIMITS)).toThrow(TypeError)
  })

  it('ignores inherited properties', () => {
    const child = Object.create({ inherited: 1 }) as Record<string, unknown>
    expect(inspectShape(child, { maxDepth: 1, maxNodes: 1 })).toEqual({ ok: true })
  })
})

describe('serializedByteLength', () => {
  it('counts UTF-8 bytes of the JSON text', () => {
    const quotes = 2
    const accentedBytes = 2
    const euroBytes = 3
    const emojiBytes = 4
    expect(serializedByteLength('a')).toBe(quotes + 1)
    expect(serializedByteLength('é')).toBe(quotes + accentedBytes)
    expect(serializedByteLength('€')).toBe(quotes + euroBytes)
    expect(serializedByteLength('😀')).toBe(quotes + emojiBytes)
    expect(serializedByteLength({ a: [1, 'é'] })).toBe(new TextEncoder().encode(JSON.stringify({ a: [1, 'é'] })).length)
  })

  it('agrees with TextEncoder on mixed text, lone surrogates included', () => {
    const text = 'ab é € 😀 \ud800 \udc00 z'
    expect(serializedByteLength(text)).toBe(new TextEncoder().encode(JSON.stringify(text)).length)
  })

  it('counts JSON escapes like TextEncoder does', () => {
    const quotes = 2
    const controlEscapeLength = 6
    const texts = ['"\\\n\u0001', '\u001f\t\r\b\f', '\ud800', '\udc00a', 'a\ud83d', '\u2028\u2029']
    texts.forEach((text) => {
      expect(serializedByteLength(text)).toBe(new TextEncoder().encode(JSON.stringify(text)).length)
      expect(serializedByteLength({ [text]: text })).toBe(new TextEncoder().encode(JSON.stringify({ [text]: text })).length)
    })
    expect(serializedByteLength('\u0001')).toBe(quotes + controlEscapeLength)
  })

  it('returns null for what cannot be serialized', () => {
    expect(serializedByteLength(BigInt(0))).toBeNull()
    expect(serializedByteLength({ nested: [BigInt(0)] })).toBeNull()
    expect(serializedByteLength(undefined)).toBeNull()
  })
})

import { describe, expect, it, vi } from 'vitest'
import { createExportsFake } from '../../src/testing/exports-fake'
import { createSerializationFake, EmptyTableShape } from '../../src/testing/serialization'

const SELF = 'omk_ui'
const OTHER = 'omk_menu'
const LEFT = 2
const RIGHT = 3
const FIRST_VALUE = 1
const SECOND_VALUE = 2

type Call = (...args: readonly unknown[]) => unknown
type Exports = Readonly<Record<string, Readonly<Record<string, Call>>>>

function fakeWith(shape: EmptyTableShape = EmptyTableShape.List): ReturnType<typeof createExportsFake> {
  return createExportsFake(createSerializationFake(shape), SELF)
}

function callExport(fake: ReturnType<typeof createExportsFake>, resource: string, name: string, ...args: readonly unknown[]): unknown {
  const call = (fake.exports as unknown as Exports)[resource]?.[name]
  if (call === undefined) throw new Error('exports proxy returned nothing')
  return call(...args)
}

describe('createExportsFake', () => {
  it('registers a handler with exports(name, handler) and calls it through exports[resource][name]', () => {
    const fake = fakeWith()
    fake.exports('add', (left: number, right: number) => left + right)
    expect(callExport(fake, SELF, 'add', LEFT, RIGHT)).toBe(LEFT + RIGHT)
  })

  it('registers under another resource with register', () => {
    const fake = fakeWith()
    fake.register(OTHER, 'ping', () => 'pong')
    expect(callExport(fake, OTHER, 'ping')).toBe('pong')
  })

  it('throws like FiveM when the resource has no export at all', () => {
    expect(() => callExport(fakeWith(), 'missing_resource', 'ping')).toThrow('No such export ping in resource missing_resource')
  })

  it('throws like FiveM when the resource exists but not the export', () => {
    const fake = fakeWith()
    fake.register(OTHER, 'ping', () => undefined)
    expect(() => callExport(fake, OTHER, 'pong')).toThrow('No such export pong in resource omk_menu')
  })

  it.each(['__proto__', 'toString', 'constructor'])('throws for the inherited name %s as for any missing export', (name) => {
    expect(() => callExport(fakeWith(), name, name)).toThrow(`No such export ${name} in resource ${name}`)
  })

  it('passes arguments through the msgpack fake: an object arrives as a copy', () => {
    const fake = fakeWith()
    const received = vi.fn()
    fake.register(OTHER, 'take', received)
    const original = { label: 'hi', nested: { count: 1 } }
    callExport(fake, OTHER, 'take', original)
    const [copy] = received.mock.calls[0] as [typeof original]
    expect(copy).toEqual(original)
    expect(copy).not.toBe(original)
  })

  it('passes the result back through the msgpack fake: undefined becomes null', () => {
    const fake = fakeWith()
    fake.register(OTHER, 'nothing', () => undefined)
    expect(callExport(fake, OTHER, 'nothing')).toBeNull()
  })

  it('reshapes an empty table in the arguments the way the serialization fake is told to', () => {
    const fake = fakeWith(EmptyTableShape.Object)
    const received = vi.fn()
    fake.register(OTHER, 'take', received)
    callExport(fake, OTHER, 'take', [])
    expect(received).toHaveBeenCalledExactlyOnceWith({})
  })

  it('calls a handler without arguments with no argument at all', () => {
    const fake = fakeWith(EmptyTableShape.Object)
    const received = vi.fn()
    fake.register(OTHER, 'take', received)
    callExport(fake, OTHER, 'take')
    expect(received).toHaveBeenCalledExactlyOnceWith()
  })

  it('hands a function argument over as a reference whose calls are recorded and never reach the original', () => {
    const serialization = createSerializationFake(EmptyTableShape.List)
    const fake = createExportsFake(serialization, SELF)
    const original = vi.fn(() => 'original result')
    fake.register(OTHER, 'subscribe', (callback: Call) => callback('from handler'))
    expect(callExport(fake, OTHER, 'subscribe', original)).toBeNull()
    expect(original).not.toHaveBeenCalled()
    expect(serialization.functionReferences()).toHaveLength(1)
    expect(serialization.functionReferences()[0]?.calls).toEqual([['from handler']])
  })

  it('lets a handler error reach the caller', () => {
    const fake = fakeWith()
    fake.register(OTHER, 'fail', () => {
      throw new RangeError('handler failed')
    })
    expect(() => callExport(fake, OTHER, 'fail')).toThrow('handler failed')
  })

  it('replaces the handler when the same export is registered twice', () => {
    const fake = fakeWith()
    fake.register(OTHER, 'value', () => FIRST_VALUE)
    fake.register(OTHER, 'value', () => SECOND_VALUE)
    expect(callExport(fake, OTHER, 'value')).toBe(SECOND_VALUE)
  })

  it('keeps two fakes independent', () => {
    const first = fakeWith()
    first.register(OTHER, 'ping', () => 'pong')
    expect(() => callExport(fakeWith(), OTHER, 'ping')).toThrow('No such export')
  })

  it('answers undefined to a symbol key, as a plain object does', () => {
    const fake = fakeWith()
    const symbol = Symbol('probe')
    const resourceExports = (fake.exports as unknown as Record<symbol, unknown>)[symbol]
    expect(resourceExports).toBeUndefined()
    fake.register(OTHER, 'ping', () => undefined)
    expect((fake.exports as unknown as Record<string, Record<symbol, unknown>>)[OTHER]?.[symbol]).toBeUndefined()
  })
})

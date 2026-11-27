import * as v from 'valibot'
import { describe, expect, it, vi } from 'vitest'
import {
  createClientEvents,
  createServerEvents,
  type ClientEventTransport,
  type RejectedEvent,
  RejectionReason,
  type RejectionHandler,
  type ServerEventTransport,
} from '../../src/shared/events'

const PLAYER_SOURCE = 7
const BYTE_COUNT = 67_108_864
const NESTING = 100_000
const FAST_BUDGET_MS = 2000
const VARIANT_COUNT = 10_000
const VARIANT_BUDGET_MS = 300
const KINDS = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta'] as const
const Channel = { Local: 'local', Server: 'server' } as const
type Channel = (typeof Channel)[keyof typeof Channel]
const NAME = 'greet'
const VARIANT_NAME = 'variant'
const FRACTION = 1.5
const INVALID_SOURCES = [Number.NaN, 0, -1, FRACTION, Number.POSITIVE_INFINITY]
const BYTES_NAME = 'bytes'

const schemas = {
  [NAME]: v.object({ label: v.string(), count: v.pipe(v.string(), v.transform(Number)) }),
  [VARIANT_NAME]: v.variant('kind', KINDS.map((kind) => v.object({ kind: v.literal(kind), value: v.number() }))),
  [BYTES_NAME]: v.object({ blob: v.string() }),
}

type Listener = (payload: unknown, source?: number) => void

function fakeClientTransport(): { readonly transport: ClientEventTransport; readonly deliver: (kind: Channel, name: string, payload: unknown) => void; readonly active: () => number; readonly sent: unknown[] } {
  const local = new Map<string, Set<Listener>>()
  const server = new Map<string, Set<Listener>>()
  const sent: unknown[] = []
  const subscribe = (registry: Map<string, Set<Listener>>, name: string, listener: Listener): (() => void) => {
    const set = registry.get(name) ?? new Set<Listener>()
    registry.set(name, set)
    set.add(listener)
    return () => set.delete(listener)
  }
  const transport: ClientEventTransport = {
    emitLocal: (name, payload) => sent.push(['local', name, payload]),
    emitToServer: (name, payload) => sent.push(['server', name, payload]),
    onLocal: (name, listener) => subscribe(local, name, listener),
    onFromServer: (name, listener) => subscribe(server, name, listener),
  }
  return {
    transport,
    sent,
    deliver: (kind, name, payload) => (kind === Channel.Local ? local : server).get(name)?.forEach((listener) => listener(payload)),
    active: () => [...local.values(), ...server.values()].reduce((total, set) => total + set.size, 0),
  }
}

function fakeServerTransport(): { readonly transport: ServerEventTransport; readonly deliverFromClient: (name: string, payload: unknown, source: number) => void; readonly deliverLocal: (name: string, payload: unknown) => void; readonly sent: unknown[] } {
  const fromClient = new Map<string, Set<Listener>>()
  const sent: unknown[] = []
  const local = new Map<string, Set<Listener>>()
  const transport: ServerEventTransport = {
    emitLocal: (name, payload) => sent.push(['local', name, payload]),
    emitToClient: (target, name, payload) => sent.push(['client', target, name, payload]),
    onLocal: (name, listener) => {
      const set = local.get(name) ?? new Set<Listener>()
      local.set(name, set)
      set.add(listener)
      return () => set.delete(listener)
    },
    onFromClient: (name, listener) => {
      const set = fromClient.get(name) ?? new Set<Listener>()
      fromClient.set(name, set)
      set.add(listener as Listener)
      return () => set.delete(listener as Listener)
    },
  }
  return { transport, sent, deliverLocal: (name, payload) => local.get(name)?.forEach((listener) => listener(payload)), deliverFromClient: (name, payload, source) => fromClient.get(name)?.forEach((listener) => listener(payload, source)) }
}

describe('createClientEvents', () => {
  it('delivers a valid payload in its output form', () => {
    const fake = fakeClientTransport()
    const events = createClientEvents(schemas, fake.transport, vi.fn())
    const listener = vi.fn()
    events.onFromServer(NAME, listener)
    fake.deliver(Channel.Server, NAME, { label: 'hi', count: '12' })
    expect(listener).toHaveBeenCalledExactlyOnceWith({ label: 'hi', count: 12 })
  })

  it('rejects an invalid local payload with name, null source and paths', () => {
    const fake = fakeClientTransport()
    const rejected: RejectedEvent[] = []
    const events = createClientEvents(schemas, fake.transport, (event) => rejected.push(event))
    const listener = vi.fn()
    events.onLocal(NAME, listener)
    fake.deliver(Channel.Local, NAME, { label: 4 })
    expect(listener).not.toHaveBeenCalled()
    expect(rejected).toEqual([{ name: NAME, source: null, paths: ['label'], reason: RejectionReason.Shape }])
  })

  it('stops delivering after unsubscribe and unsubscribes the transport', () => {
    const fake = fakeClientTransport()
    const events = createClientEvents(schemas, fake.transport, vi.fn())
    const listener = vi.fn()
    const unsubscribe = events.onFromServer(NAME, listener)
    unsubscribe()
    fake.deliver(Channel.Server, NAME, { label: 'hi', count: '1' })
    expect(listener).not.toHaveBeenCalled()
    expect(fake.active()).toBe(0)
  })

  it('emits without validating', () => {
    const fake = fakeClientTransport()
    const events = createClientEvents(schemas, fake.transport, vi.fn())
    events.emitToServer(NAME, { label: 'hi', count: '1' })
    events.emitLocal(NAME, { label: 'hi', count: '1' })
    expect(fake.sent).toEqual([['server', NAME, { label: 'hi', count: '1' }], ['local', NAME, { label: 'hi', count: '1' }]])
  })

  it('rejects a deeply nested payload without recursing', () => {
    const fake = fakeClientTransport()
    const rejected: RejectedEvent[] = []
    const events = createClientEvents(schemas, fake.transport, (event) => rejected.push(event))
    const listener = vi.fn()
    events.onFromServer(NAME, listener)
    let nested: unknown = 'leaf'
    for (let level = 0; level < NESTING; level += 1) nested = [nested]
    fake.deliver(Channel.Server, NAME, nested)
    expect(listener).not.toHaveBeenCalled()
    expect(rejected).toEqual([{ name: NAME, source: null, paths: [''], reason: RejectionReason.Shape }])
  })

  it('rejects a huge typed view without serializing it', () => {
    const fake = fakeClientTransport()
    const rejected: RejectedEvent[] = []
    const events = createClientEvents(schemas, fake.transport, (event) => rejected.push(event))
    const listener = vi.fn()
    const stringify = vi.spyOn(JSON, 'stringify')
    events.onFromServer(BYTES_NAME, listener)
    const view = new Uint8Array(BYTE_COUNT)
    const started = Date.now()
    fake.deliver(Channel.Server, BYTES_NAME, { blob: view })
    fake.deliver(Channel.Server, BYTES_NAME, view)
    const elapsed = Date.now() - started
    expect(stringify).not.toHaveBeenCalled()
    stringify.mockRestore()
    expect(listener).not.toHaveBeenCalled()
    expect(rejected.map((event) => event.name)).toEqual([BYTES_NAME, BYTES_NAME])
    expect(elapsed).toBeLessThan(FAST_BUDGET_MS)
  })

  it('rejects 10 000 invalid variant payloads within budget', () => {
    const fake = fakeClientTransport()
    let rejectedCount = 0
    const events = createClientEvents(schemas, fake.transport, () => (rejectedCount += 1))
    events.onFromServer(VARIANT_NAME, vi.fn())
    const invalid = { kind: 'nope', value: 'x' }
    for (let warm = 0; warm < VARIANT_COUNT; warm += 1) fake.deliver(Channel.Server, VARIANT_NAME, invalid)
    rejectedCount = 0
    const started = Date.now()
    for (let step = 0; step < VARIANT_COUNT; step += 1) fake.deliver(Channel.Server, VARIANT_NAME, invalid)
    expect(Date.now() - started).toBeLessThan(VARIANT_BUDGET_MS)
    expect(rejectedCount).toBe(VARIANT_COUNT)
  })
})

describe('createServerEvents', () => {
  it('passes the source of a valid client payload to the listener', () => {
    const fake = fakeServerTransport()
    const events = createServerEvents(schemas, fake.transport, vi.fn())
    const listener = vi.fn()
    events.onFromClient(NAME, listener)
    fake.deliverFromClient(NAME, { label: 'hi', count: '3' }, PLAYER_SOURCE)
    expect(listener).toHaveBeenCalledExactlyOnceWith({ label: 'hi', count: 3 }, PLAYER_SOURCE)
  })

  it('rejects an invalid client payload with the player source', () => {
    const fake = fakeServerTransport()
    const rejected: RejectedEvent[] = []
    const events = createServerEvents(schemas, fake.transport, (event) => rejected.push(event))
    const listener = vi.fn()
    events.onFromClient(NAME, listener)
    fake.deliverFromClient(NAME, 'garbage', PLAYER_SOURCE)
    expect(listener).not.toHaveBeenCalled()
    expect(rejected).toEqual([{ name: NAME, source: PLAYER_SOURCE, paths: [''], reason: RejectionReason.Shape }])
  })

  it('emits to a client target without validating', () => {
    const fake = fakeServerTransport()
    const events = createServerEvents(schemas, fake.transport, vi.fn())
    events.emitToClient(PLAYER_SOURCE, NAME, { label: 'hi', count: '1' })
    expect(fake.sent).toEqual([['client', PLAYER_SOURCE, NAME, { label: 'hi', count: '1' }]])
  })

  it('unsubscribes the client listener', () => {
    const fake = fakeServerTransport()
    const events = createServerEvents(schemas, fake.transport, vi.fn())
    const listener = vi.fn()
    events.onFromClient(NAME, listener)()
    fake.deliverFromClient(NAME, { label: 'hi', count: '1' }, PLAYER_SOURCE)
    expect(listener).not.toHaveBeenCalled()
  })

  it.each(INVALID_SOURCES)('refuses source %s without calling the listener', (source) => {
    const fake = fakeServerTransport()
    const rejected: RejectedEvent[] = []
    const events = createServerEvents(schemas, fake.transport, (event) => rejected.push(event))
    const listener = vi.fn()
    events.onFromClient(NAME, listener)
    fake.deliverFromClient(NAME, { label: 'hi', count: '1' }, source)
    expect(listener).not.toHaveBeenCalled()
    expect(rejected).toEqual([{ name: NAME, source: null, paths: [''], reason: RejectionReason.Source }])
  })

  it('refuses an undefined source', () => {
    const fake = fakeServerTransport()
    const rejected: RejectedEvent[] = []
    const events = createServerEvents(schemas, fake.transport, (event) => rejected.push(event))
    const listener = vi.fn()
    events.onFromClient(NAME, listener)
    fake.deliverFromClient(NAME, { label: 'hi', count: '1' }, undefined as unknown as number)
    expect(listener).not.toHaveBeenCalled()
    expect(rejected).toHaveLength(1)
  })

  it('validates and delivers local payloads, and emits locally without validating', () => {
    const fake = fakeServerTransport()
    const rejected: RejectedEvent[] = []
    const events = createServerEvents(schemas, fake.transport, (event) => rejected.push(event))
    const listener = vi.fn()
    events.onLocal(NAME, listener)
    fake.deliverLocal(NAME, { label: 'hi', count: '5' })
    fake.deliverLocal(NAME, { label: 1 })
    events.emitLocal(NAME, { label: 'x', count: 'y' })
    expect(listener).toHaveBeenCalledExactlyOnceWith({ label: 'hi', count: 5 })
    expect(rejected).toEqual([{ name: NAME, source: null, paths: ['label'], reason: RejectionReason.Shape }])
    expect(fake.sent).toEqual([['local', NAME, { label: 'x', count: 'y' }]])
  })
})

describe('event guards', () => {
  it('throws a RangeError on an unknown event name at subscription', () => {
    const client = createClientEvents(schemas, fakeClientTransport().transport, vi.fn())
    const server = createServerEvents(schemas, fakeServerTransport().transport, vi.fn())
    const unknown = 'missing' as typeof NAME
    expect(() => client.onLocal(unknown, vi.fn())).toThrow(RangeError)
    expect(() => client.onFromServer(unknown, vi.fn())).toThrow(RangeError)
    expect(() => server.onLocal(unknown, vi.fn())).toThrow(RangeError)
    expect(() => server.onFromClient(unknown, vi.fn())).toThrow(RangeError)
  })

  it('swallows an exception of the rejection handler', () => {
    const fake = fakeClientTransport()
    const failing: RejectionHandler = () => {
      throw new Error('reporter down')
    }
    const events = createClientEvents(schemas, fake.transport, failing)
    const listener = vi.fn()
    events.onFromServer(NAME, listener)
    expect(() => fake.deliver(Channel.Server, NAME, 'garbage')).not.toThrow()
    expect(listener).not.toHaveBeenCalled()
  })
})

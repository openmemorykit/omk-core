import { describe, expect, it, vi } from 'vitest'
import { ALL_PLAYERS } from '../../src/shared/events'
import { createEventBus, type EventBus } from '../../src/testing/event-bus'
import { createSerializationFake, EmptyTableShape } from '../../src/testing/serialization'

const FIRST_PLAYER = 3
const SECOND_PLAYER = 9
const QUEUED = 2
const BAD = 'bad'
const NAME = 'ping'
const OTHER = 'pong'

function bus(): EventBus {
  return createEventBus(createSerializationFake(EmptyTableShape.List))
}

describe('createEventBus', () => {
  it('delivers a local event immediately', () => {
    const events = bus()
    const listener = vi.fn()
    events.client(FIRST_PLAYER).onLocal(NAME, listener)
    events.client(FIRST_PLAYER).emitLocal(NAME, { value: 1 })
    expect(listener).toHaveBeenCalledExactlyOnceWith({ value: 1 })
    expect(events.pendingNetwork()).toBe(0)
  })

  it('keeps local events inside their own side', () => {
    const events = bus()
    const clientListener = vi.fn()
    const serverListener = vi.fn()
    events.client(FIRST_PLAYER).onLocal(NAME, clientListener)
    events.server().onLocal(NAME, serverListener)
    events.server().emitLocal(NAME, 1)
    expect(clientListener).not.toHaveBeenCalled()
    expect(serverListener).toHaveBeenCalledOnce()
  })

  it('delivers network events only on deliverNetwork, in order', () => {
    const events = bus()
    const received: unknown[] = []
    events.server().onFromClient(NAME, (payload) => received.push(payload))
    events.client(FIRST_PLAYER).emitToServer(NAME, 'first')
    events.client(FIRST_PLAYER).emitToServer(NAME, 'second')
    expect(received).toEqual([])
    expect(events.pendingNetwork()).toBe(QUEUED)
    events.deliverNetwork()
    expect(received).toEqual(['first', 'second'])
    expect(events.pendingNetwork()).toBe(0)
  })

  it('passes the emitting player as source', () => {
    const events = bus()
    const listener = vi.fn()
    events.server().onFromClient(NAME, listener)
    events.client(SECOND_PLAYER).emitToServer(NAME, 'x')
    events.deliverNetwork()
    expect(listener).toHaveBeenCalledExactlyOnceWith('x', SECOND_PLAYER)
  })

  it('crosses the payload through the serialization fake', () => {
    const serialization = createSerializationFake(EmptyTableShape.List)
    const events = createEventBus(serialization)
    const received: unknown[] = []
    events.client(FIRST_PLAYER).onFromServer(NAME, (payload) => received.push(payload))
    const original = { callback: () => 'x', nested: { value: 1 } }
    events.server().emitToClient(FIRST_PLAYER, NAME, original)
    events.deliverNetwork()
    const [payload] = received as [{ callback: unknown; nested: unknown }]
    expect(serialization.functionReferences()).toContain(payload.callback)
    expect(payload.callback).not.toBe(original.callback)
    expect(payload.nested).not.toBe(original.nested)
    expect(payload.nested).toEqual({ value: 1 })
  })

  it('reaches every client with ALL_PLAYERS and only the target otherwise', () => {
    const events = bus()
    const first = vi.fn()
    const second = vi.fn()
    events.client(FIRST_PLAYER).onFromServer(NAME, first)
    events.client(SECOND_PLAYER).onFromServer(NAME, second)
    events.server().emitToClient(ALL_PLAYERS, NAME, 'all')
    events.server().emitToClient(SECOND_PLAYER, OTHER, 'ignored')
    events.server().emitToClient(SECOND_PLAYER, NAME, 'one')
    events.deliverNetwork()
    expect(first.mock.calls).toEqual([['all']])
    expect(second.mock.calls).toEqual([['all'], ['one']])
  })

  it('does not deliver after unsubscribe', () => {
    const events = bus()
    const listener = vi.fn()
    const unsubscribe = events.server().onFromClient(NAME, listener)
    events.client(FIRST_PLAYER).emitToServer(NAME, 1)
    unsubscribe()
    events.deliverNetwork()
    expect(listener).not.toHaveBeenCalled()
  })

  it('returns the same transport for the same player and queues replies for the next delivery', () => {
    const events = bus()
    expect(events.client(FIRST_PLAYER)).toBe(events.client(FIRST_PLAYER))
    const replies: unknown[] = []
    events.client(FIRST_PLAYER).onFromServer(OTHER, (payload) => replies.push(payload))
    events.server().onFromClient(NAME, () => events.server().emitToClient(FIRST_PLAYER, OTHER, 'reply'))
    events.client(FIRST_PLAYER).emitToServer(NAME, 1)
    events.deliverNetwork()
    expect(replies).toEqual([])
    expect(events.pendingNetwork()).toBe(1)
    events.deliverNetwork()
    expect(replies).toEqual(['reply'])
  })

  it('keeps the same listener registered twice as two subscriptions', () => {
    const events = bus()
    const listener = vi.fn()
    const first = events.server().onFromClient(NAME, listener)
    events.server().onFromClient(NAME, listener)
    first()
    events.client(FIRST_PLAYER).emitToServer(NAME, 1)
    events.deliverNetwork()
    expect(listener).toHaveBeenCalledOnce()
  })

  it('delivers the rest of the batch when a listener throws, then rethrows', () => {
    const events = bus()
    const received: unknown[] = []
    events.server().onFromClient(NAME, (payload) => {
      if (payload === BAD) throw new Error('listener failed')
      received.push(payload)
    })
    const sibling = vi.fn()
    events.server().onFromClient(NAME, sibling)
    events.client(FIRST_PLAYER).emitToServer(NAME, BAD)
    events.client(FIRST_PLAYER).emitToServer(NAME, 'good')
    expect(() => events.deliverNetwork()).toThrow('listener failed')
    expect(received).toEqual(['good'])
    expect(sibling).toHaveBeenCalledTimes(QUEUED)
    expect(events.pendingNetwork()).toBe(0)
  })

  it('drops a delivery to an unknown target and ALL_PLAYERS without clients', () => {
    const events = bus()
    events.server().emitToClient(SECOND_PLAYER, NAME, 1)
    events.server().emitToClient(ALL_PLAYERS, NAME, 1)
    expect(events.pendingNetwork()).toBe(1)
    expect(() => events.deliverNetwork()).not.toThrow()
    expect(events.pendingNetwork()).toBe(0)
  })

  it('queues ten thousand emissions without copying the queue', () => {
    const events = bus()
    const count = 10_000
    for (let step = 0; step < count; step += 1) events.client(FIRST_PLAYER).emitToServer(NAME, step)
    expect(events.pendingNetwork()).toBe(count)
  })
})

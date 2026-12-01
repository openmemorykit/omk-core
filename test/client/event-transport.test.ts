import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFivemClientTransport } from '../../src/client/event-transport'
import { RejectionReason, type RejectedEvent } from '../../src/shared/events'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

type Handler = (payload: unknown) => void

const NAME = 'omk:test'
const PAYLOAD = { value: 1 }
const OTHER_RESOURCE = 'other_resource'
const FLOOD = 100
const TWO_LINES = 2
const MINUTE_MS = 60_000

describe('createFivemClientTransport', () => {
  let recorder: NativeRecorder | null = null
  const handlers: Handler[] = []
  let invokingResource: string | null | undefined
  let gameTimer = 0

  afterEach(() => {
    recorder?.restore()
    recorder = null
    handlers.length = 0
    invokingResource = undefined
    gameTimer = 0
    vi.restoreAllMocks()
  })

  function install(): void {
    recorder = installNatives({
      emit: () => undefined,
      emitNet: () => undefined,
      on: (_name: string, handler: Handler) => handlers.push(handler),
      onNet: (_name: string, handler: Handler) => handlers.push(handler),
      removeEventListener: () => undefined,
      GetInvokingResource: () => invokingResource,
      GetGameTimer: () => gameTimer,
    })
  }

  it('maps emitLocal to emit and emitToServer to emitNet', () => {
    install()
    const transport = createFivemClientTransport()
    transport.emitLocal(NAME, PAYLOAD)
    transport.emitToServer(NAME, PAYLOAD)
    expect(recorder?.callsOf('emit')).toEqual([[NAME, PAYLOAD]])
    expect(recorder?.callsOf('emitNet')).toEqual([[NAME, PAYLOAD]])
  })

  it('registers onLocal with on and onFromServer with onNet', () => {
    install()
    const transport = createFivemClientTransport()
    const local = vi.fn()
    const remote = vi.fn()
    transport.onLocal(NAME, local)
    transport.onFromServer(NAME, remote)
    expect(recorder?.callsOf('on').map(([name]) => name)).toEqual([NAME])
    expect(recorder?.callsOf('onNet').map(([name]) => name)).toEqual([NAME])
    handlers[0]?.(PAYLOAD)
    handlers[1]?.(PAYLOAD)
    expect(local).toHaveBeenCalledExactlyOnceWith(PAYLOAD)
    expect(remote).toHaveBeenCalledExactlyOnceWith(PAYLOAD)
  })

  it('removes the exact registered handler on unsubscribe', () => {
    install()
    const transport = createFivemClientTransport()
    const unsubscribe = transport.onFromServer(NAME, vi.fn())
    expect(recorder?.callsOf('removeEventListener')).toEqual([])
    unsubscribe()
    expect(recorder?.callsOf('removeEventListener')).toEqual([[NAME, handlers[0]]])
  })

  it('keeps two subscriptions of the same listener independent', () => {
    install()
    const transport = createFivemClientTransport()
    const listener = vi.fn()
    const first = transport.onLocal(NAME, listener)
    transport.onLocal(NAME, listener)
    first()
    expect(recorder?.callsOf('removeEventListener')).toEqual([[NAME, handlers[0]]])
    expect(handlers[0]).not.toBe(handlers[1])
  })

  describe('an event from the server triggered locally by a resource', () => {
    it.each([[OTHER_RESOURCE], ['omk_ui']])('never reaches the listener when the invoking resource is %s', (resource) => {
      install()
      invokingResource = resource
      const listener = vi.fn()
      createFivemClientTransport(() => undefined).onFromServer(NAME, listener)
      handlers[0]?.(PAYLOAD)
      expect(listener).not.toHaveBeenCalled()
    })

    it('is reported as a source rejection, distinct from a shape rejection', () => {
      install()
      invokingResource = OTHER_RESOURCE
      const rejected: RejectedEvent[] = []
      createFivemClientTransport((event) => rejected.push(event)).onFromServer(NAME, vi.fn())
      handlers[0]?.(PAYLOAD)
      expect(rejected).toEqual([{ name: NAME, source: null, paths: [''], reason: RejectionReason.Source }])
    })

    it.each([[undefined], [null], ['']])('reaches the listener when the invoking resource is empty (%s), as a network event does', (resource) => {
      install()
      invokingResource = resource
      const listener = vi.fn()
      const rejected: RejectedEvent[] = []
      createFivemClientTransport((event) => rejected.push(event)).onFromServer(NAME, listener)
      handlers[0]?.(PAYLOAD)
      expect(listener).toHaveBeenCalledExactlyOnceWith(PAYLOAD)
      expect(rejected).toEqual([])
    })

    it('does not filter onLocal, which is meant to be triggered locally', () => {
      install()
      invokingResource = OTHER_RESOURCE
      const listener = vi.fn()
      createFivemClientTransport(() => undefined).onLocal(NAME, listener)
      handlers[0]?.(PAYLOAD)
      expect(listener).toHaveBeenCalledExactlyOnceWith(PAYLOAD)
    })

    it('stays silent and keeps ignoring when the rejection handler throws', () => {
      install()
      invokingResource = OTHER_RESOURCE
      const listener = vi.fn()
      createFivemClientTransport(() => {
        throw new Error('handler failed')
      }).onFromServer(NAME, listener)
      expect(() => handlers[0]?.(PAYLOAD)).not.toThrow()
      expect(listener).not.toHaveBeenCalled()
    })

    it('does not deliver without a handler given, and writes the rejection to the console', () => {
      install()
      invokingResource = OTHER_RESOURCE
      const print = vi.spyOn(console, 'log').mockImplementation(() => undefined)
      const listener = vi.fn()
      createFivemClientTransport().onFromServer(NAME, listener)
      expect(() => handlers[0]?.(PAYLOAD)).not.toThrow()
      expect(listener).not.toHaveBeenCalled()
      expect(print).toHaveBeenCalledTimes(1)
      expect(print.mock.calls[0]?.[0]).toContain(NAME)
    })

    it('neutralises the colour codes and line breaks of an event name in the console line', () => {
      install()
      invokingResource = OTHER_RESOURCE
      const print = vi.spyOn(console, 'log').mockImplementation(() => undefined)
      createFivemClientTransport().onFromServer('omk:^1forged\nline', vi.fn())
      handlers[0]?.(PAYLOAD)
      expect(print.mock.calls[0]?.[0]).toContain('omk:^ 1forged line')
    })

    it('writes one console line for 100 rejections of the same event within a minute, then another a minute later', () => {
      install()
      invokingResource = OTHER_RESOURCE
      const print = vi.spyOn(console, 'log').mockImplementation(() => undefined)
      createFivemClientTransport().onFromServer(NAME, vi.fn())
      for (let count = 0; count < FLOOD; count += 1) handlers[0]?.(PAYLOAD)
      expect(print).toHaveBeenCalledTimes(1)
      gameTimer = MINUTE_MS
      handlers[0]?.(PAYLOAD)
      expect(print).toHaveBeenCalledTimes(TWO_LINES)
    })

    it('leaves a given handler in charge and writes nothing to the console', () => {
      install()
      invokingResource = OTHER_RESOURCE
      const print = vi.spyOn(console, 'log').mockImplementation(() => undefined)
      createFivemClientTransport(() => undefined).onFromServer(NAME, vi.fn())
      handlers[0]?.(PAYLOAD)
      expect(print).not.toHaveBeenCalled()
    })
  })
})

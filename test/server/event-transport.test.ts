import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFivemServerTransport } from '../../src/server/event-transport'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

type Handler = (payload: unknown) => void

const NAME = 'omk:test'
const PAYLOAD = { value: 1 }
const TARGET = 12
const FIRST_SOURCE = 4
const SECOND_SOURCE = 8
const SOURCE_NAME = 'source'

describe('createFivemServerTransport', () => {
  let recorder: NativeRecorder | null = null
  const handlers: Handler[] = []

  afterEach(() => {
    recorder?.restore()
    Reflect.deleteProperty(globalThis, SOURCE_NAME)
    recorder = null
    handlers.length = 0
  })

  function install(): void {
    recorder = installNatives({
      emit: () => undefined,
      emitNet: () => undefined,
      on: (_name: string, handler: Handler) => handlers.push(handler),
      onNet: (_name: string, handler: Handler) => handlers.push(handler),
      removeEventListener: () => undefined,
    })
  }

  it('maps emitLocal to emit and emitToClient to emitNet(name, target, payload)', () => {
    install()
    const transport = createFivemServerTransport()
    transport.emitLocal(NAME, PAYLOAD)
    transport.emitToClient(TARGET, NAME, PAYLOAD)
    expect(recorder?.callsOf('emit')).toEqual([[NAME, PAYLOAD]])
    expect(recorder?.callsOf('emitNet')).toEqual([[NAME, TARGET, PAYLOAD]])
  })

  it('reads the source global at call time', () => {
    install()
    const transport = createFivemServerTransport()
    const listener = vi.fn()
    transport.onFromClient(NAME, listener)
    Reflect.set(globalThis, SOURCE_NAME, FIRST_SOURCE)
    handlers[0]?.(PAYLOAD)
    Reflect.set(globalThis, SOURCE_NAME, SECOND_SOURCE)
    handlers[0]?.(PAYLOAD)
    expect(listener.mock.calls).toEqual([[PAYLOAD, FIRST_SOURCE], [PAYLOAD, SECOND_SOURCE]])
  })

  it('registers onLocal with on and onFromClient with onNet, and removes on unsubscribe', () => {
    install()
    const transport = createFivemServerTransport()
    transport.onLocal(NAME, vi.fn())()
    transport.onFromClient(NAME, vi.fn())()
    expect(recorder?.callsOf('on').map(([name]) => name)).toEqual([NAME])
    expect(recorder?.callsOf('onNet').map(([name]) => name)).toEqual([NAME])
    expect(recorder?.callsOf('removeEventListener')).toEqual([[NAME, handlers[0]], [NAME, handlers[1]]])
  })

  it.each([undefined, '', Number.NaN])('hands a non-player source %s to the facade as a refusable number', (value) => {
    install()
    const transport = createFivemServerTransport()
    const listener = vi.fn()
    transport.onFromClient(NAME, listener)
    Reflect.set(globalThis, SOURCE_NAME, value)
    handlers[0]?.(PAYLOAD)
    const [[, received]] = listener.mock.calls as [[unknown, number]]
    expect(Number.isInteger(received) && received >= 1).toBe(false)
  })

  it('does not throw when the source global is absent', () => {
    install()
    const transport = createFivemServerTransport()
    const listener = vi.fn()
    transport.onFromClient(NAME, listener)
    expect(() => handlers[0]?.(PAYLOAD)).not.toThrow()
    expect(listener).toHaveBeenCalledOnce()
  })
})

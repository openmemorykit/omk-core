import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFivemClientTransport } from '../../src/client/event-transport'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

type Handler = (payload: unknown) => void

const NAME = 'omk:test'
const PAYLOAD = { value: 1 }

describe('createFivemClientTransport', () => {
  let recorder: NativeRecorder | null = null
  const handlers: Handler[] = []

  afterEach(() => {
    recorder?.restore()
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
})

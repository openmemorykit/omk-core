import type { ServerEventTransport, Unsubscribe } from '../shared/events'

type Registration = (name: string, handler: (payload: unknown) => void) => void

function subscribe(register: Registration, name: string, handler: (payload: unknown) => void): Unsubscribe {
  register(name, handler)
  return () => removeEventListener(name, handler)
}

export function createFivemServerTransport(): ServerEventTransport {
  return {
    emitLocal: (name, payload) => emit(name, payload),
    emitToClient: (target, name, payload) => emitNet(name, target, payload),
    onLocal: (name, listener) => subscribe(on, name, (payload) => listener(payload)),
    onFromClient: (name, listener) => subscribe(onNet, name, (payload) => listener(payload, Number((globalThis as { readonly source?: unknown }).source))),
  }
}

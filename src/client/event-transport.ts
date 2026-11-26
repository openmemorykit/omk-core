import type { ClientEventTransport, Unsubscribe } from '../shared/events'

type Registration = (name: string, handler: (payload: unknown) => void) => void

function subscribe(register: Registration, name: string, listener: (payload: unknown) => void): Unsubscribe {
  const handler = (payload: unknown): void => listener(payload)
  register(name, handler)
  return () => removeEventListener(name, handler)
}

export function createFivemClientTransport(): ClientEventTransport {
  return {
    emitLocal: (name, payload) => emit(name, payload),
    emitToServer: (name, payload) => emitNet(name, payload),
    onLocal: (name, listener) => subscribe(on, name, listener),
    onFromServer: (name, listener) => subscribe(onNet, name, listener),
  }
}

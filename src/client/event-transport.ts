import { reportRejection, RejectionReason, ROOT_PATH, type ClientEventTransport, type RejectionHandler, type Unsubscribe } from '../shared/events'
import { createRejectionLog } from '../shared/rejection-log'

type Registration = (name: string, handler: (payload: unknown) => void) => void

function subscribe(register: Registration, name: string, listener: (payload: unknown) => void): Unsubscribe {
  const handler = (payload: unknown): void => listener(payload)
  register(name, handler)
  return () => removeEventListener(name, handler)
}

function wasTriggeredByAResource(): boolean {
  const invokingResource: unknown = GetInvokingResource()
  return typeof invokingResource === 'string' && invokingResource.length > 0
}

function ignoringLocalTriggers(name: string, listener: (payload: unknown) => void, onRejected: RejectionHandler): (payload: unknown) => void {
  return (payload) => {
    if (!wasTriggeredByAResource()) {
      listener(payload)
      return
    }
    reportRejection(onRejected, { name, source: null, paths: [ROOT_PATH], reason: RejectionReason.Source })
  }
}

function consoleRejectionLog(): RejectionHandler {
  return createRejectionLog((line) => console.log(line), { now: () => GetGameTimer() })
}

export function createFivemClientTransport(onRejected: RejectionHandler = consoleRejectionLog()): ClientEventTransport {
  return {
    emitLocal: (name, payload) => emit(name, payload),
    emitToServer: (name, payload) => emitNet(name, payload),
    onLocal: (name, listener) => subscribe(on, name, listener),
    onFromServer: (name, listener) => subscribe(onNet, name, ignoringLocalTriggers(name, listener, onRejected)),
  }
}

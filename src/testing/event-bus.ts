import type { ClientEventTransport, ServerEventTransport, Unsubscribe } from '../shared/events'
import { ALL_PLAYERS } from '../shared/events'
import type { SerializationFake } from './serialization'

export interface EventBus {
  client(playerSource: number): ClientEventTransport
  server(): ServerEventTransport
  deliverNetwork(): void
  pendingNetwork(): number
}

const NO_SOURCE = 0

type Listener = (payload: unknown, source: number) => void
type Registry = Map<string, Set<Listener>>

function register(registry: Registry, name: string, listener: Listener): Unsubscribe {
  const listeners = registry.get(name) ?? new Set<Listener>()
  registry.set(name, listeners)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function runAll(actions: readonly (() => void)[]): void {
  const failures: unknown[] = []
  actions.forEach((action) => {
    try {
      action()
    } catch (failure) {
      failures.push(failure)
    }
  })
  if (failures.length > 0) throw failures[0]
}

function notify(registry: Registry, name: string, payload: unknown, source: number): void {
  runAll([...(registry.get(name) ?? [])].map((listener) => () => listener(payload, source)))
}

interface ClientSide {
  readonly transport: ClientEventTransport
  readonly local: Registry
  readonly fromServer: Registry
}

type Enqueue = (delivery: () => void) => void

function createClientSide(playerSource: number, serialization: SerializationFake, fromClient: Registry, enqueue: Enqueue): ClientSide {
  const local: Registry = new Map()
  const fromServer: Registry = new Map()
  const transport: ClientEventTransport = {
    emitLocal: (name, payload) => notify(local, name, serialization.cross(payload), playerSource),
    emitToServer: (name, payload) => {
      const crossed = serialization.cross(payload)
      enqueue(() => notify(fromClient, name, crossed, playerSource))
    },
    onLocal: (name, listener) => register(local, name, (payload) => listener(payload)),
    onFromServer: (name, listener) => register(fromServer, name, (payload) => listener(payload)),
  }
  return { transport, local, fromServer }
}

function createServerTransport(serialization: SerializationFake, serverLocal: Registry, fromClient: Registry, clients: ReadonlyMap<number, ClientSide>, enqueue: Enqueue): ServerEventTransport {
  return {
    emitLocal: (name, payload) => notify(serverLocal, name, serialization.cross(payload), NO_SOURCE),
    emitToClient: (target, name, payload) => {
      const targets = target === ALL_PLAYERS ? [...clients.keys()] : [target]
      targets.forEach((playerSource) => {
        const crossed = serialization.cross(payload)
        enqueue(() => {
          const side = clients.get(playerSource)
          if (side !== undefined) notify(side.fromServer, name, crossed, NO_SOURCE)
        })
      })
    },
    onLocal: (name, listener) => register(serverLocal, name, (payload) => listener(payload)),
    onFromClient: (name, listener) => register(fromClient, name, (payload, source) => listener(payload, source)),
  }
}

export function createEventBus(serialization: SerializationFake): EventBus {
  const serverLocal: Registry = new Map()
  const fromClient: Registry = new Map()
  const clients = new Map<number, ClientSide>()
  const queue: (() => void)[] = []
  const enqueue: Enqueue = (delivery) => {
    queue.push(delivery)
  }
  const server = createServerTransport(serialization, serverLocal, fromClient, clients, enqueue)
  const clientSide = (playerSource: number): ClientSide => {
    const existing = clients.get(playerSource)
    if (existing !== undefined) return existing
    const created = createClientSide(playerSource, serialization, fromClient, enqueue)
    clients.set(playerSource, created)
    return created
  }
  return {
    client: (playerSource) => clientSide(playerSource).transport,
    server: () => server,
    deliverNetwork() {
      runAll(queue.splice(0))
    },
    pendingNetwork: () => queue.length,
  }
}

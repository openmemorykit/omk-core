import * as v from 'valibot'
import { inspectShape, type ShapeLimits } from './payload-shape'
import { isPlayerSource } from './player-source'
import type { ValueOf } from './value-of'

export type Unsubscribe = () => void
export type EventSchemas = Readonly<Record<string, v.GenericSchema>>
export type EventName<Schemas extends EventSchemas> = keyof Schemas & string

export const ALL_PLAYERS = -1

export const RejectionReason = { Shape: 'shape', Source: 'source' } as const
export type RejectionReason = ValueOf<typeof RejectionReason>

export interface RejectedEvent {
  readonly name: string
  readonly source: number | null
  readonly paths: readonly string[]
  readonly reason: RejectionReason
}

export interface ClientEventTransport {
  emitLocal(name: string, payload: unknown): void
  emitToServer(name: string, payload: unknown): void
  onLocal(name: string, listener: (payload: unknown) => void): Unsubscribe
  onFromServer(name: string, listener: (payload: unknown) => void): Unsubscribe
}

export interface ServerEventTransport {
  emitLocal(name: string, payload: unknown): void
  emitToClient(target: number, name: string, payload: unknown): void
  onLocal(name: string, listener: (payload: unknown) => void): Unsubscribe
  onFromClient(name: string, listener: (payload: unknown, source: number) => void): Unsubscribe
}

export interface ClientEvents<Schemas extends EventSchemas> {
  emitLocal<Name extends EventName<Schemas>>(name: Name, payload: v.InferInput<Schemas[Name]>): void
  emitToServer<Name extends EventName<Schemas>>(name: Name, payload: v.InferInput<Schemas[Name]>): void
  onLocal<Name extends EventName<Schemas>>(name: Name, listener: (payload: v.InferOutput<Schemas[Name]>) => void): Unsubscribe
  onFromServer<Name extends EventName<Schemas>>(name: Name, listener: (payload: v.InferOutput<Schemas[Name]>) => void): Unsubscribe
}

export interface ServerEvents<Schemas extends EventSchemas> {
  emitLocal<Name extends EventName<Schemas>>(name: Name, payload: v.InferInput<Schemas[Name]>): void
  emitToClient<Name extends EventName<Schemas>>(target: number, name: Name, payload: v.InferInput<Schemas[Name]>): void
  onLocal<Name extends EventName<Schemas>>(name: Name, listener: (payload: v.InferOutput<Schemas[Name]>) => void): Unsubscribe
  onFromClient<Name extends EventName<Schemas>>(name: Name, listener: (payload: v.InferOutput<Schemas[Name]>, source: number) => void): Unsubscribe
}

export type RejectionHandler = (rejected: RejectedEvent) => void

const SHAPE_LIMITS: ShapeLimits = { maxDepth: 16, maxNodes: 131_072 }
export const ROOT_PATH = ''
const FIRST_PATH = 0
export const EVENT_REJECTION_MAX_PATHS = 20
export const EVENT_REJECTION_PATH_MAX_LENGTH = 256

interface Accepted {
  readonly value: unknown
}

type Guard = (payload: unknown, source: number | null) => Accepted | null

function pathsOf(issues: readonly v.BaseIssue<unknown>[]): readonly string[] {
  const paths = new Set<string>()
  for (const issue of issues) {
    if (paths.size >= EVENT_REJECTION_MAX_PATHS) break
    paths.add((v.getDotPath(issue) ?? ROOT_PATH).slice(FIRST_PATH, EVENT_REJECTION_PATH_MAX_LENGTH))
  }
  return [...paths]
}

export function reportRejection(onRejected: RejectionHandler, rejected: RejectedEvent): void {
  try {
    onRejected(rejected)
  } catch {
    return
  }
}

function createGuard(schemas: EventSchemas, name: string, onRejected: RejectionHandler): Guard {
  const schema = schemas[name]
  if (schema === undefined) throw new RangeError(`Unknown event ${name}`)
  return (payload, source) => {
    if (!inspectShape(payload, SHAPE_LIMITS).ok) {
      reportRejection(onRejected, { name, source, paths: [ROOT_PATH], reason: RejectionReason.Shape })
      return null
    }
    const parsed = v.safeParse(schema, payload, { abortEarly: true })
    if (parsed.success) return { value: parsed.output }
    reportRejection(onRejected, { name, source, paths: pathsOf(parsed.issues), reason: RejectionReason.Shape })
    return null
  }
}

function guardedListener<Output>(guard: Guard, listener: (payload: Output) => void): (payload: unknown) => void {
  return (payload) => {
    const accepted = guard(payload, null)
    if (accepted !== null) listener(accepted.value as Output)
  }
}

export function createClientEvents<Schemas extends EventSchemas>(schemas: Schemas, transport: ClientEventTransport, onRejected: RejectionHandler): ClientEvents<Schemas> {
  return {
    emitLocal: (name, payload) => transport.emitLocal(name, payload),
    emitToServer: (name, payload) => transport.emitToServer(name, payload),
    onLocal: (name, listener) => transport.onLocal(name, guardedListener(createGuard(schemas, name, onRejected), listener)),
    onFromServer: (name, listener) => transport.onFromServer(name, guardedListener(createGuard(schemas, name, onRejected), listener)),
  }
}

export function createServerEvents<Schemas extends EventSchemas>(schemas: Schemas, transport: ServerEventTransport, onRejected: RejectionHandler): ServerEvents<Schemas> {
  return {
    emitLocal: (name, payload) => transport.emitLocal(name, payload),
    emitToClient: (target, name, payload) => transport.emitToClient(target, name, payload),
    onLocal: (name, listener) => transport.onLocal(name, guardedListener(createGuard(schemas, name, onRejected), listener)),
    onFromClient: (name, listener) => {
      const guard = createGuard(schemas, name, onRejected)
      return transport.onFromClient(name, (payload, source) => {
        if (!isPlayerSource(source)) {
          reportRejection(onRejected, { name, source: null, paths: [ROOT_PATH], reason: RejectionReason.Source })
          return
        }
        const accepted = guard(payload, source)
        if (accepted !== null) listener(accepted.value, source)
      })
    },
  }
}

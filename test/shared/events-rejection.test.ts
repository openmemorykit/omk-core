import * as v from 'valibot'
import { describe, expect, it } from 'vitest'
import {
  createServerEvents,
  EVENT_REJECTION_PATH_MAX_LENGTH,
  EVENT_REJECTION_MAX_PATHS,
  type RejectedEvent,
  type ServerEventTransport,
} from '../../src/shared/events'

const PLAYER_SOURCE = 7
const ELEMENTS = 131_000
const WARM_UPS = 3
const BUDGET_MS = 60
const LONG_KEY_FACTOR = 100
const NAMES = 'names'
const TABLE = 'table'

const schemas = {
  [NAMES]: v.object({ names: v.array(v.string()) }),
  [TABLE]: v.record(v.string(), v.number()),
}

type Listener = (payload: unknown, source: number) => void

function serverWith(onRejected: (event: RejectedEvent) => void): { readonly deliver: (name: string, payload: unknown) => void } {
  const listeners = new Map<string, Listener>()
  const transport: ServerEventTransport = {
    emitLocal: () => undefined,
    emitToClient: () => undefined,
    onLocal: () => () => undefined,
    onFromClient: (name, listener) => {
      listeners.set(name, listener)
      return () => listeners.delete(name)
    },
  }
  const events = createServerEvents(schemas, transport, onRejected)
  events.onFromClient(NAMES, () => undefined)
  events.onFromClient(TABLE, () => undefined)
  return { deliver: (name, payload) => listeners.get(name)?.(payload, PLAYER_SOURCE) }
}

describe('event rejection reports', () => {
  it('rejects 131 000 wrong elements with a bounded report within budget', () => {
    const rejected: RejectedEvent[] = []
    const server = serverWith((event) => rejected.push(event))
    const payload = { names: Array.from({ length: ELEMENTS }, (_, index) => index) }
    for (let warm = 0; warm < WARM_UPS; warm += 1) server.deliver(NAMES, payload)
    rejected.length = 0
    const started = Date.now()
    server.deliver(NAMES, payload)
    const elapsed = Date.now() - started
    expect(rejected).toHaveLength(1)
    expect(rejected[0]?.paths.length).toBeLessThanOrEqual(EVENT_REJECTION_MAX_PATHS)
    expect(elapsed).toBeLessThan(BUDGET_MS)
  })

  it('truncates a long offending key in the reported path', () => {
    const rejected: RejectedEvent[] = []
    const server = serverWith((event) => rejected.push(event))
    server.deliver(TABLE, { ['k'.repeat(EVENT_REJECTION_PATH_MAX_LENGTH * LONG_KEY_FACTOR)]: 'x' })
    const paths = rejected[0]?.paths ?? []
    expect(paths.length).toBeGreaterThan(0)
    for (const path of paths) expect(path.length).toBeLessThanOrEqual(EVENT_REJECTION_PATH_MAX_LENGTH)
  })
})

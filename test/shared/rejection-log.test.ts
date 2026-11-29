import { describe, expect, it } from 'vitest'
import { RejectionReason, type RejectedEvent } from '../../src/shared/events'
import { PRINTABLE_MAX_LENGTH } from '../../src/shared/printable'
import { ONE_LINE_PER_OPERATION_INTERVAL_MS } from '../../src/shared/rate-limit'
import { createRejectionLog } from '../../src/shared/rejection-log'
import { createManualClock } from '../../src/testing/manual-clock'

const NAME = 'omk_access:request'
const OTHER_NAME = 'omk_access:status'
const FLOOD = 100
const TWO_LINES = 2
const SOURCE_IN_LINE = 12
const FAR_PAST_LIMIT = 3

function rejection(overrides: Partial<RejectedEvent> = {}): RejectedEvent {
  return { name: NAME, source: null, paths: ['items.0'], reason: RejectionReason.Shape, ...overrides }
}

function logWith(): { readonly lines: string[]; readonly clock: ReturnType<typeof createManualClock>; readonly log: (rejected: RejectedEvent) => void } {
  const lines: string[] = []
  const clock = createManualClock(0)
  return { lines, clock, log: createRejectionLog((line) => lines.push(line), clock) }
}

describe('createRejectionLog', () => {
  it('prints one line for 100 rejections of the same event within a minute', () => {
    const { lines, log } = logWith()
    for (let count = 0; count < FLOOD; count += 1) log(rejection())
    expect(lines).toHaveLength(1)
  })

  it('prints one line per event name', () => {
    const { lines, log } = logWith()
    log(rejection())
    log(rejection({ name: OTHER_NAME }))
    log(rejection())
    expect(lines).toHaveLength(TWO_LINES)
  })

  it('prints again once a minute has passed, to the millisecond', () => {
    const { lines, clock, log } = logWith()
    log(rejection())
    clock.advance(ONE_LINE_PER_OPERATION_INTERVAL_MS - 1)
    log(rejection())
    expect(lines).toHaveLength(1)
    clock.advance(1)
    log(rejection())
    expect(lines).toHaveLength(TWO_LINES)
  })

  it('names the event, the reason, the source and the paths', () => {
    const { lines, log } = logWith()
    log(rejection({ source: SOURCE_IN_LINE, paths: ['a.b', 'c'], reason: RejectionReason.Source }))
    expect(lines[0]).toContain(NAME)
    expect(lines[0]).toContain(RejectionReason.Source)
    expect(lines[0]).toContain(String(SOURCE_IN_LINE))
    expect(lines[0]).toContain('a.b')
    expect(lines[0]).toContain('c')
  })

  it('prints a line that does not name a source when the rejection has none', () => {
    const { lines, log } = logWith()
    log(rejection({ source: null }))
    expect(lines[0]).not.toContain('null')
  })

  it('neutralises colour codes and line breaks in the event name', () => {
    const { lines, log } = logWith()
    log(rejection({ name: '^1evil\nforged line' }))
    expect(lines).toHaveLength(1)
    expect(lines[0]).not.toContain('\n')
    expect(lines[0]).not.toContain('^1')
  })

  it('neutralises colour codes and line breaks in the paths', () => {
    const { lines, log } = logWith()
    log(rejection({ paths: ['^2red', 'two\nlines'] }))
    expect(lines[0]).not.toContain('\n')
    expect(lines[0]).not.toContain('^2')
  })

  it('counts two names that only differ by what printable neutralises as one event', () => {
    const { lines, log } = logWith()
    log(rejection({ name: 'same\nname' }))
    log(rejection({ name: 'same\rname' }))
    expect(lines).toHaveLength(1)
  })

  it('cuts a very long event name', () => {
    const { lines, log } = logWith()
    log(rejection({ name: 'n'.repeat(PRINTABLE_MAX_LENGTH * FAR_PAST_LIMIT) }))
    expect(lines[0]).not.toContain('n'.repeat(PRINTABLE_MAX_LENGTH + 1))
  })
})

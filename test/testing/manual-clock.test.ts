import { describe, expect, it } from 'vitest'
import { createManualClock } from '../../src/testing/manual-clock'

const START = 1000
const STEP = 250

describe('createManualClock', () => {
  it('starts at zero by default and at the given time otherwise', () => {
    expect(createManualClock().now()).toBe(0)
    expect(createManualClock(START).now()).toBe(START)
  })

  it('moves forward by the advanced amount', () => {
    const clock = createManualClock(START)
    clock.advance(STEP)
    clock.advance(STEP)
    expect(clock.now()).toBe(START + STEP + STEP)
  })

  it('does not move on its own', () => {
    const clock = createManualClock()
    expect(clock.now()).toBe(clock.now())
  })

  it('refuses to go back or to advance by a non-finite amount', () => {
    const clock = createManualClock(START)
    expect(() => clock.advance(-1)).toThrow(RangeError)
    expect(() => clock.advance(Number.NaN)).toThrow(RangeError)
    expect(() => clock.advance(Number.POSITIVE_INFINITY)).toThrow(RangeError)
    expect(clock.now()).toBe(START)
  })
})

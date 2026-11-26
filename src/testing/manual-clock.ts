export interface ManualClock {
  now(): number
  advance(milliseconds: number): void
}

export function createManualClock(startAt = 0): ManualClock {
  let current = startAt
  return {
    now: () => current,
    advance(milliseconds) {
      if (!Number.isFinite(milliseconds) || milliseconds < 0) throw new RangeError(`Cannot advance the clock by ${milliseconds}`)
      current += milliseconds
    },
  }
}

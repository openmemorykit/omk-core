import { describe, expect, it } from 'vitest'
import { findIdentifier, IdentifierType, parsePlayerIdentifier } from '../../src/shared/player-identifier'
import { CONSOLE_SOURCE, isPlayerSource } from '../../src/shared/player-source'

const WORST_CASE_LENGTH = 10_000
const PASSES = 100
const HALF = 2
const LARGE_SOURCE = 65_535
const FRACTION = 1.5
const BUDGET_MS = 1

describe('parsePlayerIdentifier', () => {
  it('splits type and value', () => {
    expect(parsePlayerIdentifier('license:abc')).toEqual({ type: 'license', value: 'abc' })
  })

  it('keeps colons inside the value', () => {
    expect(parsePlayerIdentifier('ip:1:2')).toEqual({ type: 'ip', value: '1:2' })
  })

  it.each(['license', ':abc', 'license:', '', ':'])('returns null for %j', (raw) => {
    expect(parsePlayerIdentifier(raw)).toBeNull()
  })

  it('stays fast on a 10 000 character input', () => {
    const inputs = [`${'a'.repeat(WORST_CASE_LENGTH)}`, `a:${'b:'.repeat(WORST_CASE_LENGTH / HALF)}`, ':'.repeat(WORST_CASE_LENGTH)]
    inputs.forEach((input) => parsePlayerIdentifier(input))
    const start = Date.now()
    for (let pass = 0; pass < PASSES; pass += 1) inputs.forEach((input) => parsePlayerIdentifier(input))
    expect((Date.now() - start) / (PASSES * inputs.length)).toBeLessThan(BUDGET_MS)
  })
})

describe('findIdentifier', () => {
  it('matches the type strictly', () => {
    expect(findIdentifier(['license2:x', 'license:y'], IdentifierType.License)).toBe('license:y')
    expect(findIdentifier(['license2:x', 'license:y'], IdentifierType.License2)).toBe('license2:x')
  })

  it('returns null when absent or malformed', () => {
    expect(findIdentifier(['discord:1', 'garbage'], IdentifierType.Steam)).toBeNull()
    expect(findIdentifier([], IdentifierType.Steam)).toBeNull()
  })
})

describe('isPlayerSource', () => {
  it.each([1, HALF, LARGE_SOURCE])('accepts %s', (source) => {
    expect(isPlayerSource(source)).toBe(true)
  })

  it.each([CONSOLE_SOURCE, -1, FRACTION, Number.NaN, Infinity, '1', null, undefined])('refuses %s', (source) => {
    expect(isPlayerSource(source)).toBe(false)
  })
})

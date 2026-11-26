import { describe, expect, it } from 'vitest'
import { ConvarBoolean, convarChoice, convarInteger, createConvarSource, readConvar, type ConvarSource } from '../../src/shared/convars'

const NAME = 'omk_test'
const Mode = { Fast: 'fast', Slow: 'slow' } as const
const MINIMUM = 1
const MAXIMUM = 10
const FALLBACK = 5

function sourceOf(raw: string | null): ConvarSource {
  return { read: () => raw }
}

describe('readConvar', () => {
  it.each([null, ''])('returns the fallback without warning when the convar is absent (%s)', (raw) => {
    expect(readConvar(sourceOf(raw), NAME, ConvarBoolean, true)).toEqual({ value: true, warning: null })
  })

  it('parses a boolean', () => {
    expect(readConvar(sourceOf('true'), NAME, ConvarBoolean, false)).toEqual({ value: true, warning: null })
    expect(readConvar(sourceOf('false'), NAME, ConvarBoolean, true)).toEqual({ value: false, warning: null })
  })

  it('falls back with a warning on an unknown boolean word', () => {
    expect(readConvar(sourceOf('yes'), NAME, ConvarBoolean, false)).toEqual({ value: false, warning: { name: NAME, raw: 'yes' } })
  })

  it('accepts an integer inside the bounds, edges included', () => {
    const schema = convarInteger(MINIMUM, MAXIMUM)
    expect(readConvar(sourceOf('1'), NAME, schema, FALLBACK).value).toBe(MINIMUM)
    expect(readConvar(sourceOf('10'), NAME, schema, FALLBACK).value).toBe(MAXIMUM)
  })

  it.each(['0', '11', '1.5', 'abc', '1e1', '-3', ' 4', '99999999999999999999'])('falls back with a warning on integer %s', (raw) => {
    expect(readConvar(sourceOf(raw), NAME, convarInteger(MINIMUM, MAXIMUM), FALLBACK)).toEqual({ value: FALLBACK, warning: { name: NAME, raw } })
  })

  it('accepts a vocabulary member and refuses anything else', () => {
    const schema = convarChoice(Mode)
    expect(readConvar(sourceOf('slow'), NAME, schema, Mode.Fast)).toEqual({ value: Mode.Slow, warning: null })
    expect(readConvar(sourceOf('turbo'), NAME, schema, Mode.Fast)).toEqual({ value: Mode.Fast, warning: { name: NAME, raw: 'turbo' } })
  })

  it('refuses a prototype key as a choice', () => {
    expect(readConvar(sourceOf('toString'), NAME, convarChoice(Mode), Mode.Fast).warning).not.toBeNull()
  })

  it('reads the convar by name', () => {
    const names: string[] = []
    readConvar({ read: (name) => { names.push(name); return null } }, NAME, ConvarBoolean, true)
    expect(names).toEqual([NAME])
  })
})

describe('createConvarSource', () => {
  const SENTINEL_SEEN: string[] = []

  it('passes a sentinel default and maps the sentinel to null', () => {
    SENTINEL_SEEN.length = 0
    const source = createConvarSource((name, fallback) => { SENTINEL_SEEN.push(name, fallback); return fallback })
    expect(source.read(NAME)).toBeNull()
    expect(SENTINEL_SEEN[0]).toBe(NAME)
    expect(SENTINEL_SEEN[1]).not.toBe('')
  })

  it('maps an empty string to null and returns a real value', () => {
    expect(createConvarSource(() => '').read(NAME)).toBeNull()
    expect(createConvarSource(() => 'true').read(NAME)).toBe('true')
  })
})

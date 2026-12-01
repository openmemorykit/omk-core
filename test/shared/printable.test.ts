import { describe, expect, it } from 'vitest'
import { PRINTABLE_MAX_LENGTH, printable } from '../../src/shared/printable'

const EXCESS = 50
const SHORT_LENGTH = 3
const LONG_TEXT_LENGTH = 300
const HIGH_HALF = '\uD83D'
const LOW_HALF = '\uDE00'
const PAIR = HIGH_HALF + LOW_HALF
const PAIRS_IN_CUT = 100

describe('printable text', () => {
  it('turns line breaks and control characters into spaces', () => {
    expect(printable('a\nb\r\nc\td\u0007e')).toBe('a b  c d e')
  })

  it('removes the invisible formatting characters, such as bidirectional controls', () => {
    expect(printable('a\u202Eb\u200Bc\u2066d')).toBe('a b c d')
  })

  it('neutralises the FiveM colour codes', () => {
    expect(printable('^1red ^9 ^x')).toBe('^ 1red ^ 9 ^x')
  })

  it('cuts a text that is too long', () => {
    expect(printable('z'.repeat(PRINTABLE_MAX_LENGTH + EXCESS))).toHaveLength(PRINTABLE_MAX_LENGTH)
  })

  it('cuts at the length given by the caller', () => {
    expect(printable('abcdef', SHORT_LENGTH)).toBe('abc')
  })

  it('cuts a text of 300 characters to 200', () => {
    expect(printable('y'.repeat(LONG_TEXT_LENGTH))).toHaveLength(PRINTABLE_MAX_LENGTH)
  })

  it('turns the line separator and the paragraph separator into spaces', () => {
    expect(printable('a\u2028b\u2029c')).toBe('a b c')
  })

  describe('unpaired surrogate halves', () => {
    it.each([
      ['a lone high half', `a${HIGH_HALF}b`, 'ab'],
      ['a lone low half', `a${LOW_HALF}b`, 'ab'],
      ['a high half at the start', `${HIGH_HALF}ab`, 'ab'],
      ['a low half at the start', `${LOW_HALF}ab`, 'ab'],
      ['a high half at the end', `ab${HIGH_HALF}`, 'ab'],
      ['a low half at the end', `ab${LOW_HALF}`, 'ab'],
      ['two halves in the wrong order', `a${LOW_HALF}${HIGH_HALF}b`, 'ab'],
    ])('removes %s', (_label, text, expected) => {
      expect(printable(text)).toBe(expected)
    })

    it('keeps a complete pair', () => {
      expect(printable(`a${PAIR}b`)).toBe(`a${PAIR}b`)
    })

    it('leaves no half when the cut falls in the middle of a pair', () => {
      expect(printable(`ab${PAIR}`, SHORT_LENGTH)).toBe('ab')
    })

    it('keeps a pair that ends exactly at the cut', () => {
      expect(printable(`a${PAIR}b`, SHORT_LENGTH)).toBe(`a${PAIR}`)
    })

    it('cuts a long text of pairs without leaving a half', () => {
      const result = printable(PAIR.repeat(PRINTABLE_MAX_LENGTH))
      expect(result).toBe(PAIR.repeat(PAIRS_IN_CUT))
    })
  })
  describe('colour codes split by a surrogate half', () => {
    it.each([
      ['a high half', `^${HIGH_HALF}1red`],
      ['a low half', `^${LOW_HALF}1red`],
      ['two halves', `^${LOW_HALF}${HIGH_HALF}1red`],
    ])('never joins a colour code back together across %s', (_label, text) => {
      expect(printable(text)).toBe('^ 1red')
    })

    it('leaves no colour code when the cut falls right after the caret and the half', () => {
      const result = printable(`^${HIGH_HALF}1red`, SHORT_LENGTH - 1)
      expect(result).not.toMatch(/\^\d/)
      expect(result).toBe('^ ')
    })

    it('leaves no colour code when the cut leaves a half at the very end', () => {
      const result = printable(`ab^${PAIR}1`, SHORT_LENGTH)
      expect(result).not.toMatch(/\^\d/)
      expect(result).toBe('ab^')
    })
  })
})

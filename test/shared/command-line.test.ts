import { describe, expect, it } from 'vitest'
import { parseCommandLine } from '../../src/shared/command-line'

const SUBCOMMANDS = ['trace', 'config'] as const

describe('parseCommandLine', () => {
  it('splits the subcommand from its arguments', () => {
    expect(parseCommandLine(['trace', 'on', '3'], SUBCOMMANDS)).toEqual({ subcommand: 'trace', args: ['on', '3'] })
  })

  it('accepts a subcommand without arguments', () => {
    expect(parseCommandLine(['config'], SUBCOMMANDS)).toEqual({ subcommand: 'config', args: [] })
  })

  it.each([[[]], [['unknown', 'on']], [['TRACE']], [['toString']], [['']]])('returns null for %j', (args) => {
    expect(parseCommandLine(args, SUBCOMMANDS)).toBeNull()
  })

  it('does not mutate its input', () => {
    const args = Object.freeze(['trace', 'on'])
    expect(() => parseCommandLine(args, SUBCOMMANDS)).not.toThrow()
  })
})

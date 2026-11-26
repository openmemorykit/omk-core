import { afterEach, describe, expect, it } from 'vitest'
import { createPlayerDirectory } from '../../src/server/players'
import { IdentifierType } from '../../src/shared/player-identifier'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

const FIRST = 3
const SECOND = 5
const NEGATIVE = -2
const LAST_INDEX = 2
const IDENTIFIERS: Readonly<Record<string, readonly string[]>> = { [FIRST]: ['license2:x', 'license:y', 'discord:z'], [SECOND]: [] }

describe('createPlayerDirectory', () => {
  let recorder: NativeRecorder | null = null
  afterEach(() => {
    recorder?.restore()
    recorder = null
  })

  function install(players: readonly string[] = ['3', '5']): void {
    recorder = installNatives({
      GetPlayers: () => players,
      GetNumPlayerIdentifiers: (source: string) => IDENTIFIERS[source]?.length ?? 0,
      GetPlayerIdentifier: (source: string, index: number) => IDENTIFIERS[source]?.[index] ?? null,
    })
  }

  it('turns the string sources of GetPlayers into numbers', () => {
    install()
    expect(createPlayerDirectory().connected()).toEqual([FIRST, SECOND])
  })

  it('drops a source that is not a player', () => {
    install(['3', 'x', '0', String(NEGATIVE)])
    expect(createPlayerDirectory().connected()).toEqual([FIRST])
  })

  it('lists every identifier through the natives, with the source as a string', () => {
    install()
    expect(createPlayerDirectory().identifiers(FIRST)).toEqual(IDENTIFIERS[FIRST])
    expect(recorder?.callsOf('GetNumPlayerIdentifiers')).toEqual([['3']])
    expect(recorder?.callsOf('GetPlayerIdentifier')).toEqual([['3', 0], ['3', 1], ['3', LAST_INDEX]])
  })

  it('finds an identifier by strict type', () => {
    install()
    expect(createPlayerDirectory().identifierOfType(FIRST, IdentifierType.License)).toBe('license:y')
    expect(createPlayerDirectory().identifierOfType(FIRST, IdentifierType.Steam)).toBeNull()
  })

  it('answers nothing for an invalid source without calling a native', () => {
    install()
    expect(createPlayerDirectory().identifiers(Number.NaN)).toEqual([])
    expect(createPlayerDirectory().identifiers(0)).toEqual([])
    expect(recorder?.callsOf('GetNumPlayerIdentifiers')).toEqual([])
  })
})

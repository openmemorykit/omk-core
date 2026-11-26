import { findIdentifier, type IdentifierType } from '../shared/player-identifier'
import { isPlayerSource } from '../shared/player-source'

export interface PlayerDirectory {
  connected(): readonly number[]
  identifiers(source: number): readonly string[]
  identifierOfType(source: number, type: IdentifierType): string | null
}

function identifiersOf(source: number): readonly string[] {
  if (!isPlayerSource(source)) return []
  const target = String(source)
  const count = GetNumPlayerIdentifiers(target)
  return Array.from({ length: count }, (_, index) => GetPlayerIdentifier(target, index)).filter((identifier): identifier is string => typeof identifier === 'string')
}

function connectedSources(): readonly number[] {
  return Array.from({ length: GetNumPlayerIndices() }, (_, index) => Number(GetPlayerFromIndex(index))).filter(isPlayerSource)
}

export function createPlayerDirectory(): PlayerDirectory {
  return {
    connected: () => connectedSources(),
    identifiers: identifiersOf,
    identifierOfType: (source, type) => findIdentifier(identifiersOf(source), type),
  }
}

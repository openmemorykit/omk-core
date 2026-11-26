import type { ValueOf } from './value-of'

export const IdentifierType = { License: 'license', License2: 'license2', Discord: 'discord', Steam: 'steam', Fivem: 'fivem', Xbl: 'xbl', Live: 'live', Ip: 'ip' } as const
export type IdentifierType = ValueOf<typeof IdentifierType>

export interface PlayerIdentifier {
  readonly type: string
  readonly value: string
}

const SEPARATOR = ':'

export function parsePlayerIdentifier(raw: string): PlayerIdentifier | null {
  const separatorIndex = raw.indexOf(SEPARATOR)
  if (separatorIndex < 1 || separatorIndex === raw.length - 1) return null
  return { type: raw.slice(0, separatorIndex), value: raw.slice(separatorIndex + 1) }
}

export function findIdentifier(identifiers: readonly string[], type: IdentifierType): string | null {
  return identifiers.find((raw) => parsePlayerIdentifier(raw)?.type === type) ?? null
}

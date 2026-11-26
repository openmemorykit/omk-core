export const CONSOLE_SOURCE = 0
export const FIRST_PLAYER_SOURCE = 1

export function isPlayerSource(source: unknown): source is number {
  return typeof source === 'number' && Number.isInteger(source) && source >= FIRST_PLAYER_SOURCE
}

import type { ValueOf } from '../shared/value-of'

export const KeyMapper = { Keyboard: 'keyboard' } as const
export type KeyMapper = ValueOf<typeof KeyMapper>

export const SUGGESTION_REMOVAL_DELAY_MS = 500

const PRESS_PREFIX = '+'
const RELEASE_PREFIX = '-'
const REMOVE_SUGGESTION_EVENT = 'chat:removeSuggestion'
const SUGGESTION_PREFIX = '/'

export interface HoldCommand {
  readonly name: string
  readonly description: string
  readonly mapper: KeyMapper
  readonly defaultKey: string
  readonly onPress: () => void
  readonly onRelease: () => void
}

export function registerHoldCommand(command: HoldCommand): void {
  const press = `${PRESS_PREFIX}${command.name}`
  const release = `${RELEASE_PREFIX}${command.name}`
  RegisterCommand(press, () => command.onPress(), false)
  RegisterCommand(release, () => command.onRelease(), false)
  RegisterKeyMapping(press, command.description, command.mapper, command.defaultKey)
  setTimeout(() => {
    TriggerEvent(REMOVE_SUGGESTION_EVENT, `${SUGGESTION_PREFIX}${press}`)
    TriggerEvent(REMOVE_SUGGESTION_EVENT, `${SUGGESTION_PREFIX}${release}`)
  }, SUGGESTION_REMOVAL_DELAY_MS)
}

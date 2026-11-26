import { afterEach, describe, expect, it, vi } from 'vitest'
import { KeyMapper, registerHoldCommand, SUGGESTION_REMOVAL_DELAY_MS } from '../../src/client/commands'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

type Handler = () => void

describe('registerHoldCommand', () => {
  let recorder: NativeRecorder | null = null
  const handlers = new Map<string, Handler>()
  const timers: { readonly callback: () => void; readonly delay: number }[] = []

  afterEach(() => {
    recorder?.restore()
    recorder = null
    handlers.clear()
    timers.length = 0
  })

  function register(onPress: () => void, onRelease: () => void): void {
    recorder = installNatives({
      RegisterCommand: (name: string, handler: Handler) => handlers.set(name, handler),
      RegisterKeyMapping: () => undefined,
      TriggerEvent: () => undefined,
      setTimeout: (callback: () => void, delay: number) => timers.push({ callback, delay }),
    })
    registerHoldCommand({ name: 'n', description: 'Hold', mapper: KeyMapper.Keyboard, defaultKey: 'F7', onPress, onRelease })
  }

  it('registers both states as non restricted commands and one key mapping on the press state', () => {
    register(vi.fn(), vi.fn())
    expect(recorder?.callsOf('RegisterCommand').map(([name, , restricted]) => [name, restricted])).toEqual([['+n', false], ['-n', false]])
    expect(recorder?.callsOf('RegisterKeyMapping')).toEqual([['+n', 'Hold', 'keyboard', 'F7']])
  })

  it('routes press and release to their callbacks', () => {
    const onPress = vi.fn()
    const onRelease = vi.fn()
    register(onPress, onRelease)
    handlers.get('+n')?.()
    expect(onPress).toHaveBeenCalledOnce()
    expect(onRelease).not.toHaveBeenCalled()
    handlers.get('-n')?.()
    expect(onRelease).toHaveBeenCalledOnce()
  })

  it('removes both chat suggestions after the delay, not before', () => {
    register(vi.fn(), vi.fn())
    expect(recorder?.callsOf('TriggerEvent')).toEqual([])
    expect(timers.map((timer) => timer.delay)).toEqual([SUGGESTION_REMOVAL_DELAY_MS])
    timers[0]?.callback()
    expect(recorder?.callsOf('TriggerEvent')).toEqual([['chat:removeSuggestion', '/+n'], ['chat:removeSuggestion', '/-n']])
  })
})

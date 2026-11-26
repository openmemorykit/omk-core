import { afterEach, describe, expect, it } from 'vitest'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

const PRESENT = 'OmkTestPresentNative'
const ABSENT = 'OmkTestAbsentNative'
const OTHER = 'OmkTestOtherNative'
const FIRST = 1
const SECOND = 2
const THIRD = 4
const FOURTH = 5

describe('installNatives', () => {
  let recorder: NativeRecorder | null = null

  afterEach(() => {
    recorder?.restore()
    recorder = null
    Reflect.deleteProperty(globalThis, PRESENT)
  })

  it('records calls in order and passes the return value through', () => {
    recorder = installNatives({ [ABSENT]: (first: number, second: number) => first + second, [OTHER]: () => 'other' })
    const call = (name: string, ...args: readonly unknown[]): unknown => (Reflect.get(globalThis, name) as (...inner: readonly unknown[]) => unknown)(...args)
    expect(call(ABSENT, FIRST, SECOND)).toBe(FIRST + SECOND)
    expect(call(OTHER)).toBe('other')
    expect(call(ABSENT, THIRD, FOURTH)).toBe(THIRD + FOURTH)
    expect(recorder.calls).toEqual([
      { name: ABSENT, args: [FIRST, SECOND] },
      { name: OTHER, args: [] },
      { name: ABSENT, args: [THIRD, FOURTH] },
    ])
    expect(recorder.callsOf(ABSENT)).toEqual([[FIRST, SECOND], [THIRD, FOURTH]])
    expect(recorder.callsOf('Unknown')).toEqual([])
  })

  it('removes a native that did not exist before on restore', () => {
    recorder = installNatives({ [ABSENT]: () => 1 })
    expect(Reflect.has(globalThis, ABSENT)).toBe(true)
    recorder.restore()
    expect(Reflect.has(globalThis, ABSENT)).toBe(false)
  })

  it('puts back the previous global on restore', () => {
    const previous = (): string => 'previous'
    Reflect.set(globalThis, PRESENT, previous)
    recorder = installNatives({ [PRESENT]: () => 'fake' })
    expect((Reflect.get(globalThis, PRESENT) as () => string)()).toBe('fake')
    recorder.restore()
    expect(Reflect.get(globalThis, PRESENT)).toBe(previous)
  })

  it('stops recording after restore and tolerates a second restore', () => {
    recorder = installNatives({ [PRESENT]: () => 'fake' })
    const installed = Reflect.get(globalThis, PRESENT) as () => string
    recorder.restore()
    recorder.restore()
    installed()
    expect(recorder.calls).toEqual([])
  })
})

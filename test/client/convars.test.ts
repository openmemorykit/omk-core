import { afterEach, describe, expect, it } from 'vitest'
import { createFivemConvarSource } from '../../src/client/convars'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

const NAME = 'omk_test'

describe('createFivemConvarSource (client)', () => {
  let recorder: NativeRecorder | null = null
  afterEach(() => {
    recorder?.restore()
    recorder = null
  })

  it('asks GetConvar with a sentinel and maps it to null', () => {
    recorder = installNatives({ GetConvar: (_name: string, fallback: string) => fallback })
    expect(createFivemConvarSource().read(NAME)).toBeNull()
    const [[name, sentinel]] = recorder.callsOf('GetConvar') as [[string, string]]
    expect(name).toBe(NAME)
    expect(sentinel).not.toBe('')
  })

  it('maps an empty string to null and returns a set value', () => {
    recorder = installNatives({ GetConvar: () => '' })
    expect(createFivemConvarSource().read(NAME)).toBeNull()
    recorder.restore()
    recorder = installNatives({ GetConvar: () => 'value' })
    expect(createFivemConvarSource().read(NAME)).toBe('value')
  })
})

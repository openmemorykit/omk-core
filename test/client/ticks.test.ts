import { afterEach, describe, expect, it, vi } from 'vitest'
import { createFrameLoop } from '../../src/client/ticks'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

const HANDLE = 42
const TWICE = 2

describe('createFrameLoop', () => {
  let recorder: NativeRecorder | null = null
  const frames: (() => void)[] = []

  afterEach(() => {
    recorder?.restore()
    recorder = null
    frames.length = 0
  })

  function install(): void {
    recorder = installNatives({
      setTick: (frame: () => void) => { frames.push(frame); return HANDLE },
      clearTick: () => undefined,
    })
  }

  it('registers one tick however many times it starts', () => {
    install()
    const loop = createFrameLoop(vi.fn(), vi.fn())
    loop.start()
    loop.start()
    expect(recorder?.callsOf('setTick')).toHaveLength(1)
    expect(loop.isRunning()).toBe(true)
  })

  it('clears the handle on stop, once, and can restart', () => {
    install()
    const loop = createFrameLoop(vi.fn(), vi.fn())
    loop.stop()
    expect(recorder?.callsOf('clearTick')).toEqual([])
    loop.start()
    loop.stop()
    loop.stop()
    expect(recorder?.callsOf('clearTick')).toEqual([[HANDLE]])
    expect(loop.isRunning()).toBe(false)
    loop.start()
    expect(recorder?.callsOf('setTick')).toHaveLength(TWICE)
  })

  it('reports a task exception and keeps running on the next frame', () => {
    install()
    const failure = new Error('boom')
    const task = vi.fn().mockImplementationOnce(() => { throw failure })
    const onError = vi.fn()
    createFrameLoop(task, onError).start()
    expect(() => frames[0]?.()).not.toThrow()
    frames[0]?.()
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure)
    expect(task).toHaveBeenCalledTimes(TWICE)
  })

  it('swallows an exception thrown by onError', () => {
    install()
    const task = vi.fn().mockImplementationOnce(() => { throw new Error('boom') })
    createFrameLoop(task, () => { throw new Error('reporter') }).start()
    expect(() => frames[0]?.()).not.toThrow()
    frames[0]?.()
    expect(task).toHaveBeenCalledTimes(TWICE)
  })
})

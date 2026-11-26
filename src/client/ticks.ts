export interface FrameLoop {
  start(): void
  stop(): void
  isRunning(): boolean
}

function reportSafely(onError: (error: unknown) => void, error: unknown): void {
  try {
    onError(error)
  } catch {
    return
  }
}

export function createFrameLoop(task: () => void, onError: (error: unknown) => void): FrameLoop {
  let handle: number | null = null
  return {
    start() {
      if (handle !== null) return
      handle = setTick(() => {
        try {
          task()
        } catch (error) {
          reportSafely(onError, error)
        }
      })
    },
    stop() {
      if (handle === null) return
      clearTick(handle)
      handle = null
    },
    isRunning: () => handle !== null,
  }
}

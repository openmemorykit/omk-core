export interface NativeCall {
  readonly name: string
  readonly args: readonly unknown[]
}

export interface NativeRecorder {
  readonly calls: readonly NativeCall[]
  callsOf(name: string): readonly (readonly unknown[])[]
  restore(): void
}

type Implementation = (...args: readonly unknown[]) => unknown

export function installNatives(implementations: Readonly<Record<string, (...args: never[]) => unknown>>): NativeRecorder {
  const calls: NativeCall[] = []
  let recording = true
  const previous = new Map<string, PropertyDescriptor | undefined>()
  Object.entries(implementations).forEach(([name, implementation]) => {
    previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name))
    const wrapper: Implementation = (...args) => {
      if (recording) calls.push({ name, args })
      return (implementation as Implementation)(...args)
    }
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, enumerable: true, value: wrapper })
  })
  return {
    calls,
    callsOf: (name) => calls.filter((call) => call.name === name).map((call) => call.args),
    restore() {
      recording = false
      previous.forEach((descriptor, name) => {
        if (descriptor === undefined) Reflect.deleteProperty(globalThis, name)
        else Object.defineProperty(globalThis, name, descriptor)
      })
      previous.clear()
    },
  }
}

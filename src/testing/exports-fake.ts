import type { SerializationFake } from './serialization'

export type ExportHandler = (...args: never[]) => unknown
export type ResourceExports = Readonly<Record<string, (...args: readonly unknown[]) => unknown>>
export type ExportsGlobal = ((name: string, handler: ExportHandler) => void) & Readonly<Record<string, ResourceExports>>

export interface ExportsFake {
  readonly exports: ExportsGlobal
  register(resource: string, name: string, handler: ExportHandler): void
}

type Registry = Map<string, Map<string, ExportHandler>>

function callExport(registry: Registry, serialization: SerializationFake, resource: string, name: string, args: readonly unknown[]): unknown {
  const handler = registry.get(resource)?.get(name)
  if (handler === undefined) throw new Error(`No such export ${name} in resource ${resource}`)
  const crossedArgs = args.length === 0 ? [] : (serialization.cross(args) as readonly unknown[])
  const result = (handler as (...handlerArgs: readonly unknown[]) => unknown)(...crossedArgs)
  return serialization.cross(result)
}

function createResourceExports(registry: Registry, serialization: SerializationFake, resource: string): ResourceExports {
  return new Proxy({}, {
    get: (_target, name) => (typeof name === 'string' ? (...args: readonly unknown[]) => callExport(registry, serialization, resource, name, args) : undefined),
  })
}

export function createExportsFake(serialization: SerializationFake, currentResource: string): ExportsFake {
  const registry: Registry = new Map()
  const register = (resource: string, name: string, handler: ExportHandler): void => {
    const handlers = registry.get(resource) ?? new Map<string, ExportHandler>()
    registry.set(resource, handlers)
    handlers.set(name, handler)
  }
  const registerForCurrentResource = (name: string, handler: ExportHandler): void => register(currentResource, name, handler)
  const exportsGlobal = new Proxy(registerForCurrentResource, {
    get: (_target, resource) => (typeof resource === 'string' ? createResourceExports(registry, serialization, resource) : undefined),
  }) as ExportsGlobal
  return { exports: exportsGlobal, register }
}

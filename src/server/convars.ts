import { createConvarSource, type ConvarSource } from '../shared/convars'

export function createFivemConvarSource(): ConvarSource {
  return createConvarSource((name, fallback) => GetConvar(name, fallback))
}

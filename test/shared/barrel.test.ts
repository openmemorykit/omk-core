import { describe, expect, it } from 'vitest'
import * as barrel from '../../src/shared/index'

const BARREL_FILE = '../../src/shared/index.ts'
const modules = import.meta.glob<Readonly<Record<string, unknown>>>('../../src/shared/**/*.ts', { eager: true })
const moduleEntries = Object.entries(modules).filter(([path]) => path !== BARREL_FILE)

describe('@openmemorykit/core/shared barrel', () => {
  it('finds the modules of src/shared, so the checks below are not empty', () => {
    const names = moduleEntries.map(([path]) => path.slice(path.lastIndexOf('/') + 1))
    expect(names).toEqual(expect.arrayContaining(['kvp.ts', 'printable.ts', 'rate-limit.ts', 'rejection-log.ts', 'events.ts', 'guards.ts']))
  })

  it.each(moduleEntries)('re-exports every export of %s', (_path, module) => {
    const missing = Object.keys(module).filter((name) => !(name in barrel))
    expect(missing).toEqual([])
  })

  it.each(moduleEntries)('re-exports the same values as %s, not copies', (_path, module) => {
    const different = Object.entries(module).filter(([name, value]) => Reflect.get(barrel, name) !== value)
    expect(different).toEqual([])
  })
})

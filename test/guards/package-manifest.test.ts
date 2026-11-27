import { describe, expect, it } from 'vitest'
import manifest from '../../package.json'

const GIT_HTTPS_PREFIX = 'git+https://'

describe('package manifest', () => {
  it('declares the package free of side effects so bundlers can drop unused modules', () => {
    expect(manifest.sideEffects).toBe(false)
  })

  it('describes the repository as an object with a git+https url', () => {
    expect(manifest.repository.type).toBe('git')
    expect(manifest.repository.url.startsWith(GIT_HTTPS_PREFIX)).toBe(true)
  })
})

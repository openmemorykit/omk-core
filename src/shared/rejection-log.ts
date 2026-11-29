import type { RejectedEvent, RejectionHandler } from './events'
import { printable } from './printable'
import { createOperationLimiter, type RateLimitClock } from './rate-limit'

const PATH_SEPARATOR = ', '
const LOCAL_SOURCE_LABEL = 'local'

function lineOf(rejected: RejectedEvent, name: string): string {
  const source = rejected.source === null ? LOCAL_SOURCE_LABEL : String(rejected.source)
  const paths = rejected.paths.map((path) => printable(path)).join(PATH_SEPARATOR)
  return `[omk] event ${name} rejected (${rejected.reason}) from ${source}, at ${paths}`
}

export function createRejectionLog(print: (line: string) => void, clock: RateLimitClock): RejectionHandler {
  const allowsPrinting = createOperationLimiter(clock)
  return (rejected) => {
    const name = printable(rejected.name)
    if (allowsPrinting(name)) print(lineOf(rejected, name))
  }
}

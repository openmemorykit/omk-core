import type { ValueOf } from './value-of'

export interface ShapeLimits {
  readonly maxDepth: number
  readonly maxNodes: number
}

export const ShapeRefusal = { Depth: 'depth', Nodes: 'nodes' } as const
export type ShapeRefusal = ValueOf<typeof ShapeRefusal>

export type ShapeVerdict =
  | { readonly ok: true }
  | { readonly ok: false; readonly refusal: ShapeRefusal }

const ACCEPTED: ShapeVerdict = { ok: true }
const TOO_DEEP: ShapeVerdict = { ok: false, refusal: ShapeRefusal.Depth }
const TOO_MANY_NODES: ShapeVerdict = { ok: false, refusal: ShapeRefusal.Nodes }

interface Frame {
  readonly container: object
  readonly children: Iterator<unknown>
}

function* childrenOf(container: object): Generator<unknown> {
  if (Array.isArray(container)) {
    for (let index = 0; index < container.length; index += 1) yield (container as readonly unknown[])[index]
    return
  }
  const record = container as Readonly<Record<string, unknown>>
  for (const key of Object.keys(record)) yield record[key]
}

function nextChild(path: Frame[], onPath: Set<object>): { readonly value: unknown } | undefined {
  for (let top = path[path.length - 1]; top !== undefined; top = path[path.length - 1]) {
    const step = top.children.next()
    if (step.done !== true) return { value: step.value }
    path.pop()
    onPath.delete(top.container)
  }
  return undefined
}

function assertLimit(name: string, limit: number): void {
  if (!Number.isInteger(limit) || limit < 0) throw new RangeError(`${name} must be a non-negative integer`)
}

function isWalkable(value: unknown): value is object {
  return typeof value === 'object' && value !== null && !ArrayBuffer.isView(value)
}

export function inspectShape(value: unknown, limits: ShapeLimits): ShapeVerdict {
  assertLimit('maxDepth', limits.maxDepth)
  assertLimit('maxNodes', limits.maxNodes)
  const path: Frame[] = []
  const onPath = new Set<object>()
  let nodes = 0
  for (let next: { readonly value: unknown } | undefined = { value }; next !== undefined; next = nextChild(path, onPath)) {
    nodes += 1
    if (nodes > limits.maxNodes) return TOO_MANY_NODES
    const current = next.value
    if (!isWalkable(current)) continue
    if (onPath.has(current) || path.length >= limits.maxDepth) return TOO_DEEP
    onPath.add(current)
    path.push({ container: current, children: childrenOf(current) })
  }
  return ACCEPTED
}

const SINGLE_BYTE_BELOW = 0x80
const DOUBLE_BYTE_BELOW = 0x800
const HIGH_SURROGATE_FIRST = 0xd800
const HIGH_SURROGATE_LAST = 0xdbff
const LOW_SURROGATE_FIRST = 0xdc00
const LOW_SURROGATE_LAST = 0xdfff
const DOUBLE_BYTES = 2
const TRIPLE_BYTES = 3
const QUADRUPLE_BYTES = 4

function isHighSurrogate(unit: number): boolean {
  return unit >= HIGH_SURROGATE_FIRST && unit <= HIGH_SURROGATE_LAST
}

function isLowSurrogate(unit: number): boolean {
  return unit >= LOW_SURROGATE_FIRST && unit <= LOW_SURROGATE_LAST
}

function utf8ByteLength(text: string): number {
  let bytes = 0
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index)
    if (unit < SINGLE_BYTE_BELOW) bytes += 1
    else if (unit < DOUBLE_BYTE_BELOW) bytes += DOUBLE_BYTES
    else if (isHighSurrogate(unit) && isLowSurrogate(text.charCodeAt(index + 1))) {
      bytes += QUADRUPLE_BYTES
      index += 1
    } else bytes += TRIPLE_BYTES
  }
  return bytes
}

export function serializedByteLength(value: unknown): number | null {
  try {
    const text = JSON.stringify(value) as string | undefined
    return text === undefined ? null : utf8ByteLength(text)
  } catch {
    return null
  }
}

import * as v from 'valibot'
import type { ValueOf } from './value-of'

export interface ConvarSource {
  read(name: string): string | null
}

export interface ConvarWarning {
  readonly name: string
  readonly raw: string
}

export interface ConvarReading<Value> {
  readonly value: Value
  readonly warning: ConvarWarning | null
}

const BooleanWord = { True: 'true', False: 'false' } as const
const ABSENT_SENTINEL = '\u0000omk:convar-absent'
const EMPTY = ''
const INTEGER_PATTERN = /^-?\d+$/
const INTEGER_MAX_LENGTH = 16

export const ConvarBoolean: v.GenericSchema<string, boolean> = v.pipe(
  v.picklist(Object.values(BooleanWord)),
  v.transform((word) => word === BooleanWord.True),
)

export function convarInteger(minimum: number, maximum: number): v.GenericSchema<string, number> {
  return v.pipe(
    v.string(),
    v.maxLength(INTEGER_MAX_LENGTH),
    v.regex(INTEGER_PATTERN),
    v.transform(Number),
    v.safeInteger(),
    v.minValue(minimum),
    v.maxValue(maximum),
  )
}

export function convarChoice<Vocabulary extends Readonly<Record<string, string>>>(vocabulary: Vocabulary): v.GenericSchema<string, ValueOf<Vocabulary>> {
  return v.picklist(Object.values(vocabulary) as ValueOf<Vocabulary>[])
}

export function readConvar<Value>(source: ConvarSource, name: string, schema: v.GenericSchema<string, Value>, fallback: Value): ConvarReading<Value> {
  const raw = source.read(name)
  if (raw === null || raw === EMPTY) return { value: fallback, warning: null }
  const parsed = v.safeParse(schema, raw)
  return parsed.success ? { value: parsed.output, warning: null } : { value: fallback, warning: { name, raw } }
}

export function createConvarSource(getConvar: (name: string, fallback: string) => string): ConvarSource {
  return {
    read: (name) => {
      const raw = getConvar(name, ABSENT_SENTINEL)
      return raw === ABSENT_SENTINEL || raw === EMPTY ? null : raw
    },
  }
}

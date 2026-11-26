export type ValueOf<T> = T[keyof T]

export function isMemberOf<T extends Readonly<Record<string, string>>>(vocabulary: T, word: string): word is ValueOf<T> & string {
  return Object.values(vocabulary).includes(word)
}

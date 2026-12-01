export const PRINTABLE_MAX_LENGTH = 200
const CONTROL_CHARACTERS = /[\p{Cc}\p{Cf}\u2028\u2029]/gu
const COLOUR_CODE = /\^(?=\d)/g
const UNPAIRED_SURROGATE = /\p{Cs}/gu

function withoutUnpairedSurrogates(text: string): string {
  return text.replace(UNPAIRED_SURROGATE, '')
}

export function printable(text: string, maxLength = PRINTABLE_MAX_LENGTH): string {
  const neutralised = withoutUnpairedSurrogates(text).replace(CONTROL_CHARACTERS, ' ').replace(COLOUR_CODE, '^ ')
  return withoutUnpairedSurrogates(neutralised.slice(0, maxLength))
}

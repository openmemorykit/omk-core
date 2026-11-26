export interface ParsedCommandLine<Subcommand extends string> {
  readonly subcommand: Subcommand
  readonly args: readonly string[]
}

export function parseCommandLine<Subcommand extends string>(args: readonly string[], subcommands: readonly Subcommand[]): ParsedCommandLine<Subcommand> | null {
  const [word, ...rest] = args
  const subcommand = subcommands.find((candidate) => candidate === word)
  return subcommand === undefined ? null : { subcommand, args: rest }
}

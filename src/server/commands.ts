import { parseCommandLine } from '../shared/command-line'
import { CONSOLE_SOURCE, isPlayerSource } from '../shared/player-source'

export interface CommandInvocation {
  readonly source: number
  readonly args: readonly string[]
  reply(line: string): void
}

export interface AdminCommand<Subcommand extends string> {
  readonly name: string
  readonly permission: string
  readonly subcommands: Readonly<Record<Subcommand, (invocation: CommandInvocation) => void>>
  readonly onUsage: (invocation: CommandInvocation) => void
  readonly onDenied: (invocation: CommandInvocation) => void
}

const CHAT_MESSAGE_EVENT = 'chat:addMessage'

function createReply(source: number): (line: string) => void {
  return (line) => {
    console.log(line)
    if (source !== CONSOLE_SOURCE) TriggerClientEvent(CHAT_MESSAGE_EVENT, source, { args: [line] })
  }
}

function isAllowed(source: number, permission: string): boolean {
  return source === CONSOLE_SOURCE || IsPlayerAceAllowed(String(source), permission)
}

export function registerAdminCommand<Subcommand extends string>(command: AdminCommand<Subcommand>): void {
  const subcommandNames = Object.keys(command.subcommands) as Subcommand[]
  RegisterCommand(command.name, (source: number, args: string[]) => {
    if (source !== CONSOLE_SOURCE && !isPlayerSource(source)) return
    const invocation: CommandInvocation = { source, args, reply: createReply(source) }
    if (!isAllowed(source, command.permission)) return command.onDenied(invocation)
    const parsed = parseCommandLine(args, subcommandNames)
    if (parsed === null) return command.onUsage(invocation)
    command.subcommands[parsed.subcommand]({ ...invocation, args: parsed.args })
  }, false)
}

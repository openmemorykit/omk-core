import { afterEach, describe, expect, it, vi, type Mock } from 'vitest'
import { registerAdminCommand, type CommandInvocation } from '../../src/server/commands'
import { installNatives, type NativeRecorder } from '../../src/testing/natives'

type Handler = (source: number, args: string[]) => void

const NAME = 'omk'
const PERMISSION = 'omk.admin'
const PLAYER = 7
const TWICE = 2
const RESTRICTED_INDEX = 2
const FRACTION = 1.5

describe('registerAdminCommand', () => {
  let recorder: NativeRecorder | null = null
  let handler: Handler | null = null
  let allowed = true
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined)

  afterEach(() => {
    recorder?.restore()
    recorder = null
    handler = null
    allowed = true
    logSpy.mockClear()
  })

  function setup(): { readonly trace: Mock; readonly onUsage: Mock; readonly onDenied: Mock } {
    recorder = installNatives({
      RegisterCommand: (_name: string, registered: Handler) => { handler = registered },
      IsPlayerAceAllowed: () => allowed,
      TriggerClientEvent: () => undefined,
    })
    const trace = vi.fn()
    const onUsage = vi.fn()
    const onDenied = vi.fn()
    registerAdminCommand({ name: NAME, permission: PERMISSION, subcommands: { trace }, onUsage, onDenied })
    return { trace, onUsage, onDenied }
  }

  it('registers the command as non restricted', () => {
    setup()
    expect(recorder?.callsOf('RegisterCommand')[0]?.[0]).toBe(NAME)
    expect(recorder?.callsOf('RegisterCommand')[0]?.[RESTRICTED_INDEX]).toBe(false)
  })

  it('lets the console in without checking the ACE', () => {
    const { trace } = setup()
    allowed = false
    handler?.(0, ['trace', 'on'])
    expect(trace).toHaveBeenCalledOnce()
    expect(recorder?.callsOf('IsPlayerAceAllowed')).toEqual([])
  })

  it('runs the subcommand for a player with the ACE, with the remaining args', () => {
    const { trace } = setup()
    handler?.(PLAYER, ['trace', 'on', '3'])
    expect(recorder?.callsOf('IsPlayerAceAllowed')).toEqual([[String(PLAYER), PERMISSION]])
    const invocation = trace.mock.calls[0]?.[0] as CommandInvocation
    expect(invocation.source).toBe(PLAYER)
    expect(invocation.args).toEqual(['on', '3'])
  })

  it('denies a player without the ACE, even for an unknown subcommand', () => {
    const { trace, onDenied, onUsage } = setup()
    allowed = false
    handler?.(PLAYER, ['trace'])
    handler?.(PLAYER, ['nope'])
    expect(onDenied).toHaveBeenCalledTimes(TWICE)
    expect(trace).not.toHaveBeenCalled()
    expect(onUsage).not.toHaveBeenCalled()
  })

  it.each([[[]], [['nope']], [['toString']]])('shows usage for %j', (args) => {
    const { onUsage, trace } = setup()
    handler?.(PLAYER, args)
    expect(onUsage).toHaveBeenCalledOnce()
    expect(trace).not.toHaveBeenCalled()
  })

  it('ignores an invalid source without any check or reply', () => {
    const { trace, onUsage, onDenied } = setup()
    ;[Number.NaN, -1, FRACTION].forEach((source) => handler?.(source, ['trace']))
    expect(trace).not.toHaveBeenCalled()
    expect(onUsage).not.toHaveBeenCalled()
    expect(onDenied).not.toHaveBeenCalled()
    expect(recorder?.callsOf('IsPlayerAceAllowed')).toEqual([])
  })

  it('replies in the console only for the console', () => {
    const { trace } = setup()
    handler?.(0, ['trace'])
    ;(trace.mock.calls[0]?.[0] as CommandInvocation).reply('ok')
    expect(logSpy).toHaveBeenCalledWith('ok')
    expect(recorder?.callsOf('TriggerClientEvent')).toEqual([])
  })

  it('replies in the console and in the chat for a player', () => {
    const { trace } = setup()
    handler?.(PLAYER, ['trace'])
    ;(trace.mock.calls[0]?.[0] as CommandInvocation).reply('ok')
    expect(logSpy).toHaveBeenCalledWith('ok')
    expect(recorder?.callsOf('TriggerClientEvent')).toEqual([['chat:addMessage', PLAYER, { args: ['ok'] }]])
  })
})

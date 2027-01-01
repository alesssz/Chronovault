/**
 * The local Supabase stack on this computer only (scripts/lib/local-network.mjs): the network
 * created with Docker's option to publish on 127.0.0.1 when missing, kept when it has it, and
 * a network publishing on every address refused with what to do. Docker is a stand-in.
 */
import { describe, expect, it } from 'vitest'
import { ensureLoopbackNetwork, HOST_BINDING_OPTION, networkName, networkState } from '../../../scripts/lib/local-network.mjs'

const ID = 'chronovault'
const NAME = 'supabase_network_chronovault'

/** A stand-in for the Docker CLI: `options` is what inspect answers (null: no such network); records each call. */
function fakeDocker(options: Record<string, string> | null) {
  const calls: string[][] = []
  const docker = (args: string[]) => {
    calls.push(args)
    if (args[1] === 'inspect') {
      if (options === null) throw new Error(`Error response from daemon: network ${NAME} not found`)
      return JSON.stringify(options)
    }
    return 'network-id'
  }
  return { docker, calls }
}

describe('networkState', () => {
  it('asks to create a missing network, keeps one on 127.0.0.1, refuses any other', () => {
    expect(networkState(null)).toBe('create')
    expect(networkState({ [HOST_BINDING_OPTION]: '127.0.0.1' })).toBe('ok')
    expect(networkState({})).toBe('open')
    expect(networkState({ [HOST_BINDING_OPTION]: '0.0.0.0' })).toBe('open')
  })
})

describe('ensureLoopbackNetwork', () => {
  it('names the network as the Supabase CLI does', () => {
    expect(networkName(ID)).toBe(NAME)
  })

  it('creates a missing network publishing on 127.0.0.1, without the CLI\'s labels', () => {
    const { docker, calls } = fakeDocker(null)
    expect(ensureLoopbackNetwork({ id: ID, docker })).toBe('created')
    const create = calls.find(args => args[1] === 'create')!
    expect(create).toEqual(['network', 'create', '--driver', 'bridge', '--opt', `${HOST_BINDING_OPTION}=127.0.0.1`, NAME])
    expect(create.join(' ')).not.toContain('--label')
  })

  it('leaves a network already on 127.0.0.1 as it is', () => {
    const { docker, calls } = fakeDocker({ [HOST_BINDING_OPTION]: '127.0.0.1' })
    expect(ensureLoopbackNetwork({ id: ID, docker })).toBe('ok')
    expect(calls.map(args => args[1])).toEqual(['inspect'])
  })

  it('stops on the CLI\'s own network, published on every address, asking for a stop first', () => {
    const { docker, calls } = fakeDocker({})
    expect(() => ensureLoopbackNetwork({ id: ID, docker })).toThrow(/every network.*pnpm db:stop/s)
    expect(calls.map(args => args[1])).toEqual(['inspect'])
  })
})

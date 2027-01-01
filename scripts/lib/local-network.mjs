/**
 * Keeps the local Supabase stack reachable from this computer only.
 *
 * Docker publishes a container's ports on every address of the computer
 * (0.0.0.0) unless its network says otherwise, and supabase/config.toml has no
 * setting for it: anyone on the same Wi-Fi could open Studio, which asks for no
 * password, or sign in to Postgres with the default one. So the network the CLI
 * would create, `supabase_network_<project_id>`, is created beforehand with
 * Docker's option to publish on 127.0.0.1; `supabase start` finds it and uses it.
 *
 * Created without the CLI's labels, it outlives `supabase stop`, which removes
 * only the networks it labelled. A network found without the option is the
 * CLI's own, from a start made before this check (or a bare `supabase start`):
 * its containers are published on every address, and only a stop lets it go.
 */
import { execFileSync } from 'node:child_process'
import { projectId } from './local-storage.mjs'

/** Docker's bridge option for the address a network's ports are published on. */
export const HOST_BINDING_OPTION = 'com.docker.network.bridge.host_binding_ipv4'
/** This computer only. */
export const LOOPBACK = '127.0.0.1'

/** The network `supabase start` uses for a project. */
export function networkName(id) {
  return `supabase_network_${id}`
}

/**
 * What a network's options (from `docker network inspect`, null when there is
 * none) call for: `create` it, nothing (`ok`), or a stop first (`open`).
 */
export function networkState(options) {
  if (options === null) return 'create'
  return options?.[HOST_BINDING_OPTION] === LOOPBACK ? 'ok' : 'open'
}

/** Runs `docker`; returns its trimmed stdout, or throws with its own message. */
function dockerCli(args) {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

/**
 * Makes sure the stack's network publishes on 127.0.0.1 before anything starts
 * its containers: creates it when missing, and stops with what to do when the
 * network publishes on every address. `docker` runs the Docker CLI (the tests
 * pass a stand-in).
 */
export function ensureLoopbackNetwork({ id = projectId(), docker = dockerCli } = {}) {
  const name = networkName(id)
  let options = null
  try {
    options = JSON.parse(docker(['network', 'inspect', name, '--format', '{{json .Options}}']))
  }
  catch {
    // No such network: the one case in which inspect fails once Docker runs.
  }
  const state = networkState(options)
  if (state === 'ok') return 'ok'
  if (state === 'open') {
    throw new Error(
      `Supabase's Docker network (${name}) publishes its ports on every network this computer is on, `
      + 'so anyone nearby could open Studio or the database. Stop the stack first (pnpm db:stop, or pnpm stop; '
      + 'the data is kept), then run this again: the network is then made for this computer only.',
    )
  }
  docker(['network', 'create', '--driver', 'bridge', '--opt', `${HOST_BINDING_OPTION}=${LOOPBACK}`, name])
  console.log(`✔ Docker network ${name} created for this computer only (${LOOPBACK})`)
  return 'created'
}

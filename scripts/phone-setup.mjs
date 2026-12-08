#!/usr/bin/env node
/**
 * Installs what the phone commands need and this computer lacks (docs 11.8):
 * adb (`make phone`), scrcpy (`make phone-mirror`), Responsively App (`make responsive`).
 *
 *   pnpm phone:setup · make phone-setup
 *
 * Through Homebrew on macOS, winget on Windows, the distribution's packages (sudo asks for
 * the password) and GitHub releases on Linux, these under ~/.local. Each command is printed
 * before it runs; what is already there is left alone.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { chmod, mkdir, mkdtemp, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { homedir, userInfo } from 'node:os'
import { delimiter, join } from 'node:path'
import { runInherited, tryRun } from './lib/local-stack.mjs'
import { installStep, PACKAGE_MANAGERS, releaseAsset, TOOLS, WINGET_IDS } from './lib/phone-tools.mjs'

const platform = process.platform
/** Where the Linux releases go: the programs, and the folder their commands are in. */
const shareDir = join(homedir(), '.local', 'share')
const binDir = join(homedir(), '.local', 'bin')

/** True when the terminal finds the command. */
function onPath(command) {
  return tryRun(platform === 'win32' ? `where ${command}` : `command -v ${command}`, 10_000) !== null
}

/**
 * True when the program is installed. On Windows winget is asked too: a terminal opened
 * before an install does not find the new commands yet.
 */
function isInstalled(tool) {
  if (platform === 'darwin' && tool === 'responsively') return tryRun('open -Ra ResponsivelyApp', 10_000) !== null
  if (onPath(tool)) return true
  if (platform === 'win32') return tryRun(`winget list --exact --id ${WINGET_IDS[tool]} --accept-source-agreements`, 60_000) !== null
  return platform === 'linux' && existsSync(join(binDir, tool))
}

/** The account to add to `plugdev`, or undefined when it is in it, or there is no such group. */
function plugdevUser() {
  const { username, uid } = userInfo()
  if (uid === 0 || tryRun('getent group plugdev') === null) return undefined
  return tryRun('id -nG')?.trim().split(' ').includes('plugdev') ? undefined : username
}

/** A successful response, or an error naming the address and the reason. */
async function download(url) {
  const response = await fetch(url).catch((error) => {
    // fetch says only "fetch failed": why is in its cause.
    throw new Error(`${url} could not be reached (${error.cause?.message ?? error.message})`)
  })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return response
}

/** Linux: the latest release downloaded, checked against its SHA-256 and put under ~/.local. */
async function installRelease(tool, { repo, file }) {
  const release = await (await download(`https://api.github.com/repos/${repo}/releases/latest`)).json()
  const asset = releaseAsset(release, file)
  if (!asset) throw new Error(`no file for this computer in the latest release: https://github.com/${repo}/releases`)
  console.log(`  ${asset.url}`)
  const data = Buffer.from(await (await download(asset.url)).arrayBuffer())
  if (createHash('sha256').update(data).digest('hex') !== asset.sha256) throw new Error(`${asset.name} does not match its SHA-256`)

  await mkdir(binDir, { recursive: true })
  await mkdir(shareDir, { recursive: true })
  // Prepared beside its destination, then moved: an interrupted install leaves nothing half-done in place.
  const work = await mkdtemp(join(shareDir, '.chronovault-'))
  try {
    const target = join(binDir, tool)
    const downloaded = join(work, 'download')
    await writeFile(downloaded, data)
    if (!asset.name.endsWith('.tar.gz')) {
      await chmod(downloaded, 0o755)
      await rename(downloaded, target)
      return
    }
    const files = join(work, 'files')
    await mkdir(files)
    if (await runInherited(`tar -xzf "${downloaded}" -C "${files}" --strip-components=1`) !== 0) throw new Error(`${asset.name} could not be extracted`)
    const folder = join(shareDir, tool)
    if (existsSync(folder)) throw new Error(`${folder} already exists: move it away, then run this again`)
    await rename(files, folder)
    await rm(target, { force: true })
    await symlink(join(folder, tool), target)
  }
  finally {
    await rm(work, { recursive: true, force: true })
  }
}

async function main() {
  if (process.env.WSL_DISTRO_NAME) throw new Error('WSL does not see a phone on USB: run this from Git Bash or PowerShell.')

  const missing = Object.keys(TOOLS).filter((tool) => {
    const installed = isInstalled(tool)
    if (installed) console.log(`✔ ${TOOLS[tool]} is already installed`)
    return !installed
  })
  const manager = PACKAGE_MANAGERS[platform]?.find(onPath)
  if (missing.length > 0 && platform === 'darwin' && !manager) throw new Error('Homebrew not found: install it (https://brew.sh), then run this again.')
  if (missing.length > 0 && platform === 'win32' && !manager) throw new Error('winget not found: install "App Installer" from the Microsoft Store, then run this again.')

  const computer = {
    platform,
    arch: process.arch,
    manager,
    root: process.getuid?.() === 0,
    plugdevUser: platform === 'linux' ? plugdevUser() : undefined,
  }
  let failures = 0
  for (const tool of missing) {
    const step = installStep(tool, computer)
    console.log(`\n▸ ${TOOLS[tool]}`)
    try {
      if (step.hand) throw new Error(`to be installed by hand on this computer: ${step.hand}`)
      if (step.release) {
        await installRelease(tool, step.release)
      }
      else {
        console.log(`  ${step.command}`)
        if (await runInherited(step.command) !== 0) throw new Error('not installed (see the output above)')
      }
      console.log(`✔ ${TOOLS[tool]} installed`)
    }
    catch (error) {
      failures += 1
      console.error(`✖ ${TOOLS[tool]}: ${error.message}`)
    }
  }

  if (failures > 0) return 1
  if (platform === 'win32' && missing.length > 0) console.log('\nOpen a new terminal: this one does not find the new commands.')
  if (platform === 'linux' && missing.includes('adb') && computer.plugdevUser) console.log('\nSign out of Linux and in again: the permission to use the phone starts then.')
  if (platform === 'linux' && existsSync(binDir) && !process.env.PATH?.split(delimiter).includes(binDir)) console.log(`\nAdd ${binDir} to your PATH (on most distributions, signing in again does it).`)
  console.log('\n✔ Ready. On the phone, once: turn on USB debugging (docs 11.8). Then plug it in and run: make phone')
  return 0
}

try {
  process.exitCode = await main()
}
catch (error) {
  console.error(`✖ ${error.message}`)
  process.exitCode = 1
}

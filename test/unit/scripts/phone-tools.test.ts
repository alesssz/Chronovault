/**
 * `pnpm phone:setup` (scripts/phone-setup.mjs): what it runs or downloads to install each program
 * of the phone commands, on each operating system.
 */
import { describe, expect, it } from 'vitest'
import { installStep, releaseAsset, TOOLS } from '../../../scripts/lib/phone-tools.mjs'

const tools = Object.keys(TOOLS) as (keyof typeof TOOLS)[]
const ubuntu = { platform: 'linux', arch: 'x64', manager: 'apt-get' }

describe('installStep', () => {
  it('uses Homebrew on macOS and winget, without questions, on Windows', () => {
    for (const tool of tools) {
      expect(installStep(tool, { platform: 'darwin', arch: 'arm64', manager: 'brew' }).command).toMatch(/^brew install /)
      expect(installStep(tool, { platform: 'win32', arch: 'x64', manager: 'winget' }).command)
        .toMatch(/^winget install --exact --id \S+ .*--accept-package-agreements --accept-source-agreements$/)
    }
  })

  it('takes adb from the distribution on Linux', () => {
    expect(installStep('adb', ubuntu).command).toBe('sudo apt-get install -y adb android-sdk-platform-tools-common')
    expect(installStep('adb', { ...ubuntu, manager: 'dnf' }).command).toBe('sudo dnf install -y android-tools')
    expect(installStep('adb', { ...ubuntu, manager: 'pacman', root: true }).command).toBe('pacman -S --needed --noconfirm android-tools')
  })

  it('adds the account to plugdev on Debian and Ubuntu only', () => {
    expect(installStep('adb', { ...ubuntu, plugdevUser: 'ada' }).command).toMatch(/ && sudo usermod -aG plugdev ada$/)
    expect(installStep('adb', { ...ubuntu, manager: 'dnf', plugdevUser: 'ada' }).command).not.toContain('usermod')
  })

  it('downloads the Linux programs the distribution does not package, or packages too old', () => {
    expect(installStep('scrcpy', ubuntu).release?.repo).toBe('Genymobile/scrcpy')
    expect(installStep('scrcpy', { ...ubuntu, manager: 'pacman' }).command).toContain('scrcpy')
    expect(installStep('responsively', ubuntu).release?.repo).toBe('responsively-org/responsively-app-releases')
  })

  it('says where to get what it cannot install', () => {
    expect(installStep('scrcpy', { ...ubuntu, arch: 'arm64' }).hand).toBe('https://github.com/Genymobile/scrcpy/releases')
    expect(installStep('adb', { ...ubuntu, manager: undefined }).hand).toContain('platform-tools')
  })
})

describe('releaseAsset', () => {
  const sha256 = 'a'.repeat(64)
  const asset = (name: string, digest: string | null = `sha256:${sha256}`) => ({ name, digest, browser_download_url: `https://example.com/${name}` })
  const fileFor = (arch: string) => installStep('responsively', { ...ubuntu, arch }).release!.file
  const release = { assets: ['ResponsivelyApp-2.0.0-arm64.AppImage', 'ResponsivelyApp-2.0.0.AppImage', 'latest-linux.yml'].map(name => asset(name)) }

  it('picks the file of the architecture', () => {
    expect(releaseAsset(release, fileFor('x64'))).toEqual({ name: 'ResponsivelyApp-2.0.0.AppImage', url: 'https://example.com/ResponsivelyApp-2.0.0.AppImage', sha256 })
    expect(releaseAsset(release, fileFor('arm64'))?.name).toBe('ResponsivelyApp-2.0.0-arm64.AppImage')
  })

  it('refuses a release without the file, or a file without a SHA-256 to check', () => {
    expect(releaseAsset({ assets: [] }, fileFor('x64'))).toBeNull()
    expect(releaseAsset({ assets: [asset('ResponsivelyApp-2.0.0.AppImage', null)] }, fileFor('x64'))).toBeNull()
  })
})

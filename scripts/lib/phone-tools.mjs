/**
 * How `pnpm phone:setup` (scripts/phone-setup.mjs) installs each program of the
 * phone commands on each operating system. No side effects here, so it is
 * unit-tested (test/unit/scripts/phone-tools.test.ts).
 */

/** The programs, under the names shown. */
export const TOOLS = { adb: 'adb', scrcpy: 'scrcpy', responsively: 'Responsively App' }

/** Their ids on winget, which tell whether they are installed too. */
export const WINGET_IDS = {
  adb: 'Google.PlatformTools',
  scrcpy: 'Genymobile.scrcpy',
  responsively: 'Responsively.ResponsivelyApp',
}

/** What installs programs on each system; on Linux, the first one found. */
export const PACKAGE_MANAGERS = {
  darwin: ['brew'],
  win32: ['winget'],
  linux: ['apt-get', 'dnf', 'pacman'],
}

const BREW = {
  adb: 'brew install --cask android-platform-tools',
  scrcpy: 'brew install scrcpy',
  responsively: 'brew install --cask responsively',
}

// Debian's second package brings the USB rules, part of the first elsewhere.
const LINUX_PACKAGES = {
  'apt-get': { adb: 'apt-get install -y adb android-sdk-platform-tools-common' },
  'dnf': { adb: 'dnf install -y android-tools' },
  'pacman': { adb: 'pacman -S --needed --noconfirm android-tools', scrcpy: 'pacman -S --needed --noconfirm scrcpy' },
}

/**
 * The programs taken on Linux from their GitHub releases: no distribution packages
 * Responsively App, and Debian's and Ubuntu's scrcpy is too old. One file per architecture.
 */
const LINUX_RELEASES = {
  scrcpy: {
    repo: 'Genymobile/scrcpy',
    files: { x64: /^scrcpy-linux-x86_64-v[\d.]+\.tar\.gz$/ },
  },
  responsively: {
    repo: 'responsively-org/responsively-app-releases',
    files: { x64: /^ResponsivelyApp-[\d.]+\.AppImage$/, arm64: /^ResponsivelyApp-[\d.]+-arm64\.AppImage$/ },
  },
}

/**
 * How to install `tool` on a computer: a `command` to run, a `release` to download from
 * GitHub (`{ repo, file }`), or, when neither is known, where to get it by `hand`.
 * `manager` is the package manager found; `root` drops sudo; `plugdevUser` is the account
 * to add to Debian's group for USB devices (none when already in it).
 */
export function installStep(tool, { platform, arch, manager, root = false, plugdevUser }) {
  if (platform === 'darwin') return { command: BREW[tool] }
  if (platform === 'win32') {
    return { command: `winget install --exact --id ${WINGET_IDS[tool]} --source winget --accept-package-agreements --accept-source-agreements` }
  }

  const sudo = root ? '' : 'sudo '
  const packages = LINUX_PACKAGES[manager]?.[tool]
  if (packages) {
    const group = tool === 'adb' && manager === 'apt-get' && plugdevUser ? ` && ${sudo}usermod -aG plugdev ${plugdevUser}` : ''
    return { command: `${sudo}${packages}${group}` }
  }
  const release = LINUX_RELEASES[tool]
  const file = release?.files[arch]
  if (file) return { release: { repo: release.repo, file } }
  return { hand: release ? `https://github.com/${release.repo}/releases` : 'https://developer.android.com/tools/releases/platform-tools' }
}

/** The file of a GitHub release (its API's JSON) whose name matches, with its SHA-256; null when there is none. */
export function releaseAsset(release, file) {
  const asset = release.assets?.find(({ name }) => file.test(name))
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? '')?.[1]
  return sha256 ? { name: asset.name, url: asset.browser_download_url, sha256 } : null
}

/**
 * Pure helpers of `pnpm run doctor` (scripts/doctor.mjs): Node version ranges, the pinned pnpm
 * version, where Playwright keeps its browsers on each OS, the clone's commit identity, and the
 * fixes it suggests.
 */
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { COMMIT_EMAIL } from '../../../scripts/lib/commit-identity.mjs'
import {
  commitChecks,
  fixFor,
  headlessShellFolder,
  parseVersion,
  pinnedPnpmVersion,
  playwrightBrowsersDir,
  satisfiesEngines,
} from '../../../scripts/lib/doctor-checks.mjs'

/** The range of package.json → engines.node. */
const RANGE = '^22.21.0 || ^24.11.0 || >=26.0.0'

describe('parseVersion', () => {
  it('reads plain and v-prefixed versions, missing parts as 0', () => {
    expect(parseVersion('v24.22.1')).toEqual([24, 22, 1])
    expect(parseVersion('24')).toEqual([24, 0, 0])
  })
})

describe('satisfiesEngines', () => {
  it.each([
    ['22.9.0', false],
    ['22.21.0', true],
    ['23.5.0', false],
    ['24.10.0', false],
    ['24.11.0', true],
    ['24.22.1', true],
    ['25.1.0', false],
    ['26.0.0', true],
    ['30.2.0', true],
  ])('%s → %s', (version, expected) => {
    expect(satisfiesEngines(version, RANGE)).toBe(expected)
  })
})

describe('pinnedPnpmVersion', () => {
  it('reads the version from packageManager', () => {
    expect(pinnedPnpmVersion('pnpm@12.14.0')).toBe('12.14.0')
    expect(pinnedPnpmVersion('pnpm@12.14.0+sha512.abc')).toBe('12.14.0')
  })

  it('gives null for other package managers or nothing', () => {
    expect(pinnedPnpmVersion('yarn@4.0.0')).toBeNull()
    expect(pinnedPnpmVersion(undefined)).toBeNull()
  })
})

describe('playwrightBrowsersDir', () => {
  // A home folder, for the systems that keep the browsers there.
  const home = '/home/me'

  it('uses each OS default', () => {
    expect(playwrightBrowsersDir('darwin', {}, home)).toBe(join(home, 'Library', 'Caches', 'ms-playwright'))
    expect(playwrightBrowsersDir('win32', { LOCALAPPDATA: 'C:/Users/me/AppData/Local' }, home)).toBe(join('C:/Users/me/AppData/Local', 'ms-playwright'))
    expect(playwrightBrowsersDir('linux', {}, home)).toBe(join(home, '.cache', 'ms-playwright'))
  })

  it('follows PLAYWRIGHT_BROWSERS_PATH, and gives up when browsers live in node_modules', () => {
    expect(playwrightBrowsersDir('darwin', { PLAYWRIGHT_BROWSERS_PATH: '/opt/pw' }, home)).toBe('/opt/pw')
    expect(playwrightBrowsersDir('darwin', { PLAYWRIGHT_BROWSERS_PATH: '0' }, home)).toBeNull()
  })
})

describe('headlessShellFolder', () => {
  it('names the folder after the headless shell revision', () => {
    expect(headlessShellFolder({ browsers: [{ name: 'chromium', revision: '1248' }, { name: 'chromium-headless-shell', revision: '1248' }] }))
      .toBe('chromium_headless_shell-1248')
  })

  it('gives null when the manifest has no headless shell', () => {
    expect(headlessShellFolder({ browsers: [] })).toBeNull()
  })
})

describe('fixFor', () => {
  it('suggests the right tools on macOS and Windows', () => {
    expect(fixFor('node', 'darwin')).toContain('brew install nvm')
    expect(fixFor('node', 'win32')).toContain('winget install CoreyButler.NVMforWindows')
    expect(fixFor('hosts', 'darwin')).toContain('/etc/hosts')
    expect(fixFor('hosts', 'win32')).toContain('drivers\\etc\\hosts')
  })

  it('installs and signs in the GitHub CLI, keeping it out of git', () => {
    expect(fixFor('gh-missing', 'darwin')).toContain('brew install gh')
    expect(fixFor('gh-missing', 'win32')).toContain('winget install GitHub.cli')
    expect(fixFor('gh-missing', 'linux')).toContain('https://cli.github.com')
    expect(fixFor('gh-signed-out', 'darwin')).toContain('gh auth login')
    expect(fixFor('gh-signed-out', 'win32')).toContain('answering No to "Authenticate Git')
  })

  it('pins the project pnpm version', () => {
    expect(fixFor('pnpm', 'win32', { version: '12.14.0' })).toContain('npm i -g pnpm@12.14.0 --allow-scripts=pnpm')
  })
})

describe('commitChecks', () => {
  it('passes with the hook active and the noreply address', () => {
    expect(commitChecks({ clone: true, hooksPath: '.githooks', email: COMMIT_EMAIL }).map(check => check.level)).toEqual(['ok', 'ok'])
  })

  it('warns about an inactive hook, with the command that turns it on', () => {
    for (const hooksPath of [null, '.husky']) {
      const [hook] = commitChecks({ clone: true, hooksPath, email: COMMIT_EMAIL })
      expect(hook).toMatchObject({ level: 'warn', fix: expect.stringContaining('git config core.hooksPath .githooks') })
    }
  })

  it('warns about another email or none, with the command for this clone only, never repeating the address', () => {
    for (const email of ['someone@example.com', '1+someone@users.noreply.github.com', null]) {
      const [, identity] = commitChecks({ clone: true, hooksPath: '.githooks', email })
      expect(identity).toMatchObject({ level: 'warn', fix: expect.stringContaining(`git config user.email "${COMMIT_EMAIL}"`) })
      expect(identity!.fix).not.toContain('--global')
      if (email) expect(identity!.label).not.toContain(email)
    }
  })

  it('only informs outside a git clone (a downloaded copy)', () => {
    expect(commitChecks({ clone: false, hooksPath: null, email: null })).toEqual([{ level: 'info', label: expect.any(String) }])
  })
})

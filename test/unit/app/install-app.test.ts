/**
 * How each browser installs the app (manualInstall): every browser of an iPhone or iPad, an iPad
 * reporting itself as a Mac included, gets the Share menu's steps; Firefox on Android its menu's;
 * Chrome, Edge, Samsung Internet and the desktop browsers none (Chrome's own dialog, or nothing).
 * And whether the page runs as the installed app (runsInstalled).
 */
import { describe, expect, it } from 'vitest'
import { manualInstall, runsInstalled } from '~/lib/install-app'

const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  ipadAsMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  androidChrome: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  desktopFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
}

describe('manualInstall', () => {
  it('gives every browser of an iPhone or iPad the Share menu\'s steps', () => {
    expect(manualInstall(UA.iphoneSafari, 5)).toBe('ios')
    expect(manualInstall(UA.iphoneChrome, 5)).toBe('ios')
    expect(manualInstall(UA.ipadAsMac, 5)).toBe('ios')
  })

  it('gives Firefox on Android its menu\'s steps', () => {
    expect(manualInstall(UA.androidFirefox, 5)).toBe('firefox')
  })

  it('leaves Chrome on Android to its own dialog, and a Mac or a desktop Firefox without steps', () => {
    expect(manualInstall(UA.androidChrome, 5)).toBeNull()
    expect(manualInstall(UA.ipadAsMac, 0)).toBeNull()
    expect(manualInstall(UA.desktopFirefox, 0)).toBeNull()
  })
})

describe('runsInstalled', () => {
  /** A window whose display mode is `installed` or not, with Safari's home-screen flag. */
  function win(installed: boolean, standalone?: boolean) {
    return {
      matchMedia: (query: string) => ({ matches: installed && query === '(display-mode: standalone)' }) as MediaQueryList,
      navigator: { standalone } as Navigator,
    }
  }

  it('is true in the installed app\'s display mode, or from an iPhone\'s home screen', () => {
    expect(runsInstalled(win(true))).toBe(true)
    expect(runsInstalled(win(false, true))).toBe(true)
  })

  it('is false in a browser tab', () => {
    expect(runsInstalled(win(false))).toBe(false)
    expect(runsInstalled(win(false, false))).toBe(false)
  })
})

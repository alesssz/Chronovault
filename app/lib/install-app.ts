/**
 * Installing the app on the home screen: whether it already runs installed, and how this browser
 * installs it. Chrome, Edge and Samsung Internet hand the page their own install dialog
 * (`beforeinstallprompt`, app/plugins/install-app.client.ts); Apple's browsers and Firefox on
 * Android offer none, only their own menus, whose steps the app can show.
 */
import { isAppleHomeScreenApp } from './google-identity'

/** A browser that installs from its own menu only: the steps to show (InstallAppDialog). */
export type ManualInstall = 'ios' | 'firefox'

/**
 * The menu steps this browser needs, or null where the page gets the browser's own dialog, or
 * nothing at all (a desktop Safari, a desktop Firefox).
 * Every browser on an iPhone or iPad is Safari underneath, and since iOS 16.4 each can add to the
 * home screen from its Share menu; iPadOS reports itself as a Mac, told apart by its touch screen.
 */
export function manualInstall(userAgent: string, maxTouchPoints: number): ManualInstall | null {
  const apple = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)
  if (apple) return 'ios'
  if (/Android/.test(userAgent) && /Firefox\//.test(userAgent)) return 'firefox'
  return null
}

/** The installed app's display mode (the manifest's `display`). */
export const INSTALLED_DISPLAY = '(display-mode: standalone)'

/**
 * The page runs as the installed app, not in a browser tab: the display mode of the manifest, or,
 * on an iPhone or iPad, Safari's own flag for a page opened from the home screen.
 */
export function runsInstalled(win: Pick<Window, 'matchMedia' | 'navigator'> = window): boolean {
  return win.matchMedia(INSTALLED_DISPLAY).matches || isAppleHomeScreenApp(win.navigator)
}

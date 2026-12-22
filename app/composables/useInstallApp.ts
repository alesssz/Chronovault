import type { ManualInstall } from '~/lib/install-app'
import { STORAGE_KEYS } from '~/lib/storage-keys'

/** Chrome's install dialog, handed over by `beforeinstallprompt` (not in TypeScript's DOM types). */
export interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** What the plugin finds (app/plugins/install-app.client.ts); nothing on the server. */
interface InstallState {
  /** The page runs as the installed app, or the app was just installed from it. */
  installed: boolean
  /** The browser handed over its install dialog, not used yet. */
  promptReady: boolean
  /** A browser that installs from its own menu: the steps to show. */
  manual: ManualInstall | null
  /** The install banner was closed on this browser. */
  bannerDismissed: boolean
}

/**
 * The browser's install dialog. Outside the state: an event is no value to keep in useState. It
 * works once: after it, Chrome hands a new one over on a later page load if the app is still not
 * installed.
 */
let deferredPrompt: InstallPromptEvent | null = null

/**
 * Installing the app: whether it can be offered here (`available`: not running installed, and the
 * browser has a dialog or menu steps), the install itself (the browser's dialog, or the steps in
 * InstallAppDialog), and the banner shown once on the main pages (InstallAppBanner).
 */
export function useInstallApp() {
  const state = useState<InstallState>('install-app', () => ({
    installed: false,
    promptReady: false,
    manual: null,
    bannerDismissed: false,
  }))
  /** The menu steps' dialog, open or closed. */
  const instructionsOpen = useState('install-app-instructions', () => false)

  const available = computed(() => !state.value.installed && (state.value.promptReady || state.value.manual !== null))

  /** Called from the plugin: the browser's dialog, kept for the person's tap (Chrome shows none of its own then). */
  function keepPrompt(event: InstallPromptEvent) {
    event.preventDefault()
    deferredPrompt = event
    state.value.promptReady = true
  }

  /** Called from the plugin: installed now, from this tab, or opened as the app. */
  function markInstalled() {
    deferredPrompt = null
    state.value.promptReady = false
    state.value.installed = true
  }

  /**
   * The browser's dialog when it handed one over, else the menu steps. Called straight from a
   * tap: Chrome opens its dialog only during one, so nothing is awaited before `prompt()`.
   */
  async function install() {
    const prompt = deferredPrompt
    if (prompt) {
      deferredPrompt = null
      state.value.promptReady = false
      await prompt.prompt()
      const { outcome } = await prompt.userChoice
      if (outcome === 'accepted') state.value.installed = true
      return
    }
    if (state.value.manual) instructionsOpen.value = true
  }

  /** The banner closed for good on this browser; the account menu still offers the install. */
  function dismissBanner() {
    state.value.bannerDismissed = true
    try {
      localStorage.setItem(STORAGE_KEYS.installBannerDismissed, 'true')
    }
    catch {
      // Storage refused (private mode, full): closed for this visit only.
    }
  }

  return {
    state,
    available,
    manual: computed(() => state.value.manual),
    bannerShown: computed(() => available.value && !state.value.bannerDismissed),
    instructionsOpen,
    keepPrompt,
    markInstalled,
    install,
    dismissBanner,
  }
}

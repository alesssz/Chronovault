/**
 * Whether the app can be installed here, found once as the page starts: Chrome fires
 * `beforeinstallprompt` early, and only to listeners already in place. It fires only while the
 * app is not installed on the device, so an installed app opened in a browser tab gets no offer.
 */
import type { InstallPromptEvent } from '~/composables/useInstallApp'
import { INSTALLED_DISPLAY, manualInstall, runsInstalled } from '~/lib/install-app'
import { STORAGE_KEYS } from '~/lib/storage-keys'

export default defineNuxtPlugin(() => {
  const { state, keepPrompt, markInstalled } = useInstallApp()

  state.value.installed = runsInstalled()
  state.value.manual = manualInstall(navigator.userAgent, navigator.maxTouchPoints)
  try {
    state.value.bannerDismissed = localStorage.getItem(STORAGE_KEYS.installBannerDismissed) === 'true'
  }
  catch {
    // Storage unreadable: the banner shows, and its close button still hides it for the visit.
  }

  window.addEventListener('beforeinstallprompt', event => keepPrompt(event as InstallPromptEvent))
  window.addEventListener('appinstalled', markInstalled)
  window.matchMedia(INSTALLED_DISPLAY).addEventListener('change', (event) => {
    if (event.matches) markInstalled()
  })
})

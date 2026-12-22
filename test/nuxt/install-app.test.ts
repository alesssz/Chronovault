/**
 * Installing the app (useInstallApp, InstallAppDialog): offered only while not installed and when
 * the browser has a dialog or menu steps; the browser's dialog used once, the app installed when
 * accepted; the menu steps opened where there is no dialog; the banner closed for good.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { UApp } from '#components'
import { type InstallPromptEvent, useInstallApp } from '~/composables/useInstallApp'
import { STORAGE_KEYS } from '~/lib/storage-keys'
import InstallAppDialog from '~/components/InstallAppDialog.vue'

/** A `beforeinstallprompt` event whose dialog answers `outcome`. */
function promptEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as InstallPromptEvent
  event.prompt = vi.fn(async () => undefined)
  event.userChoice = Promise.resolve({ outcome })
  return event
}

beforeEach(() => {
  const app = useInstallApp()
  // No dialog left over from another test, then a browser tab with nothing to offer.
  app.markInstalled()
  app.state.value = { installed: false, promptReady: false, manual: null, bannerDismissed: false }
  app.instructionsOpen.value = false
  localStorage.clear()
})

describe('useInstallApp', () => {
  it('offers nothing where the browser has no dialog and no menu steps', () => {
    expect(useInstallApp().available.value).toBe(false)
  })

  it('keeps the browser\'s dialog for the tap, and installs when it is accepted', async () => {
    const app = useInstallApp()
    const event = promptEvent('accepted')
    app.keepPrompt(event)
    expect(event.defaultPrevented).toBe(true)
    expect(app.available.value).toBe(true)
    expect(app.bannerShown.value).toBe(true)

    await app.install()
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(app.state.value.installed).toBe(true)
    expect(app.available.value).toBe(false)
  })

  it('uses a dialog once: dismissed, nothing is offered until the browser hands a new one over', async () => {
    const app = useInstallApp()
    const event = promptEvent('dismissed')
    app.keepPrompt(event)
    await app.install()
    await app.install()
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(app.state.value.installed).toBe(false)
    expect(app.available.value).toBe(false)
  })

  it('opens the menu steps where the browser has no dialog', async () => {
    const app = useInstallApp()
    app.state.value.manual = 'ios'
    expect(app.available.value).toBe(true)
    await app.install()
    expect(app.instructionsOpen.value).toBe(true)
  })

  it('offers nothing once installed, menu steps or not', () => {
    const app = useInstallApp()
    app.state.value.manual = 'ios'
    app.markInstalled()
    expect(app.available.value).toBe(false)
  })

  it('closes the banner for good, the install still offered', () => {
    const app = useInstallApp()
    app.state.value.manual = 'firefox'
    app.dismissBanner()
    expect(app.bannerShown.value).toBe(false)
    expect(app.available.value).toBe(true)
    expect(localStorage.getItem(STORAGE_KEYS.installBannerDismissed)).toBe('true')
  })
})

describe('InstallAppDialog', () => {
  /** The dialog inside UApp (its overlays' context), opened with the steps of `way`. */
  async function openSteps(way: 'ios' | 'firefox') {
    const app = useInstallApp()
    app.state.value.manual = way
    await mountSuspended(defineComponent({ render: () => h(UApp, () => h(InstallAppDialog)) }))
    app.instructionsOpen.value = true
    await nextTick()
    await nextTick()
    return document.querySelector('[data-testid="install-steps"]')?.textContent ?? ''
  }

  it('shows the Share menu\'s steps on an iPhone, and Firefox\'s menu on Android', async () => {
    expect(await openSteps('ios')).toContain('Add to Home Screen')
    useInstallApp().instructionsOpen.value = false
    await nextTick()
    expect(await openSteps('firefox')).toContain('Add app to Home screen')
  })
})

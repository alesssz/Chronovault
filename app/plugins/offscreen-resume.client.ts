/**
 * Back on screen after playback stopped with the screen off for want of network: the track is
 * loaded again, playing, and on Android a notice says why it stopped and how to avoid it. A few
 * minutes after the screen goes off, Android's battery saver cuts the network of an app whose
 * battery use is "optimized" (the default): the next track cannot be asked for, and no page can
 * lift that restriction itself. Only the person can, in Chrome's settings.
 */
export default defineNuxtPlugin(() => {
  const player = usePlayerStore()
  const toast = useToast()
  // The setting to change is Android's; elsewhere the track is just loaded again.
  const android = /Android/i.test(navigator.userAgent)

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !player.resumeAfterOffscreenStop() || !android) return
    toast.add({
      title: 'Playback stopped with the screen off',
      description: 'Android cut the network to save battery. To keep listening with the screen locked: Settings → Apps → Chrome → Battery → Unrestricted.',
      icon: 'i-lucide-battery-warning',
      color: 'warning',
      // Long enough to read it, and to follow it.
      duration: 30_000,
    })
  })
})

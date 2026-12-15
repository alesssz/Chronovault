import { getAudioEngine } from '~/lib/audio-engine'
import { logPlayer, startNetworkProbe } from '~/lib/player-log'

/**
 * Fills the player's log (app/lib/player-log.ts, read on /player-log): the audio element's events,
 * the player's status and track, and what happens to the page around them (hidden, frozen by the
 * browser, offline, an audio device coming or going). With the screen locked these are the only
 * witnesses of a track change; the Media Session's commands are logged where they arrive
 * (media-session.client.ts), and the next track asked for ahead in lib/player/playback.ts.
 * After a stop for want of network with the screen off, the network probe (startNetworkProbe)
 * logs whether requests get through until the screen is on again. Temporary, like the log.
 */
export default defineNuxtPlugin(() => {
  const player = usePlayerStore()

  /** `1:05`. */
  const clock = (seconds: number) => (Number.isFinite(seconds) ? formatTime(seconds) : '?')

  const element = getAudioEngine().element
  if (element) {
    // Not timeupdate, progress nor suspend: several a second, they would push everything else out.
    for (const type of ['loadstart', 'canplay', 'play', 'playing', 'pause', 'waiting', 'stalled', 'ended', 'emptied', 'error']) {
      element.addEventListener(type, () => {
        const where = `${clock(element.currentTime)} / ${clock(element.duration)}`
        const state = type === 'waiting' || type === 'stalled' || type === 'error'
          ? ` · ready ${element.readyState}, network ${element.networkState}${element.error ? `, code ${element.error.code}` : ''}`
          : ''
        logPlayer('audio', `${type} at ${where}${state}`)
      })
    }
  }

  watch(() => player.status, (status, before) => logPlayer('player', `${before} → ${status}`))
  watch(() => player.current?.id, () => {
    if (player.current) logPlayer('player', `track "${player.current.title}"`)
  })
  watch(() => player.error, (error) => {
    if (error) logPlayer('player', `error: ${error}`)
  })

  // When the screen went off (null while on screen): the probe counts its minutes from it.
  let hiddenAt = document.visibilityState === 'hidden' ? Date.now() : null
  let stopProbe: (() => void) | null = null
  const endProbe = () => {
    stopProbe?.()
    stopProbe = null
  }

  document.addEventListener('visibilitychange', () => {
    logPlayer('page', document.visibilityState)
    hiddenAt = document.visibilityState === 'hidden' ? Date.now() : null
    if (hiddenAt === null) endProbe()
  })
  watch(() => player.stoppedOffscreen, (stopped) => {
    endProbe()
    if (!stopped || hiddenAt === null) return
    stopProbe = startNetworkProbe({
      hiddenAt,
      // The health check: no database, no session. A request still held after 25 s counts
      // as no network, so each answer comes before the next ask.
      request: () => fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(25_000) }),
    })
  })

  // Chrome freezes a hidden page to save power (the Page Lifecycle API), and says so.
  document.addEventListener('freeze', () => logPlayer('page', 'frozen'))
  document.addEventListener('resume', () => logPlayer('page', 'resumed'))
  window.addEventListener('online', () => logPlayer('page', 'online'))
  window.addEventListener('offline', () => logPlayer('page', 'offline'))
  // A headset or a car connecting or going away.
  navigator.mediaDevices?.addEventListener?.('devicechange', () => logPlayer('page', 'audio devices changed'))
  logPlayer('page', `opened ${location.pathname}`)
})

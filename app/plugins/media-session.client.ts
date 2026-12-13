import {
  setMediaSessionHandlers,
  setMediaSessionPlaybackState,
  setMediaSessionPosition,
  setMediaSessionTrack,
} from '~/lib/media-session'
import { logPlayer } from '~/lib/player-log'

/**
 * Connects the player store to the operating system's Media Session
 * (lock screen, notifications, keyboard media keys).
 */
export default defineNuxtPlugin(() => {
  const player = usePlayerStore()

  // Each command logged as it arrives (the player's log): a car's head unit sends them too.
  setMediaSessionHandlers({
    play: () => {
      logPlayer('session', 'play received')
      void player.play()
    },
    pause: () => {
      logPlayer('session', 'pause received')
      player.pause()
    },
    stop: () => {
      logPlayer('session', 'stop received')
      player.stop()
    },
    previous: () => {
      logPlayer('session', 'previous received')
      void player.previous()
    },
    next: () => {
      logPlayer('session', 'next received')
      void player.next()
    },
    seekTo: (seconds) => {
      logPlayer('session', `seek to ${formatTime(seconds)} received`)
      player.seek(seconds)
    },
  })

  watch(() => player.current, (track) => {
    setMediaSessionTrack(track
      ? { title: track.title, artist: track.composers, album: track.album, artworkUrl: track.coverUrl }
      : null)
  })

  watch(() => player.status, (status) => {
    const state = status === 'playing' ? 'playing' : status === 'idle' ? 'none' : 'paused'
    logPlayer('session', `state ${state} (player ${status})`)
    setMediaSessionPlaybackState(state)
    setMediaSessionPosition(player.duration, player.currentTime, player.playbackRate)
  })

  // The position feeds the lock-screen progress bar: updating it every few seconds
  // (and whenever the speed changes) is enough.
  watch([() => Math.floor(player.currentTime / 5), () => player.playbackRate], () => {
    setMediaSessionPosition(player.duration, player.currentTime, player.playbackRate)
  })
})

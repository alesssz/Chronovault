/**
 * Playback of one track at a time: the reactive mirror of the audio engine
 * (status, time, duration, volume, speed) and the commands that drive it
 * (load, play, pause, seek…). It knows nothing of the queue: the store
 * (app/stores/player.ts) tells it which track to load, and hears from it
 * when a track ends.
 *
 * Audio is streamed from signed URLs that expire. A paused track can sit for
 * hours, so before resuming or seeking an expired URL is replaced with a
 * fresh one at the same position; when storage refuses a URL anyway, the
 * source is reloaded once before an error is shown.
 *
 * The next track can be asked for ahead (prefetch, called by the store as
 * soon as the current one plays): its data, its address and its whole file,
 * held in memory (audio-download.ts). load() then starts it in the same
 * moment the previous one ended, with no network wait, and with the screen
 * locked from memory, since Chrome then lets the audio element download only
 * while it plays. A track with nothing ready, loaded with the screen locked
 * (a skip from the lock screen), is downloaded whole before it starts.
 *
 * A few minutes after the screen goes off, Android may cut the network to
 * save battery (unless Chrome's battery use is unrestricted): a track that
 * then fails to load waits, in error, for the screen to come back on, and
 * is loaded again then (resumeAfterOffscreenStop).
 *
 * The actual audio lives in the engine (`getAudioEngine`, one `<audio>`
 * element outside Vue): this part only holds reactive state and commands.
 */
import { computed, ref, shallowRef } from 'vue'
import type { PlaybackSource } from '~~/shared/types/track'
import { clamp } from '~~/shared/utils/numbers'
import { getAudioEngine, pageControlsVolume, type PlaybackEngine } from '~/lib/audio-engine'
import { logPlayer } from '~/lib/player-log'
import { getErrorMessage, isNetworkError } from '~/utils/errors'
import { downloadAudio, releaseAudio, type DownloadedAudio } from './audio-download'
import { readStoredVolume, storeVolume } from './settings'
import type { TrackSource } from './sources'
import type { PlayerStatus, PlayerTrack, QueueItem } from './types'

/** A signed URL this close to its expiry is replaced before being used again. */
const SOURCE_EXPIRY_MARGIN_MS = 60_000
/** Playback speed bounds (the sync editor uses 0.5 and 0.75). */
const MIN_PLAYBACK_RATE = 0.25
/** Upper speed bound, above anything the UI offers. */
const MAX_PLAYBACK_RATE = 2

/** What playback needs from the store that owns it. */
export interface PlaybackOptions {
  /** Where track data and streaming URLs come from right now (it changes with the page). */
  source: () => TrackSource
  /** Loads the current queue track again, playing (resuming after an error). */
  reload: () => Promise<void>
  /**
   * A track played to its end. Returns true when the store moves on (next
   * track, repeat); false leaves the player paused at the end.
   */
  onEnded: () => boolean
}

/** Reactive playback of one track; create one per player (see the file comment). */
export function createPlayback({ source, reload, onEnded }: PlaybackOptions) {
  /**
   * Full data of the loaded track (lyrics, peaks). Set only once its audio
   * is in the engine. shallowRef: it is replaced, never mutated in place.
   */
  const current = shallowRef<PlayerTrack | null>(null)
  /** Lifecycle of the player (see PlayerStatus). */
  const status = ref<PlayerStatus>('idle')
  /** The element is waiting for data (spinner on the play button). */
  const buffering = ref(false)
  /** Position in seconds, updated every animation frame while playing. */
  const currentTime = ref(0)
  /** From the track data at first, then from the audio element once known. */
  const duration = ref(0)
  /**
   * 0..1, restored from the previous visit where the page offers a volume of
   * its own; always 1 on touch screens, where the hardware buttons own it
   * (pageControlsVolume): a low level saved there could not be raised again.
   */
  const volume = ref(pageControlsVolume() ? readStoredVolume() : 1)
  /** Mute is separate from the volume, so unmuting brings the old level back. */
  const muted = ref(false)
  /** Playback speed (1 = normal); slowed down while syncing lyrics. */
  const playbackRate = ref(1)
  /** Message of the last failure (status 'error'), shown in the player bar. */
  const error = ref<string | null>(null)
  /**
   * That failure was a track that could not load for want of network while
   * the page was hidden: Android's battery saver, not the track. Loaded
   * again once back on screen (resumeAfterOffscreenStop).
   */
  const stoppedOffscreen = ref(false)

  /** Something is loaded (or loading): the player bar is shown. */
  const isActive = computed(() => status.value !== 'idle')
  /** Audio is playing right now (Play/Pause icons). */
  const isPlaying = computed(() => status.value === 'playing')
  /** 0..1 position in the track, for the thin progress line of the mobile bar. */
  const progress = computed(() => (duration.value > 0 ? Math.min(1, currentTime.value / duration.value) : 0))
  /**
   * Goes up each time the loaded track starts over without being loaded
   * again: a replay ("repeat one", or "repeat all" on a single track), or
   * play pressed once it has ended. The play counter
   * (app/plugins/play-counter.client.ts) starts afresh at each change: one
   * more listen of the same track is measured on its own, as a new one (what
   * the server adds is its call: one row per listener, track and day).
   */
  const listen = ref(0)

  // --- Non-reactive internals ----------------------------------------------------------
  /** The audio engine, wired to this player on first use (see engine()). */
  let engineRef: PlaybackEngine | null = null
  /** Incremented on every track change: responses of superseded loads are discarded. */
  let loadToken = 0
  /** Expiry (ms since epoch) of the signed URL loaded in the engine. */
  let sourceExpiresAt = 0
  /** Whether the current source was already reloaded after a failure. */
  let sourceRecovered = false
  /** A source reload is in progress: engine errors are handled by it. */
  let recovering = false
  /**
   * Incremented by every source reload: a reload answered after a newer one
   * started is stale and applies nothing. A seek and a Play on an expired
   * track each start one; without the round, the seek's, answering last,
   * would put its address in the element after the Play's and leave the
   * track paused.
   */
  let recoveryRound = 0
  /**
   * Whether the track being loaded starts once it is in: load()'s `autoplay`,
   * then whatever play, pause or play/pause pressed meanwhile asked for. The
   * play button is disabled while loading, but other controls are not (a
   * share page's big Play button, the keyboard, the lock screen), and a press
   * there during the load must not leave the track sitting paused.
   */
  let autoplayWanted = false
  /** The loaded track played to its end and stayed there (no next track): playing it again is a new listen. */
  let endedHere = false
  /** The file in the engine, when it plays from memory: released when another source replaces it. */
  let memoryAudio: DownloadedAudio | null = null
  /** The download the current load waits for (screen locked): a newer load cancels it. */
  let loadDownload: AbortController | null = null

  /**
   * The shared audio engine, created lazily (it needs the browser) and wired
   * once: its events become reactive state, `ended` is handed to the store,
   * and errors trigger the expired-URL recovery.
   */
  function engine(): PlaybackEngine {
    if (engineRef) return engineRef
    const e = getAudioEngine()
    e.setVolume(volume.value)
    e.on('time', (t) => {
      currentTime.value = t
    })
    e.on('duration', (d) => {
      if (d > 0) duration.value = d
    })
    e.on('play', () => {
      status.value = 'playing'
    })
    e.on('pause', () => {
      // A pause fired while loading/erroring must not hide those states.
      if (status.value === 'playing') status.value = 'paused'
    })
    e.on('buffering', (waiting) => {
      buffering.value = waiting
      // Audio is flowing again: a later failure may be recovered once more.
      if (!waiting) sourceRecovered = false
    })
    e.on('ended', () => {
      // Logged before the store moves on: the audio element's own `ended` reaches the log after
      // the next track's source has replaced this one.
      logPlayer('player', `ended "${current.value?.title ?? '?'}" at ${Math.round(e.currentTime)} s of ${Math.round(e.duration)} s`)
      if (onEnded()) return
      status.value = 'paused'
      endedHere = true
    })
    e.on('error', (message) => {
      // Initial loads and reloads handle their own failures.
      if (status.value === 'idle' || status.value === 'loading' || recovering) return
      // Typically an expired signed URL refused while seeking or buffering.
      void recoverSource(status.value === 'playing').then((ok) => {
        if (!ok) fail(message)
      })
    })
    engineRef = e
    return e
  }

  /** Puts the player in the error state with a message for the bar. */
  function fail(message: string): void {
    status.value = 'error'
    error.value = message
  }

  // --- Signed URLs ---------------------------------------------------------------------

  /** The loaded signed URL is expired, or about to (less than a minute left). */
  function sourceExpired(): boolean {
    return Date.now() > sourceExpiresAt - SOURCE_EXPIRY_MARGIN_MS
  }

  /**
   * Puts a signed URL in the engine, or the file downloaded from it (`memory`),
   * remembers its expiry and moves to `position` (applied by the element as
   * soon as the metadata is in). The file played before, if it was in memory,
   * is released.
   */
  function applySource(playback: PlaybackSource, position: number, memory: DownloadedAudio | null = null): void {
    const e = engine()
    e.load(memory?.url ?? playback.url)
    releaseAudio(memoryAudio)
    memoryAudio = memory
    // A file in memory never expires; a failure on it reloads from a fresh signed URL (recoverSource).
    sourceExpiresAt = memory ? Number.POSITIVE_INFINITY : Date.parse(playback.expiresAt) || 0
    if (position > 0) e.seek(position)
  }

  /**
   * Loads a fresh signed URL for `trackId` into the engine, starting at
   * `position`; false when a newer load (`token`) or, for a source reload,
   * a newer reload (`round`, see recoveryRound) took over meanwhile.
   */
  async function loadSource(trackId: string, position: number, token: number, round?: number): Promise<boolean> {
    const playback = await source().playback(trackId)
    if (token !== loadToken || (round !== undefined && round !== recoveryRound)) return false
    applySource(playback, position)
    return true
  }

  /**
   * Replaces the current source with a fresh signed URL at the current
   * position, at most once per source. Resolves to false when it gives up.
   * A newer reload supersedes it: its late answer then applies nothing.
   */
  async function recoverSource(
    resume: boolean,
    // The element's own position by default: the waveform may have just moved it. While
    // another reload is on its way the element was not moved (a seek on an expired address
    // only sets the shown position), so the position shown is the one to resume at.
    position = recovering ? currentTime.value : engine().currentTime || currentTime.value,
  ): Promise<boolean> {
    const track = current.value
    if (!track || sourceRecovered) return false
    sourceRecovered = true
    recovering = true
    // The load this recovery belongs to: a newer load makes it moot.
    const token = loadToken
    // This reload's round: a newer reload makes it moot too.
    const round = ++recoveryRound
    try {
      if (!(await loadSource(track.id, position, token, round))) return true
      if (resume) await engine().play()
      else if (status.value !== 'paused') status.value = 'paused'
      return true
    }
    catch (err) {
      // Paused while the fresh source was starting: recovered, just not playing.
      return isInterrupted(err)
    }
    finally {
      // The latest reload says when reloading is over (an older one ending changes nothing).
      if (round === recoveryRound) recovering = false
    }
  }

  // --- The next track, asked for ahead ------------------------------------------------
  // Loading the next track only when one ends would take two requests (its data and its
  // streaming address): a pause of a few hundred ms on the deployed app. And with the
  // screen locked, Chrome holds back the element's download of a file it does not play
  // yet: playback stopped between two tracks until the screen came on. The store asks for
  // the next track early in the current one (prefetch), its file downloaded into memory;
  // load() then finds it ready and starts it in the same moment, from memory.

  /** A track's data and streaming address, as load() needs them. */
  interface TrackData {
    /** Everything the player shows about the track. */
    detail: PlayerTrack
    /** Its streaming address and when that expires. */
    playback: PlaybackSource
  }

  /** The track asked for ahead: one at most, the last one asked for. */
  interface Prepared {
    /** Which track, from which source (see preparedKey). */
    key: string
    /** The two requests, on their way or done. */
    promise: Promise<TrackData>
    /** Their answer once in (null until then): load() uses it without waiting. */
    ready: TrackData | null
    /** The file's download, started once the address is in (null until then). */
    audio: Promise<DownloadedAudio> | null
    /** The file once downloaded (null until then): load() plays it from memory. */
    downloaded: DownloadedAudio | null
    /** Cancels the download. */
    abort: AbortController
    /** Replaced or forgotten before load() took it: what it downloads is released. */
    dropped: boolean
  }
  /** The track asked for ahead, until load() takes it (or another one replaces it); null when none. */
  let prepared: Prepared | null = null

  /** Identifies a track of the current source: the same id from another source (a share page) is another track. */
  function preparedKey(trackId: string): string {
    return `${source().key}|${trackId}`
  }

  /** A track's data and streaming address from the current source, in parallel. */
  async function fetchTrack(trackId: string): Promise<TrackData> {
    // The source now (a share page may take the player over while the requests are out).
    const from = source()
    const [detail, playback] = await Promise.all([from.get(trackId), from.playback(trackId)])
    return { detail, playback }
  }

  /** The address expires within the safety margin: not worth starting with (see sourceExpired). */
  function expiresSoon(playback: PlaybackSource): boolean {
    return Date.now() > (Date.parse(playback.expiresAt) || 0) - SOURCE_EXPIRY_MARGIN_MS
  }

  /** Forgets a track asked for ahead that load() will not take: its download stops, its file is released. */
  function dropPrepared(entry: Prepared | null): void {
    if (!entry) return
    entry.dropped = true
    entry.abort.abort()
    releaseAudio(entry.downloaded)
    entry.downloaded = null
  }

  /**
   * Asks for `item`'s data and address now, then downloads its file, so that
   * loading it later needs no network wait, even with the screen locked.
   * Asking for another track replaces it (the next one changed: Up next
   * edited, shuffle, a skip), its download cancelled; asking again for the
   * same one does nothing. A failure is forgotten: load() then asks as usual.
   */
  function prefetch(item: QueueItem): void {
    const key = preparedKey(item.id)
    if (prepared?.key === key) return
    dropPrepared(prepared)
    const entry: Prepared = { key, promise: fetchTrack(item.id), ready: null, audio: null, downloaded: null, abort: new AbortController(), dropped: false }
    prepared = entry
    logPlayer('player', `next asked ahead: "${item.title}"`)
    entry.promise.then(
      (data) => {
        entry.ready = data
        logPlayer('player', `next ready: "${item.title}"`)
        if (entry.dropped) return
        entry.audio = downloadAudio(data.playback.url, entry.abort.signal)
        entry.audio.then(
          (audio) => {
            if (entry.dropped) return releaseAudio(audio)
            entry.downloaded = audio
            logPlayer('player', `next in memory: "${item.title}", ${megabytes(audio.size)}`)
          },
          // Streamed as before when its turn comes (or downloaded then, with the screen locked).
          (err: unknown) => logPlayer('player', `next download failed: ${getErrorMessage(err)}`),
        )
      },
      (err: unknown) => {
        logPlayer('player', `next ahead failed: ${getErrorMessage(err)}`)
        // Still the one waiting: forget it, so load() asks again.
        if (prepared === entry) prepared = null
      },
    )
  }

  /**
   * The file of the track being loaded, in memory, for a start with the screen
   * locked: the one downloaded ahead (waited for if still on its way), else
   * downloaded now. Null when the download fails or is too large: the track is
   * then streamed, as before; without network it throws instead. A newer load
   * cancels the wait.
   */
  async function downloadForLoad(playback: PlaybackSource, ahead: Prepared | null): Promise<DownloadedAudio | null> {
    loadDownload?.abort()
    const abort = ahead?.audio ? ahead.abort : new AbortController()
    loadDownload = abort
    logPlayer('player', ahead?.audio ? 'screen off: waiting for the file asked ahead' : 'screen off: downloading the file before playing')
    try {
      const audio = ahead?.audio
        ? await ahead.audio.catch(() => downloadAudio(playback.url, abort.signal))
        : await downloadAudio(playback.url, abort.signal)
      logPlayer('player', `in memory: ${megabytes(audio.size)}`)
      return audio
    }
    catch (err) {
      // Cancelled by a newer load (skips in a row): that one goes on, nothing is streamed for this one.
      if (abort.signal.aborted) {
        logPlayer('player', 'download cancelled: another track asked for')
        return null
      }
      // No network (Android's battery saver): streaming would stall as well. The load fails, and
      // the track is loaded again once the screen is on (resumeAfterOffscreenStop).
      if (isNetworkError(err)) throw err
      logPlayer('player', `download failed, streaming instead: ${getErrorMessage(err)}`)
      return null
    }
  }

  /** What was asked for ahead for `item`, if anything: handed over once (load() takes it). */
  function claimPrepared(item: QueueItem): Prepared | null {
    const entry = prepared?.key === preparedKey(item.id) ? prepared : null
    if (entry) prepared = null
    return entry
  }

  // --- Commands ------------------------------------------------------------------------

  /**
   * Loads `item` in place of the current track; `position` resumes inside
   * it. Its data and address come from what was asked for ahead (prefetch)
   * when there is any: already in, the track starts at once, in this very
   * call; still on its way, it is waited for; failed or about to expire, they
   * are asked for again. A later load supersedes this one: its late responses
   * are ignored.
   */
  async function load(item: QueueItem, autoplay: boolean, position = 0): Promise<void> {
    const token = ++loadToken
    const e = engine()
    const ahead = claimPrepared(item)
    // A download a previous load was waiting for (skips with the screen locked) is not needed any more.
    loadDownload?.abort()
    loadDownload = null

    e.pause()
    status.value = 'loading'
    error.value = null
    stoppedOffscreen.value = false
    currentTime.value = 0
    duration.value = item.durationSeconds ?? 0
    sourceRecovered = false
    // Start once in, unless a press during the load says otherwise (see play/pause/togglePlay).
    autoplayWanted = autoplay
    endedHere = false
    logPlayer('player', `load "${item.title}": ${ahead?.downloaded ? 'in memory' : ahead?.ready ? 'ready ahead' : ahead ? 'waiting for the request ahead' : 'asking now'}${autoplay ? ', then play' : ''}`)

    try {
      // Ready: no await at all here, so play() below runs in the same moment as the track
      // that just ended. Otherwise wait for it (asking again if it failed), or ask now (a
      // failure then is the load's own, reported as usual).
      let { detail, playback } = ahead?.ready
        ?? await (ahead ? ahead.promise.catch(() => fetchTrack(item.id)) : fetchTrack(item.id))
      // Already in memory: started from there at once, whether the screen is on or off.
      let memory = ahead?.downloaded ?? null
      // Asked for long ago (a paused track): the address may be about to expire.
      if (!memory && expiresSoon(playback)) ({ detail, playback } = await fetchTrack(item.id))
      if (token !== loadToken) return
      // The screen locked: the element could not download it, so it plays from memory, downloaded
      // first if it is not yet. The screen on: streamed, as it starts sooner; a download still on
      // its way is not needed.
      if (!memory && isPageHidden()) memory = await downloadForLoad(playback, ahead)
      else if (!memory) dropPrepared(ahead)
      if (token !== loadToken) {
        releaseAudio(memory)
        return
      }
      // Audio source first, then the current track: the waveform mounted when
      // `current` changes already finds the audio element on the right file.
      applySource(playback, position, memory)
      if (position > 0) currentTime.value = position
      current.value = detail
      if (detail.durationSeconds) duration.value = detail.durationSeconds
      // Read now, not from `autoplay`: play or pause may have been pressed while it loaded.
      if (!autoplayWanted) {
        status.value = 'paused'
        return
      }
      try {
        await e.play()
        logPlayer('player', 'play() accepted')
      }
      catch (err) {
        logPlayer('player', `play() refused: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`)
        if (token !== loadToken || isInterrupted(err)) return
        if (!(await recoverSource(true))) throw err
      }
    }
    catch (err) {
      if (token !== loadToken) return
      stoppedOffscreen.value = isPageHidden() && isNetworkError(err)
      fail(getErrorMessage(err, 'Could not play the track'))
    }
  }

  /**
   * Back on screen: a track that could not load for want of network while
   * the page was hidden (stoppedOffscreen) is loaded again, playing. True
   * when it was, so the caller can say why playback had stopped.
   */
  function resumeAfterOffscreenStop(): boolean {
    if (!stoppedOffscreen.value || status.value !== 'error') return false
    stoppedOffscreen.value = false
    logPlayer('player', 'back on screen: loading again the track the network cut')
    void play()
    return true
  }

  /**
   * Resumes playback. While the track is still loading it starts once in;
   * after an error it reloads the track (through the store, which knows the
   * queue); with an expired URL it first loads a fresh one at the same
   * position; if the browser refuses to play, it tries one reload before
   * giving up. A track that had ended starts over: a new listen.
   */
  async function play(): Promise<void> {
    // Still loading: it starts once in (see autoplayWanted).
    if (status.value === 'loading') {
      autoplayWanted = true
      return
    }
    if (status.value === 'idle') return
    if (status.value === 'error') return reload()
    // Played to its end: the element starts over from 0:00, and that is a new listen.
    if (endedHere) {
      endedHere = false
      listen.value++
    }

    // A track paused for hours: its signed URL has expired in the meantime.
    if (sourceExpired()) {
      sourceRecovered = false
      if (!(await recoverSource(true))) fail('Could not resume playback')
      return
    }
    try {
      await engine().play()
    }
    catch (err) {
      if (isInterrupted(err)) return
      if (!(await recoverSource(true))) fail(getErrorMessage(err, 'Could not start playback'))
    }
  }

  /** Pauses; while loading, the track will stay paused once in. No-op otherwise unless playing. */
  function pause(): void {
    if (status.value === 'loading') autoplayWanted = false
    else if (status.value === 'playing') engine().pause()
  }

  /**
   * Play/pause button. While loading it flips what happens once the track is
   * in: a track being cued paused (a share page on open) will start, one
   * about to start will stay paused.
   */
  async function togglePlay(): Promise<void> {
    if (status.value === 'loading') autoplayWanted = !autoplayWanted
    else if (status.value === 'playing') pause()
    else await play()
  }

  /** Stop button: pause and back to the start, keeping the track loaded. */
  function stop(): void {
    if (!isActive.value) return
    engine().stop()
    currentTime.value = 0
    if (status.value === 'playing') status.value = 'paused'
  }

  /**
   * Starts the loaded track again from 0:00 without reloading it ("repeat
   * one"). An expired URL is replaced first, at 0:00 (seeking it would make
   * the browser request the file again and fail).
   */
  async function replay(): Promise<void> {
    // The same track from the start again: one more listen.
    listen.value++
    currentTime.value = 0
    if (sourceExpired()) {
      sourceRecovered = false
      if (!(await recoverSource(true, 0))) fail('Could not replay the track')
      return
    }
    engine().seek(0)
    await play()
  }

  /**
   * Moves the position. The UI updates at once; with an expired URL the
   * source is reloaded at that position (seeking makes the browser request
   * the file again, which would fail).
   */
  function seek(seconds: number): void {
    if (!isActive.value) return
    const position = Math.max(0, seconds)
    currentTime.value = position
    if (current.value && sourceExpired() && status.value !== 'loading') {
      // Seeking makes the browser request the file again: use a fresh URL.
      sourceRecovered = false
      void recoverSource(status.value === 'playing', position).then((ok) => {
        if (!ok) fail('Could not reload the track')
      })
      return
    }
    engine().seek(position)
  }

  /** Sets the volume (0..1, remembered); raising it above 0 also unmutes. */
  function setVolume(value: number): void {
    volume.value = clamp(value, 0, 1)
    engine().setVolume(volume.value)
    if (volume.value > 0 && muted.value) setMuted(false)
    storeVolume(volume.value)
  }

  /** Mutes or unmutes without touching the volume level. */
  function setMuted(value: boolean): void {
    muted.value = value
    engine().setMuted(value)
  }

  /** Mute button. */
  function toggleMute(): void {
    setMuted(!muted.value)
  }

  /** Changes the playback speed, keeping the pitch (e.g. 0.75 while syncing lyrics). */
  function setPlaybackRate(rate: number): void {
    const value = clamp(rate, MIN_PLAYBACK_RATE, MAX_PLAYBACK_RATE)
    if (value === playbackRate.value) return
    playbackRate.value = value
    engine().setPlaybackRate(value)
  }

  /**
   * The track's audio file was replaced (the editor's Replace audio): the old
   * file is about to be deleted, so the loaded track moves to the new one at
   * the same second, playing if it was, paused if it was (a fresh address from
   * the source, which now names the new file). A track asked for ahead is
   * forgotten, its address naming the old file. A track that is not the loaded
   * one needs nothing more: its next load asks for its address anyway.
   */
  async function reloadAudio(trackId: string): Promise<void> {
    if (prepared?.key === preparedKey(trackId)) {
      dropPrepared(prepared)
      prepared = null
    }
    // Only the loaded track, once in: a load on its way asks for the address itself, an error reloads on Play.
    if (current.value?.id !== trackId || (status.value !== 'playing' && status.value !== 'paused')) return
    // Allowed even if this source already recovered once: this is a new file, not a retry.
    sourceRecovered = false
    if (!(await recoverSource(status.value === 'playing'))) fail('Could not load the new audio file')
  }

  /**
   * Drops the audio source and goes back to idle (player closed). Pending
   * loads are discarded; the volume and mute stay, the speed goes back to 1.
   */
  function reset(): void {
    loadToken++
    dropPrepared(prepared)
    prepared = null
    loadDownload?.abort()
    loadDownload = null
    if (engineRef) engineRef.unload()
    releaseAudio(memoryAudio)
    memoryAudio = null
    current.value = null
    status.value = 'idle'
    currentTime.value = 0
    duration.value = 0
    error.value = null
    stoppedOffscreen.value = false
    sourceExpiresAt = 0
    sourceRecovered = false
    endedHere = false
    if (playbackRate.value !== 1) {
      playbackRate.value = 1
      engineRef?.setPlaybackRate(1)
    }
  }

  return {
    current, status, buffering, currentTime, duration, volume, muted, playbackRate, error, stoppedOffscreen,
    isActive, isPlaying, progress, listen,
    load, prefetch, play, pause, togglePlay, stop, replay, seek, setVolume, setMuted, toggleMute, setPlaybackRate, reset,
    reloadAudio, resumeAfterOffscreenStop,
  }
}

/**
 * play() was cut short on purpose: a pause (or a new source) came before the
 * audio started. Browsers reject it with an AbortError; it is not a failure.
 */
function isInterrupted(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError'
}

/** The page is not on screen (the phone locked, another app in front); false where there is no document (tests). */
function isPageHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden'
}

/** `31.4 MB`, for the player's log. */
function megabytes(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

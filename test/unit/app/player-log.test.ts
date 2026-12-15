/**
 * The player's log (app/lib/player-log.ts): entries kept in order up to the limit, the oldest
 * dropped, read as text one line per event, emptied on demand; a storage that is missing, full
 * or holds something else never stops the player. The network probe: one request every
 * interval, each answer logged with the minutes since the screen went off, never two at once.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  NETWORK_PROBE_INTERVAL_MS, PLAYER_LOG_LIMIT, clearPlayerLog, formatPlayerLog, logPlayer, readPlayerLog, startNetworkProbe,
} from '~/lib/player-log'
import { STORAGE_KEYS } from '~/lib/storage-keys'

/** A Storage in memory. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial))
  return {
    get length() { return data.size },
    clear: () => data.clear(),
    getItem: key => data.get(key) ?? null,
    key: index => [...data.keys()][index] ?? null,
    removeItem: (key) => { data.delete(key) },
    setItem: (key, value) => { data.set(key, String(value)) },
  }
}

describe('logPlayer and readPlayerLog', () => {
  it('keeps entries in the order they came', () => {
    const storage = memoryStorage()
    logPlayer('audio', 'ended at 3:41 / 3:41', storage, 1000)
    logPlayer('player', 'loading → playing', storage, 2000)
    expect(readPlayerLog(storage).map(entry => [entry.at, entry.kind, entry.detail])).toEqual([
      [1000, 'audio', 'ended at 3:41 / 3:41'],
      [2000, 'player', 'loading → playing'],
    ])
  })

  it('keeps the last entries only, dropping the oldest', () => {
    const storage = memoryStorage()
    for (let i = 0; i < PLAYER_LOG_LIMIT + 5; i++) logPlayer('audio', `event ${i}`, storage, i)
    const entries = readPlayerLog(storage)
    expect(entries).toHaveLength(PLAYER_LOG_LIMIT)
    expect(entries[0]!.detail).toBe('event 5')
    expect(entries.at(-1)!.detail).toBe(`event ${PLAYER_LOG_LIMIT + 4}`)
  })

  it('reads nothing from a missing storage or one holding something else', () => {
    expect(readPlayerLog(null)).toEqual([])
    expect(readPlayerLog(memoryStorage({ [STORAGE_KEYS.playerLog]: '{not json' }))).toEqual([])
    expect(readPlayerLog(memoryStorage({ [STORAGE_KEYS.playerLog]: '{"a":1}' }))).toEqual([])
  })

  it('never throws, a full storage included', () => {
    const full = memoryStorage()
    full.setItem = () => {
      throw new Error('QuotaExceededError')
    }
    expect(() => logPlayer('audio', 'play', full)).not.toThrow()
    expect(() => logPlayer('audio', 'play', null)).not.toThrow()
  })
})

describe('clearPlayerLog', () => {
  it('empties the log', () => {
    const storage = memoryStorage()
    logPlayer('audio', 'play', storage)
    clearPlayerLog(storage)
    expect(readPlayerLog(storage)).toEqual([])
  })
})

describe('formatPlayerLog', () => {
  it('writes one line per entry: the time to the tenth of a second, the kind, the detail, and whether the page was hidden', () => {
    const at = new Date(2026, 11, 13, 18, 42, 7, 345).getTime()
    expect(formatPlayerLog([
      { at, kind: 'audio', detail: 'ended at 3:41 / 3:41', hidden: true },
      { at: at + 100, kind: 'session', detail: 'pause received', hidden: false },
    ])).toBe('18:42:07.3  audio    ended at 3:41 / 3:41  · hidden\n18:42:07.4  session  pause received')
  })
})

describe('startNetworkProbe', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  /** A probe started 4 minutes after the screen went off, its log lines collected. */
  function probe(request: () => Promise<unknown>) {
    const lines: string[] = []
    const stop = startNetworkProbe({
      hiddenAt: Date.now() - 4 * 60_000,
      request,
      log: (kind, detail) => lines.push(`${kind} ${detail}`),
    })
    return { lines, stop }
  }

  it('says it started, then logs each answer with the minutes since the screen went off', async () => {
    const request = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({})
    const { lines, stop } = probe(request)
    await vi.advanceTimersByTimeAsync(NETWORK_PROBE_INTERVAL_MS * 2)
    stop()
    expect(lines).toEqual([
      'network probe: asking every 30 s',
      'network still none after 5 min: Failed to fetch',
      'network back after 5 min',
    ])
  })

  it('asks again only once the last request has answered', async () => {
    let answer: (value: unknown) => void = () => {}
    const request = vi.fn(() => new Promise((resolve) => {
      answer = resolve
    }))
    const { lines, stop } = probe(request)
    await vi.advanceTimersByTimeAsync(NETWORK_PROBE_INTERVAL_MS * 3)
    expect(request).toHaveBeenCalledTimes(1)
    answer({})
    await vi.advanceTimersByTimeAsync(NETWORK_PROBE_INTERVAL_MS)
    stop()
    expect(request).toHaveBeenCalledTimes(2)
    expect(lines).toContain('network back after 6 min')
  })

  it('asks nothing more once stopped', async () => {
    const request = vi.fn().mockResolvedValue({})
    const { stop } = probe(request)
    stop()
    await vi.advanceTimersByTimeAsync(NETWORK_PROBE_INTERVAL_MS * 3)
    expect(request).not.toHaveBeenCalled()
  })
})

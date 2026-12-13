/**
 * The player's log (app/lib/player-log.ts): entries kept in order up to the limit, the oldest
 * dropped, read as text one line per event, emptied on demand; a storage that is missing, full
 * or holds something else never stops the player.
 */
import { describe, expect, it } from 'vitest'
import { PLAYER_LOG_LIMIT, clearPlayerLog, formatPlayerLog, logPlayer, readPlayerLog } from '~/lib/player-log'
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

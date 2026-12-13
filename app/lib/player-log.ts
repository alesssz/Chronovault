/**
 * The player's log: what happened around each track change, kept in this browser to find out
 * why playback can stop between two tracks on a locked phone (with a car's Bluetooth, at least),
 * where no developer tools can watch. Temporary, like /cast-test: it goes once the cause is
 * found and fixed.
 *
 * Every entry has the time, what happened and whether the page was hidden (the screen locked,
 * another app in front). Only the last LIMIT entries are kept, in localStorage, never sent
 * anywhere; no streaming address goes in (they carry a key).
 */
import { STORAGE_KEYS } from '~/lib/storage-keys'

export interface PlayerLogEntry {
  /** When, in milliseconds since 1970. */
  at: number
  /** What: `audio`, `player`, `session`, `page`… */
  kind: string
  /** The details, in a few words. */
  detail: string
  /** The page was hidden at that moment. */
  hidden: boolean
}

/** The entries kept: the last ones only. */
export const PLAYER_LOG_LIMIT = 500

/** This browser's storage, or null where there is none or it refuses (private mode, a full quota). */
function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  }
  catch {
    return null
  }
}

/** The entries kept, oldest first; none when the storage is missing or holds something else. */
export function readPlayerLog(storage: Storage | null = defaultStorage()): PlayerLogEntry[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(STORAGE_KEYS.playerLog) ?? '[]')
    return Array.isArray(parsed) ? parsed as PlayerLogEntry[] : []
  }
  catch {
    return []
  }
}

/** Adds an entry, dropping the oldest beyond the limit. Never throws: the player must not stop for its log. */
export function logPlayer(kind: string, detail = '', storage: Storage | null = defaultStorage(), now = Date.now()): void {
  if (!storage) return
  const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden'
  const entries = [...readPlayerLog(storage), { at: now, kind, detail, hidden }].slice(-PLAYER_LOG_LIMIT)
  try {
    storage.setItem(STORAGE_KEYS.playerLog, JSON.stringify(entries))
  }
  catch {
    // A full quota: the log is a diagnostic, nothing else depends on it.
  }
}

/** Empties the log. */
export function clearPlayerLog(storage: Storage | null = defaultStorage()): void {
  try {
    storage?.removeItem(STORAGE_KEYS.playerLog)
  }
  catch {
    // Nothing to clear.
  }
}

/** Two digits. */
const pad = (value: number, width = 2) => String(value).padStart(width, '0')

/** The log as text to paste somewhere, one line per entry, oldest first: `18:42:07.3  audio  ended  · hidden`. */
export function formatPlayerLog(entries: PlayerLogEntry[]): string {
  return entries.map((entry) => {
    const time = new Date(entry.at)
    const clock = `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}.${Math.floor(time.getMilliseconds() / 100)}`
    return `${clock}  ${entry.kind.padEnd(7)}  ${entry.detail}${entry.hidden ? '  · hidden' : ''}`
  }).join('\n')
}

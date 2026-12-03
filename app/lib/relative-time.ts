/**
 * Dates as the profile words them: how long ago a track was uploaded ("2 days
 * ago", "yesterday", "last week") and since when an account exists
 * ("October 2026"). English, as the whole interface.
 */

const DAY = 24 * 60 * 60 * 1000

/** Words relative times ("yesterday" rather than "1 day ago"). */
const relative = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' })

/**
 * How long ago `iso` was, at `now` (ms since the epoch, for tests): "today",
 * "yesterday", "N days ago" within a week, then weeks, months and years.
 */
export function timeAgo(iso: string, now = Date.now()): string {
  const days = Math.floor((now - Date.parse(iso)) / DAY)
  if (days < 7) return relative.format(-Math.max(days, 0), 'day')
  if (days < 30) return relative.format(-Math.floor(days / 7), 'week')
  if (days < 365) return relative.format(-Math.floor(days / 30), 'month')
  return relative.format(-Math.floor(days / 365), 'year')
}

/** Month and year ("October 2026"), in UTC so the day an account was made never moves to another month. */
export function monthYear(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso))
}

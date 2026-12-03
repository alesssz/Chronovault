/**
 * The profile's dates (app/lib/relative-time.ts): how long ago a track was
 * uploaded, and the month an account was made.
 */
import { describe, expect, it } from 'vitest'
import { monthYear, timeAgo } from '~/lib/relative-time'

const NOW = Date.parse('2026-12-03T12:00:00Z')
const DAY = 24 * 60 * 60 * 1000
const ago = (days: number) => new Date(NOW - days * DAY).toISOString()

describe('timeAgo', () => {
  it('words the last days', () => {
    expect(timeAgo(ago(0), NOW)).toBe('today')
    expect(timeAgo(ago(1), NOW)).toBe('yesterday')
    expect(timeAgo(ago(2), NOW)).toBe('2 days ago')
    // A clock a little ahead of the server's: still today.
    expect(timeAgo(new Date(NOW + 60_000).toISOString(), NOW)).toBe('today')
  })

  it('then weeks, months and years', () => {
    expect(timeAgo(ago(8), NOW)).toBe('last week')
    expect(timeAgo(ago(15), NOW)).toBe('2 weeks ago')
    expect(timeAgo(ago(45), NOW)).toBe('last month')
    expect(timeAgo(ago(400), NOW)).toBe('last year')
  })
})

describe('monthYear', () => {
  it('gives the month and year, the same everywhere', () => {
    expect(monthYear('2026-10-26T08:40:07Z')).toBe('October 2026')
    expect(monthYear('2026-10-31T23:30:00Z')).toBe('October 2026')
  })
})

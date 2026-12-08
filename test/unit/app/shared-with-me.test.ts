/**
 * Shared with me (app/lib/shared-with-me.ts): items under their sender, in
 * the order of each sender's newest item; the line under each title; the
 * page each opens on.
 */
import { describe, expect, it } from 'vitest'
import type { Person, SharedWithMeItem } from '~~/shared/types/friend'
import { groupBySender, itemDetail, itemPath } from '~/lib/shared-with-me'

const anna: Person = { name: 'Anna', tagline: 'History in music', bio: null, pictureUrl: null }
const luca: Person = { name: 'Luca', tagline: null, bio: null, pictureUrl: null }

/** A track sent by Anna, unless overridden. */
function item(overrides: Partial<SharedWithMeItem> = {}): SharedWithMeItem {
  return {
    id: 'i1', kind: 'track', itemId: 't1', title: 'Song', composers: 'Anna', durationSeconds: 185,
    trackCount: null, coverUrl: null, canShare: false, sentAt: '2026-12-03T10:00:00Z', from: anna, ...overrides,
  }
}

describe('groupBySender', () => {
  it('puts each item under its sender, senders by their newest item', () => {
    const groups = groupBySender([item({ id: 'a' }), item({ id: 'b', from: luca }), item({ id: 'c' })])
    expect(groups.map(group => [group.from.name, group.items.map(i => i.id)])).toEqual([['Anna', ['a', 'c']], ['Luca', ['b']]])
    expect(groupBySender([])).toEqual([])
  })
})

describe('itemDetail', () => {
  const duration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

  it('words a track, a playlist and a group of versions', () => {
    expect(itemDetail(item(), duration)).toBe('Anna · 3:05')
    expect(itemDetail(item({ composers: null, durationSeconds: null }), duration)).toBe('')
    expect(itemDetail(item({ kind: 'playlist', trackCount: 1 }), duration)).toBe('Playlist · 1 track')
    expect(itemDetail(item({ kind: 'playlist', trackCount: 4 }), duration)).toBe('Playlist · 4 tracks')
    expect(itemDetail(item({ kind: 'versions', trackCount: 2 }), duration)).toBe('Versions · 2 versions')
    expect(itemDetail(item({ kind: 'versions', trackCount: null }), duration)).toBe('Versions · 0 versions')
    expect(itemDetail(item({ kind: 'versions', trackCount: 1 }), duration)).toBe('Versions · 1 version')
  })
})

describe('itemPath', () => {
  it('opens a track on /t and a playlist or group on /p', () => {
    expect(itemPath(item())).toBe('/t/t1')
    expect(itemPath(item({ kind: 'versions', itemId: 'g1' }))).toBe('/p/g1')
  })
})

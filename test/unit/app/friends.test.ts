/**
 * The Friends page's reading of a friend (app/lib/friends.ts): an invitation
 * that works, has expired or was spent by a refusal; the link that can still
 * be copied; the friends waiting for approval, counted and shown first;
 * what was sent, counted per friend and gathered per item.
 */
import { describe, expect, it } from 'vitest'
import type { Friend, FriendItem } from '~~/shared/types/friend'
import { friendState, friendsInOrder, sentByItem, sentCounts, waitingCount, workingCode } from '~/lib/friends'

const NOW = Date.parse('2026-12-02T10:00:00Z')
const CODE = '0123456789abcdef0123456789abcdef'

/** A friend invited on Dec 1, with a link until Dec 8, unless overridden. */
function friend(overrides: Partial<Friend> = {}): Friend {
  return {
    id: 'f1',
    name: 'Marco',
    status: 'invited',
    accountEmail: null,
    invitationCode: CODE,
    invitationExpiresAt: '2026-12-08T10:00:00Z',
    createdAt: '2026-12-01T10:00:00Z',
    ...overrides,
  }
}

const WAITING = { status: 'waiting', accountEmail: 'marco@example.com', invitationCode: null, invitationExpiresAt: null } as const

describe('friendState', () => {
  it('tells a working link from an expired one, and from none', () => {
    expect(friendState(friend(), NOW)).toBe('invited')
    expect(friendState(friend({ invitationExpiresAt: '2026-12-02T09:59:59Z' }), NOW)).toBe('expired')
    expect(friendState(friend({ invitationCode: null, invitationExpiresAt: null }), NOW)).toBe('unlinked')
  })

  it('keeps the API\'s status once an account accepted', () => {
    expect(friendState(friend(WAITING), NOW)).toBe('waiting')
    expect(friendState(friend({ ...WAITING, status: 'joined' }), NOW)).toBe('joined')
  })
})

describe('workingCode', () => {
  it('gives the code of a link that still works, a joined friend\'s new one included', () => {
    expect(workingCode(friend(), NOW)).toBe(CODE)
    expect(workingCode(friend({ status: 'joined', accountEmail: 'marco@example.com' }), NOW)).toBe(CODE)
  })

  it('gives none for an expired link, or none at all', () => {
    expect(workingCode(friend({ invitationExpiresAt: '2026-12-01T10:00:00Z' }), NOW)).toBeNull()
    expect(workingCode(friend(WAITING), NOW)).toBeNull()
  })
})

describe('the friends waiting for approval', () => {
  const list = [
    friend({ id: 'new' }),
    friend({ id: 'waiting', ...WAITING }),
    friend({ id: 'joined', ...WAITING, status: 'joined' }),
    friend({ id: 'waiting-old', ...WAITING }),
  ]

  it('are counted', () => {
    expect(waitingCount(list)).toBe(2)
    expect(waitingCount([])).toBe(0)
  })

  it('come first, each group keeping the API\'s order', () => {
    expect(friendsInOrder(list).map(f => f.id)).toEqual(['waiting', 'waiting-old', 'new', 'joined'])
  })
})

describe('what was sent', () => {
  /** An item sent to a friend on that day of December. */
  const sentItem = (id: string, friendId: string, itemId: string, day: number): FriendItem => ({
    id,
    friendId,
    kind: itemId === 'group' ? 'versions' : 'track',
    itemId,
    title: itemId === 'group' ? 'Night drive' : 'Secret song',
    sentAt: `2026-12-0${day}T10:00:00Z`,
  })
  const items = [
    sentItem('a', 'marco', 'song', 1),
    sentItem('b', 'anna', 'group', 2),
    sentItem('c', 'anna', 'song', 3),
  ]

  it('is counted per friend', () => {
    expect(sentCounts(items)).toEqual(new Map([['marco', 1], ['anna', 2]]))
    expect(sentCounts([]).size).toBe(0)
  })

  it('is gathered per item, the one sent last first, its friends newest first', () => {
    expect(sentByItem(items).map(group => ({
      itemId: group.itemId,
      kind: group.kind,
      friends: group.items.map(item => item.friendId),
      lastSentAt: group.lastSentAt,
    }))).toEqual([
      { itemId: 'song', kind: 'track', friends: ['anna', 'marco'], lastSentAt: '2026-12-03T10:00:00Z' },
      { itemId: 'group', kind: 'versions', friends: ['anna'], lastSentAt: '2026-12-02T10:00:00Z' },
    ])
  })
})

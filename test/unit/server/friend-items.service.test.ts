/**
 * Sending to friends with mocked repositories: what the owner sent, by kind;
 * sending only to their own joined friends and their own items, a 404 or a
 * 409 with the reason otherwise; Unsend; and the friend's Shared with me,
 * covers signed and each sender's card.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DbClient } from '~~/server/utils/auth'
import * as itemsRepo from '~~/server/repositories/friend-items.repository'
import * as friendsRepo from '~~/server/repositories/friends.repository'
import * as tracksRepo from '~~/server/repositories/tracks.repository'
import * as playlistsRepo from '~~/server/repositories/playlists.repository'
import * as storageRepo from '~~/server/repositories/storage.repository'
import { listSentItems, listSharedWithMe, sendItem, unsendItem } from '~~/server/services/friend-items.service'

vi.mock('~~/server/repositories/friend-items.repository')
vi.mock('~~/server/repositories/friends.repository')
vi.mock('~~/server/repositories/tracks.repository')
vi.mock('~~/server/repositories/playlists.repository')
vi.mock('~~/server/repositories/storage.repository')
vi.mock('~~/server/repositories/profiles.repository', () => ({ avatarUrl: (_db: unknown, path: string) => `https://storage.test/avatars/${path}` }))

// The repositories are mocked: the client is never used.
const db = {} as DbClient
const USER = '11111111-1111-4111-8111-111111111111'
const JOINED = 'f1111111-1111-4111-8111-111111111111'
const WAITING = 'f2222222-2222-4222-8222-222222222222'
const TRACK = 'a1111111-1111-4111-8111-111111111111'
const PLAYLIST = 'b1111111-1111-4111-8111-111111111111'

/** A friend row: joined unless overridden. */
function friend(id: string, overrides: Partial<friendsRepo.FriendRow> = {}): friendsRepo.FriendRow {
  return {
    id, name: 'Marco', user_id: 'u1', account_email: 'marco@example.com', approved_at: '2026-12-02T10:00:00Z',
    invite_code: null, invite_expires_at: null, created_at: '2026-12-01T10:00:00Z', ...overrides,
  }
}

/** A sent item row, as the owner reads it. */
function itemRow(overrides: Partial<itemsRepo.FriendItemRow> = {}): itemsRepo.FriendItemRow {
  return { id: 'i1', friend_id: JOINED, sent_at: '2026-12-03T10:00:00Z', track: { id: TRACK, title: 'Secret song' }, playlist: null, ...overrides }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(friendsRepo.listFriendRows).mockResolvedValue([friend(JOINED), friend(WAITING, { name: 'Mia', approved_at: null })])
  vi.mocked(tracksRepo.findTrackRow).mockResolvedValue({ id: TRACK } as Awaited<ReturnType<typeof tracksRepo.findTrackRow>>)
  vi.mocked(playlistsRepo.findPlaylistRow).mockResolvedValue({ id: PLAYLIST } as Awaited<ReturnType<typeof playlistsRepo.findPlaylistRow>>)
})

describe('listSentItems', () => {
  it('tells a track, a playlist and a group of versions apart', async () => {
    vi.mocked(itemsRepo.listItemRows).mockResolvedValue([
      itemRow(),
      itemRow({ id: 'i2', track: null, playlist: { id: PLAYLIST, title: 'Road trip', purpose: 'playlist' } }),
      itemRow({ id: 'i3', track: null, playlist: { id: 'g1', title: 'Teutoburg', purpose: 'versions' } }),
    ])
    expect((await listSentItems(db)).map(item => [item.kind, item.itemId, item.title])).toEqual([
      ['track', TRACK, 'Secret song'], ['playlist', PLAYLIST, 'Road trip'], ['versions', 'g1', 'Teutoburg'],
    ])
  })
})

describe('sendItem', () => {
  it('sends a track to joined friends and answers with who has it', async () => {
    vi.mocked(itemsRepo.listItemRows).mockResolvedValue([itemRow(), itemRow({ id: 'i2', track: { id: 'other', title: 'Other' } })])
    const items = await sendItem(db, USER, { friendIds: [JOINED], trackId: TRACK })
    expect(itemsRepo.insertItemRows).toHaveBeenCalledWith(db, [JOINED], { friendIds: [JOINED], trackId: TRACK })
    expect(items.map(item => item.id)).toEqual(['i1'])
  })

  it('sends a playlist', async () => {
    vi.mocked(itemsRepo.listItemRows).mockResolvedValue([])
    await sendItem(db, USER, { friendIds: [JOINED], playlistId: PLAYLIST })
    expect(playlistsRepo.findPlaylistRow).toHaveBeenCalledWith(db, USER, PLAYLIST)
  })

  it('refuses a friend who is not the owner\'s (404) or has not joined (409)', async () => {
    await expect(sendItem(db, USER, { friendIds: ['f9999999-9999-4999-8999-999999999999'], trackId: TRACK }))
      .rejects.toMatchObject({ statusCode: 404, message: 'Friend not found' })
    await expect(sendItem(db, USER, { friendIds: [JOINED, WAITING], trackId: TRACK }))
      .rejects.toMatchObject({ statusCode: 409, message: 'Mia has not joined yet' })
    expect(itemsRepo.insertItemRows).not.toHaveBeenCalled()
  })

  it('refuses a track or a playlist that is not the owner\'s', async () => {
    vi.mocked(tracksRepo.findTrackRow).mockResolvedValue(null)
    vi.mocked(playlistsRepo.findPlaylistRow).mockResolvedValue(null)
    await expect(sendItem(db, USER, { friendIds: [JOINED], trackId: TRACK })).rejects.toMatchObject({ statusCode: 404 })
    await expect(sendItem(db, USER, { friendIds: [JOINED], playlistId: PLAYLIST })).rejects.toMatchObject({ statusCode: 404 })
    expect(itemsRepo.insertItemRows).not.toHaveBeenCalled()
  })
})

describe('unsendItem', () => {
  it('takes an item back, and answers 404 for one that is not the owner\'s', async () => {
    vi.mocked(itemsRepo.deleteItemRow).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    await expect(unsendItem(db, 'i1')).resolves.toBeUndefined()
    await expect(unsendItem(db, 'i1')).rejects.toMatchObject({ statusCode: 404 })
  })
})

describe('listSharedWithMe', () => {
  /** A row of get_shared_with_me(). */
  function shared(overrides: Partial<itemsRepo.SharedWithMeRow> = {}): itemsRepo.SharedWithMeRow {
    return {
      id: 'i1', sent_at: '2026-12-03T10:00:00Z', track_id: TRACK, playlist_id: null, purpose: null,
      title: 'Secret song', composers: 'Anna', duration_seconds: 180, track_count: null, cover_path: 'o/c.webp', can_share: false,
      owner_name: 'Anna', owner_tagline: 'History in music', owner_bio: null, owner_avatar_path: null, owner_google_picture: null,
      ...overrides,
    }
  }

  it('gives each item its kind, its signed cover, whether its link may be passed on and who sent it', async () => {
    vi.mocked(itemsRepo.listSharedWithMeRows).mockResolvedValue([
      shared(),
      shared({ id: 'i2', track_id: null, playlist_id: 'g1', purpose: 'versions', title: 'Teutoburg', composers: null, track_count: 2, cover_path: null }),
      shared({ id: 'i3', track_id: null, playlist_id: PLAYLIST, purpose: 'playlist', title: 'Road trip', cover_path: 'o/unsigned.webp', can_share: true }),
    ])
    vi.mocked(storageRepo.createSignedUrls).mockResolvedValue(new Map([['o/c.webp', 'https://signed/c']]))
    const items = await listSharedWithMe(db)
    expect(items.map(item => [item.kind, item.itemId, item.coverUrl, item.canShare])).toEqual([
      ['track', TRACK, 'https://signed/c', false], ['versions', 'g1', null, false], ['playlist', PLAYLIST, null, true],
    ])
    expect(items[0]!.from).toEqual({ name: 'Anna', tagline: 'History in music', bio: null, pictureUrl: null })
  })

  it('signs nothing when nothing was sent', async () => {
    vi.mocked(itemsRepo.listSharedWithMeRows).mockResolvedValue([])
    expect(await listSharedWithMe(db)).toEqual([])
    expect(storageRepo.createSignedUrls).not.toHaveBeenCalled()
  })
})

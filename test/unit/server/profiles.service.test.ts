/**
 * Profiles service with mocked repositories: the account with its card and
 * since when, and a listener's friendships; an owner's changes, a forged picture
 * refused and the replaced picture deleted; the library counted.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DbClient } from '~~/server/utils/auth'
import * as profilesRepo from '~~/server/repositories/profiles.repository'
import * as friendsRepo from '~~/server/repositories/friends.repository'
import * as tracksRepo from '~~/server/repositories/tracks.repository'
import * as playlistsRepo from '~~/server/repositories/playlists.repository'
import { getAccount, getLibrarySummary, updateProfile } from '~~/server/services/profiles.service'

vi.mock('~~/server/repositories/profiles.repository')
vi.mock('~~/server/repositories/friends.repository')
vi.mock('~~/server/repositories/tracks.repository')
vi.mock('~~/server/repositories/playlists.repository')

// The repositories are mocked: the client is never used.
const db = {} as DbClient
const USER = '11111111-1111-4111-8111-111111111111'
const PICTURE = `${USER}/22222222-2222-4222-8222-222222222222.webp`
const OLD = `${USER}/33333333-3333-4333-8333-333333333333.webp`

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(profilesRepo.avatarUrl).mockImplementation((_db, path) => `https://storage.test/avatars/${path}`)
  vi.mocked(profilesRepo.findProfile).mockResolvedValue(profile())
})

/** The signed-in owner's profile row, as get_profile() gives it. */
function profile(overrides: Partial<profilesRepo.ProfileRow> = {}): profilesRepo.ProfileRow {
  return { name: 'Anna', tagline: null, bio: null, avatar_path: null, google_picture: null, member_since: '2026-10-26T08:40:07Z', ...overrides }
}

describe('getAccount', () => {
  it('gives an owner their card and since when, and no friendships without asking', async () => {
    vi.mocked(profilesRepo.findProfile).mockResolvedValue(profile({ tagline: 'History in music', bio: 'Songs.', avatar_path: PICTURE }))
    expect(await getAccount(db, 'owner')).toEqual({
      role: 'owner', name: 'Anna', tagline: 'History in music', bio: 'Songs.', pictureUrl: `https://storage.test/avatars/${PICTURE}`,
      ownPicture: true, memberSince: '2026-10-26T08:40:07Z', friendships: [],
    })
    expect(friendsRepo.listFriendshipRows).not.toHaveBeenCalled()
  })

  it('gives a listener the owners who invited them', async () => {
    vi.mocked(friendsRepo.listFriendshipRows).mockResolvedValue([
      { name: 'Marco', approved: false, owner_name: 'Anna', owner_tagline: null, owner_bio: null, owner_avatar_path: null, owner_google_picture: 'https://lh3.googleusercontent.com/a/anna' },
    ])
    expect(await getAccount(db, 'listener')).toMatchObject({
      role: 'listener',
      ownPicture: false,
      friendships: [{ name: 'Marco', approved: false, owner: { name: 'Anna', pictureUrl: 'https://lh3.googleusercontent.com/a/anna' } }],
    })
  })

  it('shows the role alone if the profile cannot be read', async () => {
    vi.mocked(profilesRepo.findProfile).mockResolvedValue(null)
    expect(await getAccount(db, 'owner')).toEqual({ role: 'owner', name: '', tagline: null, bio: null, pictureUrl: null, ownPicture: false, memberSince: null, friendships: [] })
  })
})

describe('updateProfile', () => {
  it('changes the name, tagline and bio alone, touching no picture', async () => {
    await updateProfile(db, USER, { name: 'Anna R.', tagline: 'History in music', bio: null })
    expect(profilesRepo.updateProfile).toHaveBeenCalledWith(db, USER, { display_name: 'Anna R.', tagline: 'History in music', bio: null })
    expect(profilesRepo.removeAvatar).not.toHaveBeenCalled()
  })

  it('stores a new picture and deletes the one it replaces', async () => {
    vi.mocked(profilesRepo.findProfile).mockResolvedValue(profile({ avatar_path: OLD }))
    await updateProfile(db, USER, { picturePath: PICTURE })
    expect(profilesRepo.updateProfile).toHaveBeenCalledWith(db, USER, { avatar_path: PICTURE })
    expect(profilesRepo.removeAvatar).toHaveBeenCalledWith(db, OLD)
  })

  it('removes the picture, deleting its file', async () => {
    vi.mocked(profilesRepo.findProfile).mockResolvedValue(profile({ avatar_path: OLD }))
    await updateProfile(db, USER, { picturePath: null })
    expect(profilesRepo.updateProfile).toHaveBeenCalledWith(db, USER, { avatar_path: null })
    expect(profilesRepo.removeAvatar).toHaveBeenCalledWith(db, OLD)
  })

  it('refuses a picture that is not the owner\'s', async () => {
    await expect(updateProfile(db, USER, { picturePath: `22222222-2222-4222-8222-222222222222/${PICTURE.split('/')[1]}` }))
      .rejects.toMatchObject({ statusCode: 400, message: 'Invalid picture' })
    expect(profilesRepo.updateProfile).not.toHaveBeenCalled()
  })
})

describe('getLibrarySummary', () => {
  it('counts tracks, playlists, groups of versions and friends, with the last uploads', async () => {
    vi.mocked(tracksRepo.countTracks).mockResolvedValue(21)
    vi.mocked(playlistsRepo.countPlaylists).mockImplementation(async (_db, _user, purpose) => (purpose === 'playlist' ? 3 : 2))
    vi.mocked(friendsRepo.countFriends).mockResolvedValue(4)
    vi.mocked(tracksRepo.listLatestTrackRows).mockResolvedValue([])
    expect(await getLibrarySummary(db, USER)).toEqual({ tracks: 21, playlists: 3, groups: 2, friends: 4, latest: [] })
    expect(tracksRepo.listLatestTrackRows).toHaveBeenCalledWith(db, USER, 3)
  })
})

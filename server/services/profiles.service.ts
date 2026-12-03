import type { Account, AccountRole, Friendship, LibrarySummary } from '~~/shared/types/friend'
import type { ProfileUpdate } from '~~/shared/schemas/profile'
import { isAvatarPath } from '~~/shared/utils/storage-paths'
import type { DbClient } from '../utils/auth'
import { badRequest } from '../utils/errors'
import { toPerson } from '../mappers/profile'
import { toTrackSummary } from '../mappers/track'
import * as profilesRepo from '../repositories/profiles.repository'
import * as friendsRepo from '../repositories/friends.repository'
import * as tracksRepo from '../repositories/tracks.repository'
import * as playlistsRepo from '../repositories/playlists.repository'

/**
 * The signed-in account: who it is (role, name, tagline, bio and picture), a
 * listener's friendships, an owner's changes to their card, and what an
 * owner's library holds. The card is what friends see of an owner
 * (…_profile_name_picture.sql, …_profile_tagline_bio.sql); only an owner
 * changes theirs.
 */

/** How many of the last uploads the profile shows. */
const LATEST_UPLOADS = 3

/** An owner's card, as get_invitation() and get_friendships() give it, to a Person. */
export function ownerCard(row: friendsRepo.OwnerCardColumns, avatarUrl: (path: string) => string) {
  return toPerson({
    name: row.owner_name,
    tagline: row.owner_tagline,
    bio: row.owner_bio,
    avatarPath: row.owner_avatar_path,
    googlePicture: row.owner_google_picture,
  }, avatarUrl)
}

/** The account; a profile that cannot be read (never expected) shows the role alone, nameless. */
export async function getAccount(db: DbClient, role: AccountRole): Promise<Account> {
  const avatarUrl = (path: string) => profilesRepo.avatarUrl(db, path)
  const [profile, rows] = await Promise.all([
    profilesRepo.findProfile(db),
    // An owner is nobody's friend (accept_invitation refuses them): no need to ask.
    role === 'owner' ? [] : friendsRepo.listFriendshipRows(db),
  ])
  const friendships: Friendship[] = rows.map(row => ({ name: row.name, approved: row.approved, owner: ownerCard(row, avatarUrl) }))
  const person = toPerson({
    name: profile?.name ?? '',
    tagline: profile?.tagline ?? null,
    bio: profile?.bio ?? null,
    avatarPath: profile?.avatar_path ?? null,
    googlePicture: profile?.google_picture ?? null,
  }, avatarUrl)
  return { role, ...person, ownPicture: Boolean(profile?.avatar_path), memberSince: profile?.member_since ?? null, friendships }
}

/**
 * Changes the owner's name, tagline, bio and picture (those given), and
 * deletes the picture it replaces or removes. A picture must be one of theirs (`<userId>/<uuid>.webp`, the
 * database's own rule), so a path forged by a client is a 400, not a 500.
 */
export async function updateProfile(db: DbClient, userId: string, changes: ProfileUpdate): Promise<Account> {
  const { name, tagline, bio, picturePath } = changes
  if (picturePath && !isAvatarPath(picturePath, userId)) throw badRequest('Invalid picture')
  const before = picturePath === undefined ? null : await profilesRepo.findProfile(db)
  await profilesRepo.updateProfile(db, userId, {
    ...(name === undefined ? {} : { display_name: name }),
    ...(tagline === undefined ? {} : { tagline }),
    ...(bio === undefined ? {} : { bio }),
    ...(picturePath === undefined ? {} : { avatar_path: picturePath }),
  })
  const replaced = before?.avatar_path
  if (replaced && replaced !== picturePath) await profilesRepo.removeAvatar(db, replaced)
  return getAccount(db, 'owner')
}

/** What the owner's library holds, and its last uploads, for the profile page. */
export async function getLibrarySummary(db: DbClient, userId: string): Promise<LibrarySummary> {
  const [tracks, playlists, groups, friends, latest] = await Promise.all([
    tracksRepo.countTracks(db, userId),
    playlistsRepo.countPlaylists(db, userId, 'playlist'),
    playlistsRepo.countPlaylists(db, userId, 'versions'),
    friendsRepo.countFriends(db),
    tracksRepo.listLatestTrackRows(db, userId, LATEST_UPLOADS),
  ])
  return { tracks, playlists, groups, friends, latest: latest.map(toTrackSummary) }
}

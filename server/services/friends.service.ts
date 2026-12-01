import type { Account, AccountRole, Friend, Invitation } from '~~/shared/types/friend'
import type { DbClient } from '../utils/auth'
import { conflict, forbidden, notFound } from '../utils/errors'
import { toFriend } from '../mappers/friend'
import * as friendsRepo from '../repositories/friends.repository'

/**
 * Friends and their invitations. The owner invites a friend by name and
 * sends them the link; the friend signs in with any Google account and
 * accepts it, and that account waits until the owner approves or refuses
 * it. The rules that keep this safe (one acceptance per code, 7 days, only
 * the owner's own friends, owners never accepting) are the database
 * functions' (…_friends.sql); the service reads first to answer with a
 * reason, and turns their refusals into messages for the person.
 */

/** 404 for a friend that is not the owner's: the API never tells another owner's friend from a missing one. */
function friendNotFound() {
  return notFound('Friend not found')
}

/** The status code of an HTTP error thrown below this service, or undefined. */
function statusOf(error: unknown): unknown {
  return (error as { statusCode?: unknown } | null)?.statusCode
}

/** One of the owner's friends; 404 otherwise. */
async function ownFriend(db: DbClient, id: string): Promise<Friend> {
  const row = await friendsRepo.findFriendRow(db, id)
  if (!row) throw friendNotFound()
  return toFriend(row)
}

/** The owner's friends, newest first. */
export async function listFriends(db: DbClient): Promise<Friend[]> {
  return (await friendsRepo.listFriendRows(db)).map(toFriend)
}

/** Invites a new friend, with a link valid 7 days. */
export async function inviteFriend(db: DbClient, name: string): Promise<Friend> {
  return ownFriend(db, await friendsRepo.insertFriend(db, name))
}

/**
 * A new link for a friend, replacing any unspent one: for an expired link, or
 * a friend with a new Google account. A joined friend keeps their
 * account until the new link is accepted. 404 as ownFriend.
 */
export async function renewInvitation(db: DbClient, id: string): Promise<Friend> {
  await ownFriend(db, id)
  await friendsRepo.renewInvitation(db, id)
  return ownFriend(db, id)
}

/** Renames a friend. 404 as ownFriend. */
export async function renameFriend(db: DbClient, id: string, name: string): Promise<Friend> {
  return toFriend(await friendsRepo.updateFriendName(db, id, name))
}

/** Removes a friend; their account, if any, is left a listener with nothing. 404 as ownFriend. */
export async function removeFriend(db: DbClient, id: string): Promise<void> {
  if (!await friendsRepo.deleteFriendRow(db, id)) throw friendNotFound()
}

/** Approves the account waiting for it (again: nothing changes). 404 as ownFriend; 409 while nobody has accepted. */
export async function approveFriend(db: DbClient, id: string): Promise<Friend> {
  const friend = await ownFriend(db, id)
  if (friend.status === 'invited') throw conflict('Nobody has accepted the invitation yet')
  await friendsRepo.approveFriend(db, id)
  return ownFriend(db, id)
}

/**
 * Refuses the account waiting for approval: it is untied and left with
 * nothing, and the friend needs a new link. 404 as ownFriend; 409 while
 * nobody has accepted, or once the account is approved (removing the friend
 * takes that back).
 */
export async function refuseFriend(db: DbClient, id: string): Promise<Friend> {
  const friend = await ownFriend(db, id)
  if (friend.status === 'invited') throw conflict('Nobody has accepted the invitation yet')
  if (friend.status === 'joined') throw conflict('This account is already approved')
  await friendsRepo.refuseFriend(db, id)
  return ownFriend(db, id)
}

/** What the invitation page shows; 404 for an unknown, expired or spent code, which look the same. */
export async function getInvitation(db: DbClient, code: string): Promise<Invitation> {
  const name = await friendsRepo.findInvitationName(db, code)
  if (name === null) throw notFound('This invitation has expired or was already used')
  return { name }
}

/** The signed-in listener accepts an invitation, and waits for the owner's approval. */
export async function acceptInvitation(db: DbClient, code: string): Promise<void> {
  try {
    await friendsRepo.acceptInvitation(db, code)
  }
  catch (error) {
    switch (statusOf(error)) {
      case 404: throw notFound('This invitation has expired or was already used')
      case 403: throw forbidden('The owner of a library cannot accept an invitation')
      case 409: throw conflict('This account already belongs to another friend of this library')
      default: throw error
    }
  }
}

/** The signed-in account: its role, and the owners who invited it. */
export async function getAccount(db: DbClient, role: AccountRole): Promise<Account> {
  // An owner is nobody's friend (accept_invitation refuses them): no need to ask.
  return { role, friendships: role === 'owner' ? [] : await friendsRepo.listFriendshipRows(db) }
}

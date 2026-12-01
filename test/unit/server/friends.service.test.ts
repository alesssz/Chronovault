/**
 * Friends service with a mocked repository: a friend's status from their row,
 * inviting and new links, approving and refusing only
 * an account that waits, and the friend's side: the invitation page, the
 * database's refusals turned into messages, and the account's friendships.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createError } from 'h3'
import type { DbClient } from '~~/server/utils/auth'
import * as friendsRepo from '~~/server/repositories/friends.repository'
import {
  acceptInvitation, approveFriend, getAccount, getInvitation, inviteFriend, listFriends,
  refuseFriend, removeFriend, renameFriend, renewInvitation,
} from '~~/server/services/friends.service'

vi.mock('~~/server/repositories/friends.repository')

// The repository is mocked: the client is never used.
const db = {} as DbClient
const FRIEND = '11111111-1111-4111-8111-111111111111'
const ACCOUNT = '22222222-2222-4222-8222-222222222222'
const CODE = '0123456789abcdef0123456789abcdef'

/** A friend row: invited, with a link, unless overridden. */
function row(overrides: Partial<friendsRepo.FriendRow> = {}): friendsRepo.FriendRow {
  return {
    id: FRIEND,
    name: 'Marco',
    user_id: null,
    account_email: null,
    approved_at: null,
    invite_code: CODE,
    invite_expires_at: '2026-12-08T10:00:00+00:00',
    created_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  }
}

const WAITING = { user_id: ACCOUNT, account_email: 'marco@example.com', invite_code: null, invite_expires_at: null }
const JOINED = { ...WAITING, approved_at: '2026-12-02T10:00:00+00:00' }

beforeEach(() => {
  vi.resetAllMocks()
})

describe('listFriends', () => {
  it('tells invited, waiting and joined friends apart', async () => {
    vi.mocked(friendsRepo.listFriendRows).mockResolvedValue([row(), row(WAITING), row(JOINED)])
    expect(await listFriends(db)).toEqual([
      {
        id: FRIEND, name: 'Marco', status: 'invited', accountEmail: null, invitationCode: CODE,
        invitationExpiresAt: '2026-12-08T10:00:00+00:00', createdAt: '2026-12-01T10:00:00+00:00',
      },
      expect.objectContaining({ status: 'waiting', accountEmail: 'marco@example.com', invitationCode: null, invitationExpiresAt: null }),
      expect.objectContaining({ status: 'joined', accountEmail: 'marco@example.com' }),
    ])
  })
})

describe('inviting', () => {
  it('invites a friend, with the code of their link', async () => {
    vi.mocked(friendsRepo.insertFriend).mockResolvedValue(FRIEND)
    vi.mocked(friendsRepo.findFriendRow).mockResolvedValue(row())
    expect(await inviteFriend(db, 'Marco')).toMatchObject({ id: FRIEND, status: 'invited', invitationCode: CODE })
    expect(friendsRepo.insertFriend).toHaveBeenCalledWith(db, 'Marco')
  })

  it('makes a new link for a joined friend, who keeps their account', async () => {
    vi.mocked(friendsRepo.findFriendRow).mockResolvedValue(row({ ...JOINED, invite_code: CODE, invite_expires_at: '2026-12-09T10:00:00+00:00' }))
    expect(await renewInvitation(db, FRIEND)).toMatchObject({ status: 'joined', invitationCode: CODE })
    expect(friendsRepo.renewInvitation).toHaveBeenCalledWith(db, FRIEND)
  })

  it('makes no link for a friend that is not the owner\'s', async () => {
    vi.mocked(friendsRepo.findFriendRow).mockResolvedValue(null)
    await expect(renewInvitation(db, FRIEND)).rejects.toMatchObject({ statusCode: 404, message: 'Friend not found' })
    expect(friendsRepo.renewInvitation).not.toHaveBeenCalled()
  })
})

describe('renaming and removing', () => {
  it('renames a friend', async () => {
    vi.mocked(friendsRepo.updateFriendName).mockResolvedValue(row({ name: 'Marco R.' }))
    expect(await renameFriend(db, FRIEND, 'Marco R.')).toMatchObject({ name: 'Marco R.' })
    expect(friendsRepo.updateFriendName).toHaveBeenCalledWith(db, FRIEND, 'Marco R.')
  })

  it('removes a friend, and answers 404 when none of the owner\'s had that id', async () => {
    vi.mocked(friendsRepo.deleteFriendRow).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    await expect(removeFriend(db, FRIEND)).resolves.toBeUndefined()
    await expect(removeFriend(db, FRIEND)).rejects.toMatchObject({ statusCode: 404 })
  })
})

describe('approving and refusing', () => {
  it('approves the account waiting', async () => {
    vi.mocked(friendsRepo.findFriendRow).mockResolvedValueOnce(row(WAITING)).mockResolvedValueOnce(row(JOINED))
    expect(await approveFriend(db, FRIEND)).toMatchObject({ status: 'joined' })
    expect(friendsRepo.approveFriend).toHaveBeenCalledWith(db, FRIEND)
  })

  it('approves nobody before an account accepts', async () => {
    vi.mocked(friendsRepo.findFriendRow).mockResolvedValue(row())
    await expect(approveFriend(db, FRIEND)).rejects.toMatchObject({ statusCode: 409, message: 'Nobody has accepted the invitation yet' })
    expect(friendsRepo.approveFriend).not.toHaveBeenCalled()
  })

  it('refuses the account waiting: the friend is invited again', async () => {
    vi.mocked(friendsRepo.findFriendRow).mockResolvedValueOnce(row(WAITING)).mockResolvedValueOnce(row({ invite_code: null, invite_expires_at: null }))
    expect(await refuseFriend(db, FRIEND)).toMatchObject({ status: 'invited', accountEmail: null, invitationCode: null, invitationExpiresAt: null })
    expect(friendsRepo.refuseFriend).toHaveBeenCalledWith(db, FRIEND)
  })

  it('refuses nobody before an account accepts, nor an account already approved', async () => {
    vi.mocked(friendsRepo.findFriendRow).mockResolvedValueOnce(row()).mockResolvedValueOnce(row(JOINED))
    await expect(refuseFriend(db, FRIEND)).rejects.toMatchObject({ statusCode: 409, message: 'Nobody has accepted the invitation yet' })
    await expect(refuseFriend(db, FRIEND)).rejects.toMatchObject({ statusCode: 409, message: 'This account is already approved' })
    expect(friendsRepo.refuseFriend).not.toHaveBeenCalled()
  })

  it('answers 404 for a friend that is not the owner\'s', async () => {
    vi.mocked(friendsRepo.findFriendRow).mockResolvedValue(null)
    await expect(approveFriend(db, FRIEND)).rejects.toMatchObject({ statusCode: 404 })
    await expect(refuseFriend(db, FRIEND)).rejects.toMatchObject({ statusCode: 404 })
  })
})

describe('the friend\'s side', () => {
  it('shows the name on a valid link', async () => {
    vi.mocked(friendsRepo.findInvitationName).mockResolvedValue('Marco')
    expect(await getInvitation(db, CODE)).toEqual({ name: 'Marco' })
  })

  it('answers 404 for an unknown, expired or spent link', async () => {
    vi.mocked(friendsRepo.findInvitationName).mockResolvedValue(null)
    await expect(getInvitation(db, CODE)).rejects.toMatchObject({ statusCode: 404, message: 'This invitation has expired or was already used' })
  })

  it('accepts an invitation', async () => {
    await expect(acceptInvitation(db, CODE)).resolves.toBeUndefined()
    expect(friendsRepo.acceptInvitation).toHaveBeenCalledWith(db, CODE)
  })

  it.each([
    [404, 'This invitation has expired or was already used'],
    [403, 'The owner of a library cannot accept an invitation'],
    [409, 'This account already belongs to another friend of this library'],
  ])('turns the database\'s %i into a message for the person', async (statusCode, message) => {
    vi.mocked(friendsRepo.acceptInvitation).mockRejectedValue(createError({ statusCode, message: 'Item not found' }))
    await expect(acceptInvitation(db, CODE)).rejects.toMatchObject({ statusCode, message })
  })

  it('lets any other failure through', async () => {
    const failure = createError({ statusCode: 500, message: 'Internal error' })
    vi.mocked(friendsRepo.acceptInvitation).mockRejectedValue(failure)
    await expect(acceptInvitation(db, CODE)).rejects.toBe(failure)
  })

  it('gives a listener their friendships, and an owner none without asking', async () => {
    vi.mocked(friendsRepo.listFriendshipRows).mockResolvedValue([{ name: 'Marco', approved: false }])
    expect(await getAccount(db, 'listener')).toEqual({ role: 'listener', friendships: [{ name: 'Marco', approved: false }] })
    expect(await getAccount(db, 'owner')).toEqual({ role: 'owner', friendships: [] })
    expect(friendsRepo.listFriendshipRows).toHaveBeenCalledTimes(1)
  })
})

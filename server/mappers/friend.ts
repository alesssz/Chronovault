import type { Friend } from '~~/shared/types/friend'
import type { FriendRow } from '../repositories/friends.repository'

/** Friend row → domain type: the status follows from the account and the approval. */
export function toFriend(row: FriendRow): Friend {
  return {
    id: row.id,
    name: row.name,
    status: row.user_id === null ? 'invited' : row.approved_at === null ? 'waiting' : 'joined',
    accountEmail: row.account_email,
    invitationCode: row.invite_code,
    invitationExpiresAt: row.invite_expires_at,
    createdAt: row.created_at,
  }
}

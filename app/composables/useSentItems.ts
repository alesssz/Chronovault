import type { FriendItem } from '~~/shared/types/friend'
import { friendItemsApi } from '~/services/api'

/**
 * Everything the owner sent their friends, one list shared by Send to…, the
 * Friends page's counts and its Sent tab, and the "Sent to them"
 * dialog: an Unsend in one shows in the others at once. Each of them reads
 * it again when it opens (a send from another device).
 */
export function useSentItems() {
  const items = useState<FriendItem[]>('sent-items', () => [])

  async function refresh(): Promise<FriendItem[]> {
    items.value = await friendItemsApi.list()
    return items.value
  }

  /** After a send: every friend who has the item now, as the API answered. */
  function remember(itemId: string, recipients: FriendItem[]): void {
    items.value = [...recipients, ...items.value.filter(item => item.itemId !== itemId)]
  }

  /** Takes one item back from its friend. */
  async function unsend(item: FriendItem): Promise<void> {
    await friendItemsApi.unsend(item.id)
    items.value = items.value.filter(other => other.id !== item.id)
  }

  /** Drops a removed friend's items: the database deleted them with the friend. */
  function forgetFriend(friendId: string): void {
    items.value = items.value.filter(item => item.friendId !== friendId)
  }

  return { items, refresh, remember, unsend, forgetFriend }
}

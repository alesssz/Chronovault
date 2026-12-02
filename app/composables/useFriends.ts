import type { Friend } from '~~/shared/types/friend'
import { waitingCount } from '~/lib/friends'
import { friendsApi } from '~/services/api'

/**
 * The owner's friends, one cache entry shared by the Friends page and the
 * header, whose dot on "Friends" counts the accounts waiting for approval.
 * The header refreshes it whenever the app comes back to the screen (a
 * friend may accept a link meanwhile), the page when it opens.
 */
export function useFriends() {
  // Empty until the first answer, and when it fails: no dot rather than an error.
  const { data, refresh, status } = useAsyncData('friends', () => friendsApi.list(), {
    default: (): Friend[] => [],
  })

  /** Accounts waiting for the owner's approval. */
  const waiting = computed(() => waitingCount(data.value))

  /** Keeps the cache in step with a friend the API just answered with (a new one goes first: newest first). */
  function remember(friend: Friend): void {
    data.value = data.value.some(f => f.id === friend.id)
      ? data.value.map(f => (f.id === friend.id ? friend : f))
      : [friend, ...data.value]
  }

  /** Drops a removed friend from the cache. */
  function forget(id: string): void {
    data.value = data.value.filter(f => f.id !== id)
  }

  return { friends: data, status, refresh, waiting, remember, forget }
}

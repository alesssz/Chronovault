import type { Account } from '~~/shared/types/friend'
import { accountApi } from '~/services/api'

/**
 * The signed-in account (GET /api/me): its role, which decides the pages the
 * app shows (the role middleware), its name and picture (the account button,
 * the profile), and a listener's friendships (Shared with me). Read once per user and kept for the session: a role changes only in
 * the database. The cache names the user it belongs to, so signing in as
 * someone else reads it again.
 */
export function useAccount() {
  const user = useSupabaseUser()
  const cache = useState<{ userId: string, account: Account } | null>('account', () => null)

  /** The account of the user signed in now, once read; null before. */
  const account = computed(() => (cache.value && cache.value.userId === user.value?.sub ? cache.value.account : null))

  /** Reads the account again (a listener just accepted, or an owner may have approved them); null when signed out. */
  async function refresh(): Promise<Account | null> {
    const userId = user.value?.sub
    if (!userId) return null
    const fresh = await accountApi.me()
    cache.value = { userId, account: fresh }
    return fresh
  }

  /** The account, read only if it is not yet. */
  async function load(): Promise<Account | null> {
    return account.value ?? refresh()
  }

  /** Keeps the cache in step with the account the API just answered with (a profile change). */
  function remember(fresh: Account): void {
    const userId = user.value?.sub
    if (userId) cache.value = { userId, account: fresh }
  }

  return { account, load, refresh, remember }
}

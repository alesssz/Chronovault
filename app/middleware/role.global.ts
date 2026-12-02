import { redirectForRole } from '~/lib/account'

/**
 * Shows each role its own pages (redirectForRole): a listener only Shared
 * with me, an owner everything but it. Signed-out visitors are the auth
 * middleware's (@nuxtjs/supabase).
 *
 * Browser only: the app's pages are client-rendered, and the server-rendered
 * share pages are open to everyone. When /api/me fails the page opens as it
 * is: its own requests then fail with a message, where a redirect here would
 * hide why.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server || !useSupabaseUser().value) return
  const account = await useAccount().load().catch(() => null)
  if (!account) return
  const target = redirectForRole(account.role, to.path)
  if (target) return navigateTo(target, { replace: true })
})

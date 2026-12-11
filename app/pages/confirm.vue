<script setup lang="ts">
// Landing page for Google sign-in (the auth callback of @nuxtjs/supabase,
// whose session Supabase creates from the URL) and for the confirmation
// email's link: we wait for the user and redirect to the saved page (or the
// library).
//
// The confirmation link carries a one-time token (`token_hash`), verified
// here rather than through Supabase's own /verify, so it works in a browser
// other than the one that signed up (supabase/templates/confirmation.html);
// and the code of the invitation the account was made from, whose page then
// accepts it.
definePageMeta({ layout: 'auth' })
usePageTitle('Confirm')
useSignedInRedirect()

const route = useRoute()
const supabase = useSupabaseClient()
const redirect = useSupabaseCookieRedirect()

/** The invitation the confirmed account was made from, when the link names a well-formed one. */
const invitation = computed(() => {
  const value = String(route.query.invitation ?? '')
  return /^[0-9a-f]{32}$/.test(value) ? value : null
})
/** Why the confirmation link gave no session. */
const verifyFailure = ref<string | null>(null)

onMounted(async () => {
  const tokenHash = route.query.token_hash
  if (typeof tokenHash !== 'string' || !tokenHash) return
  // Before the session appears: useSignedInRedirect goes to the saved page as soon as it does.
  if (invitation.value) redirect.path.value = `/invite/${invitation.value}`
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'email' })
  if (!error) return
  // No session will come: the next sign-in goes where it would have gone.
  redirect.pluck()
  verifyFailure.value = 'The link is invalid, used already or expired (it works for 15 minutes).'
})

/**
 * Why no session will come, when Supabase sent the user back with an error:
 * otherwise the spinner would turn for good. It is in the query, and in the
 * fragment for links of the older implicit flow. `signup_disabled` is a
 * Google account no Chronovault account shares its email with, since
 * sign-ups are closed in production.
 */
const failure = computed(() => {
  if (verifyFailure.value) return verifyFailure.value
  const fragment = new URLSearchParams(route.hash.slice(1))
  const param = (name: string) => String(route.query[name] ?? fragment.get(name) ?? '')
  if (!param('error') && !param('error_code')) return null
  if (param('error_code') === 'signup_disabled') return 'No Chronovault account uses this email, and new accounts are closed.'
  return param('error_description') || 'The link is invalid or has expired.'
})
</script>

<template>
  <div
    v-if="failure"
    class="flex flex-col items-center gap-3 py-6 text-center"
    data-testid="confirm-failed"
  >
    <UIcon
      name="i-lucide-circle-alert"
      class="size-8 text-error"
    />
    <h1 class="text-xl font-semibold text-highlighted">
      Could not sign you in
    </h1>
    <p class="text-sm text-pretty text-muted">
      {{ failure }}
    </p>
    <!-- From an invitation: back to it, where signing up again sends a new link while it still works -->
    <UButton
      v-if="invitation"
      variant="link"
      label="Back to the invitation"
      :to="`/invite/${invitation}`"
    />
    <UButton
      v-else
      variant="link"
      label="Back to sign in"
      to="/login"
    />
  </div>
  <div
    v-else
    class="flex flex-col items-center gap-3 py-6 text-center"
  >
    <UIcon
      name="i-lucide-loader-circle"
      class="size-8 animate-spin text-primary"
    />
    <p class="text-sm text-muted">
      Confirming your account…
    </p>
  </div>
</template>

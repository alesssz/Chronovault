<script setup lang="ts">
/**
 * The invitation a friend opens (`/invite/<code>`, the link the owner sent
 * from the Friends page). Before sign-in it greets them by the name the owner
 * gave them, says who invited them (InvitationGreeting: the owner's picture,
 * name, tagline and bio, as their profile sets them) and offers Continue
 * with Google, which makes their account (a listener) the first time. Back
 * from Google, or opened while signed in, it accepts the invitation and
 * opens Shared with me, where they wait for the owner's approval.
 *
 * The code survives the round trip through Google in the cookie of the page
 * to return to after sign-in, the one the auth middleware saves for any page
 * (useSignedInRedirect reads it on /confirm). "Sign in" uses it too, for an
 * account that exists already (a friend of another owner, or one with a
 * password).
 *
 * A link that no longer works (unknown, expired or spent: the API answers the
 * same), and an owner's session (an owner is nobody's friend), each get a
 * message of their own instead.
 */
import { LISTENER_HOME } from '~/lib/account'
import { invitationsApi } from '~/services/api'

definePageMeta({ layout: 'auth' })
usePageTitle('Invitation')

const route = useRoute()
const code = route.params.code as string
const supabase = useSupabaseClient()
const user = useSupabaseUser()
const { refresh: refreshAccount } = useAccount()
// The page to come back to after sign-in: this one.
const redirect = useSupabaseCookieRedirect()
const toast = useToast()

// The friend's name; an error for a link that no longer works.
const { data: invitation, error } = await useAsyncData(`invitation-${code}`, () => invitationsApi.get(code))

/** What the page shows. */
const view = ref<'loading' | 'invitation' | 'owner' | 'accepting' | 'gone' | 'taken'>('loading')

/** Accepts for the signed-in account, then opens Shared with me. */
async function accept() {
  view.value = 'accepting'
  try {
    await invitationsApi.accept(code)
    await refreshAccount()
    await navigateTo(LISTENER_HOME, { replace: true })
  }
  catch (failure) {
    const status = (failure as { statusCode?: number }).statusCode
    if (status === 403) view.value = 'owner'
    else if (status === 404) view.value = 'gone'
    else if (status === 409) view.value = 'taken'
    else {
      view.value = 'invitation'
      toast.add({ title: 'Could not accept the invitation', description: getErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
    }
  }
}

// Signed in (now, or on arrival): accept, unless the link no longer works or the account is an owner's.
watch(user, async (value) => {
  if (error.value || !invitation.value) {
    view.value = 'gone'
    return
  }
  if (!value) {
    view.value = 'invitation'
    return
  }
  const account = await refreshAccount().catch(() => null)
  if (account?.role === 'owner') view.value = 'owner'
  else await accept()
}, { immediate: true })

/** "Continue with Google", where the provider is set up (as on the sign-in page). */
const googleSignIn = useRuntimeConfig().public.googleSignIn
/** The address Google's screens will name: Supabase's, which signs the friend in. */
const authHost = new URL(useRuntimeConfig().public.supabase.url).host
/** Google is on its way (the button stays busy while the browser leaves). */
const leaving = ref(false)

/** Leaves for Google, to come back here through /confirm. */
async function continueWithGoogle() {
  leaving.value = true
  redirect.path.value = route.path
  // The cookie is written on the next tick: before the browser leaves the page.
  await nextTick()
  const { error: failure } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/confirm` },
  })
  if (!failure) return
  leaving.value = false
  toast.add({ title: 'Sign-in failed', description: getErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
}

/** Signs in with an account that exists, to come back here. */
async function signIn() {
  redirect.path.value = route.path
  await nextTick()
  await navigateTo('/login')
}
</script>

<template>
  <div>
    <!-- Reading the link, or accepting it -->
    <div
      v-if="view === 'loading' || view === 'accepting'"
      class="flex flex-col items-center gap-3 py-6 text-center"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="size-8 animate-spin text-primary"
      />
      <p class="text-sm text-muted">
        {{ view === 'accepting' ? 'Accepting the invitation…' : 'Opening the invitation…' }}
      </p>
    </div>

    <!-- The invitation, before sign-in -->
    <div
      v-else-if="view === 'invitation'"
      class="flex flex-col gap-6 text-center"
      data-testid="invitation"
    >
      <!-- Who invited them, as their profile sets them, then the friend greeted by name; how to accept -->
      <div class="flex flex-col items-center">
        <InvitationGreeting
          v-if="invitation"
          :friend-name="invitation.name"
          :owner="invitation.owner"
        />
        <p class="mt-2 text-sm text-pretty text-muted">
          Sign in to accept: they approve your account, then it's all in one place.
        </p>
      </div>
      <div
        v-if="googleSignIn"
        class="flex flex-col gap-2"
      >
        <UButton
          label="Continue with Google"
          icon="i-logos-google-icon"
          color="neutral"
          variant="subtle"
          block
          :loading="leaving"
          @click="continueWithGoogle"
        />
        <!-- Google names Supabase's address, not the app's: said here, so it does not look like a trap -->
        <p class="text-xs text-pretty text-muted">
          Google will say you are continuing to <span class="break-all text-default">{{ authHost }}</span>: that is the service Chronovault signs you in with.
        </p>
      </div>
      <p class="text-sm text-muted">
        Already have an account?
        <UButton
          variant="link"
          class="p-0"
          label="Sign in"
          @click="signIn"
        />
      </p>
    </div>

    <!-- Not for an owner, and not anymore -->
    <div
      v-else
      class="flex flex-col items-center gap-3 py-6 text-center"
      :data-testid="`invitation-${view}`"
    >
      <UIcon
        :name="view === 'owner' ? 'i-lucide-user-round-x' : 'i-lucide-link-2-off'"
        class="size-8 text-muted"
      />
      <h1 class="text-xl font-semibold text-pretty text-highlighted">
        {{ view === 'owner' ? 'This invitation is for a friend' : view === 'taken' ? 'You are already their friend' : 'This invitation no longer works' }}
      </h1>
      <p class="text-sm text-pretty text-muted">
        <template v-if="view === 'owner'">
          You are signed in with the account of a library, which cannot be anyone's friend. Send the link to your friend, or open it in a private window to see what they see.
        </template>
        <template v-else-if="view === 'taken'">
          This account already accepted another invitation from the same person, so this one stays for whoever else it was meant for.
        </template>
        <template v-else>
          It may have expired, or been used already. Ask the friend who sent it for a new link.
        </template>
      </p>
      <UButton
        v-if="view === 'owner'"
        variant="link"
        label="Back to library"
        to="/"
      />
    </div>
  </div>
</template>

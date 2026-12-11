<script setup lang="ts">
/**
 * The invitation a friend opens (`/invite/<code>`, the link the owner sent
 * from the Friends page). Before sign-in it greets them by the name the owner
 * gave them, says who invited them (InvitationGreeting: the owner's picture,
 * name, tagline and bio, as their profile sets them) and offers two ways to
 * make their account (a listener): Continue with Google, or an email and a
 * password. Back from Google, back from the email's link (see /confirm), or
 * opened while signed in, it accepts the invitation and opens Shared with
 * me, where they wait for the owner's approval.
 *
 * An email and a password make the account only once the address is
 * confirmed: the page then says to check the inbox. The sign-up carries the
 * invitation's code (`user_metadata.invitation`), which Supabase's sign-up
 * hook asks for (…_friend_email_sign_up.sql) and the email's link brings
 * back, so the link leads here even opened on another device.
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
import { z } from 'zod'
import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'
import { LISTENER_HOME } from '~/lib/account'
import { personalWords, withNewPassword } from '~/lib/password'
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
const view = ref<'loading' | 'invitation' | 'sent' | 'owner' | 'accepting' | 'gone' | 'taken'>('loading')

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

// --- An email and a password ------------------------------------------------------------
// The rules Supabase holds a new password to, none of the friend's name or email in it, and the password typed twice.
const accountSchema = withNewPassword({ email: z.email('Invalid email') }, () => ownWords.value)
/** Validated values of the account form. */
type AccountSchema = z.output<typeof accountSchema>
// Checked as they are typed rather than 300 ms after: an error that clears late moves the button
// under it while the friend reaches for it.
const accountFields: AuthFormField[] = [
  { name: 'email', type: 'email', label: 'Email', placeholder: 'name@example.com', required: true, validateOnInputDelay: 0 },
  { name: 'password', type: 'password', label: 'Password', placeholder: '••••••••', required: true, validateOnInputDelay: 0 },
  { name: 'confirm', type: 'password', label: 'Repeat password', placeholder: '••••••••', required: true, validateOnInputDelay: 0 },
]
/** The form, whose state holds the address as it is typed (its words, which the password must not hold). */
// Typed by hand, as far as read here: the schema reads the words below, and the form's own type comes from the schema.
const accountForm = useTemplateRef<{ state: { email?: string } }>('accountForm')
const typed = computed<{ email?: string }>(() => accountForm.value?.state ?? {})
/** The words of the name the owner gave the friend and of the address being typed. */
const ownWords = computed<string[]>(() => personalWords(invitation.value?.name, typed.value.email))
/** The sign-up is running. */
const creating = ref(false)
/** The address the confirmation link went to. */
const sentTo = ref('')
/** The address Supabase said has an account already: the friend signs in with it instead. */
const registered = ref<string | null>(null)

/**
 * Makes the account; its email's link comes back through /confirm. Without
 * Confirm email (never in production) Supabase signs the friend in at once,
 * and the watch on the user accepts as for Google.
 */
async function createAccount(event: FormSubmitEvent<AccountSchema>) {
  creating.value = true
  registered.value = null
  try {
    const { data, error: failure } = await supabase.auth.signUp({
      email: event.data.email,
      password: event.data.password,
      options: { emailRedirectTo: `${window.location.origin}/confirm`, data: { invitation: code } },
    })
    if (failure) throw failure
    if (data.session) return
    sentTo.value = event.data.email
    view.value = 'sent'
  }
  catch (failure) {
    if ((failure as { code?: string }).code === 'user_already_exists') registered.value = event.data.email
    else toast.add({ title: 'Could not create the account', description: getErrorMessage(failure), color: 'error', icon: 'i-lucide-circle-alert' })
  }
  finally {
    creating.value = false
  }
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
          Make your account to accept: they approve it, then it's all in one place.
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
      <USeparator
        v-if="googleSignIn"
        label="or"
      />
      <!-- An address with an account already: nothing was made or changed, so sign in with it -->
      <UAlert
        v-if="registered"
        color="info"
        variant="subtle"
        icon="i-lucide-user-check"
        title="This address has an account already"
        :description="`Sign in as ${registered} to accept the invitation.`"
        :actions="[{ label: 'Sign in', color: 'info', variant: 'solid', onClick: signIn }]"
        class="text-left"
        data-testid="invitation-registered"
      />
      <!-- An email and a password: the account works once the emailed link confirms the address -->
      <UAuthForm
        ref="accountForm"
        :schema="accountSchema"
        :fields="accountFields"
        :loading="creating"
        :submit="{ label: 'Create account', block: true }"
        class="text-left"
        data-testid="invitation-account-form"
        @submit="createAccount"
      >
        <!-- The password's own input: its strength under it, then its rules (PasswordField) -->
        <template #password-field="{ state }">
          <PasswordField
            v-model="state.password"
            :personal="ownWords"
          />
        </template>
      </UAuthForm>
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

    <!-- The confirmation link is on its way -->
    <EmailSentNotice
      v-else-if="view === 'sent'"
      :email="sentTo"
      before="We sent a link to"
      punctuation="."
      after="Open it to confirm your address and accept the invitation, on this device or another. It works for 15 minutes."
    >
      <UButton
        variant="link"
        label="Use another address"
        @click="view = 'invitation'"
      />
      <!-- Supabase may also answer for an address with an account as for a new one, hiding that it exists, and send nothing -->
      <p class="text-sm text-muted">
        Already have an account with it?
        <UButton
          variant="link"
          class="p-0"
          label="Sign in"
          @click="signIn"
        />
      </p>
    </EmailSentNotice>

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

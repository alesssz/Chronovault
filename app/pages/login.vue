<script setup lang="ts">
/**
 * Sign in with email and password (Supabase Auth, in the browser), or with
 * Google where it is set up, and "Forgot password?": an email with a link to
 * choose a new one (reset-password.vue). `/login?forgot` opens on that form.
 * No sign-up form: a friend's account is made from an invitation
 * (/invite/<code>), with Google or an email and a password, and an owner's
 * in the Supabase dashboard.
 * Client-rendered only (see nuxt.config.ts → routeRules): a form submitted
 * before hydration would send the password in the URL.
 * After sign-in, the user goes back to the page they were trying to open.
 */
import { z } from 'zod'
import type { AuthFormField, FormSubmitEvent } from '@nuxt/ui'

definePageMeta({ layout: 'auth' })
usePageTitle('Sign in')

const supabase = useSupabaseClient()
useSignedInRedirect()
const toast = useToast()

/** Which form is shown: sign in, or ask for a reset link. */
const mode = ref<'login' | 'forgot'>(useRoute().query.forgot === undefined ? 'login' : 'forgot')
/** The request is running (spinner, form locked). */
const loading = ref(false)
/** The address a reset link was sent to: "check your inbox" instead of the form. */
const emailSent = ref<string | null>(null)

const email = z.email('Invalid email')
const schema = z.object({
  email,
  password: z.string().min(8, 'At least 8 characters'),
})
/** Validated form values. */
type Schema = z.output<typeof schema>
// "Forgot password?" asks for the email only.
const forgotSchema = z.object({ email })
/** Validated values of the reset form. */
type ForgotSchema = z.output<typeof forgotSchema>

/** Fields of Nuxt UI's auth form. */
const emailField: AuthFormField = { name: 'email', type: 'email', label: 'Email', placeholder: 'name@example.com', required: true }
const fields: AuthFormField[] = [
  emailField,
  { name: 'password', type: 'password', label: 'Password', placeholder: '••••••••', required: true },
]

/**
 * "Continue with Google" (GoogleSignIn), above the form, only where the
 * provider is set up (runtimeConfig.public.googleSignIn): elsewhere Supabase
 * would answer that the provider is not enabled. Signed in there,
 * useSignedInRedirect enters the app as for a password.
 */
const googleSignIn = useRuntimeConfig().public.googleSignIn

/** Signs in (useSignedInRedirect then enters the app). */
async function onSubmit(event: FormSubmitEvent<Schema>) {
  loading.value = true
  try {
    const { error } = await supabase.auth.signInWithPassword(event.data)
    if (error) throw error
  }
  catch (error) {
    toast.add({ title: 'Sign-in failed', description: getErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  }
  finally {
    loading.value = false
  }
}

/**
 * Sends the reset email. Its link leads to /reset-password, which must be in
 * Supabase's allowed redirect URLs (supabase/config.toml, and the project's
 * settings in production): otherwise it leads to the site URL. Supabase
 * answers the same whether the address has an account or not.
 */
async function sendResetLink(event: FormSubmitEvent<ForgotSchema>) {
  loading.value = true
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(event.data.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) throw error
    emailSent.value = event.data.email
  }
  catch (error) {
    toast.add({ title: 'Could not send the link', description: getErrorMessage(error), color: 'error', icon: 'i-lucide-circle-alert' })
  }
  finally {
    loading.value = false
  }
}

/** Shows another form (sign in, forgot password). */
function setMode(value: typeof mode.value) {
  mode.value = value
  emailSent.value = null
}
</script>

<template>
  <EmailSentNotice
    v-if="emailSent"
    :email="emailSent"
    before="If an account exists for"
    punctuation=","
    after="we sent it a link to choose a new password."
  >
    <UButton
      variant="link"
      label="Back to sign in"
      @click="setMode('login')"
    />
  </EmailSentNotice>

  <UAuthForm
    v-else-if="mode === 'forgot'"
    :schema="forgotSchema"
    :fields="[emailField]"
    :loading="loading"
    title="Reset your password"
    description="We'll email you a link to choose a new one."
    :submit="{ label: 'Send link', block: true }"
    @submit="sendResetLink"
  >
    <template #footer>
      <p class="text-center text-sm text-muted">
        Remembered it?
        <UButton
          variant="link"
          class="p-0"
          label="Sign in"
          @click="setMode('login')"
        />
      </p>
    </template>
  </UAuthForm>

  <UAuthForm
    v-else
    :schema="schema"
    :fields="fields"
    :loading="loading"
    title="Welcome back"
    description="Sign in to your music library."
    :submit="{ label: 'Sign in', block: true }"
    @submit="onSubmit"
  >
    <template
      v-if="googleSignIn"
      #providers
    >
      <GoogleSignIn />
    </template>
    <template
      v-if="googleSignIn"
      #separator
    >
      <USeparator label="or" />
    </template>
    <!-- A way out for a forgotten password, next to its label -->
    <template #password-hint>
      <UButton
        variant="link"
        class="p-0"
        label="Forgot password?"
        @click="setMode('forgot')"
      />
    </template>
    <!-- No sign-up: where a new friend's account comes from -->
    <template #footer>
      <p
        class="text-center text-sm text-pretty text-muted"
        data-testid="login-invitation-hint"
      >
        New here? Ask the friend who shares music with you for an invitation link.
      </p>
    </template>
  </UAuthForm>
</template>

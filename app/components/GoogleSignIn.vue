<script setup lang="ts">
/**
 * "Continue with Google", on the sign-in page and on an invitation. Where it can, Google's own
 * button (lib/google-identity.ts): its popup names the app's address, and its ID token becomes a
 * Supabase session in this very page, whose own watch on the user then takes over (the saved page
 * on /login, accepting on an invitation). Otherwise the round trip through Supabase, back through
 * /confirm, whose screens name Supabase's address: without the client id in the runtime config,
 * from an iPhone's home screen (popups), or when Google's script does not load.
 */
import type { AuthError } from '@supabase/supabase-js'
import { createNonce, isAppleHomeScreenApp, loadGoogleIdentity, type GoogleCredentialResponse } from '~/lib/google-identity'

const props = defineProps<{
  /** The page to come back to after the round trip through Supabase (the one that saved none otherwise). */
  returnTo?: string
  /** Under the round trip's button, say whose address Google will name (an invitation: a friend new to the app). */
  nameHost?: boolean
}>()

const config = useRuntimeConfig().public
const supabase = useSupabaseClient()
const redirect = useSupabaseCookieRedirect()
const toast = useToast()
const colorMode = useColorMode()

/** Google's button in this page, or the round trip through Supabase. */
const way = ref<'button' | 'redirect'>(config.googleClientId && !isAppleHomeScreenApp() ? 'button' : 'redirect')
/** Google has drawn its button. */
const drawn = ref(false)
/** A sign-in is running: the token being checked, or the browser leaving for Google. */
const busy = ref(false)
/** The box the button fills: its width is the button's. */
const box = useTemplateRef<HTMLElement>('box')
/** Where Google draws the button. */
const target = useTemplateRef<HTMLElement>('target')
/** The nonce of the button drawn last, handed to Supabase with its token. */
let nonce = ''
/** The address the round trip's screens name: Supabase's, which signs the person in. */
const authHost = new URL(config.supabase.url).host

/** Draws Google's button with a fresh nonce, in the page's colours. */
async function drawButton(): Promise<void> {
  const id = await loadGoogleIdentity()
  const fresh = await createNonce()
  if (!target.value || !box.value) return
  nonce = fresh.raw
  id.initialize({ client_id: config.googleClientId, callback: onCredential, nonce: fresh.hashed, ux_mode: 'popup', auto_select: false })
  target.value.replaceChildren()
  id.renderButton(target.value, {
    type: 'standard',
    theme: colorMode.value === 'dark' ? 'filled_black' : 'outline',
    size: 'large',
    text: 'continue_with',
    // A pill, unlike the app's buttons: it reads as another service's.
    shape: 'pill',
    logo_alignment: 'center',
    width: Math.min(400, Math.round(box.value.clientWidth)),
    locale: 'en',
  })
  drawn.value = true
}

/** Draws the button, or falls back to the round trip when Google's script is not there. */
function draw(): void {
  drawButton().catch(() => {
    way.value = 'redirect'
  })
}

onMounted(() => {
  if (way.value === 'button') draw()
})
// Its colours are Google's: drawn again when the page's change.
watch(() => colorMode.value, () => {
  if (way.value === 'button' && drawn.value) draw()
})

/** Why a sign-in failed, in words for the person. */
function failureOf(error: AuthError): string {
  if (error.code === 'signup_disabled') return 'No Chronovault account uses this email, and new accounts are closed.'
  return getErrorMessage(error)
}

/** Google's token, turned into a session by Supabase. */
async function onCredential(response: GoogleCredentialResponse): Promise<void> {
  busy.value = true
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: response.credential, nonce })
  // Signed in: the page moves on, the spinner stays until it does.
  if (!error) return
  busy.value = false
  toast.add({ title: 'Sign-in failed', description: failureOf(error), color: 'error', icon: 'i-lucide-circle-alert' })
  // A nonce serves one sign-in.
  draw()
}

/** Leaves for Google through Supabase, to come back through /confirm. */
async function leaveForGoogle(): Promise<void> {
  busy.value = true
  if (props.returnTo) {
    redirect.path.value = props.returnTo
    // The cookie is written on the next tick: before the browser leaves the page.
    await nextTick()
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/confirm` },
  })
  // On success the browser is already leaving the page: the button stays busy.
  if (!error) return
  busy.value = false
  toast.add({ title: 'Sign-in failed', description: failureOf(error), color: 'error', icon: 'i-lucide-circle-alert' })
}
</script>

<template>
  <div
    ref="box"
    class="flex flex-col gap-2"
  >
    <template v-if="way === 'button'">
      <!-- Google draws its button here; a busy one of the app's stands in until it does, and while Supabase signs in.
           color-scheme light: Google's frame is a light page, and on a dark page Chrome paints such a frame
           an opaque white instead of leaving it transparent. -->
      <div
        v-show="drawn && !busy"
        ref="target"
        class="flex h-10 justify-center [color-scheme:light]"
        data-testid="google-button"
      />
      <UButton
        v-if="!drawn || busy"
        label="Continue with Google"
        icon="i-logos-google-icon"
        color="neutral"
        variant="subtle"
        block
        loading
      />
    </template>
    <template v-else>
      <UButton
        label="Continue with Google"
        icon="i-logos-google-icon"
        color="neutral"
        variant="subtle"
        block
        :loading="busy"
        @click="leaveForGoogle"
      />
      <!-- Google names Supabase's address, not the app's: said here, so it does not look like a trap -->
      <p
        v-if="nameHost"
        class="text-xs text-pretty text-muted"
      >
        Google will say you are continuing to <span class="break-all text-default">{{ authHost }}</span>: that is the service Chronovault signs you in with.
      </p>
    </template>
  </div>
</template>

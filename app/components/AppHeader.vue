<script setup lang="ts">
/**
 * Header of the signed-in app: logo, section links (useSections), light/dark
 * switch and the account menu (Statistics, Storage, Keyboard shortcuts, Sign
 * out). Only places to go: adding tracks is the library's own action, in its
 * page.
 *
 * On phones (below `md`) it keeps the logo and the account menu: the
 * sections are in the tab bar at the bottom (AppTabBar), the light/dark
 * switch in the account menu. From `md` the section links show only their
 * icons up to `lg` (64rem = 1024px), their names in tooltips: with the
 * logo's name and the four names, the header needs about 940px.
 *
 * The sections' dots (new feedback on "Versions", friends waiting for
 * approval on "Friends") are checked again whenever the app comes back to
 * the screen, since votes and acceptances arrive while the owner is
 * elsewhere. Here, not in the tab bar: the header is on every page.
 */
import type { DropdownMenuItem } from '@nuxt/ui'
import { APP_NAME } from '~~/shared/brand'

// Sign-out runs in the browser.
const supabase = useSupabaseClient()
// The account email shown in the menu.
const user = useSupabaseUser()
// Closed on sign-out.
const player = usePlayerStore()
// Sign-out failures.
const toast = useToast()

/** Stops playback (no audio for a signed-out user), signs out and goes to the sign-in page. */
async function logout() {
  player.close()
  // Supabase's answer: an error leaves the user signed in.
  const { error } = await supabase.auth.signOut()
  if (error) {
    toast.add({ title: 'Sign-out failed', description: error.message, color: 'error' })
    return
  }
  await navigateTo('/login')
}

// The counts behind the sections' dots.
const { refresh: refreshUnseen } = useUnseenFeedback()
const { refresh: refreshFriends } = useFriends()
// Back on screen (another app, another tab, the phone unlocked): friends may have voted or accepted meanwhile.
const visibility = useDocumentVisibility()
watch(visibility, (state) => {
  if (state !== 'visible') return
  void refreshUnseen()
  void refreshFriends()
})

const sections = useSections()

/** From `lg` the section links show their names, so their tooltips would only repeat them. */
const namesShown = useMediaQuery('(width >= 64rem)')

/** The Storage dialog (usage and clean-up of orphaned files). */
const storageOpen = ref(false)
/** The list of keyboard shortcuts (also opened by the ? key). */
const shortcutsOpen = useShortcutsHelp()
/**
 * A mouse or trackpad is the primary pointer: only then does the menu offer
 * "Keyboard shortcuts". On phones and tablets there is usually no keyboard;
 * one that has one still opens the list with "?". The pointer, not
 * the width, decides, as for the volume slider (pageControlsVolume).
 */
const finePointer = useMediaQuery('(pointer: fine)')

/** Below `md` the light/dark switch is an entry of the menu, not a button of the header. */
const phone = useMediaQuery('(width < 48rem)')
// The theme the entry switches away from.
const colorMode = useColorMode()
/** The menu's light/dark entry, saying what it switches to (as ThemeButton does). */
const themeItem = computed<DropdownMenuItem>(() => {
  const dark = colorMode.value === 'dark'
  return {
    label: dark ? 'Light mode' : 'Dark mode',
    icon: dark ? 'i-lucide-sun' : 'i-lucide-moon',
    onSelect: () => (colorMode.preference = dark ? 'light' : 'dark'),
  }
})

/**
 * Account menu: who is signed in, Statistics, Storage, Export & import
 * metadata, Keyboard shortcuts (with a fine pointer), the light/dark switch
 * (on phones), Sign out.
 */
const menu = computed<DropdownMenuItem[][]>(() => [
  [{ label: user.value?.email ?? 'Account', type: 'label', icon: 'i-lucide-user' }],
  [
    // Visits to the share links (pages/stats.vue).
    { label: 'Statistics', icon: 'i-lucide-chart-column', to: '/stats' },
    { label: 'Storage', icon: 'i-lucide-hard-drive', onSelect: () => (storageOpen.value = true) },
    // Every track's metadata in one file, and many tracks filled in from one (pages/tracks/import.vue).
    { label: 'Export & import metadata', icon: 'i-lucide-file-spreadsheet', to: '/tracks/import' },
    ...(finePointer.value
      ? [{ label: 'Keyboard shortcuts', icon: 'i-lucide-keyboard', onSelect: () => (shortcutsOpen.value = true) }]
      : []),
    ...(phone.value ? [themeItem.value] : []),
  ],
  [{ label: 'Sign out', icon: 'i-lucide-log-out', onSelect: logout }],
])
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-default bg-default/80 backdrop-blur">
    <UContainer class="flex h-14 items-center justify-between gap-3">
      <!-- Left: the logo (home) and the section links -->
      <div class="flex min-w-0 items-center gap-3 sm:gap-4">
        <!--
          The logo, linking home. `flex` makes the link exactly as tall as the logo: as a plain
          block it would set the logo on a line of text, with room for descenders underneath, and
          the logo would sit a few pixels above the section links.
        -->
        <NuxtLink
          to="/"
          :aria-label="`${APP_NAME} home`"
          class="flex"
        >
          <AppLogo />
        </NuxtLink>

        <!-- From `md`: on phones the tab bar links the sections -->
        <nav
          class="hidden items-center gap-1 md:flex"
          aria-label="Sections"
        >
          <!--
            One link per section; the name shows from `lg`, the icon alone below, in a square like
            the icon buttons on the right (`max-lg:px-1.5`: the hidden name would otherwise keep
            the padding of a labelled button). The name stays the accessible name (aria-label),
            and shows in a tooltip while it is hidden, as for the other icon-only buttons.
          -->
          <UTooltip
            v-for="link in sections"
            :key="link.to"
            :text="link.label"
            :content="{ side: 'bottom' }"
            :disabled="namesShown"
          >
            <UButton
              :to="link.to"
              :icon="link.icon"
              :aria-label="link.dot() ? `${link.label}, ${link.news}` : link.label"
              color="neutral"
              variant="ghost"
              active-color="primary"
              active-variant="soft"
              :active="link.active()"
              class="relative max-lg:px-1.5"
            >
              <span class="hidden lg:inline">{{ link.label }}</span>
              <!-- Something new in the section: a dot on the top right corner (on the icon, below `lg`) -->
              <span
                v-if="link.dot()"
                class="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-default"
                :data-testid="`section-dot-${link.label.toLowerCase()}`"
              />
            </UButton>
          </UTooltip>
        </nav>
      </div>

      <!-- Right: theme (from `md`, in the account menu on phones), account menu -->
      <div class="flex items-center gap-1">
        <div class="hidden md:flex">
          <ThemeButton />
        </div>
        <UDropdownMenu
          :items="menu"
          :content="{ align: 'end' }"
        >
          <IconButton
            icon="i-lucide-circle-user-round"
            color="neutral"
            variant="ghost"
            label="User menu"
          />
        </UDropdownMenu>
      </div>
    </UContainer>
    <!-- The Storage dialog, opened from the account menu -->
    <StorageDialog v-model:open="storageOpen" />
  </header>
</template>

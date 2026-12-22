<!--
  Layout of the public pages (shared tracks and playlists): no library and no
  account menu. The player is the app's own, as in the signed-in app: the
  player bar at the bottom while something is loaded (started from a shared
  playlist's Play all or a row), its full-screen view in its visitors' mode
  (`shared`: no owner's tools). A page that is a player itself, a shared
  track's, keeps the bar out while the player is on its track (`playerBar:
  false` in its page meta); other music, a friend's playlist going on, keeps
  its bar there. `app-bottom` and `has-player` keep room at the end of the
  page for the bar while it is shown (main.css), as the default layout does.
  The header, for a visitor without an account, carries the logo with its
  tagline and the theme: these are the pages other people see, so they say
  whose music it is. A signed-in visitor (a friend opening what was sent to
  them, the owner) gets the app's own header instead, as on Shared with me:
  the logo and the account's menu (the theme is in it), plus Back, the
  page's only way into the app. The menu is drawn in the browser only
  (ClientOnly): it picks a popover or a panel by the window's width, which
  the server cannot know, and these pages are server-rendered.
-->
<script setup lang="ts">
const player = usePlayerStore()
// A page that is a player itself (a shared track's, `playerBar: false`) keeps the bar out while the
// player is on its track (the queue's, while it loads too); other music keeps its bar.
const route = useRoute()
const pagePlays = computed(() => route.meta.playerBar === false && player.displayTrack?.id === route.params.id)
const barShown = computed(() => player.isActive && !pagePlays.value)

// Known during server rendering too (the session's cookie), so Back is there from the first paint.
const user = useSupabaseUser()
const router = useRouter()

/**
 * Back where the visitor came from in the app (Shared with me, its scroll
 * kept); opened from a link instead, to the account's home, which the role
 * middleware turns into Shared with me for a friend.
 */
function back(): void {
  if (window.history.state?.back) router.back()
  else void navigateTo('/')
}
</script>

<template>
  <div
    class="app-bottom flex min-h-dvh flex-col"
    :class="{ 'has-player': barShown }"
  >
    <header class="border-b border-default">
      <UContainer class="flex h-14 items-center justify-between gap-3">
        <div class="flex min-w-0 items-center gap-2">
          <IconButton
            v-if="user"
            icon="i-lucide-arrow-left"
            label="Back"
            color="neutral"
            variant="ghost"
            class="-ml-2"
            @click="back"
          />
          <AppLogo :tagline="!user" />
        </div>
        <ClientOnly v-if="user">
          <AccountMenu />
          <!-- The picture's room until the menu is drawn, so the header does not move -->
          <template #fallback>
            <div class="size-8" />
          </template>
        </ClientOnly>
        <ThemeButton v-else />
      </UContainer>
    </header>

    <UMain class="flex-1">
      <slot />
    </UMain>

    <!-- The app's player bar (Up next, shuffle and repeat hide themselves outside the library) and its full-screen view, in a visitor's mode -->
    <PlayerBar v-if="barShown" />
    <PlayerExpanded shared />
    <!-- The list of keyboard shortcuts (the ? key: the share pages have no account menu) -->
    <KeyboardShortcutsDialog />
    <!-- The install steps, from the account menu or the banner, where the browser has no install dialog -->
    <InstallAppDialog />
  </div>
</template>

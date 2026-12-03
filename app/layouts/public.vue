<!--
  Layout of the public pages (shared tracks and playlists): no library, no
  account menu and no player bar, since each page has its own player
  (SharePlayer). That player brings the rest of the controls: a mini player
  fixed at the bottom while it is scrolled away (ShareMiniPlayer) and the
  full-screen view, mounted here in its visitors' mode (`shared`: no owner's
  tools). `has-mini-player` keeps room at the bottom of the page only while
  the mini player is shown, so it never covers the end of the page: kept any
  longer, it would make the track page, which fits a desktop screen, scroll
  by 4rem of nothing.
  The header carries the logo with its tagline: these are the pages other
  people see, so they say whose music it is. A signed-in visitor (a friend
  opening what was sent to them) also gets Back: the page has no other way
  into the app.
-->
<script setup lang="ts">
// Whether the mini player is on screen (set by SharePlayer): room for it at the bottom.
const miniPlayerShown = useState('share-mini-player', () => false)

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
    class="flex min-h-dvh flex-col"
    :class="{ 'has-mini-player': miniPlayerShown }"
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
          <AppLogo tagline />
        </div>
        <ThemeButton />
      </UContainer>
    </header>

    <UMain class="flex-1">
      <slot />
    </UMain>

    <!-- The full-screen view of the page's player (opened from SharePlayer or the mini player) -->
    <PlayerExpanded shared />
    <!-- The list of keyboard shortcuts (the ? key: the share pages have no account menu) -->
    <KeyboardShortcutsDialog />
  </div>
</template>

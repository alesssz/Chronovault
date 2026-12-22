<script setup lang="ts">
/**
 * Layout of the signed-in app: header, page content, the phones' tab bar and
 * the player. `app-bottom` leaves room at the end of the page for the bars
 * fixed at the bottom of the screen, `has-player` for the player bar while
 * it is visible (see main.css).
 *
 * A page that keeps the bottom of the screen for its own bar (the track
 * editor's Save) opts out of the tab bar with `definePageMeta({ tabBar: false })`.
 */
const player = usePlayerStore()
// The page's meta (`tabBar`).
const route = useRoute()
</script>

<template>
  <div
    class="app-bottom flex min-h-dvh flex-col"
    :class="{ 'has-player': player.isActive }"
  >
    <AppHeader />

    <UMain class="flex-1">
      <slot />
    </UMain>

    <!-- In the layout, not in pages: this way playback survives navigation. -->
    <PlayerBar v-if="player.isActive" />
    <AppTabBar v-if="route.meta.tabBar !== false" />
    <PlayerExpanded />
    <PlayerQueue />
    <!-- Global dialog: "New playlist" can be opened from any page (usePlaylists). -->
    <PlaylistCreateDialog />
    <!-- Global dialog: "Send to…", from a track's menu or a playlist's page (useSendToFriends). -->
    <FriendSendDialog />
    <!-- The list of keyboard shortcuts (the ? key, or the account menu) -->
    <KeyboardShortcutsDialog />
    <!-- The install steps, from the account menu or the banner, where the browser has no install dialog -->
    <InstallAppDialog />
  </div>
</template>

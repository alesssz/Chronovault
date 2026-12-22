<script setup lang="ts">
/**
 * Layout of a listener's app (a friend's account): the logo and the
 * account's picture, which opens its menu (AccountMenu: Profile, the theme's
 * three choices, Sign out). None of the owner's header: its sections and dots
 * read the owner's library, which a listener has not. Music started on a share
 * page goes on here, so the player is here too, in a visitor's mode as on the
 * share pages (`shared`: no owner's tools); `app-bottom` and `has-player` keep
 * room at the end of the page for its bar.
 */
import { APP_NAME } from '~~/shared/brand'
import { LISTENER_HOME } from '~/lib/account'

const player = usePlayerStore()
</script>

<template>
  <div
    class="app-bottom flex min-h-dvh flex-col"
    :class="{ 'has-player': player.isActive }"
  >
    <header class="sticky top-0 z-30 border-b border-default bg-default/80 backdrop-blur">
      <UContainer class="flex h-14 items-center justify-between gap-3">
        <!-- `flex`: the link exactly as tall as the logo, as in the owner's header -->
        <NuxtLink
          :to="LISTENER_HOME"
          :aria-label="`${APP_NAME} home`"
          class="flex"
        >
          <AppLogo />
        </NuxtLink>
        <AccountMenu />
      </UContainer>
    </header>

    <UMain class="flex-1">
      <slot />
    </UMain>

    <PlayerBar v-if="player.isActive" />
    <PlayerExpanded shared />
    <!-- The install steps, from the account menu or the banner, where the browser has no install dialog -->
    <InstallAppDialog />
  </div>
</template>

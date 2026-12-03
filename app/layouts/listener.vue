<script setup lang="ts">
/**
 * Layout of a listener's app (a friend's account): the logo and the
 * account's picture, which opens its menu (AccountMenu: Profile, the theme's
 * three choices, Sign out). None of the owner's header: its sections and dots
 * read the owner's library, which a listener has not.
 */
import { APP_NAME } from '~~/shared/brand'
import { LISTENER_HOME } from '~/lib/account'
</script>

<template>
  <div class="flex min-h-dvh flex-col">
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
  </div>
</template>

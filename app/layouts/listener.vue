<script setup lang="ts">
/**
 * Layout of a listener's app (a friend's account): the logo, the light/dark
 * switch and an account menu with who is signed in and Sign out. None of the
 * owner's header: its sections and dots read the owner's library, which a
 * listener has not.
 */
import type { DropdownMenuItem } from '@nuxt/ui'
import { APP_NAME } from '~~/shared/brand'
import { LISTENER_HOME } from '~/lib/account'

// The address shown in the menu.
const user = useSupabaseUser()
const logout = useSignOut()

/** Account menu: who is signed in, Sign out. */
const menu = computed<DropdownMenuItem[][]>(() => [
  [{ label: user.value?.email ?? 'Account', type: 'label', icon: 'i-lucide-user' }],
  [{ label: 'Sign out', icon: 'i-lucide-log-out', onSelect: logout }],
])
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
        <div class="flex items-center gap-1">
          <ThemeButton />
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
    </header>

    <UMain class="flex-1">
      <slot />
    </UMain>
  </div>
</template>

<script setup lang="ts">
import { PROFILE } from '~/lib/account'

/**
 * What the account's menu holds, the same in the popover (tablet, desktop)
 * and in the panel from the bottom (phones): who is signed in, with Edit
 * profile; the theme, three choices at once; for an owner Statistics,
 * Storage, Export & import, the player's log and, with a mouse,
 * the keyboard shortcuts; Install app while it can be installed; Sign out. A
 * listener has their profile, the theme, the player's log, Install app and
 * Sign out.
 * Every choice closes the menu (`close`); Storage opens its dialog, which
 * the menu's owner mounts (`storage`).
 */
const emit = defineEmits<{ close: [], storage: [] }>()

const user = useSupabaseUser()
const { account } = useAccount()
const owner = computed(() => account.value?.role !== 'listener')
const signOut = useSignOut()
const shortcutsOpen = useShortcutsHelp()
/** Keyboard shortcuts with a mouse or trackpad only: phones and tablets usually have no keyboard ("?" still works). */
const finePointer = useMediaQuery('(pointer: fine)')

const colorMode = useColorMode()
const themes = [
  { label: 'Light', value: 'light', icon: 'i-lucide-sun' },
  { label: 'Dark', value: 'dark', icon: 'i-lucide-moon' },
  { label: 'Device', value: 'system', icon: 'i-lucide-monitor-smartphone' },
]

/** The menu's pages, and Storage's dialog; `listener`: a listener's too. */
const allEntries = [
  { label: 'Statistics', icon: 'i-lucide-chart-column', to: '/stats' },
  { label: 'Storage', icon: 'i-lucide-hard-drive', storage: true },
  { label: 'Export & import', icon: 'i-lucide-file-spreadsheet', to: '/tracks/import' },
  // A temporary diagnostic (pages/player-log.vue): the installed app has no address bar to open it by.
  // A friend's too, since playback can go wrong on their phone as well; named for what it is
  // for, so a friend does not take it for a feature.
  { label: 'Player log (troubleshooting)', icon: 'i-lucide-scroll-text', to: '/player-log', listener: true },
]
const entries = computed(() => owner.value ? allEntries : allEntries.filter(entry => entry.listener))

/** The keyboard shortcuts' list, over whatever page is open. */
function showShortcuts() {
  emit('close')
  shortcutsOpen.value = true
}

/** The browser's install dialog, or the steps where it has none (useInstallApp). */
const { available: canInstall, install } = useInstallApp()
function onInstall() {
  emit('close')
  install()
}

async function onSignOut() {
  emit('close')
  await signOut()
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <!-- Who is signed in, and their profile -->
    <div class="flex items-center gap-3">
      <PersonAvatar
        :picture-url="account?.pictureUrl"
        :name="account?.name || user?.email || 'Account'"
        size="xl"
      />
      <div class="min-w-0 flex-1">
        <p class="truncate font-medium">
          {{ account?.name }}
        </p>
        <p class="truncate text-sm text-muted">
          {{ user?.email }}
        </p>
      </div>
      <UButton
        :to="PROFILE"
        :label="owner ? 'Edit profile' : 'Profile'"
        color="neutral"
        variant="outline"
        size="sm"
        @click="emit('close')"
      />
    </div>

    <!-- The theme: the three choices at once, the current one marked -->
    <div
      class="grid grid-cols-3 gap-1 rounded-lg bg-elevated/60 p-1"
      role="radiogroup"
      aria-label="Theme"
    >
      <button
        v-for="theme in themes"
        :key="theme.value"
        type="button"
        role="radio"
        :aria-checked="colorMode.preference === theme.value"
        class="flex items-center justify-center gap-1.5 rounded-md py-1.5 text-sm transition-colors"
        :class="colorMode.preference === theme.value ? 'bg-default font-medium text-highlighted shadow-sm' : 'text-muted hover:text-default'"
        @click="colorMode.preference = theme.value"
      >
        <UIcon
          :name="theme.icon"
          class="size-4"
        />
        {{ theme.label }}
      </button>
    </div>

    <USeparator />

    <!-- The owner's pages and tools (a listener's: the player's log) -->
    <nav
      class="-mx-2 flex flex-col"
      aria-label="Account"
    >
      <template
        v-for="entry in entries"
        :key="entry.label"
      >
        <UButton
          v-if="entry.storage"
          :label="entry.label"
          :icon="entry.icon"
          color="neutral"
          variant="ghost"
          class="justify-start"
          @click="emit('close'); emit('storage')"
        />
        <UButton
          v-else
          :to="entry.to"
          :label="entry.label"
          :icon="entry.icon"
          color="neutral"
          variant="ghost"
          class="justify-start"
          @click="emit('close')"
        />
      </template>
      <UButton
        v-if="owner && finePointer"
        label="Keyboard shortcuts"
        icon="i-lucide-keyboard"
        color="neutral"
        variant="ghost"
        class="justify-start"
        @click="showShortcuts"
      />
      <UButton
        v-if="canInstall"
        label="Install app"
        icon="i-lucide-download"
        color="neutral"
        variant="ghost"
        class="justify-start"
        @click="onInstall"
      />
    </nav>
    <USeparator />

    <UButton
      label="Sign out"
      icon="i-lucide-log-out"
      color="error"
      variant="ghost"
      class="-mx-2 justify-start"
      @click="onSignOut"
    />
  </div>
</template>

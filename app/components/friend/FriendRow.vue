<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Friend } from '~~/shared/types/friend'
import { friendState, workingCode, type FriendState } from '~/lib/friends'

/**
 * One friend on the Friends page: their name, where they are with the
 * invitation, and what the owner can do next, the one action that state
 * asks for as a button (Approve and Refuse, Copy link, New link; for a
 * joined friend, how many items they were sent, which opens them) and the
 * rest in the "⋮" menu. The page does the requests (`busy` spins the
 * buttons meanwhile).
 */
const props = defineProps<{
  friend: Friend
  /** A request about this friend is running. */
  busy: boolean
  /** How many items they were sent. */
  sentCount: number
}>()

const emit = defineEmits<{
  approve: []
  refuse: []
  copy: []
  renew: []
  rename: []
  remove: []
  sent: []
}>()

// Copy, or Share on touch screens (the label only: the page does the sharing).
const { nativeShare } = useShareLink()

/** The badge of each state. */
const BADGES: Record<FriendState, { label: string, color: 'neutral' | 'warning' | 'primary' | 'success' }> = {
  invited: { label: 'Invited', color: 'neutral' },
  expired: { label: 'Link expired', color: 'warning' },
  unlinked: { label: 'No link', color: 'neutral' },
  waiting: { label: 'Waiting for approval', color: 'primary' },
  joined: { label: 'Joined', color: 'success' },
}

/** Day and time a link stops working ("Dec 8, 5:56 PM"). */
const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

const state = computed(() => friendState(props.friend))
/** The code of a link that still works, to copy. */
const code = computed(() => workingCode(props.friend))
const copyLabel = computed(() => (nativeShare.value ? 'Share link' : 'Copy link'))

/** The line under the name: the account's address, or where the link stands. */
const detail = computed(() => {
  const { accountEmail, invitationExpiresAt } = props.friend
  const until = invitationExpiresAt ? dateFormat.format(new Date(invitationExpiresAt)) : ''
  const lines: Record<FriendState, string> = {
    invited: `Link works until ${until}`,
    expired: `The link stopped working on ${until}`,
    unlinked: 'Make a new link to invite them again',
    waiting: accountEmail ?? '',
    // With a new link (for a new Google account), the approved account stays until it is accepted.
    joined: code.value ? `${accountEmail} · a new link works until ${until}` : accountEmail ?? '',
  }
  return lines[state.value]
})

/** The "⋮" menu: the actions the buttons do not show. */
const menu = computed<DropdownMenuItem[][]>(() => [
  [
    // A link made after an account accepted (waiting for that friend's new account): Copy link is not the button there.
    ...(code.value && state.value !== 'invited'
      ? [{ label: copyLabel.value, icon: 'i-lucide-link', onSelect: () => emit('copy') }]
      : []),
    // Expired and unlinked friends have New link as their button already.
    ...(state.value === 'expired' || state.value === 'unlinked'
      ? []
      : [{ label: 'New link', icon: 'i-lucide-refresh-cw', onSelect: () => emit('renew') }]),
    { label: 'Rename', icon: 'i-lucide-pencil', onSelect: () => emit('rename') },
  ],
  // What was sent them: only a joined friend can have been sent anything.
  ...(state.value === 'joined' ? [[{ label: 'Sent to them', icon: 'i-lucide-send', onSelect: () => emit('sent') }]] : []),
  [{ label: 'Remove', icon: 'i-lucide-trash-2', color: 'error', onSelect: () => emit('remove') }],
])
</script>

<template>
  <li
    class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-3 sm:px-4"
    :class="{ 'bg-primary/5': state === 'waiting' }"
    :data-testid="`friend-${friend.id}`"
  >
    <!--
      Their initials, then name, state and the line under them; on phones the buttons go below,
      rather than cut the address. A friend waiting for approval is tinted, as it asks for something.
    -->
    <div class="flex min-w-0 flex-1 basis-64 items-center gap-3">
      <UAvatar
        :alt="friend.name"
        size="md"
        class="shrink-0"
      />
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <span class="truncate font-medium">{{ friend.name }}</span>
          <UBadge
            :label="BADGES[state].label"
            :color="BADGES[state].color"
            variant="soft"
            size="sm"
          />
        </div>
        <p class="truncate text-sm text-muted">
          {{ detail }}
        </p>
      </div>
    </div>

    <!-- The action this state asks for, then the menu -->
    <div class="ml-auto flex items-center gap-1">
      <template v-if="state === 'waiting'">
        <UButton
          label="Approve"
          icon="i-lucide-check"
          size="sm"
          :loading="busy"
          @click="emit('approve')"
        />
        <UButton
          label="Refuse"
          color="neutral"
          variant="outline"
          size="sm"
          :disabled="busy"
          @click="emit('refuse')"
        />
      </template>
      <UButton
        v-else-if="state === 'invited'"
        :label="copyLabel"
        :icon="nativeShare ? 'i-lucide-share-2' : 'i-lucide-copy'"
        color="neutral"
        variant="outline"
        size="sm"
        @click="emit('copy')"
      />
      <UButton
        v-else-if="state === 'joined' && sentCount"
        :label="`${sentCount} sent`"
        :aria-label="`${sentCount} sent to ${friend.name}`"
        icon="i-lucide-send"
        color="neutral"
        variant="outline"
        size="sm"
        :data-testid="`friend-sent-${friend.id}`"
        @click="emit('sent')"
      />
      <UButton
        v-else-if="state === 'expired' || state === 'unlinked'"
        label="New link"
        icon="i-lucide-refresh-cw"
        color="neutral"
        variant="outline"
        size="sm"
        :loading="busy"
        @click="emit('renew')"
      />
      <UDropdownMenu
        :items="menu"
        :content="{ align: 'end' }"
      >
        <IconButton
          icon="i-lucide-ellipsis-vertical"
          color="neutral"
          variant="ghost"
          :label="`Actions for ${friend.name}`"
          :disabled="busy"
        />
      </UDropdownMenu>
    </div>
  </li>
</template>

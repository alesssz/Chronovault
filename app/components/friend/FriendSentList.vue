<script setup lang="ts">
import type { Friend, FriendItem } from '~~/shared/types/friend'
import { SENT_KINDS, sentByItem } from '~/lib/friends'
import { timeAgo } from '~/lib/relative-time'

/**
 * The Friends page's Sent tab: every track, playlist and group of versions the
 * owner sent, the one sent last first, with the friends who have it. Send
 * to… on a row opens its dialog, which sends it to more friends and takes
 * it back from some (Unsend).
 */
const props = defineProps<{
  items: FriendItem[]
  friends: Friend[]
}>()

const { open: sendToFriends } = useSendToFriends()

const names = computed(() => new Map(props.friends.map(friend => [friend.id, friend.name])))

const groups = computed(() => sentByItem(props.items).map(group => ({
  ...group,
  // A friend the cache does not hold yet (added on another device) is left out rather than shown as an id.
  to: group.items.map(item => names.value.get(item.friendId)).filter(Boolean).join(', '),
})))
</script>

<template>
  <UCard
    variant="outline"
    :ui="{ body: 'p-0 sm:p-0' }"
  >
    <ul
      class="divide-y divide-default"
      aria-label="Sent"
    >
      <li
        v-for="group in groups"
        :key="group.itemId"
        class="flex items-center gap-3 px-3 py-3 sm:px-4"
        data-testid="sent-item"
      >
        <UIcon
          :name="SENT_KINDS[group.kind].icon"
          class="size-5 shrink-0 text-muted"
        />
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium">
            {{ group.title }}
          </p>
          <!-- Wrapped rather than cut: the names are the point of the line -->
          <p class="text-sm text-muted">
            {{ SENT_KINDS[group.kind].label }} · {{ group.to }} · {{ timeAgo(group.lastSentAt) }}
          </p>
        </div>
        <UButton
          label="Send to…"
          icon="i-lucide-send"
          color="neutral"
          variant="outline"
          size="sm"
          :aria-label="`Send “${group.title}” to…`"
          @click="sendToFriends({ kind: group.kind, id: group.itemId, title: group.title })"
        />
      </li>
    </ul>
  </UCard>
</template>

<script setup lang="ts">
import type { Friend, FriendItem } from '~~/shared/types/friend'
import { SENT_KINDS } from '~/lib/friends'
import { timeAgo } from '~/lib/relative-time'

/**
 * What the owner sent one friend, from the Friends page (their row's count,
 * or "Sent to them" in its menu): each track, playlist or group of
 * versions, newest first, with Unsend.
 */
const props = defineProps<{
  /** The friend whose items are shown; null while closed. */
  friend: Friend | null
}>()

const open = defineModel<boolean>('open', { default: false })
const { items: sentItems, unsend: unsendItem } = useSentItems()
const unsending = useAsyncTask()

/** The friend's items, newest first (as the API gives them, and a send puts its items first). */
const items = computed(() => sentItems.value.filter(item => item.friendId === props.friend?.id))

useCloseOnBack(open, () => {
  open.value = false
})

/** Takes one item back from the friend. */
async function unsend(item: FriendItem) {
  await unsending.run(() => unsendItem(item), 'Not unsent')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="friend ? `Sent to ${friend.name}` : 'Sent'"
    description="On their Shared with me. Unsend takes one back."
  >
    <template #body>
      <p
        v-if="!items.length"
        class="text-sm text-muted"
        data-testid="friend-sent-empty"
      >
        Nothing sent yet: Send to… on a track, a playlist or a group of versions.
      </p>
      <ul
        v-else
        class="flex flex-col divide-y divide-default"
        aria-label="Sent"
      >
        <li
          v-for="item in items"
          :key="item.id"
          class="flex items-center gap-3 py-2"
        >
          <UIcon
            :name="SENT_KINDS[item.kind].icon"
            class="size-5 shrink-0 text-muted"
          />
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-medium">
              {{ item.title }}
            </p>
            <p class="text-xs text-muted">
              {{ SENT_KINDS[item.kind].label }} · {{ timeAgo(item.sentAt) }}
            </p>
          </div>
          <UButton
            label="Unsend"
            color="neutral"
            variant="ghost"
            size="xs"
            :disabled="unsending.running"
            @click="unsend(item)"
          />
        </li>
      </ul>
    </template>
  </UModal>
</template>

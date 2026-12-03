<script setup lang="ts">
import type { FriendItem } from '~~/shared/types/friend'
import { friendItemsApi } from '~/services/api'

/**
 * Send to…: the owner picks friends to send a track, a playlist or a group
 * of versions to (useSendToFriends holds which). Friends who joined can be
 * ticked; one who already has it shows Sent, with Unsend; one invited or
 * waiting for approval is listed greyed, to be sent things once they join.
 * The friend finds what is sent on their Shared with me, whatever its
 * visibility.
 */
const { target } = useSendToFriends()
const open = computed({
  get: () => target.value !== null,
  set: (value) => {
    if (!value) target.value = null
  },
})

const { friends, refresh: refreshFriends } = useFriends()
const { items: sentItems, refresh: refreshSent, remember, unsend: unsendItem } = useSentItems()
const toast = useToast()
const sending = useAsyncTask()

/** Who has this item already: the friend's id → the sent item (for Unsend). */
const sent = computed(() => new Map(
  sentItems.value.filter(item => item.itemId === target.value?.id).map(item => [item.friendId, item]),
))
/** The friends ticked. */
const picked = ref<string[]>([])
/** The item's recipients are being read. */
const loading = ref(false)

// Each opening reads the friends and who has the item already.
watch(target, async (item) => {
  picked.value = []
  if (!item) return
  loading.value = true
  try {
    await Promise.all([refreshSent(), refreshFriends()])
  }
  catch (error) {
    toast.add({ title: 'Could not read your friends', description: getErrorMessage(error), color: 'error' })
  }
  finally {
    loading.value = false
  }
})

/** Joined friends first, by name; then the others, who cannot receive yet. */
const rows = computed(() => [...friends.value]
  .map(friend => ({ friend, joined: friend.status === 'joined', item: sent.value.get(friend.id) ?? null }))
  .sort((a, b) => Number(b.joined) - Number(a.joined) || a.friend.name.localeCompare(b.friend.name)))

useCloseOnBack(open, () => {
  if (!sending.running) open.value = false
})

/** Ticks or unticks a friend. */
function toggle(id: string, on: boolean | 'indeterminate') {
  picked.value = on === true ? [...picked.value, id] : picked.value.filter(other => other !== id)
}

/** Sends to the friends ticked. */
async function send() {
  const item = target.value
  if (!item || !picked.value.length) return
  const names = rows.value.filter(row => picked.value.includes(row.friend.id)).map(row => row.friend.name)
  const done = await sending.run(async () => {
    remember(item.id, await friendItemsApi.send({
      friendIds: picked.value,
      ...(item.kind === 'track' ? { trackId: item.id } : { playlistId: item.id }),
    }))
  }, 'Not sent')
  if (!done) return
  open.value = false
  toast.add({ title: `Sent to ${joinNames(names)}`, description: item.title, icon: 'i-lucide-send', color: 'success' })
}

/** Takes the item back from one friend. */
async function unsend(item: FriendItem) {
  await sending.run(() => unsendItem(item), 'Not unsent')
}

/** "Marco", "Marco and Anna", "Marco, Anna and 2 more". */
function joinNames(names: string[]): string {
  if (names.length <= 2) return names.join(' and ')
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="target ? `Send “${target.title}”` : 'Send'"
    description="Your friends find it on their Shared with me, whatever its visibility."
    :dismissible="!sending.running"
  >
    <template #body>
      <div
        v-if="loading && !friends.length"
        class="flex justify-center py-6"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="size-6 animate-spin text-muted"
        />
      </div>
      <!-- No friend yet: where to invite one -->
      <div
        v-else-if="!friends.length"
        class="flex flex-col items-start gap-3 text-sm text-muted"
        data-testid="send-no-friends"
      >
        You have no friends to send it to yet.
        <UButton
          to="/friends"
          label="Invite a friend"
          icon="i-lucide-user-plus"
          size="sm"
          @click="open = false"
        />
      </div>
      <ul
        v-else
        class="flex flex-col divide-y divide-default"
        aria-label="Friends"
      >
        <li
          v-for="row in rows"
          :key="row.friend.id"
          class="flex items-center gap-3 py-2"
          :class="{ 'opacity-60': !row.joined }"
        >
          <UCheckbox
            v-if="row.joined && !row.item"
            :model-value="picked.includes(row.friend.id)"
            :label="row.friend.name"
            :description="row.friend.accountEmail ?? undefined"
            class="min-w-0 flex-1"
            @update:model-value="toggle(row.friend.id, $event)"
          />
          <div
            v-else
            class="min-w-0 flex-1"
          >
            <p class="truncate text-sm font-medium">
              {{ row.friend.name }}
            </p>
            <p class="truncate text-xs text-muted">
              {{ row.joined ? row.friend.accountEmail : 'Can receive things once they join' }}
            </p>
          </div>
          <template v-if="row.item">
            <UBadge
              label="Sent"
              color="success"
              variant="soft"
              size="sm"
            />
            <UButton
              label="Unsend"
              color="neutral"
              variant="ghost"
              size="xs"
              :disabled="sending.running"
              @click="unsend(row.item)"
            />
          </template>
        </li>
      </ul>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="Cancel"
          color="neutral"
          variant="ghost"
          :disabled="sending.running"
          @click="open = false"
        />
        <UButton
          label="Send"
          icon="i-lucide-send"
          :disabled="!picked.length"
          :loading="sending.running"
          data-testid="send-confirm"
          @click="send"
        />
      </div>
    </template>
  </UModal>
</template>

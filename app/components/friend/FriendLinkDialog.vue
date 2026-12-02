<script setup lang="ts">
import type { Friend } from '~~/shared/types/friend'
import { APP_NAME } from '~~/shared/brand'

/**
 * The link just made for a friend (invited, or a new link), to send them:
 * Copy, or the share sheet on phones (useShareLink). It can be copied again
 * from the friend's row until it is accepted, so closing loses nothing.
 */
const props = defineProps<{
  /** The friend, with the link's code; null while closed. */
  friend: Friend | null
}>()

const open = defineModel<boolean>('open', { default: false })

// Copy, or the share sheet on touch screens.
const { shareUrl, shareLink, nativeShare } = useShareLink()

/** Day and time the link stops working ("Dec 8, 5:56 PM"). */
const dateFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** The invitation's address. */
const url = computed(() => (props.friend?.invitationCode ? shareUrl(props.friend.invitationCode, 'invitation') : ''))
/** Until when it works. */
const until = computed(() => (props.friend?.invitationExpiresAt ? dateFormat.format(new Date(props.friend.invitationExpiresAt)) : ''))

/** Copies or shares the link, titled for the app that receives it. */
function send(): void {
  const { friend } = props
  if (!friend?.invitationCode) return
  void shareLink(friend.invitationCode, 'invitation', `${friend.name}, an invitation to ${APP_NAME}`)
}

// The Android back button closes it.
useCloseOnBack(open, () => {
  open.value = false
})
</script>

<template>
  <UModal
    v-model:open="open"
    :title="friend ? `A link for ${friend.name}` : 'A link'"
    description="Send it to them by any app. It works once, until the date below: whoever opens it signs in with Google, and you approve that account here."
  >
    <template #body>
      <div class="space-y-2">
        <!-- The address, readable and selectable for copying by hand -->
        <UInput
          :model-value="url"
          readonly
          aria-label="Invitation link"
          class="w-full"
          data-testid="friend-link"
          @focus="($event.target as HTMLInputElement).select()"
        />
        <p class="text-sm text-muted">
          Works until {{ until }}. You can copy it again from the list until it is accepted.
        </p>
      </div>
    </template>
    <!-- Done, and Copy (Share on phones) -->
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="Done"
          color="neutral"
          variant="ghost"
          @click="open = false"
        />
        <UButton
          :label="nativeShare ? 'Share link' : 'Copy link'"
          :icon="nativeShare ? 'i-lucide-share-2' : 'i-lucide-copy'"
          @click="send"
        />
      </div>
    </template>
  </UModal>
</template>

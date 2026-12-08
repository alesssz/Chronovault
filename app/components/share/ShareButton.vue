<script setup lang="ts">
import type { ShareKind } from '~/composables/useShareLink'

/**
 * A friend's button to pass on the link of something sent to them, on its
 * share page and on Shared with me; the pages show it where the API says
 * they may (`canShare`). An icon, so it stays out of the way of playing;
 * with `named`, its name too from `sm`, beside other named buttons.
 */
const props = defineProps<{
  id: string
  kind: ShareKind
  title: string
  /** One of many in a list: its accessible name and tooltip say whose link it is. */
  row?: boolean
  /** Spelt out from `sm`. */
  named?: boolean
}>()

const { shareLink, nativeShare } = useShareLink()

const icon = computed(() => (nativeShare.value ? 'i-lucide-share-2' : 'i-lucide-link'))
const action = computed(() => (nativeShare.value ? 'Share link' : 'Copy share link'))

function share() {
  void shareLink(props.id, props.kind, props.title)
}
</script>

<template>
  <UButton
    v-if="named"
    :icon="icon"
    :aria-label="action"
    color="neutral"
    variant="subtle"
    data-testid="friend-share"
    @click="share"
  >
    <span class="hidden sm:inline">{{ action }}</span>
  </UButton>
  <IconButton
    v-else
    :icon="icon"
    :label="row ? `${action} of ${title}` : action"
    color="neutral"
    variant="ghost"
    data-testid="friend-share"
    @click="share"
  />
</template>

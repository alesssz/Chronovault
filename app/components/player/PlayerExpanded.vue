<script setup lang="ts">
import PlayerView from './PlayerView.vue'

/**
 * Full-screen player: PlayerView (cover, waveform, controls, synced lyrics)
 * in a dialog over the page. It is just a different view of the same store:
 * opening or closing it never interrupts playback.
 *
 * On touch screens it can be pulled down to close (useSwipeToDismiss): the
 * view follows the finger and the dimmed page shows behind it. For that the
 * modal's own panel is transparent and this component's root paints the
 * background, so moving the root moves the whole visible view. Elements that
 * handle dragging themselves (waveform, volume slider, lyrics) are marked
 * `data-swipe-ignore` in PlayerView. The Android back button collapses it too.
 *
 * Shared pages: the public layout mounts it too (`shared`), so visitors of a
 * shared playlist get the same view, opened from the player bar, without the
 * owner's tools (see PlayerView).
 *
 * Focus on opening: the modal moves the focus into the view, and by default
 * onto its first button, "Collapse player", whose tooltip would then open by
 * itself (tooltips open on focus) and cover the cover. The view's own
 * root takes the focus instead (`tabindex="-1"`, see onOpenAutoFocus): it is
 * still inside the dialog for keyboards and screen readers, on no button.
 */
withDefaults(defineProps<{
  /** Mounted by a share page's layout: a visitor's view (see PlayerView). */
  shared?: boolean
}>(), { shared: false })

const player = usePlayerStore()

/** The modal is bound to the store, so any component can open or close the view. */
const open = computed({
  get: () => player.expanded,
  set: value => player.setExpanded(value),
})

/** The view's root: the pull-down moves it. */
const view = ref<HTMLElement | null>(null)
/** The view inside, whose phones' scrolling column the pull-down starts at the top of. */
const body = ref<InstanceType<typeof PlayerView> | null>(null)

/** Pull down to close, on touch screens. */
const swipe = useSwipeToDismiss(view, {
  scroller: () => body.value?.scroller ?? null,
  onDismiss: () => {
    open.value = false
  },
})
// Every opening starts at rest (a pull-down that closed the view leaves its offset behind).
watch(open, (value) => {
  if (value) swipe.reset()
})

/**
 * Style of the root while pulled: moved down by the finger, with no
 * transition while dragging (it must stick to the finger) and a short one on
 * release (the spring back).
 */
const viewStyle = computed(() => ({
  transform: swipe.offset.value ? `translateY(${swipe.offset.value}px)` : undefined,
  transition: swipe.dragging.value ? 'none' : 'transform 200ms ease-out',
}))

/**
 * The modal is opening and is about to focus its first focusable element
 * (the "Collapse player" button, whose tooltip would then show by itself):
 * the view's root takes the focus instead, still inside the dialog.
 */
function onOpenAutoFocus(event: Event) {
  event.preventDefault()
  view.value?.focus()
}

// The Android back button collapses the view instead of leaving the page (see useCloseOnBack).
useCloseOnBack(open, () => {
  open.value = false
})
</script>

<template>
  <UModal
    v-model:open="open"
    fullscreen
    title="Player"
    description="Now playing"
    :ui="{ content: 'bg-transparent shadow-none ring-0' }"
    :content="{ onOpenAutoFocus }"
  >
    <template #content>
      <!--
        The view itself: it paints the background, so the pull-down moves all of it (rounded while
        pulled). `tabindex="-1"`: it takes the focus when the view opens (see onOpenAutoFocus),
        without being a tab stop. `data-player-shortcuts`: a dialog, yet the player's keyboard
        shortcuts work in it (app/lib/keyboard-shortcuts.ts).
      -->
      <div
        ref="view"
        tabindex="-1"
        class="flex h-full flex-col bg-default outline-none"
        :class="{ 'rounded-t-2xl': swipe.offset.value > 0 }"
        :style="viewStyle"
        data-player-shortcuts
        data-testid="player-expanded"
      >
        <PlayerView
          ref="body"
          :shared="shared"
          :active="open"
          @collapse="open = false"
        />
      </div>
    </template>
  </UModal>
</template>

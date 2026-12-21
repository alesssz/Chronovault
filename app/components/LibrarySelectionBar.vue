<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

/**
 * The library's selection bar (pages/index.vue, selection mode): the count, select all, and the
 * actions on the ticked tracks. The page owns the selection and runs the actions.
 *
 * From `sm` it stays under the header while scrolling, the actions named beside their icons. On
 * phones it is fixed at the bottom of the screen (above the player bar), within reach of the
 * thumb, in the tab bar's place (`data-replaces-tab-bar`, main.css: both at once would leave little
 * of the list), each action an icon over a short name: tooltips do not open on touch, and bare
 * icons would leave "Mark final" and "Share for feedback" to be guessed. The page leaves room at
 * the bottom for it while selecting, as it would cover the last rows.
 */
defineProps<{
  /** How many tracks are ticked. */
  count: number
  /** The "select all" checkbox: ticked, empty, or 'indeterminate' when some tracks are. */
  selectAll: boolean | 'indeterminate'
  /** "Add to playlist": a new playlist, or an existing one. */
  playlistMenu: DropdownMenuItem[][]
  /** The group of versions is being created ("Share for feedback" spins). */
  sharing: boolean
}>()

const emit = defineEmits<{
  /** The ✕: selection mode ends. */
  close: []
  /** The "select all" checkbox was clicked. */
  toggleAll: []
  /** "Mark final". */
  final: []
  /** "Share for feedback". */
  feedback: []
  /** "Delete" (the page asks first). */
  delete: []
}>()

/**
 * The actions: on phones an icon over a short name, centred in a column of their own. From `sm`
 * a row, each icon beside its name: the short one ("Final", "Playlist", "Feedback") up to `lg`,
 * the full one ("Mark final"…) from `lg` (the `lg:hidden` and `hidden lg:inline` spans of each
 * button): on a tablet (820px) the full names would wrap over two lines and squeeze the count to
 * "2 sel…".
 */
const ACTION = 'max-sm:flex-col max-sm:justify-center max-sm:gap-0.5 max-sm:px-1 max-sm:text-xs'
</script>

<template>
  <div
    class="fixed inset-x-0 bottom-(--above-player) z-20 flex flex-col gap-1 border-t border-default bg-default/95 px-3 pt-2 pb-1 backdrop-blur sm:sticky sm:top-14 sm:bottom-auto sm:mb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:rounded-lg sm:border sm:py-2"
    data-replaces-tab-bar
    data-testid="selection-bar"
  >
    <div class="flex min-w-0 items-center gap-3">
      <!-- Ends selection mode, like "Done" in the header, but within reach on phones -->
      <IconButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        label="End selection"
        class="-ml-1.5"
        data-testid="selection-close"
        @click="emit('close')"
      />
      <UCheckbox
        :model-value="selectAll"
        aria-label="Select all"
        @update:model-value="emit('toggleAll')"
      />
      <!--
        Never cut: it keeps its width (`shrink-0`, one line) and the actions give way, their
        short names up to `lg` leaving it room. With `truncate` a tablet would read "2 sel…".
      -->
      <span
        class="shrink-0 whitespace-nowrap text-sm"
        data-testid="selection-count"
      >{{ count }} selected</span>
    </div>
    <!--
      Four equal columns on phones, a row of buttons from `sm`. Each button names itself twice:
      the short name up to `lg`, the full one from `lg` (see ACTION); Delete is short enough as it
      is. `aria-label` keeps the full name for screen readers at every width.
    -->
    <div class="grid grid-cols-4 sm:flex sm:items-center sm:gap-1">
      <UButton
        icon="i-lucide-circle-check"
        color="neutral"
        variant="ghost"
        :class="ACTION"
        :disabled="!count"
        aria-label="Mark as final"
        data-testid="bulk-final"
        @click="emit('final')"
      >
        <span class="lg:hidden">Final</span>
        <span class="hidden lg:inline">Mark final</span>
      </UButton>
      <UDropdownMenu
        :items="playlistMenu"
        :content="{ align: 'end' }"
        :disabled="!count"
      >
        <UButton
          icon="i-lucide-list-plus"
          color="neutral"
          variant="ghost"
          :class="ACTION"
          :disabled="!count"
          aria-label="Add to playlist"
        >
          <span class="lg:hidden">Playlist</span>
          <span class="hidden lg:inline">Add to playlist</span>
        </UButton>
      </UDropdownMenu>
      <UButton
        icon="i-lucide-messages-square"
        color="neutral"
        variant="ghost"
        :class="ACTION"
        :loading="sharing"
        :disabled="!count"
        aria-label="Share for feedback"
        data-testid="bulk-feedback"
        @click="emit('feedback')"
      >
        <span class="lg:hidden">Feedback</span>
        <span class="hidden lg:inline">Share for feedback</span>
      </UButton>
      <UButton
        icon="i-lucide-trash-2"
        color="error"
        variant="ghost"
        :class="ACTION"
        :disabled="!count"
        aria-label="Delete selected"
        data-testid="bulk-delete"
        @click="emit('delete')"
      >
        Delete
      </UButton>
    </div>
  </div>
</template>

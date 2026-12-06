<script setup lang="ts">
/**
 * The header of a shared playlist's page: a small cover beside the title, a
 * line under it (what the playlist holds), and a row of actions (Play all
 * and Shuffle). Small, so the list it heads stays in the first screen; a
 * shared track's page, led by its cover, has the same pieces laid out around
 * a large one. The title in the owner's pages' own size and weight (the
 * playlist page's), so a friend's pages and the owner's look like one app.
 *
 * The actions take the whole width on phones, each an equal share, big to
 * tap and always in the same place whatever the title's length; from `sm`
 * they sit under the title, beside the cover. One row in the markup, placed
 * by the grid: rendered twice, its buttons would be on the page twice.
 */
defineProps<{
  /** The playlist's title. */
  title: string
  /** The line under the title: "Playlist · 12 tracks · 48:10". */
  subtitle: string
  /** The title's test mark (the share pages' tests read it by page). */
  titleTestid: string
}>()

defineSlots<{
  /** The cover (PlaylistCover). */
  cover: () => unknown
  /** The buttons: one per action, in order of importance. */
  actions: () => unknown
}>()
</script>

<template>
  <div class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-4 sm:gap-x-6 sm:gap-y-3">
    <!-- From `sm` the cover spans both rows: the title's and the actions' -->
    <div class="w-24 sm:row-span-2 sm:w-32">
      <slot name="cover" />
    </div>
    <div class="min-w-0 sm:self-end">
      <h1 class="text-2xl font-semibold tracking-tight text-balance">
        <span :data-testid="titleTestid">{{ title }}</span>
      </h1>
      <p
        v-if="subtitle"
        class="mt-1 text-sm text-muted"
      >
        {{ subtitle }}
      </p>
    </div>
    <!-- Phones: the whole width, an equal share each; from `sm` under the title, as wide as their names -->
    <div class="col-span-2 flex gap-2 *:flex-1 *:justify-center sm:col-span-1 sm:col-start-2 sm:self-start sm:*:flex-none">
      <slot name="actions" />
    </div>
  </div>
</template>

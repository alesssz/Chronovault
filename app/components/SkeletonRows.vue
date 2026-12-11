<script setup lang="ts">
/**
 * Placeholder rows for a list whose first answer has not come yet: a picture and two lines of
 * text per row, in the rows' own spacing, so the list arrives where its placeholders were.
 * Callers put it where the list goes (in its card, when the list has one).
 *
 * Screen readers hear `label` once (a status), never the shapes; without it the rows are
 * decorative, inside a placeholder that says what is loading itself.
 */
withDefaults(defineProps<{
  /** What is loading, read out: "Loading friends". */
  label?: string
  rows?: number
  /** The picture's size, as the real rows have it. */
  picture?: string
  /** A round picture (people) rather than a cover. */
  round?: boolean
  /** The real rows' padding. */
  rowClass?: string
}>(), { label: undefined, rows: 5, picture: 'size-12', round: false, rowClass: 'px-3 py-2.5 sm:px-4' })

/** Title widths, row by row: unequal, as titles are. */
const WIDTHS = ['w-2/5', 'w-1/3', 'w-1/2', 'w-1/4', 'w-5/12']
</script>

<template>
  <div
    :role="label ? 'status' : undefined"
    data-testid="skeleton-rows"
  >
    <span
      v-if="label"
      class="sr-only"
    >{{ label }}</span>
    <ul
      class="divide-y divide-default"
      aria-hidden="true"
    >
      <li
        v-for="n in rows"
        :key="n"
        class="flex items-center gap-3"
        :class="rowClass"
      >
        <USkeleton
          class="shrink-0"
          :class="[picture, round ? 'rounded-full' : 'rounded-md']"
        />
        <div class="min-w-0 flex-1 space-y-2">
          <USkeleton
            class="h-4"
            :class="WIDTHS[(n - 1) % WIDTHS.length]"
          />
          <USkeleton class="h-3 w-1/4" />
        </div>
      </li>
    </ul>
  </div>
</template>

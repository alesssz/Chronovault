<script setup lang="ts">
import type { GlossaryEntry } from '~~/shared/types/track'

/**
 * One glossary entry as the lyrics view shows it: the term and its language,
 * the translation, the note. The same in the card opened from the lyrics and
 * in the glossary at their end.
 */
defineProps<{ entry: GlossaryEntry }>()
</script>

<template>
  <div class="text-base leading-snug font-normal">
    <p>
      <span
        class="font-semibold text-primary"
        data-testid="gloss-term"
      >{{ entry.term }}</span>
      <span
        v-if="entry.language"
        class="ms-2 text-xs font-semibold uppercase tracking-wider text-muted"
      >{{ entry.language }}</span>
    </p>
    <p
      class="text-highlighted"
      data-testid="gloss-translation"
    >
      {{ entry.translation }}
    </p>
    <p
      v-if="entry.note"
      class="mt-1 text-sm text-muted"
    >
      {{ entry.note }}
    </p>
  </div>
</template>

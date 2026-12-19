<script setup lang="ts">
import { MAX_GLOSSARY_ENTRIES, type GlossaryEntryFields } from '~~/shared/schemas/track'
import { countGlossaryTerms } from '~~/shared/utils/glossary'

/**
 * The edit page's glossary: the words of the lyrics in other languages, each
 * with its language, translation and an optional note. Inside the track's
 * form, whose schema checks every field (`lyricsGlossary.<n>.<field>`).
 *
 * Under each word, how many times the lyrics view will find it: the same
 * search (shared/utils/glossary.ts) in the lines it shows. "Not in the
 * lyrics" is a spelling that differs, or a word since changed in the lyrics.
 */
const entries = defineModel<GlossaryEntryFields[]>({ required: true })
const props = defineProps<{
  /** The lines the lyrics view shows (the synced ones when there are any), unsaved edits included. */
  lines: string[]
}>()

/** Each entry's matches in the lyrics. */
const counts = computed(() => countGlossaryTerms(
  entries.value.map(entry => ({ term: entry.term, language: null, translation: '', note: null })),
  props.lines,
))

/** The list, to focus a new entry's first field. */
const list = useTemplateRef<HTMLElement>('list')

/** A new, empty entry at the end, its word field focused. */
async function add() {
  entries.value = [...entries.value, { term: '', language: '', translation: '', note: '' }]
  await nextTick()
  list.value?.querySelector<HTMLInputElement>('li:last-child input')?.focus()
}

function remove(index: number) {
  entries.value = entries.value.filter((_, i) => i !== index)
}

/** What the count under a word says. */
function found(index: number): string {
  if (!entries.value[index]?.term.trim()) return ''
  const count = counts.value[index] ?? 0
  if (!count) return 'Not in the lyrics'
  return count === 1 ? 'Found once in the lyrics' : `Found ${count} times in the lyrics`
}
</script>

<template>
  <section
    class="space-y-3"
    aria-labelledby="glossary-editor-title"
    data-testid="glossary-editor"
  >
    <div>
      <h3
        id="glossary-editor-title"
        class="text-sm font-medium text-highlighted"
      >
        Glossary
      </h3>
      <p class="text-sm text-muted">
        Words in other languages and what they mean. Each one is underlined in the lyrics, and a tap on it shows the translation; the list follows the lyrics.
      </p>
    </div>

    <ul
      v-if="entries.length"
      ref="list"
      class="space-y-3"
    >
      <li
        v-for="(entry, i) in entries"
        :key="i"
        class="grid gap-3 rounded-lg border border-default p-3 sm:grid-cols-[1fr_12rem_auto]"
        data-testid="glossary-entry"
      >
        <UFormField
          :name="`lyricsGlossary.${i}.term`"
          label="Word or phrase"
          :help="found(i)"
        >
          <UInput
            v-model="entry.term"
            class="w-full"
            data-testid="glossary-term"
          />
        </UFormField>
        <UFormField
          :name="`lyricsGlossary.${i}.language`"
          label="Language"
        >
          <UInput
            v-model="entry.language"
            placeholder="e.g. Latin"
            class="w-full"
            data-testid="glossary-language"
          />
        </UFormField>
        <UButton
          icon="i-lucide-trash-2"
          color="neutral"
          variant="ghost"
          :aria-label="`Remove ${entry.term || 'this word'}`"
          class="justify-self-end sm:mt-6 sm:self-start"
          data-testid="glossary-remove"
          @click="remove(i)"
        />
        <UFormField
          :name="`lyricsGlossary.${i}.translation`"
          label="Translation"
          class="sm:col-span-3"
        >
          <UInput
            v-model="entry.translation"
            class="w-full"
            data-testid="glossary-translation"
          />
        </UFormField>
        <UFormField
          :name="`lyricsGlossary.${i}.note`"
          label="Note"
          hint="Optional"
          class="sm:col-span-3"
        >
          <UTextarea
            v-model="entry.note"
            :rows="1"
            autoresize
            placeholder="Where it comes from, who said it…"
            class="w-full"
            data-testid="glossary-note"
          />
        </UFormField>
      </li>
    </ul>

    <UButton
      v-if="entries.length < MAX_GLOSSARY_ENTRIES"
      icon="i-lucide-plus"
      label="Add a word"
      color="neutral"
      variant="outline"
      data-testid="glossary-add"
      @click="add"
    />
  </section>
</template>

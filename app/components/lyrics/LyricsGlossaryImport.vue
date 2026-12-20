<script setup lang="ts">
/**
 * The lyrics glossaries' export and import, the Export & import page's second
 * tab, in the metadata tab's two steps: a file of its own (one row per entry,
 * app/lib/glossary-files.ts) rather than columns of the metadata file, where
 * a track has one row and a glossary many.
 *
 *   1. The download, in Excel, CSV or JSON: every track's glossary, a track
 *      without one on a row with its title alone, to fill in.
 *   2. The filled-in file: each title's rows matched to its track and
 *      compared with its glossary (shared/utils/glossary-import.ts); the page
 *      shows each glossary that changes, its terms not found in the lyrics,
 *      and every title it skips, with why. Nothing is saved yet.
 *   3. "Apply": each glossary is saved with PATCH /api/tracks/:id, the edit
 *      page's own request and checks, a few at a time.
 */
import type { TrackMetadata } from '~~/shared/types/track'
import { GLOSSARY_COLUMNS, GLOSSARY_COLUMN_HELP, parseGlossaryRows, planGlossaryImport, rowsLabel, type GlossaryPlan } from '~~/shared/utils/glossary-import'
import { glossaryCsv, glossaryJson, glossaryRows, glossaryXlsx, readGlossaryFile } from '~/lib/glossary-files'
import { METADATA_FILE_ACCEPT, type MetadataFormat } from '~/lib/metadata-files'
import { saveFile } from '~/lib/save-file'
import { mapSettled } from '~/lib/concurrency'
import { tracksApi } from '~/services/api'

const props = defineProps<{
  /** Every track with its glossary (GET /api/tracks/metadata): the download, and what a file is compared with. */
  library: TrackMetadata[]
}>()
const emit = defineEmits<{
  /** Glossaries were saved: the page loads the library again. */
  applied: []
}>()

const toast = useToast()

// --- 1. The download ----------------------------------------------------------------------

const building = ref<MetadataFormat | null>(null)

/** Downloads every track's glossary: `chronovault-glossary.xlsx` and so on. */
async function download(format: MetadataFormat) {
  building.value = format
  try {
    const rows = glossaryRows(props.library)
    const blob = format === 'xlsx' ? await glossaryXlsx(rows) : format === 'csv' ? glossaryCsv(rows) : glossaryJson(rows)
    saveFile(blob, `chronovault-glossary.${format}`)
  }
  catch (error) {
    toast.add({ title: 'Download failed', description: getErrorMessage(error), color: 'error' })
  }
  finally {
    building.value = null
  }
}

// --- 2. The filled-in file ----------------------------------------------------------------

const picked = ref<File | null>(null)
const readError = ref<string | null>(null)
const ignoredHeaders = ref<string[]>([])
const plan = ref<GlossaryPlan | null>(null)
const reading = ref(false)

watch(picked, async (file) => {
  plan.value = null
  readError.value = null
  ignoredHeaders.value = []
  // Cleared after Apply: the outcome stays on screen until another file is picked.
  if (!file) return
  result.value = null
  reading.value = true
  try {
    const { headers, rows } = await readGlossaryFile(file)
    const parsed = parseGlossaryRows(rows, headers)
    ignoredHeaders.value = parsed.ignoredHeaders
    if (parsed.missingColumns.length) {
      readError.value = `The file has no ${parsed.missingColumns.map(c => `"${c}"`).join(' or ')} column: is it the glossary file?`
    }
    else if (!parsed.rows.length) readError.value = 'The file has no rows with a title.'
    else plan.value = planGlossaryImport(parsed, props.library)
  }
  catch (error) {
    readError.value = getErrorMessage(error, 'The file could not be read.')
  }
  finally {
    reading.value = false
  }
})

/** Titles whose rows will not be applied, all reasons together (a title with several bad rows once). */
const skippedCount = computed(() => {
  const p = plan.value
  if (!p) return 0
  return p.notFound.length + p.ambiguous.length + new Set(p.invalid.map(row => foldCase(row.title))).size + p.tooMany.length
})

/** "0 → 7 entries", or "7 entries, edited" when the count stays. */
function changeLabel(update: GlossaryPlan['updates'][number]): string {
  if (update.edited) return `${pluralize(update.from, 'entry', 'entries')}, edited`
  return `${update.from} → ${pluralize(update.entries.length, 'entry', 'entries')}`
}

// --- 3. Applying ---------------------------------------------------------------------------

const saved = ref(0)
const applying = ref(false)
const result = ref<{ saved: number, failed: { title: string, error: string }[] } | null>(null)

/** Saves every glossary that changes. */
async function apply() {
  const p = plan.value
  if (!p || applying.value) return
  applying.value = true
  saved.value = 0
  const failed: { title: string, error: string }[] = []
  try {
    const results = await mapSettled(p.updates, async (update) => {
      await tracksApi.update(update.trackId, { lyricsGlossary: update.entries })
      saved.value++
    })
    results.forEach((r, i) => {
      if (r.status === 'rejected') failed.push({ title: p.updates[i]!.title, error: getErrorMessage(r.reason) })
    })
  }
  finally {
    applying.value = false
  }
  result.value = { saved: saved.value, failed }
  if (saved.value) {
    toast.add({ title: `${pluralize(saved.value, 'glossary', 'glossaries')} updated`, color: 'success' })
    emit('applied')
  }
  plan.value = null
  picked.value = null
}
</script>

<template>
  <div>
    <!-- 1. The download: export and template -->
    <section
      class="mb-8 space-y-3"
      aria-labelledby="glossary-step-template"
    >
      <h2
        id="glossary-step-template"
        class="text-lg font-semibold"
      >
        1 · Download your glossaries
      </h2>
      <p class="text-sm text-muted">
        Every track's glossary, one row per word or phrase; a track without one on a row with its title alone, to fill in.
      </p>
      <div class="flex flex-wrap gap-2">
        <UButton
          label="Excel"
          icon="i-lucide-sheet"
          color="neutral"
          variant="subtle"
          :loading="building === 'xlsx'"
          data-testid="glossary-xlsx"
          @click="download('xlsx')"
        />
        <UButton
          label="CSV"
          icon="i-lucide-file-text"
          color="neutral"
          variant="subtle"
          :loading="building === 'csv'"
          data-testid="glossary-csv"
          @click="download('csv')"
        />
        <UButton
          label="JSON"
          icon="i-lucide-braces"
          color="neutral"
          variant="subtle"
          :loading="building === 'json'"
          data-testid="glossary-json"
          @click="download('json')"
        />
      </div>
      <HelpAccordion label="The columns">
        <dl class="grid gap-x-4 gap-y-2 sm:grid-cols-[10rem_1fr]">
          <template
            v-for="column in GLOSSARY_COLUMNS"
            :key="column"
          >
            <dt class="font-mono text-xs leading-5 text-highlighted">
              {{ column }}
            </dt>
            <dd class="text-muted">
              {{ GLOSSARY_COLUMN_HELP[column] }}
            </dd>
          </template>
        </dl>
      </HelpAccordion>
    </section>

    <!-- 2. The filled-in file -->
    <section
      class="space-y-4"
      aria-labelledby="glossary-step-file"
    >
      <h2
        id="glossary-step-file"
        class="text-lg font-semibold"
      >
        2 · Upload the filled-in file
      </h2>
      <p class="text-sm text-muted">
        A track's rows replace its whole glossary, in their order; a track the file does not name keeps its own.
      </p>
      <UFileUpload
        v-model="picked"
        :accept="METADATA_FILE_ACCEPT"
        icon="i-lucide-file-up"
        label="Drop the file here, or click to choose it"
        description="Excel (.xlsx), CSV or JSON"
        layout="list"
        :preview="false"
        :disabled="applying"
        class="min-h-32 w-full"
        data-testid="glossary-dropzone"
      />

      <p
        v-if="reading"
        class="text-sm text-muted"
      >
        Reading the file…
      </p>
      <UAlert
        v-if="readError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="This file cannot be imported"
        :description="readError"
        data-testid="glossary-error"
      />
      <UAlert
        v-if="ignoredHeaders.length"
        color="neutral"
        variant="subtle"
        icon="i-lucide-info"
        :title="`Ignored ${pluralize(ignoredHeaders.length, 'column')}`"
        :description="ignoredHeaders.map(h => `“${h}”`).join(', ')"
        data-testid="glossary-ignored-columns"
      />

      <div
        v-if="plan"
        class="space-y-4"
        data-testid="glossary-preview"
      >
        <p
          class="text-sm"
          data-testid="glossary-summary"
        >
          <span
            v-if="picked"
            class="text-muted"
          >{{ picked.name }}: </span>
          <strong>{{ pluralize(plan.updates.length, 'glossary', 'glossaries') }} to update</strong>
          <span class="text-muted"> · {{ plan.unchanged.length }} unchanged · {{ skippedCount }} skipped</span>
        </p>

        <UAlert
          v-if="skippedCount"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :title="`${pluralize(skippedCount, 'title')} will be skipped, their glossaries kept as they are`"
          data-testid="glossary-skipped"
        >
          <template #description>
            <ul class="mt-1 space-y-1">
              <li
                v-for="row in plan.notFound"
                :key="`n${row.lines[0]}`"
                data-testid="glossary-not-found"
              >
                {{ rowsLabel(row.lines) }}, “{{ row.title }}”: no track has this title.
              </li>
              <li
                v-for="row in plan.ambiguous"
                :key="`a${row.lines[0]}`"
                data-testid="glossary-ambiguous"
              >
                {{ rowsLabel(row.lines) }}, “{{ row.title }}”: {{ row.count }} tracks have this title; change it on all but one.
              </li>
              <li
                v-for="row in plan.invalid"
                :key="`i${row.line}`"
                data-testid="glossary-invalid"
              >
                Row {{ row.line }}, “{{ row.title }}”: {{ row.errors.join('; ') }}.
              </li>
              <li
                v-for="row in plan.tooMany"
                :key="`t${row.lines[0]}`"
                data-testid="glossary-too-many"
              >
                {{ rowsLabel(row.lines) }}, “{{ row.title }}”: {{ row.count }} entries, more than a glossary holds.
              </li>
            </ul>
          </template>
        </UAlert>

        <ol
          v-if="plan.updates.length"
          class="divide-y divide-default rounded-xl border border-default"
          aria-label="Glossary changes"
        >
          <li
            v-for="update in plan.updates"
            :key="update.trackId"
            class="px-4 py-3"
            data-testid="glossary-update"
          >
            <p class="flex flex-wrap items-baseline gap-x-2">
              <span class="font-medium">{{ update.title }}</span>
              <span class="text-xs text-dimmed">{{ rowsLabel(update.lines).toLowerCase() }}</span>
            </p>
            <p class="text-sm text-muted">
              {{ changeLabel(update) }}
            </p>
            <p
              v-if="update.notInLyrics.length"
              class="mt-1 text-xs text-warning"
              data-testid="glossary-not-in-lyrics"
            >
              Not in the lyrics, so not underlined: {{ update.notInLyrics.map(term => `“${term}”`).join(', ') }}.
            </p>
          </li>
        </ol>

        <div class="flex flex-wrap items-center gap-3">
          <UButton
            :label="plan.updates.length ? `Apply to ${pluralize(plan.updates.length, 'glossary', 'glossaries')}` : 'Nothing to apply'"
            icon="i-lucide-check"
            :disabled="!plan.updates.length"
            :loading="applying"
            data-testid="glossary-apply"
            @click="apply"
          />
          <span
            v-if="applying"
            class="text-sm tabular-nums text-muted"
          >Saving {{ saved }} of {{ plan.updates.length }}…</span>
        </div>
      </div>

      <UAlert
        v-if="result"
        :color="result.failed.length ? 'warning' : 'success'"
        variant="subtle"
        :icon="result.failed.length ? 'i-lucide-triangle-alert' : 'i-lucide-circle-check'"
        :title="`${pluralize(result.saved, 'glossary', 'glossaries')} updated${result.failed.length ? `, ${result.failed.length} not` : ''}`"
        data-testid="glossary-result"
      >
        <template
          v-if="result.failed.length"
          #description
        >
          <ul class="mt-1 space-y-1">
            <li
              v-for="failure in result.failed"
              :key="failure.title"
            >
              “{{ failure.title }}”: {{ failure.error }}
            </li>
          </ul>
        </template>
      </UAlert>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { AudioStep } from '~/lib/prepare-audio'

/**
 * Where a file on its way in has got to (the upload list, Replace audio): a bar measured
 * while it converts to FLAC and uploads, running without a measure while it is analyzed
 * and saved, since those give no progress to show.
 */
const props = defineProps<{
  /** The step it is at. */
  step: AudioStep
  /** Upload progress, 0..1. */
  progress: number
  /** WAV → FLAC conversion progress, 0..1. */
  conversionProgress: number
  /** The step's name above the bar ("Uploading…"), where nothing else says it. */
  labelled?: boolean
}>()

const LABELS: Record<AudioStep, string> = {
  analyzing: 'Analyzing',
  converting: 'Converting to FLAC',
  uploading: 'Uploading',
  saving: 'Saving',
}

/** 0..100 for the measured steps; null for the others (a running bar). */
const percent = computed(() => {
  if (props.step === 'uploading') return Math.round(props.progress * 100)
  if (props.step === 'converting') return Math.round(props.conversionProgress * 100)
  return null
})
</script>

<template>
  <div class="space-y-1.5">
    <p
      v-if="labelled"
      class="text-sm text-muted"
    >
      {{ LABELS[step] }}…
    </p>
    <UProgress
      :model-value="percent"
      size="sm"
    />
  </div>
</template>

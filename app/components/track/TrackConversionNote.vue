<script setup lang="ts">
import { conversionLabel, type UploadConversion } from '~/lib/prepare-audio'

/**
 * What the WAV → FLAC step did to a file (the upload list, Replace audio): converted and
 * verified, in green, or why the WAV was kept. Nothing for a file that was not a WAV.
 */
defineProps<{
  conversion: UploadConversion | null
}>()
</script>

<template>
  <p
    v-if="conversion"
    class="flex items-center gap-1 text-xs"
    :class="conversion.kind === 'flac' ? 'text-success' : 'text-muted'"
  >
    <UIcon
      :name="conversion.kind === 'flac' ? 'i-lucide-shield-check' : 'i-lucide-info'"
      class="size-3.5 shrink-0"
    />
    {{ conversionLabel(conversion) }}
  </p>
</template>

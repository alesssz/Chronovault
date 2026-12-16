<script setup lang="ts">
import { conversionLabel, type UploadConversion } from '~/lib/prepare-audio'

/**
 * What the WAV → FLAC step did to a file (the upload list, Replace audio): converted and
 * verified, with a green shield, or why the WAV was kept. Grey, so it does not outshine the
 * file's title. Nothing for a file that was not a WAV.
 */
defineProps<{
  conversion: UploadConversion | null
}>()
</script>

<template>
  <p
    v-if="conversion"
    class="flex items-center gap-1 text-xs text-muted"
  >
    <UIcon
      :name="conversion.kind === 'flac' ? 'i-lucide-shield-check' : 'i-lucide-info'"
      class="size-3.5 shrink-0"
      :class="{ 'text-success': conversion.kind === 'flac' }"
    />
    {{ conversionLabel(conversion) }}
  </p>
</template>

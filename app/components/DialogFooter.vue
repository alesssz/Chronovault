<script setup lang="ts">
/**
 * A dialog's footer: the way out (Cancel, Close, Done) and, right of it, the dialog's own
 * buttons (the default slot); the `start` slot puts more on the left (Reset, the LRC file
 * buttons). While the dialog works (`busy`) the way out is disabled: closing would hide
 * a request still on its way.
 */
withDefaults(defineProps<{
  /** The way out's label. */
  cancelLabel?: string
  /** The dialog is working: the way out waits. */
  busy?: boolean
}>(), { cancelLabel: 'Cancel', busy: false })

const emit = defineEmits<{ cancel: [] }>()
</script>

<template>
  <div class="flex w-full flex-wrap items-center justify-end gap-2">
    <div
      v-if="$slots.start"
      class="me-auto flex flex-wrap gap-1"
    >
      <slot name="start" />
    </div>
    <!-- Kept on the right when the footer wraps -->
    <div class="ms-auto flex gap-2">
      <UButton
        :label="cancelLabel"
        color="neutral"
        variant="ghost"
        :disabled="busy"
        @click="emit('cancel')"
      />
      <slot />
    </div>
  </div>
</template>

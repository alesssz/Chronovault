<script setup lang="ts">
/**
 * A message that stands in for a sign-in form (sign-in, reset password, account confirmation,
 * invitation): an icon, a title, a text, and the actions below (the default slot). In the classes
 * of UAuthForm's header, so it reads as the next step of the form it replaces rather than as a
 * smaller note. `loading`: a spinner and its text, while a link is read or an account confirmed.
 *
 * The icon's colour says what kind of message it is: an email on its way (primary), a link that
 * no longer works (neutral), something that failed (error).
 */
withDefaults(defineProps<{
  /** The icon (ignored while `loading`). */
  icon?: string
  /** What kind of message: the icon's colour. */
  tone?: 'primary' | 'neutral' | 'error'
  /** A spinner instead of the icon: something is on its way. */
  loading?: boolean
  title?: string
  /** The text, when plain; the `description` slot takes richer content. */
  description?: string
}>(), { icon: undefined, tone: 'neutral', loading: false, title: undefined, description: undefined })

const TONES = { primary: 'text-primary', neutral: 'text-muted', error: 'text-error' } as const
</script>

<template>
  <div class="space-y-6 text-center">
    <div class="flex flex-col">
      <UIcon
        :name="loading ? 'i-lucide-loader-circle' : icon ?? ''"
        class="mx-auto mb-2 size-8"
        :class="loading ? 'animate-spin text-primary' : TONES[tone]"
      />
      <h1
        v-if="title"
        class="text-xl font-semibold text-pretty text-highlighted"
      >
        {{ title }}
      </h1>
      <p
        v-if="description || $slots.description"
        class="text-base text-pretty text-muted"
        :class="{ 'mt-1': title }"
      >
        <slot name="description">
          {{ description }}
        </slot>
      </p>
    </div>
    <slot />
  </div>
</template>

<script setup lang="ts">
import { DEFAULT_AVATAR } from '~~/shared/brand'

/**
 * An account's picture: the one they uploaded or their Google one, else
 * Chronovault's default picture (DEFAULT_AVATAR), never initials. `size` and
 * classes go to the UAvatar as they are.
 */
defineProps<{
  /** Their name: the picture's alt text. */
  name: string
  /** Their picture; null for the default one. */
  pictureUrl: string | null | undefined
}>()
</script>

<template>
  <UAvatar
    :src="pictureUrl || DEFAULT_AVATAR"
    :alt="name"
  />
</template>

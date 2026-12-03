<script setup lang="ts">
import type { Person } from '~~/shared/types/friend'

/**
 * The top of an invitation: who invited the friend (picture, name, tagline,
 * bio, as the owner's profile sets them), then the friend greeted by the
 * name the owner gave them. The invitation page shows it; the profile's "As
 * a friend" view shows the same, so what the owner previews is what friends
 * get.
 */
const props = withDefaults(defineProps<{
  /** The friend's name, as the owner gave it. */
  friendName: string
  /** Who invited them. */
  owner: Person
  /** The heading's element: the page's title on the invitation, a smaller one in a preview. */
  as?: 'h1' | 'h3'
}>(), { as: 'h1' })

/**
 * A long bio (up to 1000 characters) starts as four lines with Read more,
 * so on the invitation the way to accept stays near the top.
 */
const LONG_BIO = 240
const long = computed(() => (props.owner.bio?.length ?? 0) > LONG_BIO)
const expanded = ref(false)
</script>

<template>
  <div class="flex flex-col items-center text-center">
    <!-- A wrapper for the test id: UAvatar passes attributes to its <img> -->
    <div
      class="mb-3 flex"
      data-testid="invitation-owner-picture"
    >
      <PersonAvatar
        :picture-url="owner.pictureUrl"
        :name="owner.name"
        :size="as === 'h1' ? '3xl' : '2xl'"
      />
    </div>
    <component
      :is="as"
      class="font-semibold text-pretty text-highlighted"
      :class="as === 'h1' ? 'text-xl' : 'text-base'"
    >
      {{ friendName }}, you have music waiting
    </component>
    <p
      class="mt-1 text-pretty text-muted"
      :class="as === 'h1' ? 'text-base' : 'text-sm'"
    >
      <span class="text-default">{{ owner.name }}</span><template v-if="owner.tagline">
        · {{ owner.tagline }}
      </template> invited you to listen to what they share with you here.
    </p>
    <template v-if="owner.bio">
      <p
        class="mt-2 text-sm whitespace-pre-line text-pretty text-muted italic"
        :class="{ 'line-clamp-4': long && !expanded }"
        data-testid="invitation-owner-bio"
      >
        “{{ owner.bio }}”
      </p>
      <UButton
        v-if="long"
        :label="expanded ? 'Show less' : 'Read more'"
        variant="link"
        size="xs"
        class="p-0"
        @click="expanded = !expanded"
      />
    </template>
  </div>
</template>

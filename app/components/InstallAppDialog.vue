<script setup lang="ts">
/**
 * The steps to install the app where the browser offers the page no install dialog: Safari and
 * the other browsers of an iPhone or iPad (their Share menu), Firefox on Android (its own menu).
 * Opened by the account menu's "Install app" and by the install banner (useInstallApp); mounted
 * by the layouts that show the account menu.
 */
const { manual, instructionsOpen } = useInstallApp()

/** Each way's steps: an icon, then the words, the item to tap in bold. */
const STEPS = {
  ios: {
    description: 'Your browser adds it to the Home Screen from its Share menu.',
    steps: [
      { icon: 'i-lucide-share', before: 'Tap', item: 'Share', after: ': in the browser\'s bar, or in its ••• menu.' },
      { icon: 'i-lucide-square-plus', before: 'Choose', item: 'Add to Home Screen', after: ', further down the list if it is not in view.' },
      { icon: 'i-lucide-check', before: 'Tap', item: 'Add', after: ', then open Chronovault from the Home Screen.' },
    ],
    note: 'No such item in the Share menu? Open this page in Safari and try there.',
  },
  firefox: {
    description: 'Firefox adds it to the home screen from its menu.',
    steps: [
      { icon: 'i-lucide-ellipsis-vertical', before: 'Tap', item: '⋮', after: ' next to the address.' },
      { icon: 'i-lucide-square-plus', before: 'Choose', item: 'Add app to Home screen', after: ' (or Install).' },
      { icon: 'i-lucide-check', before: 'Confirm with', item: 'Add', after: ', then open Chronovault from the home screen.' },
    ],
    note: null,
  },
} as const

const way = computed(() => manual.value ? STEPS[manual.value] : null)
</script>

<template>
  <UModal
    v-model:open="instructionsOpen"
    title="Install Chronovault"
    :description="way?.description"
  >
    <template #body>
      <ol
        v-if="way"
        class="flex flex-col gap-3"
        data-testid="install-steps"
      >
        <li
          v-for="(step, index) in way.steps"
          :key="index"
          class="flex items-start gap-3 text-sm"
        >
          <span class="flex size-7 shrink-0 items-center justify-center rounded-full bg-elevated text-primary">
            <UIcon
              :name="step.icon"
              class="size-4"
            />
          </span>
          <span class="pt-1">
            {{ step.before }} <strong class="font-semibold">{{ step.item }}</strong>{{ step.after }}
          </span>
        </li>
      </ol>
      <p
        v-if="way?.note"
        class="mt-4 text-sm text-muted"
      >
        {{ way.note }}
      </p>
    </template>
  </UModal>
</template>

<script setup lang="ts">
/**
 * The player's log (client-rendered, account menu → Player log (troubleshooting), in the layout of the account's role): what happened
 * around each track change, read from this browser (app/lib/player-log.ts), to find out why
 * playback can stop between two tracks on a locked phone. Reachable from the menu because the
 * installed app has no address bar. Copy hands the whole log over as text; Clear starts afresh
 * before a test. Temporary, like /cast-test.
 */
import { PLAYER_LOG_LIMIT, clearPlayerLog, formatPlayerLog, readPlayerLog, type PlayerLogEntry } from '~/lib/player-log'

definePageMeta({ layout: false })
usePageTitle('Player log')

// Read by the role middleware before the page opens.
const { account } = useAccount()
const owner = computed(() => account.value?.role !== 'listener')

const toast = useToast()
const entries = ref<PlayerLogEntry[]>([])

function reload() {
  entries.value = readPlayerLog()
}
onMounted(reload)
// Back on screen after a test with the phone locked: what was logged meanwhile.
const visibility = useDocumentVisibility()
watch(visibility, (state) => {
  if (state === 'visible') reload()
})

/** Newest first: what just happened is on top. */
const lines = computed(() => formatPlayerLog([...entries.value].reverse()).split('\n').filter(Boolean))

/** Copies the whole log, oldest first; refused, the lines on screen can still be selected by hand. */
async function copy() {
  if (await copyText(formatPlayerLog(entries.value))) toast.add({ title: 'Log copied', icon: 'i-lucide-clipboard-check', color: 'success' })
  else toast.add({ title: 'Could not copy the log', description: 'Select the lines below and copy them by hand.', color: 'error' })
}

function clear() {
  clearPlayerLog()
  reload()
}
</script>

<template>
  <NuxtLayout :name="owner ? 'default' : 'listener'">
    <UContainer class="py-6 sm:py-8">
      <div class="mb-4">
        <h1 class="text-2xl font-semibold tracking-tight">
          Player log
        </h1>
        <p class="mt-1 text-sm text-pretty text-muted">
          What the player did around each track change, newest first, kept on this device only (the last {{ PLAYER_LOG_LIMIT }} events). Clear it, play with the phone locked, then copy it here.
        </p>
      </div>

      <div class="mb-4 flex flex-wrap gap-2">
        <UButton
          label="Copy"
          icon="i-lucide-copy"
          :disabled="!entries.length"
          data-testid="player-log-copy"
          @click="copy"
        />
        <UButton
          label="Refresh"
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="subtle"
          @click="reload"
        />
        <UButton
          label="Clear"
          icon="i-lucide-trash-2"
          color="neutral"
          variant="subtle"
          :disabled="!entries.length"
          data-testid="player-log-clear"
          @click="clear"
        />
      </div>

      <UEmpty
        v-if="!entries.length"
        icon="i-lucide-scroll-text"
        title="Nothing logged yet"
        description="Play something: every track change is logged here."
        class="py-12"
        data-testid="player-log-empty"
      />
      <!-- One line per event; wide lines scroll inside the box, not the page -->
      <UCard
        v-else
        variant="outline"
        :ui="{ body: 'p-0 sm:p-0' }"
      >
        <pre
          class="overflow-x-auto p-3 font-mono text-xs leading-relaxed sm:p-4"
          data-testid="player-log"
        ><template
          v-for="(line, i) in lines"
          :key="i"
        ><span :class="line.endsWith('· hidden') ? 'text-default' : 'text-muted'">{{ line }}</span>
</template></pre>
      </UCard>
    </UContainer>
  </NuxtLayout>
</template>

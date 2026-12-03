<script setup lang="ts">
/**
 * Shared with me: a listener's home (the role middleware sends them here
 * from every other page, `/` included). Nothing can be sent to a friend yet,
 * so it says where they stand: waiting for the approval of the owner whose
 * invitation they accepted, or nothing shared yet.
 *
 * The account is read again whenever the app comes back to the screen: the
 * owner approves while the friend is elsewhere.
 */
import { listenerStatus } from '~/lib/account'

definePageMeta({ layout: 'listener' })
usePageTitle('Shared with me')

// The address the friend signed in with, which the owner sees when approving.
const user = useSupabaseUser()
const { account, refresh } = useAccount()

onMounted(() => void refresh().catch(() => {}))
const visibility = useDocumentVisibility()
watch(visibility, (state) => {
  if (state === 'visible') void refresh().catch(() => {})
})

/** Where the friend stands, once the account is read. */
const status = computed(() => (account.value ? listenerStatus(account.value) : null))
/** Who will approve them: the owner by name when there is one, as their profile names them. */
const waitingFor = computed(() => {
  const owners = account.value?.friendships.map(friendship => friendship.owner.name) ?? []
  return owners.length === 1 ? owners[0] : 'Your friend'
})
</script>

<template>
  <UContainer class="py-6 sm:py-8">
    <h1 class="mb-6 text-2xl font-semibold tracking-tight">
      Shared with me
    </h1>

    <!-- Accepted, not approved yet: who the owner will see asking -->
    <UEmpty
      v-if="status === 'waiting'"
      icon="i-lucide-hourglass"
      title="Waiting for approval"
      :description="`${waitingFor} will see ${user?.email ?? 'your account'} and approve it. What they share with you will show up here.`"
      class="py-16"
      data-testid="shared-waiting"
    />
    <UEmpty
      v-else-if="status === 'empty'"
      icon="i-lucide-inbox"
      title="Nothing has been shared with you yet"
      description="When a friend shares music with you, it shows up here."
      class="py-16"
      data-testid="shared-empty"
    />
  </UContainer>
</template>

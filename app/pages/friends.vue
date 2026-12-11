<script setup lang="ts">
import type { Friend } from '~~/shared/types/friend'
import { APP_NAME } from '~~/shared/brand'
import { friendsInOrder, sentCounts, workingCode } from '~/lib/friends'
import { friendsApi } from '~/services/api'

/**
 * Friends page (client-rendered, the owner's: the API answers 403 to
 * anyone else). The owner invites a friend by name and sends them the link;
 * whoever accepts it waits here, their Google address shown, until the
 * owner approves or refuses them. Friends waiting come first. Each row
 * also makes a new link, renames and removes, and a joined friend's row
 * counts what they were sent. The Sent tab lists it all, each item once
 * with the friends who have it: a tab rather than a section below, since
 * it grows with every item sent and would push the friends down.
 */
usePageTitle('Friends')

// The cached list, shared with the header's dot.
const { friends, status, refresh, remember, forget } = useFriends()
const settled = useSettled(status)
// Success messages (failures go through useAsyncTask).
const toast = useToast()
// Copying a row's link, or the share sheet on phones.
const { shareLink } = useShareLink()

// What was sent, shared with Send to… and "Sent to them" (useSentItems).
const sent = useSentItems()
const counts = computed(() => sentCounts(sent.items.value))

/** The page's two tabs: the friends, and what was sent (counted per item, as the tab lists it). */
const tab = ref<'friends' | 'sent'>('friends')
const sentItemCount = computed(() => new Set(sent.items.value.map(item => item.itemId)).size)
const tabs = computed(() => [
  { label: 'Friends', value: 'friends', icon: 'i-lucide-users' },
  { label: 'Sent', value: 'sent', icon: 'i-lucide-send', badge: sentItemCount.value || undefined },
])

// A friend may have accepted a link since the list was last read, and Send to… may have run on another device.
onMounted(() => {
  void refresh()
  sent.refresh().catch((error: unknown) => {
    toast.add({ title: 'Could not read what you sent', description: getErrorMessage(error), color: 'error' })
  })
})

const ordered = computed(() => friendsInOrder(friends.value))

/** The request running for a row (one at a time), and the friend it is about. */
const action = useAsyncTask()
const busyId = ref<string | null>(null)

/** Runs a request about `friend`, spinning its row's buttons; resolves to true when it succeeded. */
async function act(friend: Friend, task: () => Promise<void>, failureTitle: string): Promise<boolean> {
  busyId.value = friend.id
  try {
    return await action.run(task, failureTitle)
  }
  finally {
    busyId.value = null
  }
}

// --- Inviting and links ------------------------------------------------------------------

/** The name dialog: inviting, or renaming `renaming`. */
const nameDialog = ref(false)
const renaming = ref<Friend | null>(null)

/** The link just made, in its dialog. */
const linkDialog = ref(false)
const linkFriend = ref<Friend | null>(null)
/** A new friend, whose link opens once the name dialog has closed: two dialogs at once would fight over the focus. */
const invited = ref<Friend | null>(null)

function showLink(friend: Friend): void {
  linkFriend.value = friend
  linkDialog.value = true
}

watch(nameDialog, (open) => {
  if (open || !invited.value) return
  showLink(invited.value)
  invited.value = null
})

function openInvite(): void {
  renaming.value = null
  nameDialog.value = true
}

/** "Sent to them": what this friend was sent. */
const sentDialog = ref(false)
const sentFriend = ref<Friend | null>(null)
function showSent(friend: Friend): void {
  sentFriend.value = friend
  sentDialog.value = true
}

function openRename(friend: Friend): void {
  renaming.value = friend
  nameDialog.value = true
}

/** Invites a friend by that name, or renames the one being renamed; a new friend's link opens next. */
async function saveName(name: string): Promise<void> {
  const target = renaming.value
  if (target) {
    remember(await friendsApi.rename(target.id, { name }))
    return
  }
  const friend = await friendsApi.invite({ name })
  remember(friend)
  invited.value = friend
}

/** A new link for the friend, shown in its dialog. */
async function renew(friend: Friend): Promise<void> {
  await act(friend, async () => {
    const renewed = await friendsApi.renew(friend.id)
    remember(renewed)
    showLink(renewed)
  }, 'No new link')
}

/** Copies the friend's link, or shares it on phones. */
function copy(friend: Friend): void {
  const code = workingCode(friend)
  if (code) void shareLink(code, 'invitation', `${friend.name}, an invitation to ${APP_NAME}`)
}

// --- Approving, refusing, removing ------------------------------------------------------

async function approve(friend: Friend): Promise<void> {
  await act(friend, async () => {
    remember(await friendsApi.approve(friend.id))
    toast.add({ title: `${friend.name} joined`, icon: 'i-lucide-user-check', color: 'success' })
  }, 'Not approved')
}

/** What the confirm dialog asks about: refusing or removing `friend`. */
const confirming = ref<{ kind: 'refuse' | 'remove', friend: Friend } | null>(null)
const confirmOpen = ref(false)

function ask(kind: 'refuse' | 'remove', friend: Friend): void {
  confirming.value = { kind, friend }
  confirmOpen.value = true
}

/** The confirm dialog's words. */
const confirmText = computed(() => {
  const target = confirming.value
  if (!target) return { title: '', description: '', label: '' }
  const { name, accountEmail } = target.friend
  return target.kind === 'refuse'
    ? {
        title: `Refuse ${accountEmail}?`,
        description: `This account will not reach anything of yours. To invite ${name} again, make a new link.`,
        label: 'Refuse',
      }
    : {
        title: `Remove ${name}?`,
        description: 'Their link stops working, and their account, if they have one, no longer reaches anything of yours.',
        label: 'Remove',
      }
})

async function confirm(): Promise<void> {
  const target = confirming.value
  if (!target) return
  const { kind, friend } = target
  const done = await act(friend, async () => {
    if (kind === 'refuse') remember(await friendsApi.refuse(friend.id))
    else {
      await friendsApi.remove(friend.id)
      forget(friend.id)
      sent.forgetFriend(friend.id)
    }
  }, kind === 'refuse' ? 'Not refused' : 'Not removed')
  if (done) confirmOpen.value = false
}
</script>

<template>
  <UContainer class="py-6 sm:py-8">
    <!--
      Title with "Invite a friend" beside it, as a playlist's page has its actions, and what the
      page is for under them. On phones the button is its icon alone (its name from `sm`,
      `aria-label` naming it meanwhile): spelt out, it wrapped onto a row of its own.
    -->
    <div class="mb-6">
      <div class="flex items-center gap-3">
        <h1 class="min-w-0 flex-1 text-2xl font-semibold tracking-tight">
          Friends
        </h1>
        <UButton
          icon="i-lucide-user-plus"
          aria-label="Invite a friend"
          @click="openInvite"
        >
          <span class="hidden sm:inline">Invite a friend</span>
        </UButton>
      </div>
      <p class="mt-1 text-sm text-muted">
        Invite a friend with a link: they sign in with their Google account, and you approve it here.
      </p>
    </div>

    <!-- The tabs and the friends' card, until the list's first answer -->
    <template v-if="!friends.length && !settled">
      <USkeleton class="mb-4 h-9 w-full rounded-lg sm:w-40" />
      <UCard
        variant="outline"
        :ui="{ body: 'p-0 sm:p-0' }"
      >
        <SkeletonRows
          label="Loading friends"
          :rows="3"
          picture="size-8"
          round
          row-class="px-3 py-4 sm:px-4"
        />
      </UCard>
    </template>

    <!-- Nobody invited yet -->
    <UEmpty
      v-else-if="!friends.length"
      icon="i-lucide-users"
      title="No friends yet"
      description="Invite someone: you get a link to send them, valid for 7 days."
      class="py-16"
      data-testid="friends-empty"
    />

    <template v-else>
      <!-- Phones: the whole row, an equal share each (`basis-0`), as the share pages' buttons; from `sm` as wide as their names -->
      <UTabs
        v-model="tab"
        :items="tabs"
        :content="false"
        variant="pill"
        size="sm"
        class="mb-4 sm:w-fit"
        :ui="{ trigger: 'basis-0 sm:basis-auto' }"
        aria-label="Friends page view"
      />

      <!-- The friends, those waiting for approval first, in a card like the library's list -->
      <UCard
        v-if="tab === 'friends'"
        variant="outline"
        :ui="{ body: 'p-0 sm:p-0' }"
      >
        <ul
          class="divide-y divide-default"
          aria-label="Friends"
        >
          <FriendRow
            v-for="friend in ordered"
            :key="friend.id"
            :friend="friend"
            :busy="busyId === friend.id"
            :sent-count="counts.get(friend.id) ?? 0"
            @approve="approve(friend)"
            @refuse="ask('refuse', friend)"
            @copy="copy(friend)"
            @renew="renew(friend)"
            @rename="openRename(friend)"
            @remove="ask('remove', friend)"
            @sent="showSent(friend)"
          />
        </ul>
      </UCard>

      <!-- What was sent, and to whom, the last sent first -->
      <FriendSentList
        v-else-if="sent.items.value.length"
        :items="sent.items.value"
        :friends="friends"
      />
      <UEmpty
        v-else
        icon="i-lucide-send"
        title="Nothing sent yet"
        description="Send to… on a track, a playlist or a group of versions: your friends find it on their Shared with me."
        class="py-16"
        data-testid="friends-sent-empty"
      />
    </template>

    <!-- Inviting (a name) and renaming -->
    <FriendNameDialog
      v-model:open="nameDialog"
      :title="renaming ? `Rename ${renaming.name}` : 'Invite a friend'"
      :description="renaming
        ? 'They see this name on their invitation, and you see it here.'
        : 'The name they will see on their invitation. Next, you get the link to send them.'"
      :submit-label="renaming ? 'Save' : 'Create link'"
      :initial-name="renaming?.name ?? ''"
      :save="saveName"
    />

    <!-- What a joined friend was sent, with Unsend -->
    <FriendSentDialog
      v-model:open="sentDialog"
      :friend="sentFriend"
    />

    <!-- The link just made -->
    <FriendLinkDialog
      v-model:open="linkDialog"
      :friend="linkFriend"
    />

    <!-- Refusing an account, removing a friend -->
    <ConfirmDialog
      v-model:open="confirmOpen"
      :title="confirmText.title"
      :description="confirmText.description"
      :confirm-label="confirmText.label"
      :loading="action.running"
      @confirm="confirm"
    />
  </UContainer>
</template>

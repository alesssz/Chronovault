<script setup lang="ts">
/**
 * The account's door, in the owner's header and the listener's: their
 * picture (uploaded, Google's, or the default one, as friends see it),
 * opening the account's menu (AccountMenuBody): a popover under it from
 * `md`, a panel from the bottom on phones, within reach of the thumb and
 * with room for the theme's three choices. Until the account is read, the
 * default picture. The button is as tall as the section links (2rem), and the
 * picture has a thin ring: a dark picture would otherwise fade into the
 * header at its top and seem to sit low.
 */
const user = useSupabaseUser()
const { account } = useAccount()
const owner = computed(() => account.value?.role !== 'listener')

/** The menu is open. */
const open = ref(false)
/** Below `md` the menu comes from the bottom. */
const phone = useMediaQuery('(width < 48rem)')
/** The Storage dialog (usage and clean-up of orphaned files), opened from the menu. */
const storageOpen = ref(false)
// The Android back button closes the panel, like the other panels from the bottom.
useCloseOnBack(open, () => {
  open.value = false
})
</script>

<template>
  <div class="flex">
    <!-- Tablets and desktops: a popover under the picture -->
    <UPopover
      v-if="!phone"
      v-model:open="open"
      :content="{ align: 'end', sideOffset: 8 }"
    >
      <UButton
        color="neutral"
        variant="ghost"
        square
        aria-label="Account"
        class="rounded-full p-0"
        data-testid="account-button"
      >
        <PersonAvatar
          :picture-url="account?.pictureUrl"
          :name="account?.name || user?.email || 'Account'"
          class="size-8 ring-1 ring-accented"
        />
      </UButton>
      <template #content>
        <div
          class="w-80 p-4"
          data-testid="account-menu"
        >
          <AccountMenuBody
            @close="open = false"
            @storage="storageOpen = true"
          />
        </div>
      </template>
    </UPopover>

    <!-- Phones: the same menu in a panel from the bottom -->
    <template v-else>
      <UButton
        color="neutral"
        variant="ghost"
        square
        aria-label="Account"
        class="rounded-full p-0"
        data-testid="account-button"
        @click="open = true"
      >
        <PersonAvatar
          :picture-url="account?.pictureUrl"
          :name="account?.name || user?.email || 'Account'"
          class="size-8 ring-1 ring-accented"
        />
      </UButton>
      <USlideover
        v-model:open="open"
        side="bottom"
        title="Account"
        description="Your profile, the theme and your data."
        :ui="{ header: 'sr-only', body: 'pb-[max(1rem,env(safe-area-inset-bottom))]' }"
      >
        <template #body>
          <div data-testid="account-menu">
            <AccountMenuBody
              @close="open = false"
              @storage="storageOpen = true"
            />
          </div>
        </template>
      </USlideover>
    </template>

    <StorageDialog
      v-if="owner"
      v-model:open="storageOpen"
    />
  </div>
</template>

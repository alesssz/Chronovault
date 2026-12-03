<script setup lang="ts">
import { MAX_BIO, MAX_DISPLAY_NAME, MAX_TAGLINE, profileUpdateSchema } from '~~/shared/schemas/profile'
import { accountApi } from '~/services/api'

/**
 * Edit profile: what friends see of the owner. The photo (ProfilePicture:
 * cropped, uploaded and saved at once, or removed), then the name, the
 * tagline (one line) and the bio, each with its length, saved together with
 * Save. Cancel, the ✕ and the Android back button drop the typed changes;
 * the dialog stays open, locked, while saving.
 */
const open = defineModel<boolean>('open', { default: false })

const { account, remember } = useAccount()
const toast = useToast()
const saving = useAsyncTask()

/** The fields being typed, filled from the account at each opening. */
const form = reactive({ name: '', tagline: '', bio: '' })
/** The first problem the schema finds, by field. */
const errors = reactive<Record<string, string | undefined>>({})

watch(open, (value) => {
  if (!value || !account.value) return
  form.name = account.value.name
  form.tagline = account.value.tagline ?? ''
  form.bio = account.value.bio ?? ''
  for (const key of Object.keys(errors)) errors[key] = undefined
})

useCloseOnBack(open, () => {
  if (!saving.running) open.value = false
})

/** Validates with the API's schema, then saves the three texts. */
async function onSubmit() {
  const parsed = profileUpdateSchema.safeParse({ name: form.name, tagline: form.tagline, bio: form.bio })
  for (const key of Object.keys(errors)) errors[key] = undefined
  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message
    return
  }
  const saved = await saving.run(async () => {
    remember(await accountApi.update(parsed.data))
  }, 'Profile not saved')
  if (!saved) return
  open.value = false
  toast.add({ title: 'Profile saved', icon: 'i-lucide-check', color: 'success' })
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Edit profile"
    description="Your friends see these on their invitation and with what you send them."
    :dismissible="!saving.running"
  >
    <template #body>
      <form
        id="profile-form"
        class="flex flex-col gap-4"
        @submit.prevent="onSubmit"
      >
        <ProfilePicture
          v-if="account"
          :name="account.name"
          :picture-url="account.pictureUrl"
          :own-picture="account.ownPicture"
        />
        <UFormField
          label="Name"
          :hint="`${form.name.length} / ${MAX_DISPLAY_NAME}`"
          :error="errors.name"
          required
        >
          <UInput
            v-model="form.name"
            :maxlength="MAX_DISPLAY_NAME"
            class="w-full"
            data-testid="profile-field-name"
          />
        </UFormField>
        <UFormField
          label="Tagline"
          :hint="`${form.tagline.length} / ${MAX_TAGLINE}`"
          :error="errors.tagline"
        >
          <UInput
            v-model="form.tagline"
            :maxlength="MAX_TAGLINE"
            placeholder="e.g. History in music"
            class="w-full"
            data-testid="profile-field-tagline"
          />
        </UFormField>
        <UFormField
          label="Bio"
          :hint="`${form.bio.length} / ${MAX_BIO}`"
          :error="errors.bio"
        >
          <UTextarea
            v-model="form.bio"
            :maxlength="MAX_BIO"
            :rows="4"
            :maxrows="12"
            autoresize
            placeholder="A few words about your music"
            class="w-full"
            data-testid="profile-field-bio"
          />
        </UFormField>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          label="Cancel"
          color="neutral"
          variant="ghost"
          :disabled="saving.running"
          @click="open = false"
        />
        <UButton
          type="submit"
          form="profile-form"
          label="Save"
          :loading="saving.running"
          data-testid="profile-save"
        />
      </div>
    </template>
  </UModal>
</template>

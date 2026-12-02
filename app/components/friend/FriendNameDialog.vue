<script setup lang="ts">
import { friendNameSchema } from '~~/shared/schemas/friend'

/**
 * A friend's name, asked for to invite them ("Invite a friend") or to rename
 * them. `save` does the request; the dialog stays open, locked, while it
 * runs, and closes once it succeeds (a failure shows a toast and keeps the
 * name typed).
 */
const props = defineProps<{
  title: string
  description: string
  /** The submit button's label ("Create link", "Save"). */
  submitLabel: string
  /** The name the field starts with ('' to invite). */
  initialName: string
  /** Sends the name; resolves once the API answered. */
  save: (name: string) => Promise<void>
}>()

const open = defineModel<boolean>('open', { default: false })

/** The name being typed. */
const name = ref('')
/** Validation message under the field. */
const nameError = ref<string | null>(null)
/** The request (dialog locked while it runs). */
const saving = useAsyncTask()

// Each opening starts from the given name.
watch(open, (value) => {
  if (value) {
    name.value = props.initialName
    nameError.value = null
  }
})

// The Android back button cancels, like Cancel; not while saving.
useCloseOnBack(open, () => {
  if (!saving.running) open.value = false
})

/** Validates the name with the API's schema, then saves it. */
async function onSubmit() {
  const parsed = friendNameSchema.safeParse({ name: name.value })
  if (!parsed.success) {
    nameError.value = parsed.error.issues[0]?.message ?? 'Invalid name'
    return
  }
  nameError.value = null
  const saved = await saving.run(() => props.save(parsed.data.name), `${props.title} failed`)
  if (saved) open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :description="description"
    :dismissible="!saving.running"
  >
    <!-- The name, checked on submit (Enter or the button) -->
    <template #body>
      <form
        id="friend-name-form"
        @submit.prevent="onSubmit"
      >
        <UFormField
          label="Name"
          :error="nameError ?? undefined"
          required
        >
          <UInput
            v-model="name"
            autofocus
            placeholder="e.g. Marco"
            class="w-full"
            data-testid="friend-name"
          />
        </UFormField>
      </form>
    </template>
    <!-- Cancel, and the submit button (it submits the form above through its id) -->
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
          form="friend-name-form"
          :label="submitLabel"
          :loading="saving.running"
        />
      </div>
    </template>
  </UModal>
</template>

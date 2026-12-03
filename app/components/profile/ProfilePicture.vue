<script setup lang="ts">
import type { CropRect } from '~/lib/image'
import { toSquareWebp } from '~/lib/image'
import { AVATARS_BUCKET, buildAvatarPath } from '~~/shared/utils/storage-paths'
import { accountApi } from '~/services/api'

/**
 * The Photo block of Edit profile: the picture (clickable, with a camera, as
 * on the profile's cover), what it is now (uploaded, Google's or the
 * default picture) and who sees it, then Upload or Change photo and Remove photo.
 * A picked image goes through the crop editor, becomes a square WebP in the
 * browser and goes to Supabase Storage (the public `avatars` bucket, the
 * owner's folder) under a new name; then the API stores its path and deletes
 * the picture it replaces. A failed save deletes the file just uploaded.
 * Remove photo goes back to the Google account's picture, or the default one.
 */
const props = defineProps<{
  /** The account's name (the picture's alt text). */
  name: string
  /** The picture shown now; null for the default one. */
  pictureUrl: string | null
  /** The picture is one they uploaded: only then can it be removed. */
  ownPicture: boolean
}>()

const supabase = useSupabaseClient()
const user = useSupabaseUser()
const { remember } = useAccount()
const toast = useToast()

/** Hidden file input, opened by Change photo. */
const input = ref<HTMLInputElement | null>(null)
/** The image picked, waiting in the crop editor. */
const picked = ref<File | null>(null)
/** The crop editor is open. */
const cropping = ref(false)
/** An upload or a removal (spinner on the buttons). */
const saving = useAsyncTask()

/** A file was picked: to the crop editor. */
function onPick() {
  const file = input.value?.files?.[0] ?? null
  // Reset the input, so picking the same file again still fires `change`.
  if (input.value) input.value.value = ''
  if (!file) return
  picked.value = file
  cropping.value = true
}

/** The crop is chosen: converts, uploads, stores the path. */
async function upload(crop: CropRect) {
  const userId = user.value?.sub
  const file = picked.value
  if (!userId || !file) return
  const path = buildAvatarPath(userId, crypto.randomUUID())
  const done = await saving.run(async () => {
    // 400px: shown at most a few dozen pixels wide, twice that on sharp screens.
    const webp = await toSquareWebp(file, { crop, size: 400 })
    const { error } = await supabase.storage.from(AVATARS_BUCKET).upload(path, webp, { contentType: 'image/webp' })
    if (error) throw error
    try {
      remember(await accountApi.update({ picturePath: path }))
    }
    catch (failure) {
      await supabase.storage.from(AVATARS_BUCKET).remove([path])
      throw failure
    }
  }, 'Photo not updated')
  if (done) toast.add({ title: 'Photo updated', icon: 'i-lucide-image', color: 'success' })
}

/** What the photo shown is now, and who sees it. */
const source = computed(() => {
  if (props.ownPicture) return 'Your friends see it with your name.'
  if (props.pictureUrl) return 'Your Google picture, until you upload one. Your friends see it with your name.'
  return 'The default picture, until you upload one. Your friends see it with your name.'
})

/** Back to Google's picture or the default one; the server deletes the file. */
async function removePicture() {
  await saving.run(async () => {
    remember(await accountApi.update({ picturePath: null }))
  }, 'Photo not removed')
}
</script>

<template>
  <section
    class="flex items-center gap-4 rounded-lg border border-default p-3"
    aria-label="Photo"
  >
    <!--
      The picture: a mouse's shortcut to the button below (out of the tab order and hidden from
      screen readers, which have the button). The wrapper carries the test id: UAvatar passes
      attributes to its <img>.
    -->
    <button
      type="button"
      tabindex="-1"
      aria-hidden="true"
      class="group relative shrink-0 cursor-pointer rounded-full"
      :disabled="saving.running"
      @click="input?.click()"
    >
      <div
        class="flex"
        data-testid="profile-picture"
      >
        <PersonAvatar
          :picture-url="props.pictureUrl"
          :name="props.name"
          class="size-16 text-2xl transition-opacity group-hover:opacity-80"
        />
      </div>
      <span class="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full bg-primary text-inverted ring-2 ring-(--ui-bg)">
        <UIcon
          name="i-lucide-camera"
          class="size-3.5"
        />
      </span>
    </button>

    <div class="min-w-0 flex-1">
      <p class="text-sm font-medium text-highlighted">
        Photo
      </p>
      <p class="text-xs text-pretty text-muted">
        {{ source }}
      </p>
      <div class="mt-2 flex flex-wrap gap-2">
        <input
          ref="input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          class="hidden"
          data-testid="profile-picture-input"
          @change="onPick"
        >
        <UButton
          :label="props.ownPicture ? 'Change photo' : 'Upload photo'"
          icon="i-lucide-upload"
          color="neutral"
          variant="outline"
          size="xs"
          :loading="saving.running"
          @click="input?.click()"
        />
        <UButton
          v-if="props.ownPicture"
          label="Remove photo"
          icon="i-lucide-trash-2"
          color="neutral"
          variant="ghost"
          size="xs"
          :disabled="saving.running"
          @click="removePicture"
        />
      </div>
    </div>
    <CoverCropDialog
      v-model:open="cropping"
      :file="picked"
      title="Crop the photo"
      confirm-label="Use photo"
      @confirm="upload"
    />
  </section>
</template>

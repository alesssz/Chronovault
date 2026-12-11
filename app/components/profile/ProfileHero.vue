<script setup lang="ts">
import type { Person } from '~~/shared/types/friend'

/**
 * The top of a profile: a cover in the artwork's colours (night, spectral
 * blue, a gold glow, a few stars), the picture over its edge, the name and
 * tagline, and the bio. The owner's own view adds what only they see (the
 * library's numbers, passed as `stats`) and, with `editable`, the camera on
 * the picture and Edit profile, both opening the editor (`edit`). The
 * friend's view is the same without them: what friends see is exactly this.
 */
const props = withDefaults(defineProps<{
  person: Person
  /** The owner's own view: the camera and Edit profile, and a hint where tagline and bio are missing. */
  editable?: boolean
  /** The library's numbers ("21 tracks"), shown to the owner alone. */
  stats?: string[]
  /** The numbers are on their way: a placeholder line holds their place. */
  statsLoading?: boolean
}>(), { editable: false, stats: () => [], statsLoading: false })

const emit = defineEmits<{ edit: [] }>()

/** Nothing written yet: the owner's view says what the two are for. */
const blank = computed(() => props.editable && !props.person.tagline && !props.person.bio)
</script>

<template>
  <section
    class="overflow-hidden rounded-xl border border-default bg-elevated/40"
    aria-label="Profile"
  >
    <!-- The cover: decoration only -->
    <div
      class="profile-cover h-28 sm:h-36"
      aria-hidden="true"
    />
    <div class="px-4 pb-4 sm:px-6 sm:pb-5">
      <!-- The picture over the cover's edge, then the name and tagline beside it -->
      <div class="-mt-12 flex items-end gap-4 sm:-mt-14">
        <div class="relative shrink-0">
          <!-- A wrapper for the test id: UAvatar passes attributes to its <img> -->
          <div
            class="flex rounded-full ring-4 ring-(--ui-bg)"
            data-testid="profile-picture"
          >
            <PersonAvatar
              :picture-url="person.pictureUrl"
              :name="person.name"
              class="size-24 text-3xl sm:size-28"
            />
          </div>
          <UButton
            v-if="editable"
            icon="i-lucide-camera"
            size="xs"
            square
            aria-label="Change photo"
            class="absolute right-0 bottom-0 rounded-full ring-2 ring-(--ui-bg)"
            @click="emit('edit')"
          />
        </div>
        <div class="min-w-0 flex-1 pb-1">
          <h2
            class="truncate text-xl font-semibold text-highlighted sm:text-2xl"
            data-testid="profile-name"
          >
            {{ person.name }}
          </h2>
          <p
            v-if="person.tagline"
            class="truncate text-sm text-muted"
            data-testid="profile-tagline"
          >
            {{ person.tagline }}
          </p>
        </div>
        <UButton
          v-if="editable"
          label="Edit profile"
          icon="i-lucide-pencil"
          color="neutral"
          variant="outline"
          class="mb-1 hidden sm:inline-flex"
          @click="emit('edit')"
        />
      </div>

      <p
        v-if="person.bio"
        class="mt-4 text-pretty whitespace-pre-line text-default italic"
        data-testid="profile-bio"
      >
        “{{ person.bio }}”
      </p>
      <p
        v-else-if="blank"
        class="mt-4 text-sm text-muted"
      >
        Add a tagline and a few words about you: your friends see them on their invitation.
      </p>

      <!-- What only the owner sees: the library's numbers -->
      <USkeleton
        v-if="statsLoading"
        class="mt-3 h-5 w-full max-w-sm"
      />
      <p
        v-else-if="stats.length"
        class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted"
        data-testid="profile-stats"
      >
        <span
          v-for="stat in stats"
          :key="stat"
        >{{ stat }}</span>
      </p>

      <UButton
        v-if="editable"
        label="Edit profile"
        icon="i-lucide-pencil"
        color="neutral"
        variant="outline"
        class="mt-4 sm:hidden"
        @click="emit('edit')"
      />
    </div>
  </section>
</template>

<style scoped>
/*
 * The artwork's sky: night blue, two spectral glows, the gold of the portal
 * rising from the bottom, and a few stars. The same in both themes: it is a
 * picture, not a surface.
 */
.profile-cover {
  position: relative;
  background:
    radial-gradient(ellipse at 50% 135%, color-mix(in oklab, var(--color-gold-400) 60%, transparent), transparent 60%),
    radial-gradient(circle at 18% 30%, color-mix(in oklab, var(--color-spectral-400) 28%, transparent), transparent 35%),
    radial-gradient(circle at 82% 20%, color-mix(in oklab, var(--color-spectral-400) 20%, transparent), transparent 30%),
    linear-gradient(180deg, var(--color-night-900), var(--color-night-800));
}

.profile-cover::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    radial-gradient(1px 1px at 12% 40%, #fff9 50%, transparent 51%),
    radial-gradient(1px 1px at 33% 18%, #fff7 50%, transparent 51%),
    radial-gradient(1px 1px at 61% 32%, #fff8 50%, transparent 51%),
    radial-gradient(1px 1px at 86% 55%, #fff6 50%, transparent 51%),
    radial-gradient(1px 1px at 47% 70%, #fff5 50%, transparent 51%),
    radial-gradient(1px 1px at 72% 80%, #fff5 50%, transparent 51%);
}
</style>

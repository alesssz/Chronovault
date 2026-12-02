<script setup lang="ts">
/**
 * On phones (below `md`), the sections as a tab bar fixed at the bottom of
 * the screen, within reach of the thumb: in the header, four icons without
 * names beside Add, the theme and the account crowded one row, and each new
 * section took room from the others. From `md` the header links them.
 *
 * It holds the home indicator's safe area, and the player bar sits right
 * above it (`--tab-bar-space`, main.css). What keeps the bottom for its own
 * bar leaves it out: the track editor, for its Save bar, through its page
 * meta (`tabBar: false`, read by the default layout); the library's
 * selection bar through `data-replaces-tab-bar`, which hides it while
 * selecting (main.css).
 */
const sections = useSections()
</script>

<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-40 border-t border-default bg-default/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    aria-label="Sections"
    data-tab-bar
    data-testid="tab-bar"
  >
    <div class="grid h-(--tab-bar-height) grid-cols-4">
      <!-- Each section: its icon over its name, the dot on the icon; the active one in the primary colour -->
      <NuxtLink
        v-for="link in sections"
        :key="link.to"
        :to="link.to"
        :aria-label="link.dot() ? `${link.label}, ${link.news}` : link.label"
        :aria-current="link.active() ? 'page' : undefined"
        class="flex flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors"
        :class="link.active() ? 'text-primary' : 'text-muted'"
      >
        <span class="relative flex">
          <UIcon
            :name="link.icon"
            class="size-6"
          />
          <span
            v-if="link.dot()"
            class="absolute -top-0.5 -right-1 size-2 rounded-full bg-primary ring-2 ring-default"
            :data-testid="`tab-dot-${link.label.toLowerCase()}`"
          />
        </span>
        {{ link.label }}
      </NuxtLink>
    </div>
  </nav>
</template>

<script setup lang="ts">
/**
 * Header of the signed-in app: logo, section links (useSections) and, set
 * apart by a rule, the account's picture, which opens its menu (AccountMenu:
 * Edit profile, the theme, Statistics, Storage, Export & import, Keyboard
 * shortcuts, Sign out). Only places to go: adding tracks is the library's own
 * action, in its page; the theme has its three choices in the menu, so no
 * switch of its own here.
 *
 * On phones (below `md`) it keeps the logo and the account: the sections are
 * in the tab bar at the bottom (AppTabBar). From `md` the section links show
 * only their icons up to `lg` (64rem = 1024px), their names in tooltips:
 * with the logo's name and the four names, the header needs about 940px.
 *
 * The sections' dots (new feedback on "Versions", friends waiting for
 * approval on "Friends") are checked again whenever the app comes back to
 * the screen, since votes and acceptances arrive while the owner is
 * elsewhere. Here, not in the tab bar: the header is on every page.
 */
import { APP_NAME } from '~~/shared/brand'

// The counts behind the sections' dots.
const { refresh: refreshUnseen } = useUnseenFeedback()
const { refresh: refreshFriends } = useFriends()
// Back on screen (another app, another tab, the phone unlocked): friends may have voted or accepted meanwhile.
const visibility = useDocumentVisibility()
watch(visibility, (state) => {
  if (state !== 'visible') return
  void refreshUnseen()
  void refreshFriends()
})

const sections = useSections()

/** From `lg` the section links show their names, so their tooltips would only repeat them. */
const namesShown = useMediaQuery('(width >= 64rem)')
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-default bg-default/80 backdrop-blur">
    <UContainer class="flex h-14 items-center justify-between gap-3">
      <!-- Left: the logo (home) and the section links -->
      <div class="flex min-w-0 items-center gap-3 sm:gap-4">
        <!--
          The logo, linking home. `flex` makes the link exactly as tall as the logo: as a plain
          block it would set the logo on a line of text, with room for descenders underneath, and
          the logo would sit a few pixels above the section links.
        -->
        <NuxtLink
          to="/"
          :aria-label="`${APP_NAME} home`"
          class="flex"
        >
          <AppLogo />
        </NuxtLink>

        <!-- From `md`: on phones the tab bar links the sections -->
        <nav
          class="hidden items-center gap-1 md:flex"
          aria-label="Sections"
        >
          <!--
            One link per section; the name shows from `lg`, the icon alone below, in a square like
            the icon buttons on the right (`max-lg:px-1.5`: the hidden name would otherwise keep
            the padding of a labelled button). The name stays the accessible name (aria-label),
            and shows in a tooltip while it is hidden, as for the other icon-only buttons.
          -->
          <UTooltip
            v-for="link in sections"
            :key="link.to"
            :text="link.label"
            :content="{ side: 'bottom' }"
            :disabled="namesShown"
          >
            <UButton
              :to="link.to"
              :icon="link.icon"
              :aria-label="link.dot() ? `${link.label}, ${link.news}` : link.label"
              color="neutral"
              variant="ghost"
              active-color="primary"
              active-variant="soft"
              :active="link.active()"
              class="relative max-lg:px-1.5"
            >
              <span class="hidden lg:inline">{{ link.label }}</span>
              <!-- Something new in the section: a dot on the top right corner (on the icon, below `lg`) -->
              <span
                v-if="link.dot()"
                class="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-default"
                :data-testid="`section-dot-${link.label.toLowerCase()}`"
              />
            </UButton>
          </UTooltip>
        </nav>
      </div>

      <!-- Right, set apart from the sections by a rule from `md`: the account's menu, the theme in it -->
      <div class="flex items-center gap-3">
        <USeparator
          orientation="vertical"
          class="hidden h-6 md:flex"
        />
        <AccountMenu />
      </div>
    </UContainer>
  </header>
</template>

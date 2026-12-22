<script setup lang="ts">
/**
 * The invitation to install the app, at the top of the main page of each account (the library,
 * Shared with me): on touch screens only, where the browser's bars take the most room, and while
 * the app can be installed. Closed, it stays closed on this browser; the account menu still
 * offers "Install app".
 */
const { bannerShown, install, dismissBanner } = useInstallApp()
const touchScreen = useMediaQuery('(pointer: coarse)')
</script>

<template>
  <UAlert
    v-if="bannerShown && touchScreen"
    title="Install Chronovault"
    description="On your home screen, full screen, without the browser around it."
    icon="i-lucide-download"
    color="primary"
    variant="subtle"
    orientation="horizontal"
    :actions="[{ label: 'Install', color: 'primary', onClick: install }]"
    close
    class="mb-6"
    data-testid="install-banner"
    @update:open="dismissBanner"
  />
</template>

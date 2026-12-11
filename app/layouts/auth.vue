<!--
  Layout of the sign-in pages (login, confirm, reset-password, an invitation): a card under the
  logo (larger here, with the tagline), no header and no player.

  From the top, a tenth of the screen down, rather than centred: the card's content changes height
  as the user types (a new password's rules fold into one line and back, an error appears), and a
  centred card would move by half of it, the field being typed in jumping under the finger.
-->
<template>
  <div class="flex min-h-dvh flex-col items-center gap-8 px-4 pt-12 pb-12 sm:pt-[10vh]">
    <AppLogo
      class="text-2xl"
      tagline
    />
    <UPageCard class="w-full max-w-sm">
      <slot />
    </UPageCard>
  </div>
</template>

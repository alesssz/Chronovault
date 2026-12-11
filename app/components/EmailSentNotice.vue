<script setup lang="ts">
/**
 * "Check your email": what a form becomes once it has sent a link (the reset
 * link on the sign-in page, the confirmation link on an invitation). The icon,
 * title and text in the classes of UAuthForm's header, so it reads as the
 * next step of the form it replaces rather than as a smaller note. Actions
 * (back to the form) go in the slot.
 *
 * The address is two inline blocks, the name and "@domain": each moves to the
 * next line whole, so a narrow line breaks at the @, never at a hyphen, where
 * it read as two addresses. A block is split (anywhere) only when longer than
 * a line. The punctuation after it is inside the second, or a line could
 * start with it.
 */
const props = defineProps<{
  email: string
  /** The sentence up to the address: "If an account exists for". */
  before: string
  /** The mark right after the address: "," or ".". */
  punctuation: string
  /** The rest of the sentence: "we sent it a link to choose a new password." */
  after: string
}>()

const parts = computed(() => {
  const at = props.email.lastIndexOf('@')
  return { name: props.email.slice(0, at), domain: props.email.slice(at) }
})
</script>

<template>
  <div
    class="space-y-6 text-center"
    data-testid="email-sent"
  >
    <div class="flex flex-col">
      <UIcon
        name="i-lucide-mail-check"
        class="mx-auto mb-2 size-8 text-primary"
      />
      <h1 class="text-xl font-semibold text-pretty text-highlighted">
        Check your email
      </h1>
      <p class="mt-1 text-base text-pretty text-muted">
        {{ before }} <span
          class="text-default"
          data-testid="email-sent-address"
        ><span class="inline-block max-w-full break-all">{{ parts.name }}</span><wbr><span class="inline-block max-w-full break-all">{{ parts.domain }}<span class="text-muted">{{ punctuation }}</span></span></span>
        {{ after }}
      </p>
    </div>
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * "Check your email": what a form becomes once it has sent a link (the reset
 * link on the sign-in page, the confirmation link on an invitation), an
 * AuthNotice. Actions (back to the form) go in the slot.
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
  <AuthNotice
    icon="i-lucide-mail-check"
    tone="primary"
    title="Check your email"
    data-testid="email-sent"
  >
    <template #description>
      {{ before }} <span
        class="text-default"
        data-testid="email-sent-address"
      ><span class="inline-block max-w-full break-all">{{ parts.name }}</span><wbr><span class="inline-block max-w-full break-all">{{ parts.domain }}<span class="text-muted">{{ punctuation }}</span></span></span>
      {{ after }}
    </template>
    <slot />
  </AuthNotice>
</template>

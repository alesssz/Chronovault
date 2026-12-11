<script setup lang="ts">
/**
 * The input of a new password (an invitation's account, a reset), for UAuthForm's password field
 * slot, so it keeps the field's label and error. Under the input, attached to it, a line says how
 * hard the password is to guess (app/lib/password-strength.ts): it grows with zxcvbn's score, red
 * while weak, amber when fair, green when strong. Under the line, the rules it must meet
 * (app/lib/password.ts), each ticked as it is met; once all are, the list folds into one line
 * with the strength's name, and a hint while it is not strong.
 *
 * The strength stops nothing (the rules do). zxcvbn-ts loads on this component's first
 * appearance: until then, and while the field is empty, the line stays empty.
 */
import { PASSWORD_RULES } from '~/lib/password'
import { loadStrengthCheck, type StrengthCheck, type StrengthLevel } from '~/lib/password-strength'

const password = defineModel<string | undefined>({ default: undefined })
const props = withDefaults(defineProps<{
  /** The person's own words (name, email), which the password must not hold and which count as guessable. */
  personal?: readonly string[]
}>(), { personal: () => [] })

const icons = useAppConfig().ui.icons
/** The password shown as text (the eye button, as UAuthForm's own fields have it). */
const visible = ref(false)

const typed = computed(() => password.value ?? '')
const rules = computed(() => PASSWORD_RULES.map(rule => ({ ...rule, met: rule.test(typed.value, props.personal) })))
const allMet = computed(() => rules.value.every(rule => rule.met))

const check = shallowRef<StrengthCheck | null>(null)
onMounted(async () => {
  check.value = await loadStrengthCheck()
})
const strength = computed(() => (check.value && typed.value ? check.value(typed.value, props.personal) : null))

const LEVELS: Record<StrengthLevel, { label: string, text: string, fill: string }> = {
  weak: { label: 'Weak', text: 'text-error', fill: 'bg-error' },
  fair: { label: 'Fair', text: 'text-warning', fill: 'bg-warning' },
  strong: { label: 'Strong', text: 'text-success', fill: 'bg-success' },
}
/** How far the line reaches: a quarter per point of zxcvbn's score, a first quarter as soon as something is typed. */
const reach = computed(() => (strength.value ? `${(Math.max(1, strength.value.score) / 4) * 100}%` : '0%'))
</script>

<template>
  <div class="w-full">
    <UInput
      v-model="password"
      :type="visible ? 'text' : 'password'"
      placeholder="••••••••"
      autocomplete="new-password"
      class="w-full"
    >
      <template #trailing>
        <UButton
          color="neutral"
          variant="link"
          size="sm"
          :icon="visible ? icons.eyeOff : icons.eye"
          :aria-label="visible ? 'Hide password' : 'Show password'"
          :aria-pressed="visible"
          @click="visible = !visible"
        />
      </template>
    </UInput>

    <!-- The strength, as the input's bottom edge: drawn over its last pixels, inside its rounded corners -->
    <div
      class="relative mx-px -mt-[3px] h-[3px] overflow-hidden rounded-b-md bg-accented"
      aria-hidden="true"
      data-testid="password-strength"
      :data-level="strength?.level ?? 'none'"
    >
      <span
        class="block h-full transition-[width,background-color] duration-300 motion-reduce:transition-none"
        :class="strength ? LEVELS[strength.level].fill : ''"
        :style="{ width: reach }"
      />
    </div>

    <!-- The rules, each ticked as it is met -->
    <ul
      v-if="!allMet"
      class="mt-2 flex flex-col gap-1 text-sm"
      aria-label="Password rules"
      data-testid="password-rules"
    >
      <li
        v-for="rule in rules"
        :key="rule.id"
        class="flex items-center gap-2 transition-colors"
        :class="rule.met ? 'text-success' : 'text-muted'"
        :data-met="rule.met"
      >
        <UIcon
          :name="rule.met ? 'i-lucide-check' : 'i-lucide-dot'"
          class="size-4 shrink-0"
        />
        {{ rule.label }}<span class="sr-only">: {{ rule.met ? 'met' : 'missing' }}</span>
      </li>
    </ul>

    <!-- Every rule met: one line, with how hard the password is to guess -->
    <div
      v-else
      class="mt-2 flex flex-col gap-0.5 text-sm"
      data-testid="password-summary"
    >
      <p class="flex items-center gap-2">
        <UIcon
          name="i-lucide-shield-check"
          class="size-4 shrink-0 text-success"
        />
        <span>
          All requirements met<template v-if="strength"> · <span class="sr-only">password strength </span><b
            class="font-semibold"
            :class="LEVELS[strength.level].text"
          >{{ LEVELS[strength.level].label }}</b></template>
        </span>
      </p>
      <p
        v-if="strength?.hint && strength.level !== 'strong'"
        class="text-xs text-muted"
      >
        {{ strength.hint }}
      </p>
    </div>
  </div>
</template>

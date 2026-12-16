/**
 * AuthNotice: icon coloured by its tone, title, text (plain or from its slot), actions below;
 * while loading, a spinner and its text only.
 */
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import AuthNotice from '~/components/AuthNotice.vue'

describe('AuthNotice', () => {
  it('shows the title, the text and the actions, the icon in the tone\'s colour', async () => {
    const wrapper = await mountSuspended(AuthNotice, {
      props: { icon: 'i-lucide-circle-alert', tone: 'error', title: 'Could not sign you in', description: 'The link has expired.' },
      slots: { default: () => h('a', 'Back to sign in') },
    })
    expect(wrapper.find('h1').text()).toBe('Could not sign you in')
    expect(wrapper.find('p').text()).toBe('The link has expired.')
    expect(wrapper.find('a').text()).toBe('Back to sign in')
    expect(wrapper.find('.text-error').exists()).toBe(true)
  })

  it('takes richer text from its description slot', async () => {
    const wrapper = await mountSuspended(AuthNotice, {
      props: { icon: 'i-lucide-mail-check', title: 'Check your email' },
      slots: { description: () => h('span', { class: 'address' }, 'anna@example.com') },
    })
    expect(wrapper.find('p .address').text()).toBe('anna@example.com')
  })

  it('while loading, spins and says what it waits for, with no title', async () => {
    const wrapper = await mountSuspended(AuthNotice, { props: { loading: true, description: 'Confirming your account…' } })
    expect(wrapper.find('.animate-spin').exists()).toBe(true)
    expect(wrapper.find('h1').exists()).toBe(false)
    expect(wrapper.text()).toContain('Confirming your account…')
  })
})

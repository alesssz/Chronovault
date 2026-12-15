/**
 * DialogFooter: the way out first, the dialog's own buttons after it, more on the left
 * through `start`; the way out disabled while the dialog works.
 */
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import DialogFooter from '~/components/DialogFooter.vue'

describe('DialogFooter', () => {
  it('puts Cancel before the dialog\'s buttons, and says when it is pressed', async () => {
    const wrapper = await mountSuspended(DialogFooter, { slots: { default: () => h('button', 'Save') } })
    const buttons = wrapper.findAll('button')
    expect(buttons.map(button => button.text())).toEqual(['Cancel', 'Save'])
    await buttons[0]!.trigger('click')
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  it('names the way out as asked, disables it while busy, and puts start on the left', async () => {
    const wrapper = await mountSuspended(DialogFooter, {
      props: { cancelLabel: 'Close', busy: true },
      slots: { start: () => h('button', 'Reset') },
    })
    const buttons = wrapper.findAll('button')
    expect(buttons.map(button => button.text())).toEqual(['Reset', 'Close'])
    expect(buttons[1]!.attributes('disabled')).toBeDefined()
  })
})

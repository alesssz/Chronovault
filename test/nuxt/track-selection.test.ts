/**
 * The library's selection (useTrackSelection, LibrarySelectionBar): ticks kept only on visible
 * tracks, "select all" from empty, partly ticked or full, a long press starting the mode with its
 * track, leaving it unticking all; the bar's count, its actions told to the page, and its actions
 * off while nothing is ticked. The bar is mounted inside UApp, which provides its tooltips' context
 * as it does in the app.
 */
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { UApp } from '#components'
import { useTrackSelection } from '~/composables/useTrackSelection'
import LibrarySelectionBar from '~/components/LibrarySelectionBar.vue'

const tracks = (...ids: string[]) => ids.map(id => ({ id, title: `Track ${id}` }))

describe('useTrackSelection', () => {
  it('ticks all, then none, and shows a partial tick as indeterminate', () => {
    const visible = ref(tracks('a', 'b', 'c'))
    const selection = useTrackSelection(visible)
    expect(selection.selectAllState.value).toBe(false)
    selection.selectedIds.value = ['b']
    expect(selection.selectAllState.value).toBe('indeterminate')
    selection.toggleAll()
    expect(selection.selectedIds.value).toEqual(['a', 'b', 'c'])
    expect(selection.selectAllState.value).toBe(true)
    selection.toggleAll()
    expect(selection.selectedIds.value).toEqual([])
  })

  it('gives the ticked tracks in the order shown, and unticks those a filter hides', async () => {
    const visible = ref(tracks('a', 'b', 'c'))
    const selection = useTrackSelection(visible)
    selection.selectedIds.value = ['c', 'a']
    expect(selection.selectedTracks.value.map(t => t.id)).toEqual(['a', 'c'])
    visible.value = tracks('b', 'c')
    await nextTick()
    expect(selection.selectedIds.value).toEqual(['c'])
  })

  it('starts on a long press with that track ticked once, and unticks all when it ends', () => {
    const visible = ref(tracks('a', 'b'))
    const selection = useTrackSelection(visible)
    selection.selectByLongPress(visible.value[1]!)
    selection.selectByLongPress(visible.value[1]!)
    expect(selection.selecting.value).toBe(true)
    expect(selection.selectedIds.value).toEqual(['b'])
    selection.stopSelecting()
    expect(selection.selecting.value).toBe(false)
    expect(selection.selectedIds.value).toEqual([])
  })

  it('never shows an empty list as all ticked', () => {
    const selection = useTrackSelection(ref(tracks()))
    expect(selection.selectAllState.value).toBe(false)
  })
})

/** The bar with these props, inside UApp. */
function barInApp(props: InstanceType<typeof LibrarySelectionBar>['$props']) {
  return defineComponent({ render: () => h(UApp, null, { default: () => h(LibrarySelectionBar, props) }) })
}

describe('LibrarySelectionBar', () => {
  const props = { count: 2, selectAll: 'indeterminate' as const, playlistMenu: [], sharing: false }

  it('counts the ticked tracks and tells the page which action was pressed', async () => {
    const wrapper = await mountSuspended(barInApp(props))
    expect(wrapper.get('[data-testid="selection-count"]').text()).toBe('2 selected')
    await wrapper.get('[data-testid="bulk-final"]').trigger('click')
    await wrapper.get('[data-testid="bulk-feedback"]').trigger('click')
    await wrapper.get('[data-testid="bulk-delete"]').trigger('click')
    await wrapper.get('[data-testid="selection-close"]').trigger('click')
    const emitted = wrapper.findComponent(LibrarySelectionBar).emitted()
    expect(Object.keys(emitted)).toEqual(expect.arrayContaining(['final', 'feedback', 'delete', 'close']))
  })

  it('turns the actions off while nothing is ticked', async () => {
    const wrapper = await mountSuspended(barInApp({ ...props, count: 0, selectAll: false }))
    for (const id of ['bulk-final', 'bulk-feedback', 'bulk-delete']) {
      expect(wrapper.get(`[data-testid="${id}"]`).attributes('disabled')).toBeDefined()
    }
  })
})

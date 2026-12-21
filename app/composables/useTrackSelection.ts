import type { Ref } from 'vue'

/** What a selection needs of a track. */
interface Selectable {
  id: string
}

/**
 * The library's selection mode: which of the `visible` tracks are ticked, for acting on all of
 * them at once. Only visible tracks stay ticked: a search or filter that hides one unticks it, so
 * an action never touches a track the person cannot see.
 */
export function useTrackSelection<T extends Selectable>(visible: Ref<T[]>) {
  /** Checkboxes are shown. */
  const selecting = ref(false)
  /** Ids of the ticked tracks. */
  const selectedIds = ref<string[]>([])

  watch(visible, (list) => {
    const shown = new Set(list.map(t => t.id))
    selectedIds.value = selectedIds.value.filter(id => shown.has(id))
  })

  /**
   * The ticked ids as a set: looking each track up in the array (`includes`) would
   * cost millions of comparisons after "Select all" on a few thousand tracks, again
   * at every tick.
   */
  const selectedSet = computed(() => new Set(selectedIds.value))
  /** The ticked tracks, in the order they are shown. */
  const selectedTracks = computed(() => visible.value.filter(t => selectedSet.value.has(t.id)))

  /** Every visible track is ticked (drives the "select all" checkbox). */
  const allSelected = computed(() => visible.value.length > 0 && selectedIds.value.length === visible.value.length)

  /**
   * The "select all" checkbox's state: ticked, empty, or partly ticked (a dash)
   * when some tracks are. Nuxt UI's checkbox takes the partial state as its
   * value, 'indeterminate' (it has no `indeterminate` prop).
   */
  const selectAllState = computed<boolean | 'indeterminate'>(() => {
    if (allSelected.value) return true
    return selectedIds.value.length > 0 ? 'indeterminate' : false
  })

  /** "Select all" checkbox: ticks every visible track (from empty or partly ticked), or none. */
  function toggleAll() {
    selectedIds.value = allSelected.value ? [] : visible.value.map(t => t.id)
  }

  /** Leaves selection mode, unticking everything. */
  function stopSelecting() {
    selecting.value = false
    selectedIds.value = []
  }

  /** A long press on a row (touch screens): selection mode on, with that track ticked. */
  function selectByLongPress(track: Selectable) {
    selecting.value = true
    if (!selectedSet.value.has(track.id)) selectedIds.value = [...selectedIds.value, track.id]
  }

  return { selecting, selectedIds, selectedTracks, selectAllState, toggleAll, stopSelecting, selectByLongPress }
}

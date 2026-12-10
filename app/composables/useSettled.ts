import type { AsyncDataRequestStatus } from '#app'

/**
 * True once a request has answered at least once (success or error), and from then on.
 *
 * A list's placeholders belong to its first load only: `status` is `pending` again on every
 * refresh (the page opening, the app back on screen), and a list that is empty on purpose would
 * otherwise swap its empty state for placeholders each time. An entry already in the cache, read
 * by another page or the header, counts as answered.
 */
export function useSettled(status: Ref<AsyncDataRequestStatus>): Readonly<Ref<boolean>> {
  const answered = (value: AsyncDataRequestStatus) => value === 'success' || value === 'error'
  const settled = ref(answered(status.value))
  watch(status, (value) => {
    if (answered(value)) settled.value = true
  })
  return readonly(settled)
}

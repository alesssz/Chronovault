import LeaveDialog from '~/components/LeaveDialog.vue'

/** The question LeaveDialog asks. */
export interface LeaveQuestion {
  /** "Unsaved changes", "Uploads in progress". */
  title: string
  /** What leaving loses. */
  description: string
  /** The button that leaves anyway ("Leave without saving", "Leave"). */
  leaveLabel: string
  /** Offer "Save and leave" too (an editor that can save first). */
  canSave?: boolean
}

/** The answer: save first then leave, leave as it is, or stay on the page. */
export type LeaveAnswer = 'save' | 'leave' | 'stay'

/**
 * Asks before leaving a page while it holds work that leaving would lose
 * (`active`: unsaved changes, uploads on their way).
 *
 * For another page of the app, the question is the app's own dialog
 * (LeaveDialog), not `window.confirm`, whose grey box offers only OK and
 * Cancel and looks like no other question in the app; given `save` (resolves
 * to true once saved, false to stay with the errors shown), it offers "Save
 * and leave" too. Closing the dialog any other way (Esc, a click outside, the
 * Android back button) is "stay".
 *
 * For leaving the app itself (a reload, pull-to-refresh on a phone, closing
 * the tab or the installed app), the browser's own question:
 * `beforeunload` cannot show anything else, nor set its text.
 */
export function useLeaveGuard(
  active: MaybeRefOrGetter<boolean>,
  question: Omit<LeaveQuestion, 'canSave'>,
  save?: () => Promise<boolean>,
): void {
  const overlay = useOverlay()
  onBeforeRouteLeave(async () => {
    if (!toValue(active)) return true
    // A dialog per question, removed once closed: an editor opened many times leaves none behind.
    const dialog = overlay.create(LeaveDialog, { destroyOnClose: true })
    const answer: LeaveAnswer = (await dialog.open({ ...question, canSave: !!save })) ?? 'stay'
    if (answer === 'save') return save!()
    return answer === 'leave'
  })
  useEventListener('beforeunload', (event: BeforeUnloadEvent) => {
    if (toValue(active)) event.preventDefault()
  })
}

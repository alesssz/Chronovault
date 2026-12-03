import type { SentKind } from '~~/shared/types/friend'

/** What Send to… sends: a track, a playlist or a group of versions. */
export interface SendTarget {
  kind: SentKind
  id: string
  title: string
}

/**
 * "Send to…", from a track's menu or a playlist's or group's page: one
 * dialog in the default layout (FriendSendDialog), opened from anywhere
 * with the item to send.
 */
export function useSendToFriends() {
  const target = useState<SendTarget | null>('send-to-friends', () => null)

  /** Opens Send to… for this item. */
  function open(item: SendTarget): void {
    target.value = item
  }

  return { target, open }
}

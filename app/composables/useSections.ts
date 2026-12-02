/**
 * The app's sections (Library, Playlists, Versions: the groups of versions
 * shared for feedback, Friends), listed once for the two places that link
 * them: the header from `md`, the tab bar on phones (AppTabBar).
 *
 * A dot on "Versions" says that friends voted or commented on a group since
 * the owner's last visit to it (useUnseenFeedback); one on "Friends", that an
 * account accepted an invitation and waits for approval (useFriends).
 */
export function useSections() {
  // Which section is active.
  const route = useRoute()
  // New votes and comments on the groups of versions (the dot on "Versions").
  const { unseen } = useUnseenFeedback()
  // Accounts waiting for approval (the dot on "Friends").
  const { waiting } = useFriends()

  /**
   * `active` also covers sub-pages (a track's edit page belongs to Library);
   * `dot` marks a section with something new in it, which `news` names for
   * screen readers.
   */
  return [
    { label: 'Library', to: '/', icon: 'i-lucide-library', active: () => route.path === '/' || route.path.startsWith('/tracks'), dot: () => false, news: '' },
    { label: 'Playlists', to: '/playlists', icon: 'i-lucide-list-music', active: () => route.path.startsWith('/playlists'), dot: () => false, news: '' },
    { label: 'Versions', to: '/versions', icon: 'i-lucide-layers', active: () => route.path.startsWith('/versions'), dot: () => unseen.value.total > 0, news: 'new feedback' },
    { label: 'Friends', to: '/friends', icon: 'i-lucide-users', active: () => route.path.startsWith('/friends'), dot: () => waiting.value > 0, news: 'waiting for approval' },
  ]
}

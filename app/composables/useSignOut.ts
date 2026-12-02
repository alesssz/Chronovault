/**
 * Signing out, from the owner's header and the listener's alike: stops
 * playback (no audio for a signed-out user), ends the session and goes to
 * the sign-in page. A failure (Supabase's answer) leaves the user signed in,
 * with a toast.
 */
export function useSignOut(): () => Promise<void> {
  const supabase = useSupabaseClient()
  const player = usePlayerStore()
  const toast = useToast()

  return async () => {
    player.close()
    const { error } = await supabase.auth.signOut()
    if (error) {
      toast.add({ title: 'Sign-out failed', description: error.message, color: 'error' })
      return
    }
    await navigateTo('/login')
  }
}

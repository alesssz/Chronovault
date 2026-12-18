/**
 * Which pages each role reaches (app/lib/account.ts), and what a listener's
 * Shared with me says before anything is sent.
 */
import { describe, expect, it } from 'vitest'
import { LISTENER_HOME, listenerStatus, redirectForRole } from '~/lib/account'

describe('redirectForRole', () => {
  it('sends a listener from every owner\'s page to Shared with me', () => {
    for (const path of ['/', '/playlists', '/versions/abc', '/friends', '/stats', '/tracks/new', '/nowhere']) {
      expect(redirectForRole('listener', path), path).toBe(LISTENER_HOME)
    }
    expect(redirectForRole('listener', LISTENER_HOME)).toBeNull()
  })

  it('keeps the owner on their pages, and sends them from Shared with me to the library', () => {
    for (const path of ['/', '/playlists', '/friends', '/tracks/1/edit']) expect(redirectForRole('owner', path), path).toBeNull()
    expect(redirectForRole('owner', LISTENER_HOME)).toBe('/')
  })

  it('lets either role open the sign-in flow, invitations, share pages, their profile and the player\'s log', () => {
    for (const path of ['/login', '/confirm', '/reset-password', '/invite/0123', '/t/1', '/p/2', '/profile', '/player-log']) {
      expect(redirectForRole('listener', path), path).toBeNull()
      expect(redirectForRole('owner', path), path).toBeNull()
    }
    // A prefix is not enough.
    expect(redirectForRole('listener', '/invitations')).toBe(LISTENER_HOME)
  })
})

describe('listenerStatus', () => {
  const pending = { name: 'Marco', approved: false }
  const approved = { name: 'Marco', approved: true }

  it('waits while every invitation accepted waits for its owner', () => {
    expect(listenerStatus({ role: 'listener', friendships: [pending] })).toBe('waiting')
    expect(listenerStatus({ role: 'listener', friendships: [pending, pending] })).toBe('waiting')
  })

  it('is empty once an owner approved, or with no invitation at all', () => {
    expect(listenerStatus({ role: 'listener', friendships: [pending, approved] })).toBe('empty')
    expect(listenerStatus({ role: 'listener', friendships: [] })).toBe('empty')
  })
})

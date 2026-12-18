/**
 * Which pages each role reaches (app/lib/account.ts), and what a listener's
 * Shared with me says before anything is sent.
 */
import { describe, expect, it } from 'vitest'
import { LISTENER_HOME, keepsSharedPlayback, listenerStatus, redirectForRole } from '~/lib/account'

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

describe('keepsSharedPlayback', () => {
  it('keeps the music on another share page, for anyone', () => {
    for (const role of ['listener', 'owner', null] as const) {
      expect(keepsSharedPlayback(role, '/p/2'), String(role)).toBe(true)
      expect(keepsSharedPlayback(role, '/t/1'), String(role)).toBe(true)
    }
  })

  it('keeps it on a listener\'s own pages, where their layout has the player bar', () => {
    for (const path of [LISTENER_HOME, '/profile', '/player-log']) expect(keepsSharedPlayback('listener', path), path).toBe(true)
  })

  it('stops it on the sign-in pages, and for an owner or a visitor leaving the share pages', () => {
    for (const path of ['/login', '/invite/0123']) expect(keepsSharedPlayback('listener', path), path).toBe(false)
    for (const path of ['/', LISTENER_HOME, '/profile']) expect(keepsSharedPlayback('owner', path), path).toBe(false)
    expect(keepsSharedPlayback(null, '/login')).toBe(false)
  })
})

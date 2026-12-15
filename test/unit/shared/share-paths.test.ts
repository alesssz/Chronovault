/**
 * The share pages' addresses: built alike for tracks and playlists, and recognised exactly
 * (Vercel Web Analytics counts only them, and the Statistics page queries those paths).
 */
import { describe, expect, it } from 'vitest'
import { isSharePagePath, sharePagePath } from '~~/shared/utils/share-paths'

const TRACK = '22222222-2222-4222-8222-222222222222'
const PLAYLIST = '33333333-3333-4333-8333-333333333333'

describe('sharePagePath', () => {
  it('builds a track\'s page and a playlist\'s', () => {
    expect(sharePagePath('track', TRACK)).toBe(`/t/${TRACK}`)
    expect(sharePagePath('playlist', PLAYLIST)).toBe(`/p/${PLAYLIST}`)
  })
})

describe('isSharePagePath', () => {
  it('accepts what sharePagePath builds', () => {
    expect(isSharePagePath(sharePagePath('track', TRACK))).toBe(true)
    expect(isSharePagePath(sharePagePath('playlist', PLAYLIST))).toBe(true)
  })

  it('rejects the private app pages and anything else', () => {
    for (const path of ['/', '/playlists', '/playlists/abc', '/tracks/abc/edit', '/stats', '/login', '/t/', '/t/abc/extra', '/x/abc']) {
      expect(isSharePagePath(path), path).toBe(false)
    }
  })
})

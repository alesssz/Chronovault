/**
 * Shared Zod schemas (client forms and API bodies): trimming, nulls, limits (a track's duration
 * among them, below what its column holds), duplicates, and the NUL character refused in every text.
 */
import { describe, expect, it } from 'vitest'
import { trackCreateSchema, trackMetadataSchema, trackUpdateSchema } from '~~/shared/schemas/track'
import { playlistCreateSchema, playlistListQuerySchema, playlistTracksSchema, playlistUpdateSchema } from '~~/shared/schemas/playlist'
import { analyticsQuerySchema } from '~~/shared/schemas/analytics'
import { playRecordSchema, versionVoteSchema, voterQuerySchema } from '~~/shared/schemas/feedback'
import { friendNameSchema, invitationCodeSchema, sendItemSchema } from '~~/shared/schemas/friend'
import { profileUpdateSchema } from '~~/shared/schemas/profile'

/** A valid edit form, with spaces and empty texts the schema must normalize. */
const validMetadata = {
  title: '  Night  ',
  composers: '',
  genreId: null,
  subgenreId: null,
  year: 2026,
  album: 'Album',
  description: '',
  sunoPrompt: 'lo-fi, piano',
  mastered: false,
  visibility: 'private' as const,
  status: 'final' as const,
  lyrics: '',
  lyricsSynced: null,
  lyricsGlossary: [],
}

describe('text with a NUL character (U+0000)', () => {
  it('is refused in every text field: titles, optional texts, synced lines, votes', () => {
    // A text Postgres cannot store.
    const nul = 'a\u0000b'
    expect(trackUpdateSchema.safeParse({ title: nul }).success).toBe(false)
    expect(trackUpdateSchema.safeParse({ lyrics: nul }).success).toBe(false)
    expect(trackUpdateSchema.safeParse({ lyricsSynced: [{ time: 1, text: nul }] }).success).toBe(false)
    expect(trackUpdateSchema.safeParse({ lyricsGlossary: [{ term: nul, language: '', translation: 'x', note: '' }] }).success).toBe(false)
    expect(playlistCreateSchema.safeParse({ title: nul }).success).toBe(false)
    expect(versionVoteSchema.safeParse({ voterId: crypto.randomUUID(), trackId: crypto.randomUUID(), comment: nul }).success).toBe(false)
    // Any other character is fine.
    expect(trackUpdateSchema.safeParse({ title: 'a\u0001b ♪' }).success).toBe(true)
  })
})

describe('trackMetadataSchema', () => {
  it('trims whitespace and turns empty texts into null', () => {
    const data = trackMetadataSchema.parse(validMetadata)
    expect(data.title).toBe('Night')
    expect(data.composers).toBeNull()
    expect(data.description).toBeNull()
    expect(data.lyrics).toBeNull()
    expect(data.sunoPrompt).toBe('lo-fi, piano')
  })

  it('requires a title', () => {
    const result = trackMetadataSchema.safeParse({ ...validMetadata, title: '   ' })
    expect(result.success).toBe(false)
  })

  it('validates year and visibility', () => {
    expect(trackMetadataSchema.safeParse({ ...validMetadata, year: 999 }).success).toBe(false)
    expect(trackMetadataSchema.safeParse({ ...validMetadata, year: 2026.5 }).success).toBe(false)
    expect(trackMetadataSchema.safeParse({ ...validMetadata, visibility: 'secret' }).success).toBe(false)
  })

  it('validates synced lines', () => {
    expect(trackMetadataSchema.safeParse({ ...validMetadata, lyricsSynced: [{ time: 1, text: 'ok' }] }).success).toBe(true)
    expect(trackMetadataSchema.safeParse({ ...validMetadata, lyricsSynced: [{ time: -1, text: 'no' }] }).success).toBe(false)
  })

  it('trims the glossary\'s entries, an empty language or note becoming null', () => {
    const data = trackMetadataSchema.parse({
      ...validMetadata,
      lyricsGlossary: [{ term: ' *wulfaz ', language: '  ', translation: ' wolf ', note: '' }],
    })
    expect(data.lyricsGlossary).toEqual([{ term: '*wulfaz', language: null, translation: 'wolf', note: null }])
  })

  it('needs a word and its translation in every glossary entry, and at most 100 entries', () => {
    const entry = { term: 'rex', language: 'Latin', translation: 'king', note: '' }
    expect(trackMetadataSchema.safeParse({ ...validMetadata, lyricsGlossary: [{ ...entry, term: ' ' }] }).success).toBe(false)
    expect(trackMetadataSchema.safeParse({ ...validMetadata, lyricsGlossary: [{ ...entry, translation: '' }] }).success).toBe(false)
    expect(trackMetadataSchema.safeParse({ ...validMetadata, lyricsGlossary: Array(100).fill(entry) }).success).toBe(true)
    expect(trackMetadataSchema.safeParse({ ...validMetadata, lyricsGlossary: Array(101).fill(entry) }).success).toBe(false)
  })
})

describe('trackCreateSchema', () => {
  /** The technical fields of a valid upload. */
  const base = {
    id: '22222222-2222-4222-8222-222222222222',
    title: 'Track',
    audioPath: 'user/track.mp3',
    mimeType: 'audio/mpeg',
    sizeBytes: 1024,
  }

  it('accepts the bare minimum', () => {
    expect(trackCreateSchema.safeParse(base).success).toBe(true)
  })

  it('rejects non-audio MIME types, empty files and out-of-range peaks', () => {
    expect(trackCreateSchema.safeParse({ ...base, mimeType: 'image/png' }).success).toBe(false)
    expect(trackCreateSchema.safeParse({ ...base, sizeBytes: 0 }).success).toBe(false)
    expect(trackCreateSchema.safeParse({ ...base, peaks: [0.5, 1.2] }).success).toBe(false)
  })

  it('rejects non-UUID ids', () => {
    expect(trackCreateSchema.safeParse({ ...base, id: 'abc' }).success).toBe(false)
  })

  it('bounds the duration below what its column holds (a 400, not the database\'s 500)', () => {
    expect(trackCreateSchema.safeParse({ ...base, durationSeconds: 183.4 }).success).toBe(true)
    // Past what the `real` column holds: the database would refuse it (22003) with a 500.
    expect(trackCreateSchema.safeParse({ ...base, durationSeconds: 1e39 }).success).toBe(false)
  })
})

describe('trackUpdateSchema', () => {
  it('accepts partial updates', () => {
    expect(trackUpdateSchema.parse({ mastered: true })).toEqual({ mastered: true })
  })

  it('accepts removing the cover', () => {
    expect(trackUpdateSchema.parse({ coverPath: null })).toEqual({ coverPath: null })
  })

  it('rejects an empty body', () => {
    expect(trackUpdateSchema.safeParse({}).success).toBe(false)
  })
})

describe('playlist schemas', () => {
  const A = 'a1111111-1111-4111-8111-111111111111'
  const B = 'a2222222-2222-4222-8222-222222222222'

  it('accepts an ordered list of distinct track ids', () => {
    expect(playlistTracksSchema.parse({ trackIds: [B, A] }).trackIds).toEqual([B, A])
  })

  it('rejects a track listed twice and ids that are not UUIDs', () => {
    expect(playlistTracksSchema.safeParse({ trackIds: [A, A] }).success).toBe(false)
    expect(playlistTracksSchema.safeParse({ trackIds: ['nope'] }).success).toBe(false)
  })

  it('a new playlist needs a title; empty descriptions become null', () => {
    expect(playlistCreateSchema.safeParse({ title: '  ' }).success).toBe(false)
    expect(playlistUpdateSchema.parse({ description: '' })).toEqual({ description: null })
    expect(playlistUpdateSchema.safeParse({}).success).toBe(false)
  })

  it('a playlist is created as a playlist or a group of versions, nothing else', () => {
    expect(playlistCreateSchema.parse({ title: 'Rain', purpose: 'versions' }).purpose).toBe('versions')
    expect(playlistCreateSchema.parse({ title: 'Rain' }).purpose).toBeUndefined()
    expect(playlistCreateSchema.safeParse({ title: 'Rain', purpose: 'album' }).success).toBe(false)
  })

  it('the purpose cannot change after creation', () => {
    // PATCH bodies ignore unknown keys: `purpose` never reaches the update.
    expect(playlistUpdateSchema.parse({ title: 'Rain', purpose: 'versions' })).toEqual({ title: 'Rain' })
  })

  it('lists curated playlists unless the groups of versions are asked for', () => {
    expect(playlistListQuerySchema.parse({}).purpose).toBe('playlist')
    expect(playlistListQuerySchema.parse({ purpose: 'versions' }).purpose).toBe('versions')
    expect(playlistListQuerySchema.safeParse({ purpose: 'album' }).success).toBe(false)
  })
})

describe('analyticsQuerySchema', () => {
  it('accepts the two periods (query strings) and defaults to 30 days', () => {
    expect(analyticsQuerySchema.parse({ days: '7' })).toEqual({ days: 7 })
    expect(analyticsQuerySchema.parse({})).toEqual({ days: 30 })
  })

  it('rejects any other period', () => {
    expect(analyticsQuerySchema.safeParse({ days: '90' }).success).toBe(false)
  })
})

describe('feedback schemas', () => {
  // Ids of a track, a playlist and a browser.
  const TRACK = '11111111-1111-4111-8111-111111111111'
  const LIST = '22222222-2222-4222-8222-222222222222'
  const BROWSER = '33333333-3333-4333-8333-333333333333'

  it('a play: no playlist and not completed unless said', () => {
    expect(playRecordSchema.parse({ trackId: TRACK, listenerId: BROWSER }))
      .toEqual({ trackId: TRACK, playlistId: null, listenerId: BROWSER, completed: false })
    expect(playRecordSchema.parse({ trackId: TRACK, playlistId: LIST, listenerId: BROWSER, completed: true }).playlistId).toBe(LIST)
  })

  it('a play needs real ids', () => {
    expect(playRecordSchema.safeParse({ trackId: 'nope', listenerId: BROWSER }).success).toBe(false)
    expect(playRecordSchema.safeParse({ trackId: TRACK }).success).toBe(false)
  })

  it('a vote: name and comment optional, trimmed, empty ones become null', () => {
    expect(versionVoteSchema.parse({ voterId: BROWSER, trackId: TRACK }))
      .toEqual({ voterId: BROWSER, trackId: TRACK, name: null, comment: null })
    expect(versionVoteSchema.parse({ voterId: BROWSER, trackId: TRACK, name: '  Ada ', comment: '' }))
      .toMatchObject({ name: 'Ada', comment: null })
  })

  it('a vote refuses a name or comment over the limits', () => {
    expect(versionVoteSchema.safeParse({ voterId: BROWSER, trackId: TRACK, name: 'x'.repeat(61) }).success).toBe(false)
    expect(versionVoteSchema.safeParse({ voterId: BROWSER, trackId: TRACK, comment: 'x'.repeat(1001) }).success).toBe(false)
  })

  it('whose vote: a browser id', () => {
    expect(voterQuerySchema.safeParse({ voter: BROWSER }).success).toBe(true)
    expect(voterQuerySchema.safeParse({ voter: 'me' }).success).toBe(false)
  })
})

describe('friend schemas', () => {
  it('a friend\'s name: trimmed, required, at most 60 characters', () => {
    expect(friendNameSchema.parse({ name: '  Marco ' })).toEqual({ name: 'Marco' })
    expect(friendNameSchema.safeParse({ name: '   ' }).success).toBe(false)
    expect(friendNameSchema.safeParse({ name: 'x'.repeat(61) }).success).toBe(false)
    expect(friendNameSchema.safeParse({ name: 'x'.repeat(60) }).success).toBe(true)
  })

  it('an invitation code: 32 lowercase hex characters', () => {
    expect(invitationCodeSchema.safeParse('0123456789abcdef0123456789abcdef').success).toBe(true)
    expect(invitationCodeSchema.safeParse('0123456789ABCDEF0123456789ABCDEF').success).toBe(false)
    expect(invitationCodeSchema.safeParse('0123456789abcdef').success).toBe(false)
    expect(invitationCodeSchema.safeParse('11111111-1111-4111-8111-111111111111').success).toBe(false)
  })
})

describe('profile schema', () => {
  it('a name: trimmed, required, at most 60 characters', () => {
    expect(profileUpdateSchema.parse({ name: '  Anna ' })).toEqual({ name: 'Anna' })
    expect(profileUpdateSchema.safeParse({ name: '  ' }).success).toBe(false)
    expect(profileUpdateSchema.safeParse({ name: 'x'.repeat(61) }).success).toBe(false)
  })

  it('a tagline: one line, at most 80 characters, emptied to null; a bio: at most 1000, lines allowed', () => {
    expect(profileUpdateSchema.parse({ tagline: '  History in music ' })).toEqual({ tagline: 'History in music' })
    expect(profileUpdateSchema.parse({ tagline: ' ', bio: '' })).toEqual({ tagline: null, bio: null })
    expect(profileUpdateSchema.safeParse({ tagline: 'two\nlines' }).success).toBe(false)
    expect(profileUpdateSchema.safeParse({ tagline: 'x'.repeat(81) }).success).toBe(false)
    expect(profileUpdateSchema.parse({ bio: 'Songs.\nAnd crowns.' })).toEqual({ bio: 'Songs.\nAnd crowns.' })
    expect(profileUpdateSchema.safeParse({ bio: 'x'.repeat(1000) }).success).toBe(true)
    expect(profileUpdateSchema.safeParse({ bio: 'x'.repeat(1001) }).success).toBe(false)
  })

  it('a picture\'s path, or null to remove it; at least one change', () => {
    expect(profileUpdateSchema.parse({ picturePath: null })).toEqual({ picturePath: null })
    expect(profileUpdateSchema.parse({ name: 'Anna', picturePath: 'u/p.webp' })).toEqual({ name: 'Anna', picturePath: 'u/p.webp' })
    expect(profileUpdateSchema.safeParse({}).success).toBe(false)
  })
})

describe('send schema', () => {
  const FRIEND = '11111111-1111-4111-8111-111111111111'
  const ITEM = '22222222-2222-4222-8222-222222222222'

  it('one track or one playlist, to at least one friend', () => {
    expect(sendItemSchema.safeParse({ friendIds: [FRIEND], trackId: ITEM }).success).toBe(true)
    expect(sendItemSchema.safeParse({ friendIds: [FRIEND], playlistId: ITEM }).success).toBe(true)
    expect(sendItemSchema.safeParse({ friendIds: [FRIEND], trackId: ITEM, playlistId: ITEM }).success).toBe(false)
    expect(sendItemSchema.safeParse({ friendIds: [FRIEND] }).success).toBe(false)
    expect(sendItemSchema.safeParse({ friendIds: [], trackId: ITEM }).success).toBe(false)
    expect(sendItemSchema.safeParse({ friendIds: ['not-an-id'], trackId: ITEM }).success).toBe(false)
  })
})

/**
 * Which migrations the local database still lacks (scripts/lib/local-migrations.mjs): the
 * comparison between the folder's files and the versions the database records.
 */
import { describe, expect, it } from 'vitest'
import { pendingMigrations } from '../../../scripts/lib/local-migrations.mjs'

const FILES = [
  '20261204000000_friend_items.sql',
  '20261208000000_shared_playlist_subgenres.sql',
  '20261207000000_friend_share_links.sql',
]

describe('pendingMigrations', () => {
  it('lists the files whose version is not applied, in order', () => {
    expect(pendingMigrations(FILES, ['20261204000000'])).toEqual([
      '20261207000000_friend_share_links.sql',
      '20261208000000_shared_playlist_subgenres.sql',
    ])
  })

  it('is empty when every file is applied, versions the folder lacks aside', () => {
    expect(pendingMigrations(FILES, ['20261204000000', '20261207000000', '20261208000000', '20261209000000'])).toEqual([])
  })

  it('ignores what is not a migration', () => {
    expect(pendingMigrations(['.gitkeep', 'README.md', 'notes.sql', '20261204000000_friend_items.sql'], [])).toEqual([
      '20261204000000_friend_items.sql',
    ])
  })
})

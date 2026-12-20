# 9. API reference

All routes live in `server/api/`. **Auth:** every route requires a session cookie of an **owner** (`401` without one, also for a token that does not verify; `403` for a listener's, [8.5](08-data-model-and-security.md#85-security-guarantees); `503` if Auth cannot be reached to check it), except `/api/health`, `/api/keepalive` (Vercel Cron's secret instead, [13.7](13-deployment.md#137-keeping-supabase-awake)), `/api/plays`, `/api/shared/**`, `GET /api/invitations/:code` (the link's code is the permission) and `/api/stream` (its signed address is the permission: a cast device has no session). `/api/me`, `/api/shared-with-me` and `POST /api/invitations/:code/accept` take any session, a listener's too. **Errors:** JSON `{ statusCode, message }`; validation errors are `400` with per-field `data.issues` (a NUL character, U+0000, in any text is one of them: Postgres cannot store it); a malformed id in the path, invalid JSON and the services' own refusals are `400` with a message only; an item that is missing, private or someone else's is always `404`; the anonymous writes past their caps are `429` (`Limit reached`). Every answer is `Cache-Control: no-store`, except the covers (below). Types: `shared/types/*.ts`; request bodies: `shared/schemas/*.ts`.

**Tracks, genres and subgenres**

| Method | Path | Body | Response |
|---|---|---|---|
| `GET` | `/api/health` | | `{ status, time }` (public) |
| `GET` | `/api/keepalive` | | `{ status, time }`: one tiny database query, called daily by Vercel Cron with `Authorization: Bearer <CRON_SECRET>` ([13.7](13-deployment.md#137-keeping-supabase-awake)); `401` without it; `500` when the database does not answer, or on Vercel without `CRON_SECRET` |
| `GET` | `/api/tracks` | | `LibraryTrack[]` (`TrackSummary` and the curated playlists holding it, `playlistIds`), newest first |
| `GET` | `/api/tracks/metadata` | | `TrackMetadata[]`: every editable field of every track, description, Suno prompt, lyrics and glossary included, and whether it has synced lyrics (the metadata and glossary exports and imports, [7.18](07-data-flows.md#718-exporting-and-importing-metadata)) |
| `POST` | `/api/tracks/upload-url` | `{ trackId, extension, mimeType, sizeBytes }` | `AudioUploadTarget` (PUT URL, 1 hour, signed for the declared size and type: another file gets `403` from the storage); `409` when the id is already registered (its file is never overwritten) |
| `POST` | `/api/tracks` | `trackCreateSchema` | `201 TrackDetail`; safe to repeat: the same registration again answers `201` with the track already there; `409` when the id is registered with another file, and for the one of two identical registrations at the same moment that loses the race (the track is there: the other one registered it, and the file is kept); `400` when a path is not exactly `<userId>/<trackId>.<ext>` (cover: `.webp`), when the file is not in storage yet, or when its size differs from `sizeBytes` (the file is then deleted) |
| `GET` | `/api/tracks/:id` | | `TrackDetail` |
| `PATCH` | `/api/tracks/:id` | any non-empty subset of `trackMetadataSchema`, `coverPath` (exactly `<userId>/<trackId>.webp`; `null` removes the cover and its file), `syncNeedsReview: false` ("Sync checked" after a replaced audio; only `false`) | `TrackDetail`; a new `genreId` without `subgenreId` clears the old subgenre; emptying `lyricsSynced` (`null` or `[]`) clears `syncNeedsReview`; `400` for a subgenre that is not the genre's, or someone else's |
| `DELETE` | `/api/tracks/:id` | | `204` |
| `GET` | `/api/tracks/:id/playback` | | `PlaybackSource { url, expiresAt }` (6 hours) |
| `POST` | `/api/tracks/:id/audio/upload-url` | `{ extension, mimeType, sizeBytes }` | `AudioUploadTarget` for the file that will replace the track's audio ([7.19](07-data-flows.md#719-replacing-a-tracks-audio)): a new key `<userId>/<trackId>.<revision>.<ext>` next to the current file (PUT URL, 1 hour, signed for the declared size and type); `404` when the track is not the user's |
| `PUT` | `/api/tracks/:id/audio` | `{ audioPath, mimeType, sizeBytes, durationSeconds?, peaks? }` | `TrackDetail` on the new file, everything else unchanged (synced lyrics flagged `syncNeedsReview`); the old file is deleted. `400` when the path is not a replacement of this track, is the current one, or the file is missing or of another size (then deleted); `404`; `409` when another replace moved the track first (this file is deleted) |
| `GET` | `/api/genres` | | `Genre[]`: the fixed list, each with its `subgenres` (`{ id, genreId, name, custom }`, built-in and the user's own), by name |
| `POST` | `/api/genres/:id/subgenres` | `{ name }` | `Subgenre`: a custom subgenre under the genre (the genre's existing one, built-in or own, if the name is taken); `404` unknown genre; `409` a name incoherent with the genre, the reason as message ("Thrash Metal belongs to Metal", "Jazz is a genre, not a subgenre"). Genres themselves cannot be created |
| `PATCH` | `/api/subgenres/:id` | `{ name }` | `Subgenre`: one of the user's own, renamed (it stays in its genre; its tracks show the new name); `403` a built-in subgenre; `404` unknown, or another user's; `409` a name its genre already has ("Metal already has Thrash Metal") or one incoherent with it, the reason as message |
| `DELETE` | `/api/subgenres/:id` | | `204`: one of the user's own deleted, its tracks keeping their genre without a subgenre; `403` a built-in subgenre; `404` unknown, or another user's |
| `GET` | `/api/storage` | | `StorageReport`: usage (audio, covers) and orphaned files |
| `DELETE` | `/api/storage/orphans` | | `StorageCleanupResult`: deletes the orphans older than the minimum age |

**Covers** (images, cached by the browser for a year: `Cache-Control: private, max-age=31536000, immutable`)

| Method | Path | Response |
|---|---|---|
| `GET` | `/api/covers/tracks/:id?v=…` | The track's cover (WebP); `404` without a cover or for someone else's track |
| `GET` | `/api/covers/playlists/:id?v=…` | The playlist's custom cover (WebP); `404` without one |

The addresses come ready-made in `coverUrl` and `mosaic` of the track and playlist responses; `v` only changes the URL when the item changes.

**Playlists** (and groups of versions: the same routes, told apart by `purpose`)

| Method | Path | Body | Response |
|---|---|---|---|
| `GET` | `/api/playlists?purpose=playlist\|versions` | | `PlaylistSummary[]` of that purpose (default `playlist`), newest first; `400` for another value |
| `POST` | `/api/playlists` | `{ title, purpose?, description?, visibility?, trackIds? }` (`purpose` fixed from then on) | `201 PlaylistDetail`; `404` when a track is not the user's, and then no playlist is kept |
| `GET` | `/api/playlists/:id` | | `PlaylistDetail` |
| `PATCH` | `/api/playlists/:id` | any non-empty subset of `{ title, description, visibility, coverPath }` (`coverPath` exactly `<userId>/playlists/<playlistId>.webp`; `null` removes it and its file); `purpose` cannot change | `PlaylistDetail` |
| `DELETE` | `/api/playlists/:id` | | `204` (tracks stay in the library) |
| `PUT` | `/api/playlists/:id/tracks` | `{ trackIds }` (full ordered list, each id once, at most 1000) | `PlaylistDetail`; `404` when a track is not the user's (missing or someone else's), nothing written |
| `POST` | `/api/playlists/:id/tracks` | `{ trackIds }` (to append; each id once, at most 1000) | `PlaylistDetail`; `404` when a track is not the user's, `400` when the playlist would pass 1000 tracks; nothing written either way |
| `GET` | `/api/playlists/:id/feedback` | | `VersionFeedback`: voting open, votes and plays per version, comments; `404` unless a group of versions |
| `POST` | `/api/playlists/:id/feedback/seen` | `{ at? }` (the `asOf` of the feedback on screen) | `204`: the group's feedback up to `at` is no longer new (never beyond now, never back); `404` unless the user's |
| `GET` | `/api/feedback/unseen` | | `UnseenFeedback`: new votes in total and per group, since the owner's last visit to each |

**Friends** ([7.20](07-data-flows.md#720-friends-and-invitations)): the owner's

| Method | Path | Body | Response |
|---|---|---|---|
| `GET` | `/api/friends` | | `Friend[]`, newest first: `status` `invited` · `waiting` · `joined`, the address of the account that accepted, the code of the link waiting to be accepted (`invitationCode`) and until when it works |
| `POST` | `/api/friends` | `{ name }` (1–60) | `201 Friend`: the link is `/invite/<invitationCode>`, valid 7 days |
| `PATCH` | `/api/friends/:id` | `{ name }` | `Friend` |
| `DELETE` | `/api/friends/:id` | | `204`; the account that joined, if any, is left a listener with nothing |
| `POST` | `/api/friends/:id/invitation` | | `Friend` with a new link, replacing any unspent one; a joined friend keeps their account until it is accepted |
| `POST` | `/api/friends/:id/approve` | | `Friend` `joined`; `409` while nobody has accepted the link |
| `POST` | `/api/friends/:id/refuse` | | `Friend` `invited` again, the account untied (a new link is needed); `409` while nobody has accepted, or once approved |
| `GET` | `/api/friends/items` | `FriendItem[]`: everything the owner sent, newest first (`friendId`, `kind`, `itemId`, title, `sentAt`) |
| `POST` | `/api/friends/items` | Body `{ friendIds, trackId \| playlistId }` (`sendItemSchema`, 1–50 friends): sends one item to joined friends; one already sent stays as it is. `201` → the item's `FriendItem[]`; `404` a friend or item that is not the owner's; `409` a friend who has not joined |
| `DELETE` | `/api/friends/items/:id` | Unsends one item: `204`; `404` one that is not the owner's |

Each answers `404` for another owner's friend.

**Accounts and invitations** (any session; the invitation itself without one)

| Method | Path | Response |
|---|---|---|
| `GET` | `/api/me` | `Account { role, name, tagline, bio, pictureUrl, ownPicture, memberSince, friendships }`: `owner` or `listener`; the account's card as friends see it (`pictureUrl` an uploaded picture's public address, a Google account's own picture, or null for the app's default picture; `ownPicture` true for an uploaded one) and when it was made; for a listener, each owner who invited them: the owner's name for them, whether they approved, and the owner (`Person { name, tagline, bio, pictureUrl }`) |
| `PATCH` | `/api/me` | Owner only. Body `{ name?, tagline?, bio?, picturePath? }` (`profileUpdateSchema`, at least one): the name friends see (1–60, trimmed), the tagline (up to 80, one line) and the bio (up to 1000), each emptied to none, and an uploaded picture's path (`<own id>/<uuid>.webp` in the `avatars` bucket, uploaded by the browser first; `null` removes it). The picture replaced is deleted. → `Account`; `400` an invalid text or a picture that is not the owner's |
| `GET` | `/api/me/library` | Owner only. `LibrarySummary { tracks, playlists, groups, friends, latest }`: counts, and the last 3 tracks uploaded (`TrackSummary[]`), for the profile |
| `GET` | `/api/shared-with-me` | Any session. `SharedWithMeItem[]`: what owners sent the signed-in account, newest first (`kind` track, playlist or versions, `itemId` for `/t/` or `/p/`, title, a track's composers and length, a playlist's size, a signed cover, `canShare`: not private, so the friend may pass on its link, `from`: the owner's `Person`); empty for an owner or an account no owner approved |
| `GET` | `/api/invitations/:code` | `Invitation { name, owner }` (public): the friend's name, and who invited them (`Person`, as for `/api/me`); `404` for an unknown, expired or spent code alike, `400` for one that is not 32 hex characters |
| `POST` | `/api/invitations/:code/accept` | `204`: the signed-in listener's account is tied to the friend, waiting for approval, and the code spent; `401` without a session, `403` for an owner, `404` unknown, expired or spent, `409` an account already another friend of the same owner |

**Statistics**

| Method | Path | Response |
|---|---|---|
| `GET` | `/api/analytics?days=7` or `?days=30` | `AnalyticsReport`: totals, per day, per item, referrers, countries, devices (default 30 days; `400` for other values; `502` when Vercel Analytics fails) |
| `GET` | `/api/analytics/plays?days=7` or `?days=30` | `PlaysReport`: visitors' plays in total, per day and per share page, and the user's own plays apart (default 30 days; `400` for other values) |

**Public (no sign-in)**

| Method | Path | Response |
|---|---|---|
| `GET` | `/api/shared/:id` | `SharedTrack` (shareable fields: never the storage key; `canShare`: sent to the signed-in friend and not private) |
| `GET` | `/api/shared/:id/playback` | `PlaybackSource` (the page's player) |
| `GET` | `/api/shared/:id/cover` | `302` to a fresh signed cover URL |
| `GET` | `/api/shared/playlists/:id` | `SharedPlaylist` (all tracks, shareable fields; `canShare` for the playlist and for each track, true only for a friend it was sent to) |
| `GET` | `/api/shared/playlists/:id/tracks/:trackId/playback` | `PlaybackSource`, only for tracks of that playlist |
| `GET` · `HEAD` | `/api/stream?k=&e=&s=` | The address in every `PlaybackSource`: `HEAD` → `200` with type and size, `GET` → `302` to a presigned GET; `400` when a part of the address is missing, `403` unless signed by the server and unexpired, `404` (`HEAD`) when the file is gone, `405` for any other method; readable from any origin (`Access-Control-Allow-Origin: *`), for cast devices ([7.7](07-data-flows.md#77-expired-streaming-urls)) |
| `GET` | `/api/shared/playlists/:id/cover` | `302` to the custom cover, or the first track cover |
| `POST` | `/api/plays` | Body `{ trackId, playlistId?, listenerId, completed? }` → `204`; `404` where the caller cannot listen to that track; `429` for a new visitor of a track that already has 100 today |
| `GET` · `PUT` · `DELETE` | `/api/shared/playlists/:id/vote` | `VersionVoteState` (voting open, owner or not, this browser's pick): `GET` and `DELETE` take `?voter=<browser id>`, `PUT` takes `{ voterId, trackId, name?, comment? }`; `403` for the owner, `404` unless a shared group (or a version of it), `409` once a version is final, `429` for a new voter once the group has 50 votes |

---

← [8. Data model and security](08-data-model-and-security.md) · [Contents](../README.md#documentation) · [10. Configuration](10-configuration.md) →

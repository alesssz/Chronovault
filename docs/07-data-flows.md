# 7. Data flows

Every flow below names the files involved, so it can be followed in the code.

## 7.1 Authentication and route protection

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Supabase Auth
  participant N as Nuxt server
  participant DB as Postgres
  B->>A: signInWithPassword / signInWithIdToken / signInWithOAuth (login.vue, invite/[code].vue)
  A-->>B: session: access token (JWT) + refresh token
  Note over B: @nuxtjs/supabase stores the session in cookies<br/>and refreshes the access token before it expires
  B->>N: GET /api/tracks (cookies sent automatically)
  N->>N: requireAuth(): verify the JWT, read `sub` (user id)
  N->>DB: the user's role (profiles), with the user's JWT
  N->>DB: query with the user's JWT → RLS applies
  DB-->>N: only the user's rows
  N-->>B: 200 JSON · 401 without a valid session · 403 for a listener (503 if Auth is unreachable)
```

- **Route protection.** The `@nuxtjs/supabase` middleware sends signed-out users to `/login` and remembers the requested page in a cookie; after sign-in, `login.vue` and `confirm.vue` go back there (`useSignedInRedirect`, built on `useSupabaseCookieRedirect`; a saved path that matches no page, such as a stale `/sw.js`, falls back to the library). Public pages (`/t/*`, `/p/*`) are excluded, and so are `/reset-password`, which gets its session from the email's link, and `/invite/*`, which greets a friend before they have an account. Signed in, `middleware/role.global.ts` shows each role its own pages (`lib/account.ts`): it reads the account once per session (`useAccount`, `GET /api/me`, kept under the user's id so another sign-in reads it again) and sends a listener from every page to **Shared with me** (`/shared`), `/` included, so the installed app opens there; an owner sent to `/shared` goes to the library. The sign-in flow, invitations and share pages are open to both.
- **No sign-up form.** A friend's account is made from an invitation, by Google or with an email and a password ([7.20](#720-friends-and-invitations)); the owner's is made in the Supabase dashboard ([13.4](13-deployment.md#134-after-the-first-deploy)). The sign-in page says to ask for an invitation instead. **Confirm email** is on, locally as in production: a password account signs in only once the emailed link has confirmed its address. Locally sign-ups are open (the sign-up hook is off), which is how the end-to-end tests make their accounts (through Supabase Auth's sign-up endpoint, `createAccount` in `test/e2e/helpers.ts`), confirmed as they are made by a trigger installed for the run (`test/e2e/test-owners.ts`).
- **Owners and listeners.** Every new account is a **listener**: the database gives it a profile with that role as the user is made (`profiles`, [8.5](08-data-model-and-security.md#85-security-guarantees)), and only an owner uses the routes that take a session or writes anything. The accounts made before the role existed are owners. A listener becomes a friend of an owner through an invitation ([7.20](#720-friends-and-invitations)); their app is Shared with me alone (`pages/shared.vue`, layout `listener`: the logo and the account's picture, opening its menu with the theme, 7.21, and the player bar while music started on a share page plays, 7.14), never the owner's header, whose dots read a library they have not. Supabase's *Before User Created* hook (`hook_before_user_created`, switched on in production with sign-ups, 13.4) lets in new accounts from Google only.
- **Google.** Where `runtimeConfig.public.googleSignIn` is on, `login.vue` and the invitation show "Continue with Google" (`GoogleSignIn.vue`), in one of two ways:
  - **Google's own button** (`lib/google-identity.ts`), where `runtimeConfig.public.googleClientId` is set. Google Identity Services draws it; its popup names the app's address, and once an account is picked it hands the page an ID token, which `signInWithIdToken` turns into a session in the page itself: no redirect, the page's own watch on the user takes over (the saved page on `/login`, accepting on an invitation). A nonce drawn for each button ties the token to this sign-in: Google signs its SHA-256 into the token, Supabase gets the nonce itself and checks they match, so a token taken elsewhere cannot be replayed. After a refused sign-in the button is drawn again with a new one. Its script, its frame, its requests and its stylesheet are allowed by the Content Security Policy under `accounts.google.com/gsi/` only ([8.5](08-data-model-and-security.md#85-security-guarantees)).
  - **The round trip through Supabase**, without the client id, from an iPhone's or iPad's home screen (`navigator.standalone`: a popup opens outside the app and may never hand the token back), or when Google's script does not load within 10 seconds. `signInWithOAuth` sends the browser to Supabase Auth, then to Google's consent screen, whose screens name Supabase's address (`<project-ref>.supabase.co`), and back to `/confirm` with a one-time `code` that the Supabase client exchanges for the session (PKCE: the verifier waits in a cookie). The requested page, saved in its own cookie, survives the round trip.

  Either way: Supabase gives a Google account whose verified email is already a confirmed user's the same account, as a second identity; any other Google account is a new account, a listener. Where sign-ups are still closed Supabase refuses it: Google's own button says so in a toast and is drawn again; the round trip comes back to `/confirm` with `error_code=signup_disabled`, and the page says so instead of waiting for a session (any other error in the address, an expired confirmation link included, shows its description).
- **Forgotten password.** "Forgot password?" (`login.vue`) calls `resetPasswordForEmail` with `/reset-password` as the address to come back to; Supabase answers the same whether the address has an account or not. The email (`supabase/templates/recovery.html`) links to that page with a one-time `token_hash`, which `reset-password.vue` verifies (`verifyOtp`, type `recovery`): that signs the user in, in whichever browser opened the link, and the token leaves the address bar. The new password, typed twice and meeting the rules below, is saved with `updateUser`, then the library opens. **Only a session the link just opened gets the form** (`app/lib/reset-session.ts`): the token's `amr` claim says how and when the session began (`otp` for the email's `token_hash`, `recovery` for a `code`, `password` after signing in), kept across refreshes, and the form needs one of the first two less than 10 minutes old. A session signed in with the password gets "Email me a link" instead, which sends the same email to the account's address: someone holding a signed-in browser cannot turn it into a password of their own. Supabase's default email would go through its own `/verify` and come back with a `code` that only the browser that asked can exchange; the page still accepts it (the Supabase client exchanges it at start-up). A used, expired or missing token shows "This link no longer works" with a way to ask for a new one.
- **A new password's rules.** Wherever a password is chosen (an invitation's email and password form, `/reset-password`), it is 10 to 64 characters with a lowercase and an uppercase letter, a number and a symbol, holds no piece of the person's name or email, and is typed twice. The first four are Supabase Auth's own rules (`minimum_password_length`, `password_requirements = "lower_upper_letters_digits_symbols"`, the same in production, 13.4), which refuse anything else whatever page or API sends it. The others are the forms' own: Auth refuses a password over 72 bytes (bcrypt reads no more), which accented letters or emoji reach before 72 characters, so the form says 64 and counts the bytes too; and the name and email (their pieces of 4 characters or more, `personalWords`: the name the owner gave the friend and the address typed on an invitation, the account's address on a reset) are the first guess of someone who knows the person, which Auth cannot check. `app/lib/password.ts` holds the rules with Auth's own character sets, ASCII only (an accented capital is no capital to it, a space or `€` no symbol), so the form never lets through what Auth refuses; `PasswordField`, the password's own input in the form, ticks them in a list under it as the password is typed, the list folding into one line ("All requirements met", with the strength) once all are met; the form is sent only then, and only with the repetition the same. Signing in checks none of them: a password chosen before keeps working.
- **How hard it is to guess** (`PasswordField`, `app/lib/password-strength.ts`): the input's bottom edge is a line that grows with the score as the password is typed, red while weak, amber when fair, green when strong; once the rules are met, their line names the level, with a hint while it is not strong ("This is similar to a commonly used password."). zxcvbn-ts estimates the guesses an attacker needs, knowing common passwords, English and Italian words, names, dates, sequences and keyboard patterns, and the person's own words: `Password2026!` meets every rule and is weak. Strong is its top score only; its next one already passes a word with a capital, digits and a symbol tacked on. It stops nothing: the rules do. Its dictionaries, about 2 MB, are imported only by the two pages, in chunks named `zxcvbn-…` (`vite.$client` in `nuxt.config.ts`) that the service worker leaves out of its precache, so installing the app does not download them.
- **Sign-out** (`useSignOut`, from the account's menu, and the profile on phones): stops the player (no audio for a signed-out user), clears the session, goes to `/login`.
- **Server side** (`server/utils/auth.ts`): `requireAuth(event)` returns `{ userId, db }`, where `db` is a Supabase client carrying the user's JWT. No session, a token that does not verify and a session revoked elsewhere (its refresh refused) are all `401` with the same message; only Auth being unreachable is `503`. It then reads the user's role from `profiles` (`profiles.repository.ts`) and answers `403` to anyone but an owner, a user without a profile included: every route that takes a session is the owner's unless it admits listeners on purpose, so a route added later cannot forget the check. RLS refuses a listener's writes underneath, but the audio storage (R2) does not know Supabase's users: there the route is the only check. The few routes made for listeners too (`/api/me`, accepting an invitation) use `requireSession(event)` instead, which does the same but gives the role rather than refusing a listener; `listener.spec.ts` names them. It reads the claims itself rather than through `serverSupabaseUser`, which turns any failure into a `500` carrying the auth library's message. Public routes use `visitorClient(event)`: the visitor's session if any, otherwise the anonymous role.

## 7.2 Loading the library

1. `pages/index.vue` calls `GET /api/tracks` once (`readLibrary`, `lib/library-request.ts`). On opening the app with a saved queue, its restore asks for the library too: the read made while the app opens is shared until the first page is on screen, even once answered, so the library is read once for both. Sharing only a read in progress would depend on timing: the restore asks first, and its read can answer before the page's code has arrived. After that, a read in progress is still shared, and once answered the next call reads again.
2. `tracks.service.listTracks` reads the summary columns only (no lyrics, peaks or long texts), and the playlists each track sits in (`playlist_tracks` embedded with each playlist's purpose: the curated playlists become the track's `playlistIds`, the groups of versions are left out), **every track**: PostgREST answers at most 1000 rows per request and cuts the rest silently, so the list is read in pages of 1000 (`readAllPages`, `server/repositories/pages.ts`), ordered by date then id so pages never overlap. The same goes for every list that grows with the user's data (playlists, subgenres, the Statistics labels, and the file paths the storage clean-up compares with the storage: a path missing there would make its file look orphaned). Each cover gets a **stable, versioned address**, `/api/covers/tracks/<id>?v=<version>` (`mappers/cover-urls.ts`): nothing is signed.
3. The page filters (search, genre, subgenre, mastering, version, playlist) and sorts **in the browser** (`useLibraryFilters`, around `lib/library-filter.ts`): no request per keystroke. The subgenre filter stays disabled until a genre is chosen, and a new genre resets it. The playlist filter offers **In no playlist** (the tracks not filed yet) and the playlists that hold tracks, by title; a group of versions sent for feedback does not count as a playlist. It follows changes without a reload: every playlist change goes through `usePlaylistList`'s `remember` (the server's copy of the playlist, with all its tracks) or `forget` (deleted), which publish which tracks the playlist now holds (`usePlaylistMembership`); the library page, while open, applies it to its tracks (`withPlaylistMembership`), and reads the library afresh when it opens again. It does not write into the library's cached data from there: reaching it (`useNuxtData`) counts as one more user of it, so Nuxt would keep it and the page would stop reading the library afresh.
4. Genres come from `GET /api/genres`: the fixed list, each genre with its subgenres (built-in + the user's own), loaded once and shared by every page (`useGenres`). A row shows the most specific name (`trackGenreLabel`: the subgenre, else the genre), the path `Metal › Thrash Metal` on hover (`trackGenrePath`); the player's meta line and the downloaded tags use the same name.
5. Playing a track passes the **currently filtered list** as the queue: "next" follows what is on screen.
6. **Virtual scroll** (`TrackList.vue`, `@tanstack/vue-virtual`'s window virtualizer): the whole library is in memory, but only the rows on screen, plus 10 beyond each edge, are in the page. The list keeps the height of all its rows, each drawn row placed at its position (estimated at the root size, then measured), so the page scrolls, and comes back to where it was after a track's page, as if every row were there. Search, filters, sorting, "select all" and the queue still work on the whole list (steps 3 and 5). Screen readers hear each row's place in the whole list (`aria-posinset` / `aria-setsize`); the browser's own find (Ctrl+F) sees only the drawn rows, the library's search box sees them all. The data grows by about 0.4 KB per track: comfortable up to several thousand.

**Covers are cached by the browser.** A signed Storage URL carries a new token every time, so the browser would see a new image and download every cover again on each visit. The library therefore uses app addresses instead:

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Nuxt API
  participant S as Supabase Storage
  B->>N: GET /api/covers/tracks/:id?v=… (session cookie)
  N->>S: download the cover (user's JWT: RLS, own files only)
  N-->>B: WebP, Cache-Control: private, max-age=1 year, immutable
  Note over B: next visits, same URL: served from the browser cache, no request
```

- **Versioned:** `v` is the track's (or playlist's) `updated_at` in base 36. A new cover changes `updated_at`, hence the address, so the browser fetches the new image; the server ignores `v`.
- **Owner only:** the routes require the session and read the cover with the user's JWT; another user's track answers `404`. `private` keeps the image out of shared caches and CDNs.
- The same addresses serve playlist custom covers (`/api/covers/playlists/<id>?v=…`), the mosaics, the player, the queue, the Media Session artwork and the tags of downloaded files.
- **Public pages** (`/t/`, `/p/`) keep signed URLs: their visitors have no session these routes could check ([7.14](#714-sharing)).

## 7.3 Uploading a track

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser
  participant W as Web Worker
  participant N as Nuxt API
  participant R as Cloudflare R2
  participant S as Supabase Storage
  participant D as Postgres

  U->>B: drops files (tracks/new.vue)
  B->>B: analyzeAudioFile(): tags (music-metadata), cover,<br/>duration and 1000 peaks (decoded at 8 kHz)
  opt WAV file
    B->>W: WAV bytes (transferred, not copied)
    W->>W: parse → encode (libFLAC, verify mode) →<br/>MD5 check → full decode + sample comparison
    W-->>B: verified FLAC, or "keep the WAV" + reason
  end
  B->>B: trackId = crypto.randomUUID()
  B->>N: POST /api/tracks/upload-url {trackId, extension, mimeType, sizeBytes}
  N->>N: build key <userId>/<trackId>.<ext> (never from the client)
  N-->>B: presigned PUT URL (valid 1 hour, for this file only: its size and type are signed)
  B->>R: PUT the file (progress bar, up to 3 attempts)
  opt cover found in the tags
    B->>B: center crop + resize → WebP, at most 800×800 (never upscaled)
    B->>S: upload covers/<userId>/<trackId>.webp (RLS: own folder, this name shape, WebP ≤ 3 MB)
  end
  B->>N: POST /api/tracks {id, metadata, audioPath, coverPath, peaks…}
  N->>N: Zod validation · paths must be <userId>/<trackId>.*
  N->>D: id already registered? same file: 201 with it · another file: 409
  N->>R: HEAD: file there, with exactly the declared size?
  N->>D: INSERT tracks (RLS: user_id = auth.uid())
  N-->>B: 201 TrackDetail
```

- **One file at a time** (`useTrackUploader`): parallel uploads would compete for bandwidth and memory, and the conversion is CPU-heavy. Files dropped while the queue runs are picked up by the same loop. **Leaving during an upload asks first**: closing the tab (the browser's own question) and going to another page of the app alike, there in the app's own dialog (`useLeaveGuard`) with Stay and Leave only, uploads having nothing to save first. Once left, the file in progress finishes but the ones still queued are not uploaded (the queue moves only while the page is open, where their progress and errors show) and leave the list. **The list stays for the session** (until *Clear list*, a reload, or another account signing in on the tab): a finished file's **Edit** opens its editor with a *Back to uploads* arrow (`?from=uploads`), which returns to the list as it was, to edit the next one.
- **Statuses** shown per file: queued → analyzing → converting (WAV only) → uploading → saving → done, or error with the reason. Each row is the status icon, the title with the file's size, and one line below: "Queued", the step's bar, or the reason it failed; done says itself through the icon. A WAV adds the conversion's outcome, grey with a green shield: "FLAC, verified lossless · 13.3 MB (−47%)", or why it was kept as WAV (the same line in Replace audio). The list ("Uploads · 1/3") sits right under the drop zone and the one-line panel on WAV files ("WAV files become lossless FLAC", closed: how the conversion is checked opens on demand), before the note on tags: a drop shows its rows where it happened, without scrolling, on phones too.
- **Tags → metadata.** Title (or the file name), composers (composer tags, else the artist), album, year (1000-9999 only), lyrics, synced lyrics (an ID3 SYLT frame, or LRC text in a lyrics field: `lyricsFromTags` in `audio-analysis.ts`), cover. The genre tag, case aside, is matched by `resolveGenreName` (`shared/utils/genres.ts`): a genre's name sets the genre alone; a built-in subgenre's sets it and its genre (built-in names are unique across the list, so "Thrash Metal" can only be Metal); one of the user's own subgenres, only when a single genre has one with that name. Nothing is created: a tag the lists do not know leaves the track without a genre (and only a subgenre of the track's genre, built-in or the owner's own, can be set, [8.5](08-data-model-and-security.md#85-security-guarantees)). The duration is the decoded one, else the tags', kept only when plausible (0 to 30 days, `plausibleDuration`).
- **Failure handling:**

| Failure | What happens |
|---|---|
| Unsupported format or > 500 MB | Shown as failed immediately, nothing uploaded |
| Tags unreadable | Defaults (file name as title), upload continues |
| Audio not decodable in the browser | No waveform peaks (a flat placeholder is drawn), upload continues |
| FLAC conversion impossible or not verified | The original WAV is uploaded, with the reason shown |
| Network error or 5xx during the PUT | Retried twice, with growing delays |
| A file of another size or type than declared sent to the address | Refused by the storage (`403`): the address's signature holds the declared size and type, so it stores that file only, never retried |
| Cover conversion/upload fails | The track is saved without a cover |
| Stored file missing or of a different size | The server deletes it and refuses the track (400) |
| An audio path other than `<userId>/<trackId>.<ext>`, the extension 1 to 10 lower-case letters and digits (`isAudioPath`, the database's own rule) | `400` before anything is touched: an extension holding a control character never reaches the storage client, which would refuse the key with a `500` |
| A duration past 30 days (`MAX_DURATION_SECONDS`), or one a `real` cannot hold | `400` (the schema; `22003` from the database too), never a `500`, which would leave the audio behind. The browser leaves out an implausible duration read from the tags (`plausibleDuration`), so a broken tag never gets a track refused |
| A cover path other than `<userId>/<trackId>.webp` | `400` before anything is touched: left to the database's own rule, the refusal would come at the insert and take the audio with it |
| The database refuses the track (`4xx`) | The server deletes the audio, the browser deletes the cover |
| The insert fails with no answer to trust (`500`: a timeout, a dropped connection) | The audio is **kept**: the row may have been committed, and deleting its file would leave a track that cannot play. If it was not, the file is an orphan, shown in the Storage dialog ([7.12](#712-storage-clean-up)) |
| The registration is sent twice (a retry after a lost response, a double submit, two tabs) | The repeat gets `201` with the track already registered, and its file is never deleted: the server looks for the id first, and when two identical requests race, the one that loses the insert (unique violation, `409`) leaves the file to the winner |
| An upload address is asked for an id already registered | `409`: a registered track's file can never be overwritten |
| Browser closed between the upload and the registration | The file stays in R2 unused: an orphan, removed from the Storage dialog ([7.12](#712-storage-clean-up)) |

## 7.4 Lossless WAV → FLAC conversion

WAV files are converted to FLAC in the browser before uploading. FLAC is **lossless**: decoding it gives back exactly the samples of the original WAV. Savings depend on the music: typically 30-50% for quiet or acoustic material, around 20% for loud, dense or noisy masters.

The result is never trusted blindly. A FLAC is uploaded only when **all** these checks pass (`app/lib/flac/encoder.ts`):

1. **Samples read straight from the file.** The WAV is parsed byte by byte (`app/lib/flac/wav.ts`): no Web Audio decoding, no resampling, no float conversion.
2. **libFLAC verify mode.** The reference encoder decodes every frame while encoding and compares it with the input.
3. **Source MD5 = stream MD5.** The MD5 of the WAV audio bytes, computed independently of our parser, must equal the MD5 libFLAC writes in the FLAC header (STREAMINFO): the encoder received exactly the samples of the file.
4. **Full decode.** The whole FLAC is decoded again with MD5 checking on, and every decoded sample is compared with the original.

If anything fails, the **original WAV is uploaded unchanged**. It is also kept when FLAC cannot store it exactly:

| WAV | Result |
|---|---|
| 8, 16 or 24-bit integer PCM, up to 8 channels | Converted to FLAC |
| 32-bit floating point | Kept as WAV (FLAC stores integer samples only) |
| 32-bit integer | Kept as WAV (not supported by the bundled libFLAC 1.3) |
| Compressed encodings (ADPCM, μ-law…), RF64 | Kept as WAV |
| FLAC not smaller than the WAV | Kept as WAV |

**A SEEKTABLE in every FLAC** (`app/lib/flac/seektable.ts`): the index "this sample is at this byte", one point every 10 seconds, inserted right after STREAMINFO once the file is encoded and before the full decode checks it. libFLAC writes none when driven through write callbacks, and without it a browser jumping into a part of the track not downloaded yet searches the file with range requests, one after the other: eleven for the middle of a 3-minute track, about 1.3 s on the local stack and more on R2. With it, one request (about 0.1 s locally). The table is found by reading the finished file's frame headers (sync code, CRC-8, frame number in sequence, and the frames must add up to the stream's length, or the file stays as encoded); the audio frames are untouched, and the tags written into downloads keep it. A file uploaded as FLAC is stored as it is, with whatever seek table its own encoder wrote.

Non-audio WAV chunks (markers, cue points, `LIST` info) are not carried over: titles and other metadata live in the database. The worker (`flac.worker.ts`) keeps the page responsive (a 100 MB 24-bit WAV is converted and verified in about 2 seconds on a desktop browser), and a watchdog keeps the WAV if the worker stays silent for 30 seconds. The upload list shows the outcome (`FLAC · lossless, verified bit for bit · 99.7 MB → 78.9 MB (−21%)`, or why the WAV was kept).

## 7.5 Playback

```mermaid
sequenceDiagram
  participant UI as Components
  participant P as Player store
  participant E as AudioEngine
  participant N as Nuxt API
  participant R as Cloudflare R2

  UI->>P: playTrack(track, queue)
  par
    P->>N: GET /api/tracks/:id (lyrics, peaks…)
  and
    P->>N: GET /api/tracks/:id/playback
    N-->>P: streaming address /api/stream?… (6 hours)
  end
  P->>E: load(url) · play()
  E->>N: GET /api/stream?…
  N-->>E: 302 to a presigned GET
  E->>R: streaming with range requests
  loop every animation frame while playing
    E-->>P: time · duration · play/pause/ended
    P-->>UI: waveform, times, active lyric line
  end
  E-->>P: ended → next track in the queue
```

- **The engine** (`app/lib/audio-engine.ts`) wraps one `<audio>` element created on first use, outside Vue. While playing it reports the time on every animation frame (`timeupdate` alone fires only ~4 times a second, too coarse for lyrics). **With the page hidden** (screen off, another tab or app) the browser draws no frames while the audio plays on, so `timeupdate` takes over: otherwise the position would freeze until the page shows again, and plays would go uncounted and "previous" from the lock screen would misjudge the position. Tracks keep following one another with the screen off, in the app and on the share pages alike.
- **The store** (`app/stores/player.ts`) holds the queue, the current track, status, time, volume, shuffle and repeat (saved in `localStorage`), speed and the full-screen flag. Components see one store with one flat API, but the state lives in separate parts in `app/lib/player/`, which the store puts together:
  - `queue.ts`, **the queue and its order**: the tracks, `index`, shuffle and the original order, the Up next edits. No audio: it only decides the order;
  - `playback.ts`, **the loaded track**: the reactive mirror of the engine (status, time, duration, volume, speed) and its commands, with the expired-URL recovery ([7.7](#77-expired-streaming-urls)). It knows nothing of the queue: the store tells it what to load and hears from it when a track ends. Every load increments a token: responses of superseded loads (fast double clicks) are ignored. It also asks for the next track ahead (`prefetch`, below);
  - `sources.ts` (below) and `settings.ts` (volume, shuffle and repeat remembered on the device);
  - the store itself keeps the rules that need several parts at once: which track comes next (next, previous, repeat), shuffle and repeat, the public pages' players, the full-screen and Up next flags. A remote engine for the TV page ([15.2](15-limitations-and-next-steps.md#152-next-steps)) would sit beside `playback.ts` without touching the queue.
- **Track sources.** The store fetches data and URLs from a *source*: the library (signed-in API), a shared track or a shared playlist (public API). The same player, waveform and lyrics components therefore work on the public pages.
- **Waveform** (`PlayerWaveform.vue`): wavesurfer.js draws the stored peaks on the engine's own `<audio>` element; clicking, dragging or ←/→ seek directly. Nothing is downloaded twice.
- **The player bar** (`PlayerBar.vue`), always on screen while something is loaded:
  - on phones, cover and title, play/pause and next, and a thin progress line on top (the rest is in the full-screen view, including the ✕ that closes the player: the bar has no room for it). It sits right above the tab bar (`AppTabBar`), which then holds the home indicator's safe area (`--tab-bar-space` in `main.css`), and at the bottom of the screen where there is none;
  - from `md` (768 px), three columns. Left: cover and title, truncated before its last word (`TrackTitle`, as in the library). Middle, on two rows: the elapsed time, the waveform and the remaining time, then the controls (shuffle, stop, previous, play, next, repeat), in the same order as the full-screen view and with the progress on top as on phones. Right: the volume, then Cast, Up next, expand and close. Between `md` and `lg` the volume is one more icon button that opens a popover with a vertical slider (with a mouse; on a touch screen it only mutes, see below), and the Expand button is left out (Cast is always there on touch screens, and a fifth icon would squeeze the title; tapping the title, or swiping it up, opens the full-screen view anyway); from `lg` (1024 px) the slider sits inline;
  - from `lg` the columns grow from a zero basis at a 1:2:1 ratio (`flex-1` / `flex-[2]` / `flex-1`; the right one never narrower than its buttons), so the waveform keeps a real width at every size and the title truncates first. On tablets that ratio would leave the title about 100 px wide, so there the right column only takes its buttons' width (`flex-none`) and the middle one is `flex-[1.5]`, still wide enough for the six controls. The base font size is 125 % (106.25 % below 640 px), so rem sizes change while breakpoints stay in pixels: a change to the bar is checked at 768, 1024 and 1280 px;
  - the bar is 5.5 rem tall on phones and 6.5 rem from `md` (`--player-bar-height` in `main.css`, which also leaves that room under the page content): the two rows, a 32 px waveform and 2 rem buttons, keep some air around them;
  - the controls' tooltips open above them, so over the waveform; they close as soon as the pointer leaves the button (`disable-hoverable-content` in `IconButton`), so they never catch a click meant for the waveform.
- **"Previous"** restarts the current track when more than 3 seconds have played, otherwise goes back one track.
- **Repeat** (library playback only): *all* starts the queue again after its last track (and "Previous" on the first track goes to the last); *one* starts the track that ended again from 0:00 without reloading it (an expired URL is replaced first), while "Next" and "Previous" still change track. *Off* stops at the end of the queue.
- **Commands while a track loads** (`autoplayWanted` in `lib/player/playback.ts`): the player bar's play button is disabled while a track loads, but play, pause and play/pause from anywhere else (a share page's Play button, the keyboard, the lock screen) are kept and applied once the track is in: a Play pressed again before the track is ready must not be lost. Clicking a track compares it with **the queue's track**, not the loaded one: while B loads, A is still loaded, and a click back on A goes back to A instead of being taken for "pause the current track".
- **The next track, asked for ahead** (`prefetch` in `lib/player/playback.ts`, `comingNext` in the store). Loading a track takes two requests, its data and its streaming address: a pause of several hundred ms between tracks on the deployed app (more with a cold function), and, with the screen off, a `play()` that came only after a network wait, which some browsers (Safari on iPhone above all) refuse in the background. So the store works out which track will start by itself when the current one ends: the next in the queue; at the end of a looping queue, the first of the new round; none with *repeat one*, at the end of a queue that stops, or for a shuffled new round (drawn only then). 10 seconds into the current track (half-way through one shorter than 20) and only while playing, it asks for that track's data and address, then **downloads its whole file into memory** (`lib/player/audio-download.ts`, a plain `fetch`, held at a `blob:` address). When the track ends, `load()` finds it ready and starts the next one in the very same call, no network wait in between, from memory when the file is in. **Why the file too:** with the screen locked, Chrome lets the audio element download only while it plays: the next track's file, put in the element at the end, waited until the screen came on, and a playlist stopped after one track (seen in the installed app on Android, the player's log showing the element's download `stalled`). A `fetch` is not held back. So with the screen locked a track always starts from memory: the next one downloaded ahead, waited for if still on its way; a track nothing was asked for ahead for (a skip from the lock screen, a car's steering wheel) is downloaded whole first, a few seconds of silence instead of a stop, each newer skip cancelling the download before it. With the screen on, a file not yet in is streamed as before, which starts sooner, its download cancelled. A file over 120 MB (about ten minutes of FLAC) is streamed, as is one whose download fails for any reason but a missing network (below). The file played before is released when another takes its place, and one downloaded ahead when the next track changes; memory holds two files at most, the playing one and the next. One track at most is kept ready: if the next one changes (Up next edited, shuffle), the new one is asked for and the old one's download cancelled; still on its way at the end, it is waited for; failed, or with an address about to expire, it is asked for again by the normal load. A skip with the Next button uses it too. Measured end to end with 500 ms of simulated API latency (`track-change.spec.ts`): the gap is about 40 ms, which is the new file starting, against about 555 ms without it. A short gap remains: true gapless playback would need two audio elements taking turns, which casting, the waveform and the lock screen (all tied to the one element) do not allow. **With the network cut:** a few minutes after the screen goes off, Android's battery saver cuts the network of an app whose battery use is *optimized*, the default (seen with Chrome on battery: requests failed about four minutes after the screen went off, `Failed to fetch`). The next track can then be neither asked for nor downloaded, and no page can lift the restriction. A track that cannot load for want of network with the page hidden fails rather than being streamed (the element could not download it either) and waits in error; back on screen it is loaded again, playing (`resumeAfterOffscreenStop`, called by `plugins/offscreen-resume.client.ts`), and on Android a toast says why it stopped and where the fix is: Settings → Apps → Chrome → Battery → *Unrestricted*. With that setting, or on a charger, the network stays and playback goes on.
- **Keyboard shortcuts** (`lib/keyboard-shortcuts.ts`: the keys and the rules; `plugins/keyboard-shortcuts.client.ts`: one `keydown` listener on the window, driving the store as the buttons do). <kbd>Space</kbd> play/pause; <kbd>←</kbd> / <kbd>→</kbd> five seconds (held down, they keep seeking); <kbd>Shift</kbd>+<kbd>←</kbd> / <kbd>→</kbd> previous (or the start of the track, as the button) / next; <kbd>M</kbd> mute; <kbd>F</kbd> opens and closes the full-screen view; <kbd>?</kbd> opens their list (`KeyboardShortcutsDialog`, mounted by both layouts, also in the account's menu with a mouse or trackpad: not on touch screens, usually without a keyboard). Letters follow the keyboard's layout (the key they produce) and ignore the case. They act only with something in the player (on an empty player Space scrolls the page as usual), and never take a key that already means something:
  - any combination with <kbd>Ctrl</kbd>, <kbd>Cmd</kbd> or <kbd>Alt</kbd> (the browser's and the system's);
  - text fields (typing), and any dialog but the player's full-screen view (marked `data-player-shortcuts`);
  - <kbd>Space</kbd> on what it activates by itself (buttons, links, checkboxes, menu items): it would act twice. It does work on the waveform, a slider, so a click on it to seek and then Space to pause works;
  - the arrows on what moves with them (sliders, the waveform's own five-second steps included, menus, lists, tabs, radio groups); letters inside menus and lists, which find their items by typing;
  - a component that uses the keyboard as a whole **claims** it while in use (`useKeyboardClaim`): the lyrics sync editor, whose <kbd>Space</kbd> stamps a line. Its listener and the shortcuts' are both on the window, and the order of listeners cannot be relied on, hence a claim rather than `preventDefault`.
  The buttons that do the same announce their shortcut to screen readers (`aria-keyshortcuts`, from the same table).
- **Volume** (`PlayerVolume.vue`, `pageControlsVolume` in `lib/audio-engine.ts`): a slider only with a mouse or trackpad (a fine primary pointer) on a browser that lets pages set the volume (`canSetVolume`, which reads back a probe's level; on iPhone and iPad the page cannot set it). On touch screens, phones and tablets alike, the hardware buttons own the volume: a page level would multiply with theirs (at 30% here, even their maximum sounds quiet, with no visible reason), and, remembered on the device, it could stay low for good behind buttons that already do everything. So there the player plays at **full level**, whatever was saved, with **mute alone** in the bar. The full-screen view (and a shared track's page) has no volume control below `lg`, phones and tablets: a mute button there only duplicates the device's own buttons, and choosing by width keeps it so in a desktop browser emulating a phone. The primary pointer decides, not the screen width: a laptop with a touch screen, used with its trackpad, keeps the slider. On a server-rendered share page the level saved on the device shows only once the page is mounted: the server cannot know it and renders full volume, and Vue does not fix attributes that differ at hydration, so showing it any earlier would leave the speaker icon at 100% while the audio plays at the saved level.
- **Media Session** (`plugins/media-session.client.ts`, `lib/media-session.ts`): title, artist, album and cover on the lock screen and in the media notification, with play/pause/next/previous/seek controls. A track without a cover shows the Chronovault artwork (`public/cover-fallback.webp`, the app's fallback cover), and a missing artist or album reads "Chronovault", so the card always shows the track and whose music it is; artwork addresses are made absolute, since the system fetches them outside the page.
- **Screen off.** Playback goes on with the screen off or the app in the background, like a music app: the player is an `<audio>` element with an active Media Session, which Android browsers keep playing (they pause only *video* in the background), and nothing in the app pauses on `visibilitychange`; the next track starts by itself (`ended` still fires). What shows while the screen is off is up to the phone, not the app: the media card on the lock screen and, on some phones, the music info on the always-on display.
- **Cast** (`useRemotePlayback`, `PlayerCastButton.vue`): the browser's Remote Playback API on the app's single `<audio>` element.
  - The browser finds the devices on the Wi-Fi network (Chromecast, Google TV, TVs and speakers with Chromecast built in, from Chrome-based browsers on Android; AirPlay devices from Safari on iPhone and iPad), shows its own picker and hands the audio address to the device, which fetches and plays it (signed URLs last 6 hours; Chromecast plays FLAC, MP3 and WAV). The element stays the controller, so the app's buttons, the queue and the lock-screen controls act on the device. The address cast is the app's streaming address, not a presigned storage URL ([7.7](#77-expired-streaming-urls)): it answers a HEAD request, which a presigned GET refuses. TVs without Chromecast or AirPlay cannot be reached.
  - **Casting does not work yet from Chrome on Android:** the Remote Playback API never sees the Chromecast built-in TV that Chrome's own "Cast…" menu lists, and the picker closes at once ("NotAllowedError: The prompt was dismissed", in about 10 ms, in a tab and in the installed app alike). The temporary diagnostic page `/cast-test` (signed in, linked from nowhere, with `app/lib/google-cast.ts` and `public/cast-test.wav`) compares the element variants and tries the **Google Cast Web Sender SDK**, the route of that menu ([16](16-troubleshooting.md#16-troubleshooting)).
  - The button is in the player bar from tablet width and in the full-screen view's top bar (phones). On touch screens it is **always there**, as in phone music apps: a tap opens the browser's picker, which searches the network then. With a mouse it only appears when the browser reports a device, or cannot tell until asked (most desktops have nothing to cast to). While casting it turns the primary colour, and pressing it again stops or moves the cast.
  - A tap that finds nothing says "No devices found" (same Wi-Fi?); a refusal says "Casting is not available here", points to Chrome (Android) or Safari (iPhone, iPad), and adds **the browser's own answer** (error name, message and how fast it came, e.g. `NotSupportedError: … (12 ms)`): casting cannot be tried from a test browser, so on a real phone that text is the clue to why it failed. That covers Firefox (no API) and Chromium browsers without Google's casting service, such as **Opera on Android**: they refuse with the same error as a picker closed by the user (`NotAllowedError`), but at once, without showing anything, so a refusal under 300 ms is taken for "cannot cast" rather than "cancelled".
  - The browser looks for devices in the background (`watchAvailability`) until the element stops being followed: a watch it confirms only after that (the full-screen view opened and closed at once) is cancelled as soon as it is confirmed, so the search never outlives the view.
  - **Bluetooth** speakers and headphones need nothing: the system routes all audio to them.
- **Touch gestures** (touch events only, so a mouse never triggers them; VueUse `useSwipe` underneath):
  - **player bar** (`useTrackSwipe`): on the track area (cover and title), swipe left for the next track, right for "Previous" (same rule as the button: restart after 3 s), up to open the full-screen view. Cover and title follow the finger sideways and fade, then trigger past 80 px (or on a quick flick) or spring back; towards a next track that does not exist they follow stiffly and do nothing. The area has `touch-action: none`, so the browser neither scrolls nor navigates from it, and a plain tap still opens the full-screen view;
  - **full-screen view** (`useSwipeToDismiss`): pulled down from the top of its content it follows the finger, with the dimmed page showing behind (the modal panel is transparent and the view paints its own background), and closes past 120 px or on a flick. It never starts while the content is scrolled down, and never on what drags by itself (waveform, volume slider, lyrics: `data-swipe-ignore`). `overscroll-y-contain` keeps the browser's pull-to-refresh out of it;
  - the full-screen view's grid has an explicit single column on phones (`grid-cols-1`): without it a long title (which only truncates inside a column of fixed width) would widen the column and push the view off the right edge.
- **Focus when the full-screen view opens:** the modal moves the focus inside, by default onto its first button, "Collapse player", whose tooltip would then open by itself (tooltips open on focus) and cover the cover. `PlayerExpanded` handles the modal's `openAutoFocus` and focuses the view's own root instead (`tabindex="-1"`): still inside the dialog for keyboards and screen readers, on no button.
- **Android back button** (`useCloseOnBack`): the full-screen view, Up next, the LRC dialog and the app's dialogs (confirmations, cover crop, new playlist, storage; not the keyboard-shortcuts list) each hold a browser `CloseWatcher` while open, so the back button or gesture closes the newest one instead of leaving the page or the installed app. Nothing is pushed into the history, so links followed from an open panel (e.g. "Edit track") and the router behave as usual. Locked dialogs (deleting, saving) refuse and stay armed for the next press. On a desktop keyboard Esc is a close request too, but Nuxt UI already closes its topmost layer on Esc (which may be a menu above the panel), so a close request right after an Esc keydown is left to Nuxt UI. Chromium browsers only (Chrome, Opera, Edge, Samsung Internet); elsewhere nothing changes.

### Which phone and tablet browsers can cast

Status as of October 2026: ✅ documented, ❓ not documented, untested, ❌ cannot. Having the Remote Playback API is not enough: the browser must also be able to reach the device (Opera has the API but no Chromecast support for pages). No row has been confirmed on a real device yet, the ✅ ones included.

| Android | Casts the app (to Chromecast / Google TV) | Notes |
|---|---|---|
| **Chrome** | ❓ | The API and Google's casting service, and it finds a Chromecast built-in TV from its own "Cast…" menu. The Cast button is refused, in a tab and in the installed app alike ("NotAllowedError: The prompt was dismissed", ~10 ms), also with the app's streaming address ([7.7](#77-expired-streaming-urls)): the Remote Playback API sees no device. The Google Cast SDK is under test on `/cast-test` |
| **Samsung Internet** | ❓ | Has the API since 6.2; it seems to cast through Android's system casting rather than Google's service, so whether a page reaches a Chromecast is unknown |
| **Brave** | ❓ | Chromecast reportedly on by default on Android (older sources) |
| **Edge, Vivaldi** | ❓ | Chromium-based, but casting is documented only for their desktop versions |
| **Opera** | ❌ | Casts only from its own video player, not from pages: the Cast button says "Casting is not available here" |
| **Firefox** | ❌ | No Remote Playback API |

| iPhone, iPad | Casts the app (to AirPlay: Apple TV, AirPlay TVs) | Notes |
|---|---|---|
| **Safari**, and the app added to the Home Screen from it | ✅ | The API since iOS 13.4, AirPlay only |
| **Chrome, Firefox, Edge… on iOS** | ❓ | They all run on Safari's engine (WebKit), so AirPlay may work; not documented |
| **Any browser, to a Chromecast** | ❌ | Google does not support casting from iOS browsers; only a TV app of our own would ([15.2](15-limitations-and-next-steps.md#152-next-steps), the TV page) |

In practice: **Chrome** on Android is the one to try for a Chromecast or Google TV (see its row), **Safari** on iPhone and iPad for AirPlay. Sources: [caniuse: Remote playback](https://caniuse.com/wf-remote-playback), [MDN: Remote Playback API](https://developer.mozilla.org/en-US/docs/Web/API/Remote_Playback_API), [Google: Cast for web](https://developers.google.com/cast/docs/web_sender), [Android Police: Opera's casting](https://www.androidpolice.com/2021/04/30/opera-for-android-finally-gets-casting-support-but-probably-not-the-way-you-want-it/), [Brave: Media Router on Android](https://github.com/brave/brave-browser/issues/13933).

## 7.6 Editable queue

The queue lives in the player store (`app/stores/player.ts`, its queue part in `app/lib/player/queue.ts`): the tracks already played, the current one (`index`) and the upcoming ones. Playing a track from a list makes that list the queue; from then on it can be edited.

| Action | Where | Effect |
|---|---|---|
| **Play next** | Track menu (library, playlist page); "Play next" in the Up next panel | Puts the track right after the current one. A track already in the queue is moved there instead of duplicated |
| **Add to queue** | Track menu | Appends the track. One already coming up stays where it is ("already in the queue"); one already played is moved to the end |
| **Reorder** | Up next panel: drag handle, or Move up/down | Changes the order of the upcoming tracks |
| **Remove** · **Clear** | Up next panel | Drops one upcoming track · all of them (playback stops after the current track; with repeat *all* it starts again from the first track of the queue) |
| **Play now** | Up next panel: click a track | Jumps to it; the tracks skipped become "previous" |
| **Shuffle** | Player bar (from 768 px wide), full-screen view | On: the upcoming tracks are shuffled (the current one and the history stay put). Off: they go back to the original order, carrying on from the current track |

- **Long queues draw a hundred rows at a time**: playing from the library queues the whole filtered list, and thousands of rows would take seconds to draw on a phone (and to redraw at each change of the queue). The panel shows the first hundred upcoming tracks and a **Show more** button ("N more up next") for the next hundred; moves, removals and drag keep their real queue positions (the last row drawn can still move down). The heading counts every upcoming track, drawn or not. Not a virtual list: SortableJS moves the rows' DOM nodes itself.
- A track appears **at most once** in the queue, and only upcoming tracks can be edited: the current track and the history stay put, and `index` always points at the current track.
- When nothing from the library is playing, "Play next" and "Add to queue" simply start the track. A toast says what happened (`plays next`, `added to the queue`, `already playing`…).
- "Next", the end of a track and the lock-screen controls all follow the edited order.
- **Shuffle** reorders the queue itself (pure rules in `lib/queue-order.ts`), so Up next always shows the real play order; with a separate shuffled permutation over an unchanged queue, next, previous, Up next, reordering and the saved queue would all have to translate positions through it. The store keeps the original order (`originalOrder`, track ids) to put it back: turning shuffle off continues from the current track in the original order, wrapping around, and drops manual moves made while shuffled. The original order is kept after shuffle is turned off too, so with repeat *all* every new round plays the list in that order (tracks added later at the end). With shuffle on, playing a track from a list puts it first and the rest of the list after it, shuffled (the playlist's *Play* button starts from a random track); "Add to queue" lands at a random place among the upcoming tracks, "Play next" still right after the current one; with repeat *all* every new round is reshuffled, never starting with the track that just ended.
- The panel (`PlayerQueue.vue` + `PlayerQueueList.vue`) mirrors the store: a drag moves the DOM through SortableJS, then the store receives the move, so the panel and the player never disagree.
- Queue editing applies to library playback only; the public pages have their own fixed order.
- **The queue survives reloads** on the same device (`lib/queue-storage.ts`, `plugins/queue-persistence.client.ts`): it is saved in the browser whenever it changes, every 5 seconds of playback and when the page is hidden. Opening the app again brings back the same queue and track, **paused at the same position**. Matching the saved ids with the tracks that still exist uses the library page's own read when both ask at once (`readLibrary`). The queue is loaded only once the page has hydrated: the player bar it brings is not in the server's HTML, and the library can answer first on a page whose code is slower to arrive (the error page).
  - Only track ids are saved (format 2 adds `originalTrackIds`, the order before the first shuffle, once the queue has been shuffled; format 1 is still read as a queue without shuffle): on restore they are matched against the current library, so deleted tracks drop out (if the current one is gone, the next one is loaded from the start) and covers get their current addresses.
  - The page the queue was started from (`from`, the store's `queueFrom`: `playlist:<id>`) is saved too, so after a reload a playlist's page still knows its queue: "Play all" resumes it instead of starting over. Queues saved without it are read as library queues.
  - The saved queue belongs to one user: another account on the same browser never sees it.
  - Closing the player (×) or signing out forgets it. Public pages neither restore nor touch it.
  - It is per device: the queue on your phone and on your computer are separate.

## 7.7 Expired streaming URLs

**The streaming address.** The playback routes (`/api/tracks/:id/playback` and the two public ones) hand out the app's own address of the file, `/api/stream?k=<storage key>&e=<expiry>&s=<signature>` (`AudioStorage.streamUrl`, `server/api/stream.ts`), not a presigned storage URL:

- **HEAD** is answered by the app: `200` with the file's type, size and `Accept-Ranges`, read from the storage with a HEAD the server signs. A presigned GET URL refuses any other method (`403`), so the app answers HEAD itself for a player that checks the address before playing it, such as a cast device (7.5);
- **GET** gets a `302` to a presigned GET of the file, valid as long as the address: the audio, range requests included, still comes straight from the storage, never through the app's server;
- **the signature** is an HMAC-SHA-256 of the key and the expiry, with a key derived from the storage secret (`chronovault-stream:` + the secret: nothing more to configure). A cast device has no session, so the address itself carries the permission; an altered key or expiry, a forged signature or an expired address get `403`, without telling whether the file exists (an incomplete address gets `400`, another method than GET or HEAD `405`). Answers carry `Access-Control-Allow-Origin: *` (a cast device's player runs on another origin) and `Cache-Control: no-store`.

The cost is one small function call per load or seek of a track (the redirect), instead of none.

Streaming addresses last 6 hours, and a paused track can sit for longer. The store recovers transparently:

1. **Before resuming or seeking**, if the URL expires within a minute, a fresh one is fetched and loaded at the same position. A newer reload supersedes an older one (`recoveryRound`): after a seek and a quick Play, the seek's late answer applies nothing, so it cannot load its address after the Play's and leave the track paused; the Play's reload resumes at the position sought.
2. **If storage refuses a URL anyway** (an error while playing or buffering), the source is reloaded once at the current position, then playback resumes.
3. Only if that also fails is an error shown in the player bar. Pressing play again retries from scratch.

The playback speed survives reloads (`defaultPlaybackRate`), and the waveform follows since it is bound to the same element.

## 7.8 Editing a track

1. `tracks/[id]/edit.vue` loads `GET /api/tracks/:id`. The form validates with the same Zod schema as the server (`trackMetadataSchema`).
2. **Save** sends `PATCH /api/tracks/:id`. The mapper turns only the fields present into columns (`undefined` = unchanged, `null` = cleared); RLS guarantees the track is the user's.
   - **Leaving with unsaved changes asks first** (`useEditForm`, shared with the playlist's details dialog). For another page of the app, the app's own dialog (`LeaveDialog`, opened by `useLeaveGuard` as a Nuxt UI overlay; the router waits for the answer) offers **Stay**, **Leave without saving** and **Save and leave**, which runs the same checks and save as Save and leaves only once saved (an invalid field keeps the page, with the error shown). For a reload, a closed tab or the installed app closed, the browser asks its own question (`beforeunload`), so an accidental pull-to-refresh on a phone cannot wipe out a long syncing session.
   - **An edit made while a save is on its way is kept**: the form's fields are disabled during a save, but the Sync tab's keys are not, so the server's copy must not replace the whole form and mark it clean, or a line stamped meanwhile would vanish. The form remembers what it sent (`snapshot()`) and takes the server's values back only into the fields left alone since (`reset(values, sent)`); a field changed meanwhile keeps its value and stays unsaved, so Save and the leave-page question still see it.
3. **Genre and subgenre:** the genre comes from the fixed list (`TrackGenreSelect`, no "Create"); choosing another one clears the subgenre, which belonged to the old genre. The subgenre (`TrackSubgenreSelect`) is disabled until a genre is chosen and lists that genre's subgenres; typing a new name and choosing "Create" calls `POST /api/genres/:id/subgenres`, which returns the genre's subgenre with the same name (built-in or the user's own, case-insensitive) instead of creating a duplicate, and refuses with `409` a name incoherent with the genre (a genre's name, or a built-in subgenre of another genre: "Thrash Metal belongs to Metal"), the reason shown in the error toast (`subgenreNameProblem`, `shared/utils/genres.ts`; the database's trigger is the safety net). A `PATCH` that changes the genre without a subgenre clears the old subgenre on the server too (`updateTrack`), so the import and other clients cannot leave a pair the database would refuse.

   **The user's own subgenres** are renamed or deleted from **Your subgenres** (`OwnSubgenres`), at the top of the genre reference on the Export & import page (its Metadata tab), where every name is listed: otherwise a typo made here or by an import would stay for good in the editor's list, the library's filter and the reference. A rename (`PATCH /api/subgenres/:id`, edited in place) is checked as a new name is, plus one rule: the genre may not already have a subgenre with that name, built-in or own (`409` "Metal already has Thrash Metal", two would be told apart by nothing); the same name in another case is a plain rename. The subgenre stays in its genre (only `name` may be updated, a column grant), and its tracks, which point to it by id, show the new name. A deletion (`DELETE /api/subgenres/:id`, after a confirmation) leaves its tracks with their genre and no subgenre (`on delete set null`). Built-in subgenres are everyone's: `403`; another user's reads as missing: `404`. `useGenres` changes its cached list in place after each, so the library, the editor and the player show the change without reading the list again; a library row still holding a deleted subgenre's id shows its genre, as the server has it after the deletion.
4. **Cover:** a picked image opens the **crop editor** (`CoverCropDialog.vue`, see below); the browser then cuts the chosen square and converts it, uploads it to `covers/<userId>/<trackId>.webp` (overwriting the old one), then sends `PATCH { coverPath }` (`useCoverEditor`, shared with the playlist page). Removing it (`coverPath: null`) makes the server delete the file.
5. The updated track is pushed to the player (`syncTrack`), so the bar, the queue and the full-screen view show the new title, cover, lyrics and description at once.
6. **Replace audio** (the File section): a new audio file, everything else kept, see [7.19](#719-replacing-a-tracks-audio).

**The crop editor** (`CoverCropDialog.vue`, used for track and playlist covers):

```mermaid
flowchart LR
  Pick[Image picked] --> Editor["Crop editor<br/>drag · wheel / pinch / slider zoom<br/>arrows · + / −"]
  Editor -- "Use cover" --> Rect["CropRect<br/>{x, y, size} in source pixels"]
  Rect --> Webp["toSquareWebp()<br/>cut · resize ≤ 800 · WebP"]
  Webp --> Upload["Supabase Storage<br/>covers/&lt;userId&gt;/…"]
  Upload --> Patch["PATCH coverPath"]
```

- The frame shows exactly what the cover will be, with a rule-of-thirds grid. It starts on the centered square (what automatic cropping picks), so "Use cover" right away gives the automatic crop.
- The state is screen-independent (`CropView`: zoom 1-5 and the square's center in source pixels, `app/lib/image.ts`), always clamped so the square never leaves the image: no empty borders.
- Keyboard: arrows move the picture (Shift for bigger steps), `+` / `−` zoom. "Reset" goes back to the centered square.
- Covers read from file tags during an upload are center-cropped automatically (no dialog in the middle of a batch upload); they can be re-cropped from the edit page.

## 7.9 Lyrics and sync

- **Lyrics** (`lyrics`) are free text; a line in square brackets (`[Chorus]`) is a section header. Without sync they are set as the synced lines are (`LyricsView`: size, weight, spacing, headers), so a track reads the same synced or not; only the colour of the line sung and the tap to seek are the sync's. Their blank lines are no lines of their own, as in synced lyrics: one between two verses is a gap above the next, one next to a header adds nothing to the header's gap.
- **Synced lyrics** (`lyrics_synced`) are a JSON array `[{ "time": 12.34, "text": "…" }]` sorted by time. Headers are kept as `{ "time": …, "text": "[Verse 1]", "section": true }` with the time of the line they introduce.
- **The editor** (`LyricsSyncEditor.vue`, its rows and actions in `lib/lyrics-sync.ts`, unit-tested with a fake player) builds its rows from the lyrics (empty lines skipped). <kbd>Space</kbd> or <kbd>↓</kbd> (or the Stamp line button) stamps the next unsynced line with the player's current time; headers are never stamped. On phones Stamp line and Undo move to a bar pinned above the player bar (`position: sticky`, so it stays under the thumb while the lines scroll with the page), and the keyboard legend shows only with a mouse or trackpad (`pointer-fine`). Syncing is done by ear, often without touching the phone for a while: while the Sync tab is open with its track loaded the **screen is kept on** (Screen Wake Lock, `useScreenWakeLock` on VueUse's `useWakeLock`, asked again when the page returns to the foreground and released on leaving the tab), and a stamp gives one short **vibration**, an undo two (`lib/haptics.ts`, Vibration API: Android only, silently skipped elsewhere). "Reload from lyrics" rebuilds the rows keeping the times of lines already synced. While the editor is in use it **claims the keyboard** (`useKeyboardClaim`): the player's shortcuts ([7.5](#75-playback)) wait, so <kbd>Space</kbd> stamps a line instead of pausing, and <kbd>←</kbd> / <kbd>→</kbd> nudge it instead of seeking.
- **Syncing aids** (all manual):
  - speed 0.5× / 0.75× / 1× with the pitch preserved, reset to 1× when leaving the Sync tab (the player bar shows a speed badge meanwhile);
  - a **detailed waveform** (`LyricsSyncTimeline.vue`) that decodes the track itself (the stored 1000 peaks are too coarse to see where a phrase starts), with an `OfflineAudioContext`, and hands the samples to wavesurfer.js: its own decoder creates an `AudioContext`, which opens the audio output on the main thread and, with the player playing, froze the page for seconds, built the first time the Sync tab is opened and kept after that (the editor is mounted hidden with the edit page, and the file is tens of MB: opening the page of the track playing does not download it unless Sync is opened), follows playback, zooms from 20 to 400 px/s and shows a numbered, draggable marker per synced line;
  - a **selected line** (the last stamped, or one clicked in the list or on the waveform): <kbd>R</kbd> replays it from 1 s before, <kbd>←</kbd>/<kbd>→</kbd> move it by 0.05 s (the ±0.1 s buttons of each row do the same with the mouse); <kbd>↑</kbd> undoes the last stamp; <kbd>P</kbd> plays/pauses.
- **After a replaced audio** ([7.19](#719-replacing-a-tracks-audio)) the synced lines are kept, flagged for checking: a warning icon on the Sync tab (its words, "to check", for screen readers alone) and a warning above the editor until **Sync checked**; the detailed waveform is built again from the new file.
- **The glossary** (`lyrics_glossary`): the words and phrases of the lyrics in other languages, a JSON array `[{ "term": "legiones redde", "language": "Latin", "translation": "give me back the legions", "note": null }]`, empty for none (at most 100 entries; `language` and `note` may be null). It is kept apart from the lyrics, which stay as they are, LRC and sync included: the lyrics view finds each term in them by itself (`shared/utils/glossary.ts`), as a whole word or phrase (not inside a longer word), whatever the case (Greek too), in one Unicode form (a lyric read from a file's tags may write "ā" as "a" plus a macron), any run of spaces matching a space, the longer of two overlapping terms first, never in a section header. Written in the editor's Lyrics tab (`LyricsGlossaryEditor.vue`), or for many tracks at once from a file ([7.18](#718-exporting-and-importing-metadata)); the editor counts each term in the lines the view shows (the synced ones when there are any): "Not in the lyrics" is a spelling that differs. In the view (`LyricsView`, everywhere the lyrics show, share pages included) each term is underlined with gold dots; a tap opens its translation in a card under the line and a tap again closes it. On a synced line the term is part of the line's button, which seeks: a click on the term opens the card instead, anywhere else on the line it still seeks. A card opened near the bottom is scrolled into view, and counts as a scroll by hand (auto-scroll waits). Every entry is listed again after the lyrics, for whoever does not remember which word was asked about, and for the keyboard, which reaches the synced lines but not their terms.
- **LRC** import/export (`shared/utils/lyrics.ts`) keeps sections (`[00:10.00] [Verse 1]`, or an untimed `[Verse 1]` attached to the next timed line), supports several timestamps per line and `[offset:]`. The LRC dialog (`LyricsLrcDialog.vue`) imports pasted text or an opened `.lrc` file (shown first, applied with *Apply*), and exports by **Copy** or **Download .lrc** (`Composers - Title.lrc`).
- **Moving synced lyrics to another Chronovault** (e.g. from the local app to production), two ways:
  - one track at a time: *Download .lrc* here, *Open file* + *Apply* + *Save* there;
  - with the audio: download the track (FLAC or MP3 carry the sync, [7.11](#711-downloading-a-track)) and upload that file there: the upload reads the sync back with the rest of the metadata. Description, Suno prompt, visibility and mastering status do not travel this way.
- **While playing**, the active line is found with a binary search (`findActiveLineIndex`, never a header) and scrolled into view; scrolling by hand pauses auto-scroll for 4 seconds. `LyricsView` scrolls inside its own box (`h-full`), so its parent must give it a definite height: otherwise the box grows with the text and has nothing to scroll. **Auto-scroll moves that box only, never the page**: on a share page the box sits in the page's flow, and a visitor who scrolled up to the track list or the vote buttons stays there (`scrollIntoView` would scroll every scrollable ancestor, the page included). The active line is found by its place in the list (the `<ol>`'s children), not through `v-for` refs, whose array Vue does not keep in list order: after a change of track it can hold the new lines in reverse, and the box would scroll to the mirror line of the one sung. The full-screen view also mounts one `LyricsView` per track (`:key`), so a new track's lyrics start at the top instead of where the last ones were scrolled.
- **Where the lyrics show in the full-screen player** (`PlayerView.vue`, inside `PlayerExpanded`'s dialog, and a shared track's page):
  - from `md` the view's body is `TrackShowcase`, for the owner's library, a shared playlist's visitors and a shared track's page alike; it scrolls between the top bar and a bar with the controls, the times, the waveform and the volume (in two rows below `lg`, where one row would leave the waveform about 100px), the bar's edges under the columns';
    in it a band (the title, then composers · album · year · genre), the cover and About on the left, and the lyrics panel on the right, exactly as tall as that column (sized out of the row, `contain: size`), its lines left-aligned, as everywhere in the app, and scrolling inside. Where a scrollbar takes room (Windows, Linux, a Mac set to always show scroll bars) it runs along the panel's right border: the side padding is the scrolling box's own (`*:px-…` on the panel);
  - on phones the normal view shows the track's description under the controls, and the **lyrics view** (top-bar button, shown when the track has lyrics) gives the lyrics the screen: in the one scrolling column they could never fill it, and their auto-scroll would drag the whole view along. It has a small cover and title on top, `LyricsView size="large"` in a box that fills the rest (its lines fade out at the top edge, a CSS mask over its first 1.5 rem, with the first line starting below it so it reads whole before anything scrolled; and at the bottom while there is more to scroll, as in every lyrics box), the waveform and previous / play / next at the bottom. The choice is kept in `localStorage` (`chronovault:lyrics-view`); a track without lyrics shows the normal view whatever the choice. While the lyrics view is open and the music plays, the screen is kept on (Screen Wake Lock, `useScreenWakeLock`, as in the sync editor): reading along means not touching the phone. Paused, or back on the cover, the screen behaves as usual again;
  - the phone/wide switch is a media query in JavaScript (`useMediaQuery`), not CSS, so only one layout, and one waveform, is ever mounted.

## 7.10 Deleting a track

`DELETE /api/tracks/:id`: the row is deleted first (so the track disappears even if storage is slow), the track leaves every playlist, and its plays and votes are deleted with it (database cascade: it disappears from Statistics and from its group's feedback), then the server removes the audio from R2 and the cover from Supabase Storage, best effort. The page drops it from the list and from the player queue, closing the player if it was playing.

## 7.11 Downloading a track

"Download" (track menu in the library and in playlists, button on the edit page) runs entirely in the browser (`useTrackDownload`, `app/lib/tags/`): a Vercel function may not return a 50 MB file. Only the owner downloads: the share pages offer no download ([7.14](#714-sharing)).

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Nuxt API
  participant R as Cloudflare R2
  B->>N: GET /api/tracks/:id + GET /api/tracks/:id/playback
  N-->>B: track data + streaming address
  B->>N: GET /api/stream?…
  N-->>B: 302 to a presigned GET
  B->>R: GET the file (progress in a toast)
  opt FLAC or MP3 with a cover
    B->>N: GET /api/covers/tracks/:id (usually already in the browser cache) → re-encoded as JPEG
  end
  B->>B: write the tags (FLAC / MP3 / WAV writer)
  B->>B: save as "Composers - Title.ext"
```

| Stored format | Tags written | Fields |
|---|---|---|
| FLAC (every converted WAV) | Vorbis comments + PICTURE block (`flac-tags.ts`) | title, artist, composer, album, date, genre, comment, lyrics, synced lyrics, front cover |
| MP3 | ID3v2.3 (`id3-tags.ts`, browser-id3-writer); an old ID3v1 tag is removed | the same |
| WAV (float masters kept as WAV) | RIFF LIST/INFO (`wav-tags.ts`) | title, artist, album, year, genre, comment (WAV has no standard place for a cover or lyrics); text is Latin-1, other characters become `?` |
| OGG/Opus, M4A/AAC, WebM | none: saved as stored | — |

- **The audio is never touched:** only the metadata part of the file is rebuilt (FLAC metadata blocks, the ID3 tag, the INFO chunk). Tags already in the file are replaced, not duplicated. The unit tests read every written file back with music-metadata and compare the audio bytes.
- **What is written** is the saved data (unsaved edits are not): composers become both *artist* and *composer*, the description becomes the *comment*, lyrics keep their `[Section]` headers. The Suno prompt and the mastering status are personal notes and never leave the app.
- **Synced lyrics:** in FLAC, `LYRICS` holds them as LRC text (the common convention: players that support it show them in sync) and `UNSYNCEDLYRICS` keeps the plain text; in MP3, the standard `SYLT` frame (times in ms) sits next to the plain `USLT` lyrics. Uploading such a file reads them back.
- **The cover** is stored as WebP, which many players do not show inside a tag: it is re-encoded as JPEG for the file. A cover that cannot be read only means a file without cover, never a failed download.
- **File name:** `Composers - Title.ext` (or `Title.ext`), with the characters Windows, macOS or Linux refuse replaced by `_`, at most 150 characters.
- **Feedback:** when a download takes more than about 0.7 s, a neutral toast with a spinner shows the progress (a fast download would only flash it, which looks like an error); at the end a toast lists exactly which fields were written.

## 7.12 Storage clean-up

An **orphan** is a file in the user's storage folders that no track or playlist uses: an upload (or a Replace audio, [7.19](#719-replacing-a-tracks-audio)) interrupted between the transfer and the registration, or a best-effort deletion that failed (the old file of a replaced audio included). The **Storage** dialog (the account's menu, `StorageDialog.vue`) finds and removes them.

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Nuxt API
  participant R as Cloudflare R2
  participant S as Supabase Storage
  participant D as Postgres
  B->>N: GET /api/storage
  par
    N->>R: ListObjectsV2 prefix <userId>/
  and
    N->>S: list covers/<userId>/ and covers/<userId>/playlists/ (RLS)
  and
    N->>D: audio and cover paths of the user's tracks and playlists (RLS)
  end
  N-->>B: usage + orphans (deletable, or kept when younger than 24 h)
  B->>N: DELETE /api/storage/orphans (after "Delete N files")
  N->>N: scan again, never trusting the client's list
  N->>R: DELETE each old orphan audio file
  N->>S: remove each old orphan cover
  N-->>B: deleted files, freed bytes, files kept
```

- **Only the user's own folders**, read with the user's own rights: the R2 listing is limited to the `<userId>/` prefix, and Supabase Storage and the database apply RLS. No admin key is involved, so it works the same in production.
- **Never a file in use:** the server compares against the paths of the user's tracks and playlist covers right before deleting.
- **Never an upload in progress:** orphans younger than 24 hours are listed as "Kept for now" (configurable, see [10.1](10-configuration.md#101-environment-variables)). Only a number sets it: a variable left empty, or holding anything else, keeps the 24 hours (`parseMinAgeHours`), so an empty variable never means 0, every orphan deletable at once, the file of an upload still running in another tab included.
- The dialog also shows the space used: audio (R2) and covers, with file counts.
- The clean-up runs when you ask for it; nothing runs on a schedule.

## 7.13 Playlists

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as Nuxt API
  participant D as Postgres
  B->>N: POST /api/playlists {title, purpose?, trackIds?}
  N->>D: INSERT playlists, then set_playlist_tracks()
  Note over N,D: a track refused (404) → the new playlist is deleted again
  N-->>B: 201 PlaylistDetail → navigate to /playlists/:id
  B->>N: POST /api/playlists/:id/tracks {trackIds} ("Add to playlist")
  N->>D: append_playlist_tracks(new): one locked step
  B->>N: PUT /api/playlists/:id/tracks {trackIds} (drag, Move up/down, remove)
  N->>D: set_playlist_tracks(): lock, delete + insert in one transaction
  N-->>B: PlaylistDetail (the page replaces its copy)
```

- **Creating:** from the Playlists page, or from a track's menu → "Add to playlist" → "New playlist…" (the playlist starts with that track). The dialog (`PlaylistCreateDialog.vue`) lives in the layout, so any page can open it.
- **Adding:** "Add to playlist" → a playlist appends the track; a track already there keeps its place ("Already in …"). On the playlist's own page, **Add tracks** (`PlaylistAddTracksDialog`) shows the library in a dialog, searched like the library (title, composers, album), without the tracks already in it, at most 100 rows at a time (the search narrows the rest). The ticked tracks are appended through the page's own save queue (the `PUT` below), so an add never races a reorder or a removal still being saved.
- **Reordering and removing** save immediately (`PUT …/tracks` with the full ordered list). The page updates optimistically and rolls back if the request fails. **One save at a time**: a change made while a save runs waits for it and then goes (only the latest such change, since each carries the whole list), so two quick reorders reach the server in the order they were made and the older list never overwrites the newer one. Drag uses SortableJS through a handle (works with touch; `useSortableList` and `<DragHandle>`, shared with the "Up next" panel); Move up/down is the keyboard-friendly alternative.
- **Atomic order.** `set_playlist_tracks()` deletes and re-inserts every row in one database transaction, running with the caller's rights: a playlist or a track that is not the caller's is "not found" (404), and a list past 1000 tracks fails as a whole (the table's own limit, [8.5](08-data-model-and-security.md#85-security-guarantees)). Entries are never updated in place: a reorder rewrites the list. Its tracks are locked first (`for key share`), so deleting one of them at the same moment (another tab) waits for the rewrite instead of deadlocking with it (a `500`); a track deleted just before is "not found" (404). Appending is one step in the database too (`append_playlist_tracks()`: at the end, in order, skipping tracks already there), not a read followed by a rewrite. Both lock the playlist's row first, so writes to the same playlist at the same moment run one after the other: two appends both land, and two replacements never clash (without that lock, they could lose a track, or fail with `409`).
- **Covers.** A custom cover goes through the same crop editor as track covers, and is uploaded to `covers/<userId>/playlists/<playlistId>.webp`. Without one, the UI shows a **mosaic**: the server lists the cover addresses of the first 4 tracks that have one (the same cached `/api/covers/tracks/…` images as the library); 4 covers make a 2×2 grid, fewer show the first alone (`PlaylistCover.vue`).
- **Play all** (gold) queues the playlist's tracks in order in the normal player; **Shuffle** beside it (playlists, not groups of versions) turns shuffle on, as the bar's own button would, and starts the playlist from a random track, the others shuffled after it (`playShuffled`): a new start on every press, never a pause. On phones both are their icons alone. The store remembers where a queue was started from (`queueFrom`: `playlist:<id>`, or nothing for the library), so the button turns into Pause only while **this playlist** plays, and a row's highlight and its click (pause/resume) follow the same rule: one of its tracks playing from the library leaves "Play all" a Play that starts the playlist, not a Pause of the library. Without a page name (the library, a track's editor) a click on the track playing toggles it whatever its queue.
- **Editing.** The playlist page loads with `GET /api/playlists/:id` and saves with `PATCH /api/playlists/:id` (title, description, visibility, cover), through the same `useEditForm` and `useCoverEditor` as the track editor. Title, description and visibility are edited in a dialog, "Edit details" (`PlaylistDetailsDialog`; on phones it shares a ⋮ menu with Send to…, so the title keeps its row): each opening starts from the saved values, Cancel drops what was typed, a successful save closes it and hands the saved playlist back to the page; `coverPath: null` removes the custom cover and deletes its file.
- **Deleting** a playlist (`DELETE /api/playlists/:id`) removes it and its custom cover; its tracks stay in the library.
- **Two purposes.** Everything above also serves the groups of versions made by "Share for feedback" (`purpose: 'versions'`): they are listed on their own Versions page and left out of the Playlists page and the "Add to playlist" menus; the library menu has "Add to group" for them instead ([7.17](#717-draft-versions-and-feedback)).

## 7.14 Sharing

| Visibility | Who can listen | Share page |
|---|---|---|
| `private` | Only the owner, and visitors of a shared playlist holding it, there only | None: the link answers `404`, exactly like a missing item |
| `unlisted` | Anyone with the link | `noindex`: kept out of search engines |
| `public` | Anyone with the link | Can be indexed by search engines |

Whatever the visibility, a share page offers no download: only the owner, signed in, downloads files ([7.11](#711-downloading-a-track)).

There is no public catalog: other people reach an item only through its link (`/t/<track id>` or `/p/<playlist id>`); ids are random UUIDs, so links cannot be guessed. The share boxes and "Copy share link" use the **saved** visibility: a change applies once saved.

**Share sheet on touch screens** (`useShareLink().shareLink`): on a touch screen whose browser has the Web Share API (Android, iPhone, iPad) the button and the menu item read "Share link" and open the device's share sheet with the title and the link; with a mouse they copy the link (desktop share sheets are rarely what anyone wants). Closing the sheet does nothing; a refused sheet (e.g. "Share for feedback", where the request to create the group can take long enough after the tap for the browser to refuse) falls back to copying. The choice is made after mount, so the server-rendered page and the first client render agree.

**A shared track** (`pages/t/[id].vue`) **is the player**: its page is `PlayerView`, the full-screen player's own view (`embedded`, `shared`), so a visitor sees the track as its owner does in the full-screen view, without the owner's tools. A page holds one track, so instead of the transport buttons it has a named **Play** (previous and next have nowhere to go, stop only does what a click on the waveform does). On phones: cover, title (Cast at the end of its row, after a friend's share button: the page has no top bar), composers, album · year · genre, the waveform, Play and **Lyrics** side by side, then "About this track"; Lyrics opens the lyrics view (the lyrics filling the screen, the waveform, then Play and Lyrics again, lit, a second press going back to the normal view). From `md` the showcase: the band, the cover and the description on the left, the lyrics beside them, and the bar at the bottom of the window with Play, the waveform, a friend's share button and Cast, the showcase scrolling between.

- **No player bar on this page** (`playerBar: false` in its page meta, read by the public layout) while the player is on its track: the page is the player. The track is cued, paused, when the page opens, so the waveform and the length are there before Play; until the player holds it the view shows the page's own data (`track`). **Unless the player already holds something**, a friend's playlist going on from another share page: opening the page never takes the player over. That music goes on in the player bar, which the layout shows for anything but the page's own track, and the page's Play reads "Play" and starts its track from the start in its place (`playShared`), the bar then going.
- **Drawn in the browser** (`ClientOnly`): the view picks its layout by the window's width, which the server rendering the page cannot know, and would otherwise hydrate as another layout. The server's HTML has the cover and the title until then; the link previews read the meta tags, not the page.
- **The same information as a playlist's tracks:** a track played from a shared playlist shows the same view in the full-screen player, and a track sent alone is that view as a page.

Loading and playing it:

```mermaid
sequenceDiagram
  participant V as Visitor (no account)
  participant N as Nuxt (SSR)
  participant DB as Postgres
  participant R2 as Cloudflare R2
  V->>N: GET /t/:id
  N->>N: GET /api/shared/:id (useSharedItem, during SSR)
  N->>DB: get_shared_track(id) as anon
  DB-->>N: shareable fields (no row if private)
  N-->>V: HTML: title, cover, lyrics + og: meta tags
  Note over V: the page cues the track: its address, paused
  V->>N: GET /api/shared/:id/playback
  N->>DB: get_shared_track(id)
  N-->>V: streaming address /api/stream?… (6 hours)
  V->>N: GET /api/stream?… → 302 to a presigned GET
  V->>R2: streaming (range requests)
```

**A shared playlist** (`pages/p/[id].vue`) works the same way through `get_shared_playlist(id)` and `get_shared_playlist_tracks(id)`. Its header (`ShareHeader`) has a small cover beside the title and the summary, then **Play all** and **Shuffle** (the whole width on phones), the description under them, then the track list: a large cover would push the list, what a friend opens the link for, and a group's hearts below the first screen. It is played like the owner's playlist page. **Shuffle** plays the playlist in a random order (`playSharedPlaylistShuffled`: drawn once, since shuffle mode itself is the library's and a shared list has no original order to go back to); a row chosen afterwards plays it in order again from there. A group of versions has Play all alone: its versions are for comparing. The page shows no lyrics: they are in the full-screen view, with the cover and the description, opened from the player bar.

The track being played is the queue's track (`displayTrack`), so a track chosen shows at once, while it loads and after it failed, and a click on any row goes through the store (`playSharedPlaylist`), which pauses / resumes the track it is on and starts any other, as on the owner's page. After a failed track Play all tries that track again.

Audio comes from `GET /api/shared/playlists/:id/tracks/:trackId/playback`, which signs **only tracks that belong to that shared playlist**. It reads that one file's path (`get_shared_playlist_track_audio`), and the cover route the one cover it needs (`get_shared_playlist_cover`), rather than the whole list, lyrics, synced lyrics and peaks included (up to ~11 KB per track), at every change of track.

- **Only shareable fields leave the database.** Other people cannot read the `tracks` or `playlists` tables at all. The `get_shared_*` functions (security definer) return title, composers, album, year, genre name (the subgenre's when set, else the genre's), description, lyrics, peaks and duration, never the Suno prompt, the mastering status or the owner's account (checked by pgTAP tests). The storage keys of the files (`audio_path`, `cover_path`) do come back, since the server needs them to sign the files: they start with the owner's user id, and a key alone opens nothing (both stores are private, every file is reached through a signature, and a row can only name its own files, [8.5](08-data-model-and-security.md#85-security-guarantees)). Nor can the keys be listed: someone else's shared files are signed by their exact name only, so Storage's list endpoint, called with the public key, names neither a user's folder nor the ids inside it.
- **No downloads.** Neither page offers the file: a link is for listening. The shared API carries nothing a download would need: no file extension, and a playlist's list has neither its tracks' visibility (a friend it was sent to learns which are not private, by `canShare`, 7.20) nor their storage paths (migration `20261130000000_shared_playlist_tracks_no_downloads.sql`). It is not a lock: the streaming address the player gets is the whole file, which a determined visitor can save with the browser's developer tools (untagged) until it expires. In the track editor the visibility cards say who can listen, so the sharing box beside them keeps only what they do not: the Suno prompt and the mastering status are never shown.
- **Private tracks inside a shared playlist** can be heard through that playlist only: their own `/t/` link still answers `404`, and their audio is signed only via the playlist's id. The playlist editor warns how many private tracks are included.
- **Link previews.** The pages set `og:title`, `og:description`, `og:image` and `robots`. The image points to `/api/shared/…/cover`, a stable address that redirects to a fresh signed URL (previews are cached for a long time; signed URLs expire). A playlist without a custom cover uses its first track cover. An item with no cover at all, or a link no longer available, shows the Chronovault artwork (`/cover-fallback.jpg`, a static JPEG), and `og:site_name` is "Chronovault".
- **Revoking.** Making an item private closes its page immediately (the next request answers `404`); an audio URL already handed out keeps working until it expires, at most 6 hours. A friend it was **sent to** keeps reaching it until it is unsent (7.20).
- **Sent to a friend.** Every function behind these pages (`get_shared_*`, a group's vote through `shared_group_owner` and `get_version_vote`, `record_play`, and `private.is_shared_track_file` for the covers a page may sign) accepts "not private, **or sent to the signed-in account**" (`private.sent_to_me_track` / `sent_to_me_playlist`, `20261204000000_friend_items.sql`): the friend opens the very page a link opens, signed in, and anyone else finds a private item missing. The pages are server-rendered, so their first read goes through `useRequestFetch()`, which carries the visitor's cookies (the global `$fetch` would ask as nobody, and a friend's private item would render as missing). A signed-in visitor gets **Back** in the header (`layouts/public.vue`): back to where they came from in the app, Shared with me with its scroll, or, the page opened from a link, to their home (`/`, which the role middleware turns into Shared with me for a friend).
- **The header** (`layouts/public.vue`): for a visitor without an account, the logo with its tagline and the theme; for a signed-in one (a friend, the owner) the app's own, as on Shared with me: the logo, the account's menu (the theme is in it) and **Back**. The menu is drawn in the browser only (`ClientOnly`): it picks a popover or a panel by the window's width, which the server rendering these pages cannot know.
- **A shared playlist's player is the app's** (`layouts/public.vue`), so a friend finds the owner's model: nothing until something plays, then **the player bar** at the bottom (`PlayerBar`, shown while the player is active, the page keeping room for it with `app-bottom` / `has-player` as the app's layout does), and its title area or Expand opens **the full-screen view** (`PlayerExpanded` with `shared`: no "Edit track", for a track without lyrics "No lyrics" without the owner's hint to add some (`LyricsView`'s `shared`), the genre read from the shared track, and no request for the owner's genre list). Up next, shuffle and repeat hide themselves, as they do for anything but the library (`queueEditable`, `modesApply`); the ✕ of the bar and of the view stops the music and puts the player away. The pages do not cue anything on load: the bar would show before anyone pressed Play. The lock-screen card and media keys work here too.
- **Leaving a public page** stops its music, unless the next page has the player bar too (`keepsSharedPlayback` in `lib/account.ts`, checked by each page's `onBeforeRouteLeave`): another share page, or, for a friend, their own pages (Shared with me, the profile, the player's log), whose layout (`layouts/listener.vue`) carries the same bar and full-screen view, in the same visitor's mode. So a friend who starts a playlist and goes Back to Shared with me keeps listening. A visitor without an account leaves only for the sign-in pages, which have no bar to stop the music with, and an owner goes back to a library whose player is their own: for both it stops. Turning the screen off does not stop it either: playback goes on, from one track to the next.
- **One implementation for both pages.** `useSharedItem` loads the item during SSR and sets the `404`/`500` status, `useShareMeta` writes the preview tags, `<ShareUnavailable>` renders the "not available" state. On the server, `toSharedTrackContent` builds the shareable fields of a shared track and of every track of a shared playlist, and `playbackSource` (`server/services/playback.ts`) builds their streaming addresses.

## 7.15 Where each piece of data lives

| Data | Stored in | Who reads it |
|---|---|---|
| Accounts, sessions | Supabase Auth | Supabase; the session JWT in browser cookies |
| Track metadata, lyrics, peaks, visibility | Postgres `tracks` | Owner (RLS); shareable fields via `get_shared_*` |
| Genres and subgenres | Postgres `genres` (a fixed list), `subgenres` (built-in + custom) | Everyone (the genres, built-in subgenres), owner (custom subgenres) |
| Playlists, groups of versions and their order | Postgres `playlists` (`purpose` tells them apart), `playlist_tracks` | Owner (RLS); shared ones via `get_shared_playlist*` |
| Audio files | Cloudflare R2 (`<userId>/<trackId>.<ext>`; `<userId>/<trackId>.<revision>.<ext>` after a Replace audio, 7.19) | Anyone holding a streaming address or the presigned URL it redirects to, both issued by the server and expiring |
| Covers | Supabase Storage `covers` (private) | The owner, through `/api/covers/…` (and a copy in their browser cache); visitors of shared pages, through signed URLs issued under the storage policies |
| Volume | Browser `localStorage` (`chronovault:volume`, like every key of the app: `lib/storage-keys.ts`; legacy `chronoplayer:` keys are moved there on the first visit) | That browser only; used with a mouse or trackpad only (touch screens play at full level) |
| Lyrics view on or off (phones' full-screen player) | Browser `localStorage` (`chronovault:lyrics-view`) | That browser only |
| Play queue (track ids, current track, position) | Browser `localStorage` (`chronovault:queue`) | That browser, for the signed-in user only |
| Shuffle and repeat | Browser `localStorage` (`chronovault:playback-modes`) | That browser only |
| Install banner closed | Browser `localStorage` (`chronovault:install-banner-dismissed`) | That browser only |
| Listener id (a random id, for plays and votes) | Browser `localStorage` (`chronovault:listener-id`) | Sent with plays and votes; identifies nothing but the browser |
| Visits to the share pages | Vercel Web Analytics (aggregated, no cookies) | The owner, through `/api/analytics` (the server holds the Vercel token) |
| R2 credentials, Vercel token | Server environment only | The server |

## 7.16 Statistics

**Counting** happens on the deployed site only (`plugins/web-analytics.client.ts`):

- `@vercel/analytics` loads Vercel's script from `/_vercel/insights`, which exists only on Vercel deployments: the plugin runs only when `public.webAnalytics` is true, i.e. the build ran on Vercel (`VERCEL=1`).
- Its `beforeSend` hook drops every event except the **share pages** (`/t/<id>`, `/p/<id>`, `isSharePagePath` in `shared/utils/share-paths.ts`) and every visit by a **signed-in** user: the owner opening their own link does not count, and private app pages do not use up the plan's allowance.
- No cookies; Vercel counts unique visitors with a hash that changes every day. Vercel cannot count plays (custom events are not part of its Hobby plan): the app counts them itself, see **Plays** below.

**Reading** (`GET /api/analytics?days=7|30`, `analytics.service.ts`):

```mermaid
sequenceDiagram
  participant B as Browser (stats page)
  participant N as Nuxt API
  participant D as Postgres
  participant V as Vercel Analytics API
  B->>N: GET /api/analytics?days=30
  N->>D: the user's tracks and playlists (RLS)
  N->>V: 6 aggregate queries filtered on their paths<br/>(total, per day, per path, referrer, country, device)
  V-->>N: rows
  N-->>B: AnalyticsReport (source: vercel)
```

- **Only the user's pages:** Vercel counts the whole site, so every query is filtered on `environment eq 'production' and requestPath in ('/t/…', '/p/…')`, with the paths of **all** the user's tracks and playlists (a page made private again keeps its past visits). The filter is limited to 2048 characters, so paths go in groups of 40 and the groups' results are summed (unique visitors of different groups can then count twice).
- The **token** stays on the server (`runtimeConfig.analytics`); the browser only sees the report. Vercel errors become a `502` with a readable message (`refused the access token: check NUXT_ANALYTICS_TOKEN`), never the token.
- **Where the numbers come from** (`server/utils/web-analytics.ts`, the report's `source`):

| Situation | `source` | The page shows |
|---|---|---|
| Token and project id configured | `vercel` | Real data |
| Not on Vercel (local, Docker, e2e) and not configured | `demo` | **Made-up numbers** around your real tracks and playlists, deterministic, under a yellow "Demo data" banner |
| On Vercel without token or project id | `unconfigured` | How to configure it ([13.6](13-deployment.md#136-statistics-vercel-web-analytics)); never demo data, which could be mistaken for real |

- The page lists every shared item (even without visits) and every item visited in the period, each named for what it is: Track, Playlist, or Versions for a group of versions (the report carries each playlist's `purpose`); "Private now" marks a page no longer shared. A chart with nothing to draw says so ("No plays in this period") instead of showing bare axes.

**Plays** are counted by the app itself (table `plays`), so they are real everywhere, local development included, and visitors with an ad blocker count too:

- **When:** `plugins/play-counter.client.ts` follows the player's position and asks `lib/play-tracker.ts` how much has really been listened to: only the position moving forward a little at a time while playing at normal speed. A seek, a pause or the slowed-down playback of the lyrics sync editor adds nothing. A **play** is 30 seconds, or half of a shorter track; it is **completed** at 90%. Each listen is measured on its own: the count starts again on a new track, on another context, and when the same track **starts over** (repeat one, "repeat all" on a single track, or play pressed after it ended: the player's `listen`). A replay chosen again is a listen again; the server then decides what it adds (one row per listener, track, context and day: the same day it can only mark the play completed, another day it is a new play). The plugin then sends `POST /api/plays` (again with `completed` at 90%); a failed report is simply lost.
- **Where:** every player counts. On the share pages the context is the track's own page or the shared playlist the track is heard through (`playlistId`); in the library the plays are the owner's own.
- **Who:** `record_play` (SQL, `security definer`) recognises the **owner by the session**, never by what the browser says, and stores their plays as `owner` plays, shown apart ("Your own plays"). A **friend** signed in, approved by the owner ([7.20](#720-friends-and-invitations)), is recognised the same way, whatever page they came from: their plays are `friend` plays under their account's id, so they are one listener on all their devices. Anyone else is a `visitor` (a friend waiting for approval and another owner's listener included), identified only by a random id kept in their browser (`lib/listener-id.ts`, also used for votes): one play per listener, track, context and UTC day (replaying the same day only marks the play completed). The function accepts a play only where the caller can listen: a non-private track on its own page, a track inside a non-private playlist through that playlist, or the caller's own track; anything else answers like a missing track (`404`).
  - **At most 100 different visitors per track and UTC day** are counted, whatever the context: a 101st new browser id gets `429` (the player ignores it, the listener notices nothing), while a visitor already counted today still marks the play completed. **The cap counts people, not plays:** a friend who replays a track for hours takes one place the first time and is never refused again that day, even once the 100 places are taken (their replays were one play anyway: one row per listener, track, context and day). And no cap ever stops the music: past it, playback goes on and only the counting stops. Your own plays and a friend's are never capped. The cap is there for scripts making up a new id per request, not for friends ([8.5](08-data-model-and-security.md#85-security-guarantees)).
- **Reading** (`GET /api/analytics/plays?days=7|30`, `plays.service.ts`): the period's plays of the user's tracks (RLS: owner only, read 1000 rows at a time since PostgREST cuts longer results), summed in total, per day and per share page (`/t/<id>` or `/p/<id>`, the same key as Vercel's items, so the page joins both lists). Plays heard through a playlist deleted since still count in the totals.
- **The page** shows both: tiles (views, visitors, pages visited · plays, listeners, your own plays), **one chart each** for views and plays per day (different scales, never one shared axis: `StatsDailyChart` takes any one number per day), and every shared page with its views and its plays (how many to the end). When friends listened in the period, **Friends' plays** ranks them by plays under the names the owner gave them (`friends`, read beside the plays); friends removed since share one row, "A former friend", their plays still counted. Without Vercel's numbers (`unconfigured`), the plays are still there.

## 7.17 Draft versions and feedback

A track is a **draft** (a work in progress) or **final** (`tracks.status`, enum `track_status`). New uploads start as drafts (the column default).

```mermaid
flowchart LR
  Upload["Upload 2-3 Suno versions<br/>(drafts)"] --> Select["Library → Select<br/>tick the versions"]
  Select --> Share["Share for feedback<br/>unlisted group of versions + link copied"]
  Share --> Friends["Friends open /p/…<br/>listen (plays counted) and pick one ♥"]
  Friends --> Feedback["Versions page<br/>votes, plays, comments"]
  Feedback --> Final["Mark the chosen one final<br/>(voting closes)"]
  Final --> Delete["Filter Drafts → Select all → Delete"]
```

- **Marking:** "Mark as final / Mark as draft" in the track menu (library or group of versions), the *Final version* switch on the edit page (Status, under the cover), or *Mark final* on a selection. Each is a `PATCH /api/tracks/:id { status }`; a selection sends one request per track, five at a time (`mapSettled`, `lib/concurrency.ts`: a selection can hold the whole library, and a burst of hundreds would only queue up), and reports partial failures.
- **Selection mode** (`pages/index.vue` with `useTrackSelection` and `LibrarySelectionBar.vue`, `TrackList.vue` with `selectable`): checkboxes on every row; a click on a title ticks it instead of playing, while the cover still plays, so versions can be compared while choosing. Only visible tracks stay selected (changing a filter unticks the hidden ones), so an action never touches what is not on screen. The bar stays under the header while scrolling; on phones it sits at the bottom of the screen, in the tab bar's place (`data-replaces-tab-bar`: both at once would leave little of the list), its actions an icon over a short name. On touch screens a **long press** on a row (`useLongPress`, one set of pointer listeners on the list, so the rows the virtual list draws and drops need none) turns the mode on with that track ticked and a short vibration: a touch held 450 ms without moving more than 10 px; moving, or the browser taking the touch over to scroll, drops it. The click that follows the finger's release is swallowed (it would tick the track and then untick it at once), and while a finger is down the browser's own long-press menu and text selection stay away; the row's checkbox and "⋮" menu keep their own taps. A mouse is unaffected. The ✕ that leads the bar ends the mode, within reach on phones where "Done", at the top of the page, is not once the list is scrolled.
- **Share for feedback:** one `POST /api/playlists` with `purpose: 'versions'`, `visibility: 'unlisted'` and the ticked tracks, titled after their common name (`lib/feedback-playlist.ts`: "Night drive v1" + "Night drive v2" → "Night drive – versions"), then its link is copied. Like any shared playlist, it shares its private tracks inside the group only ([7.14](#714-sharing)).
- **Groups of versions are playlists with another purpose** (`playlists.purpose`, enum `playlist_purpose`): same tables, RLS, share links, storage rules and editor, so nothing about sharing exists twice. Only where they appear differs: `GET /api/playlists?purpose=versions` feeds the **Versions** page (`pages/versions/`), while the Playlists page and every "Add to playlist" menu ask for `purpose=playlist` (the default). The purpose is set at creation and never changes. Each purpose has its own cached list (`usePlaylistList(purpose)`); a `/playlists/:id` link to a group redirects to `/versions/:id`.
- **The group's page** (`PlaylistEditor` with `purpose="versions"`) is the playlist editor worded for versions, with a **Final** badge on the chosen one and "Mark as final / draft" in each version's menu. A group is created only by "Share for feedback", but its versions change afterwards like a playlist's tracks: **Add to group** in a library track's menu (`useVersionGroups`, left out while the user has no group, since an empty submenu would be a dead end), **Add versions** on the group's page, and "Remove from group" in a version's menu. Only **drafts** are offered to join, in both: a final track is a version already chosen, not one to vote on. It is a choice of the interface, not a rule of the server: a version marked final inside the group stays there.
  - **The group's song comes first, as a hint.** A group's song is its title without " – versions" (`groupSongName`, `lib/feedback-playlist.ts`); a track is one of its versions when its title starts with that name and the name's last word ends there (`isVersionOf`: "Rain 2", "Rain2" and "Rain (Cover)" are versions of "Rain", "Rainbow" is not; case folded as in the search). "Add to group" lists those groups on top, a divider before the others, and "Add versions" starts its search from the song's name, while the song has a draft left to add (otherwise from an empty search, which would read as an empty library). Nothing is refused: a version whose title does not match (a typo, a new title) is one menu entry lower, or one cleared search away. A version taken out keeps its votes stored (`version_votes`), uncounted while it is outside the group, and counted again if it comes back. The public page says "Versions · 3 versions" instead of "Playlist · 3 tracks" and, without a description, asks the listener to pick a favourite.
- **Share pages:** `get_shared_track` and `get_shared_playlist_tracks` return the status; drafts show **Work in progress** on `/t/…`, and **WIP** in the list on `/p/…`.
- **Votes** (table `version_votes`): on a group's public page each version has a **heart**; a friend picks one (choosing it again takes the pick back) and can add a **name** and a **comment** for the owner, saved with **Save note** (a note typed and not saved yet stays when they pick another version: only the fields still showing the saved note follow the new pick). One pick per browser and group (the random id of `lib/listener-id.ts`), changeable at will. A **friend** signed in and approved has one pick on all their devices instead, kept under their account's id, and the panel shows their name ("…, as Lisa") in place of the name field: the vote takes the name the owner gave them, as it is when they pick.
  - **How to vote is said under the title**, after the group's description (its question), above the list: "Listen to each version, then choose the heart next to your favourite". The vote state loads in the browser only, so until it does the page reads "open" from the versions (closed once one is final): the line is in the server-rendered page and the list does not move; the loaded state then hides it for the owner or a vote closed meanwhile, and a state that fails to load (no hearts) hides it too.
  - **A pick is stored as soon as the heart is chosen**, with no Save: the panel under the list reads "Your pick: …" with **Saved** ("Saving…" while a request runs), what the server answered, never a guess. Nobody sees anyone else's pick; the owner opening their own group gets a note instead of the hearts (the API refuses an owner's vote with `403`).
  - Everything goes through `PUT`, `DELETE` and `GET /api/shared/playlists/:id/vote` (with the browser's id; `useVersionVote` on the page), which call `cast_version_vote`, `withdraw_version_vote` and `get_version_vote` (SQL, `security definer`): the group must be shared and the version must belong to it.
  - **A group takes at most 50 votes** (`MAX_GROUP_VOTES`): a 51st new voter gets `429` and a toast "This group is full", while voters already in can still change or take back their pick (taking one back frees its place). A friend's vote is never refused by the cap.
- **Voting closes** as soon as a version of the group is **final** (`409` from then on, and the public page shows which one was chosen, with a **Chosen** badge); marking it draft again reopens it. A pick of a version since removed from the group stops counting.
- **Feedback on the Versions page** (`GET /api/playlists/:id/feedback`, `PlaylistVersionFeedback.vue`): whether voting is open, votes and listeners in total, one row per version with its votes as a bar and its plays heard through the group's link (visitors and friends, not the owner), and the picks that came with a name or a comment, most recent first. Each version's row in the list also shows its votes and plays. Marking a version final or removing one reloads it.
- **New feedback** (table `feedback_seen`, `useUnseenFeedback`; on the group's page `useVersionFeedback`): a vote cast or changed (comment included) after the owner's last visit to its group is **new**. `GET /api/feedback/unseen` counts the new votes per group; the header shows a **dot on "Versions"** while there are any (checked again whenever the app comes back to the screen) and the Versions page a **"N new" badge** on each such card. Inside the group, the panel says "N new votes since your last visit" and marks the new comments. Opening a group clears its badge and its share of the dot at once; the **visit is recorded when the owner leaves** (another page, the tab hidden or closed: `POST /api/playlists/:id/feedback/seen`, sent with `keepalive`), so the new marks last the whole visit even when the feedback reloads. It is recorded up to when the feedback on screen was read (`asOf`), not up to "now": a vote that arrives while the owner looks at an older copy stays new. The server never records a time in the future, nor moves a visit back (a later one from another device is kept). The visit is stored on the server, in a table of its own rather than in `playlists` (a playlist update moves its `updated_at`, which versions its cover addresses): the same on every device. A group with no visit recorded counts from its creation. Plays are not "new feedback": only votes and comments are.
- **Statistics** count a group's link like any playlist link (`/p/…`), its plays included.
- **Bulk delete:** one `DELETE` per ticked track, five at a time as when marking, after one confirmation listing them; tracks that fail stay selected for a retry. The deleted ones leave the library and the play queue in one pass each (`removeTracks`, with a set of ids): looking every track up in a list would cost millions of comparisons for a few thousand tracks. Deleting the track playing, or the one the queue is moving to while it loads, closes the player.

## 7.18 Exporting and importing metadata

Every track's metadata is downloaded in one file, and many tracks uploaded at once (files without tags take their file name as title, 7.3) are filled in from one, in **Excel (.xlsx), CSV or JSON** (the account's menu → **Export & import**, `pages/tracks/import.vue`, its **Metadata** tab; the lyrics glossaries are its second tab, below). The server gives every field of every track in one request (`GET /api/tracks/metadata`) and saves through the edit page's own `PATCH /api/tracks/:id` per track; reading, writing and comparing the files happens in the browser.

1. **The download**, in any of the three formats (`app/lib/metadata-files.ts`): every track by title with **every field** (composers, album, year, genre and subgenre by name, mastered as yes / no, status, visibility, description, Suno prompt, lyrics; not the synced lyrics, which the import never changes, nor the glossary, which has a file of its own, below). It is the **export and the template** alike: imported back unchanged, it changes nothing. Excel's is in the app's colours: a dark band with the title and how to fill it in, the column groups (Track, Credits, State, Texts: the short columns next to the title, the long texts last, the order of the CSV and JSON downloads too), the headers with `title`, the key, in gold, rows alternately tinted, the header rows staying in view (not the title column: frozen, it would split the band's merged cells at its edge, and scrolling right would cut the title and the note), and a value the import would refuse (mastered, status, visibility, year, genre, subgenre) turning **red** as it is typed (conditional formatting, down to row 1000); rows with a long text kept three lines high (Excel would grow a row to forty lines of lyrics; the whole text shows in the cell when selected); a **Help** sheet says what each column takes, as the page does, then lists the **genres and subgenres**, one row per subgenre with its genre and "yours" on the user's own. The genre and subgenre rules look names up in that list: a genre not in it is red; a subgenre is red when it is a genre's name, or a built-in subgenre of a genre other than the row's (a new name stays as it is: the import creates it). The page has the same list (`GenreReference`, a `HelpAccordion` closed by default like the column help above it, with a search box), for CSV and JSON, which have no Help sheet. At its top, **Your subgenres** lists the user's own, each with its genre, to rename or delete ([7.8](#78-editing-a-track), the genre step): where every name is listed, a typo made by an import is found. The reader takes as headers the row, among the first ten, that names the most columns, so the band above them is skipped. CSV and JSON are plain text: no styles. Without tracks, one example row.
2. **The filled-in file is read**: Excel through `read-excel-file`, written with `write-excel-file` (both pinned, their `universal` builds: the default ones run in Web Workers made from blob addresses, which the CSP's `worker-src 'self'` refuses); CSV parsed in the app (quoted cells with line breaks for lyrics, `""` for a quote, a byte-order mark dropped), its separator found from the header line, a **comma, a semicolon (what Excel saves in locales with a decimal comma) or a tab**; JSON as a list of objects, or `{ "tracks": [...] }`.
3. **Rows to fields** (`shared/utils/metadata-import.ts`, `parseImportRows`): headers are matched case aside and without spaces, underscores or dashes ("Suno prompt" = `suno_prompt`), with a few other names (artist → composers, version → status); unknown columns are ignored and listed. **An empty cell sets nothing**: the field keeps its value. Texts follow the edit form's own rules (`trackMetadataSchema`); a year is a number from 1000 to 9999; mastered takes yes / no, true / false, 1 / 0, sì; status draft / final (wip as draft); visibility private / unlisted / public. A cell that cannot be read is named, with its row.
4. **The plan** (`planImport`): each row finds its track by **title, trimmed, case aside, and accents compared in one Unicode form** (`foldCase`: a title read from macOS tags may write "ì" as "i" plus an accent, a typed one as one character). It is compared with every field of the track, the long texts too (line endings and outer spaces aside: Excel and CSV may write `\r\n`). Nothing is saved yet: the page lists, per track, each field before → after (long texts shortened, lyrics as a line count, "edited" when the count is the same), and every row it will **skip, with why**: no track has the title, several tracks share it, it is on more than one row of the file, or a value cannot be read, the genre is not one of the list, or the subgenre is incoherent with its genre. The subgenre is looked for under the row's genre cell, else (a built-in name) under its own genre, which the row then sets too, else under the track's genre; one the genre does not have yet is listed under **New subgenres**, to be created as the user's own; a subgenre with no genre anywhere skips the row. A new genre without a subgenre cell shows the old subgenre going. New lyrics on a track with synced lyrics leave those as they are, said under the track.
5. **Apply**: the new subgenres are created (the user's own, under their genre, as in the editor), then the tracks are saved five at a time, as the library's bulk actions are (`mapSettled`); the failures are listed, the rest stays saved, and the page's metadata and the library's list are read again (the next download, and the next file, see the new values).

**The lyrics glossaries** ([7.9](#79-lyrics-and-sync)) have their own export and import in the page's second tab, **Lyrics glossaries** (`LyricsGlossaryImport`), in the same two steps: a track has one row in the metadata file and a glossary many, so the file has **one row per entry**, with the columns `title`, `term`, `language`, `translation`, `note` (also "Song", "Word or phrase", "Meaning", "Notes").

- **The download** (`app/lib/glossary-files.ts`), Excel, CSV or JSON: every track by title, its entries in its glossary's order, **a track without a glossary on a row with its title alone**, so the file lists every title to fill in. Excel's is in the metadata download's colours, each track's rows tinted alike, a term without a translation (or the reverse, or an entry without a title) red as it is typed, a Help sheet after it. Imported back unchanged, it changes nothing.
- **Reading** goes through the metadata readers (`readMetadataFile`, given the glossary's columns: the header row found among the first ten, CSV separators, JSON as a list or `{ "glossary": [...] }`). A file without `title`, `term` and `translation` columns is refused: every row would read as a title alone and empty its glossary (the metadata file picked by mistake).
- **The plan** (`shared/utils/glossary-import.ts`): rows are grouped by title, matched as the metadata import matches (`foldCase`). **A track's rows replace its whole glossary, in the file's order; a track the file does not name keeps its own.** A title alone among other rows of its track adds nothing; alone, it empties the glossary. Each entry is checked with the edit page's own schema (`glossaryEntrySchema`). The preview lists each glossary that changes ("0 → 3 entries", or "edited" when the count stays) with the **terms its plain lyrics do not have** (`countGlossaryTerms`: not underlined, a spelling to check; not checked for a track with synced lyrics but no plain ones), and every title it **skips, keeping its glossary**: no track has it, several tracks do, more than 100 entries, or a row that cannot be read (term or translation missing, too long), since saving the other rows would drop that entry.
- **Apply** saves each glossary with `PATCH /api/tracks/:id` (`{ lyricsGlossary }`), five at a time; failures are listed and the page's data read again.

## 7.19 Replacing a track's audio

A track uploaded before mastering gets its master without losing anything: **Replace audio**, in the editor's File section (`TrackEditSidebar` → `TrackReplaceAudioDialog`, the work in `useAudioReplace`), swaps only the audio file and what is measured from it: format, size, duration and waveform peaks. Title, composers, album, year, genre, subgenre, description, Suno prompt, lyrics, synced lyrics, cover, mastered, visibility, status, plays, votes, playlists and share links all stay. The new file's tags are ignored: the database is the truth.

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser
  participant N as Nuxt API
  participant R as Cloudflare R2
  participant D as Postgres

  U->>B: Replace audio → picks the new file
  B->>B: prepareAudio(): duration and 1000 peaks,<br/>a WAV becomes its verified FLAC (7.4)
  B->>N: POST /api/tracks/:id/audio/upload-url {extension, mimeType, sizeBytes}
  N->>D: the track is the user's? (404 otherwise)
  N->>N: key <userId>/<trackId>.<revision>.<ext>, 8 random hex (never the current key)
  N-->>B: presigned PUT URL (size and type signed)
  B->>R: PUT the new file (progress bar, up to 3 attempts)
  B->>N: PUT /api/tracks/:id/audio {audioPath, mimeType, sizeBytes, durationSeconds, peaks}
  N->>N: a replacement path of this very track? (400 otherwise)
  N->>D: read the track: its current file, synced lyrics or not
  N->>R: HEAD: new file there, with exactly the declared size?
  N->>D: UPDATE … WHERE audio_path = <current>: file columns,<br/>sync_needs_review = true when synced lyrics
  N->>R: DELETE the old file (best effort)
  N-->>B: 200 TrackDetail
  B->>B: player.audioReplaced(): new data, and the loaded track<br/>moves to the new file at the same second
```

- **Next to the old file, then the swap.** The new file never takes the current key: it is uploaded to `<userId>/<trackId>.<revision>.<ext>` while the track keeps playing the old one, and the row moves to it only once it is checked. Overwriting the key in place would lose the old file before the row changes (a failure in between would leave a track whose size, duration and waveform describe a file that is gone), and another format changes the key anyway. The revision is random rather than counted: nothing to read first, and no clash with the file of an earlier attempt that failed. The database accepts exactly these two shapes (`tracks_audio_path_exact`, `20261111000000_replace_audio.sql`; `isAudioPath` applies the same rule): still a file of this very track, in its owner's folder ([8.5](08-data-model-and-security.md#85-security-guarantees)). Downloads and share pages take the format from what follows the last dot, so both shapes work there alike.
- **The synced lyrics are kept, flagged.** A master may trim or shift the audio, so lines timed against the old file may be off; a few nudges usually fix them, so nothing is deleted. The server sets `tracks.sync_needs_review` in the same update when the track has synced lyrics. Until the owner clears it:
  - the Sync tab's icon becomes a warning and, above the editor, the warning "Audio file replaced: these lyrics were synced to the previous file…", with **Sync checked** (`PATCH { syncNeedsReview: false }`, saved at once, not through the form's Save);
  - the library shows the synced-lyrics icon in the warning colour, its tooltip "Synced lyrics · audio replaced, check the sync".

  Emptying the synced lyrics clears the flag too (`updateTrack`): nothing is left to check. The flag never reaches the share pages nor the metadata export.
- **The player follows** (`audioReplaced` in the store, `reloadAudio` in `lib/player/playback.ts`): the queue and the bar get the new duration and waveform; the loaded track, playing or paused, takes a fresh address (the source now names the new file) at the same second, in the same state, since the old file is about to be deleted. A track asked for ahead (7.5) is forgotten, its address naming the old file. In the editor the sync editor is keyed by the audio path, so its detailed waveform is built again from the new file; the form's fields are untouched, and unsaved edits stay unsaved.
- **The file picked** takes the drop zone's place in the dialog (name, format, size, and ✕ to choose another), so what Replace will send is on screen before anything is sent.
- **While it runs** the dialog cannot be closed, and leaving the page asks first (the browser's question when closing the tab, the app's own dialog for another page): the file is on its way, and leaving means the track keeps its old audio.
- **Failure handling:**

| Failure | What happens |
|---|---|
| Unsupported format or > 500 MB | Shown in the dialog at once, nothing uploaded |
| A track that is not the user's | `404` from the upload address, nothing uploaded |
| A path other than a replacement of this track (`<userId>/<trackId>.<8 hex>.<ext>`) | `400` before anything is touched |
| The path the track already names (the request sent twice after it went through) | `400`, nothing deleted |
| New file missing, or of another size than declared | The server deletes it, `400`; the track keeps its old file |
| Another tab replaced the track's audio first | The update matches no row (`WHERE audio_path = <current>`): this file is deleted, `409` "The audio was replaced meanwhile: reload the page"; the other replace stands |
| The database refuses the update (`4xx`) | The new file is deleted; the track keeps its old file |
| No answer to trust (`500`) | Both files are kept, as on upload (7.3): the row may name either; the unused one is an orphan for the Storage dialog (7.12) |
| Deleting the old file fails | The replace stands; the old file is an orphan, shown in the Storage dialog (7.12) |
| Browser closed between the upload and the swap | The new file stays in R2 unused: an orphan |


## 7.20 Friends and invitations

An owner gives a friend an account without knowing which address they use: the friend picks it, a Google account or an email and a password, and the owner approves it. The friend opens the link on the invitation page and waits on Shared with me; production needs sign-ups and the *Before User Created* hook on for their account to be made ([13.4](13-deployment.md#134-after-the-first-deploy)).

```mermaid
sequenceDiagram
  participant O as Owner
  participant N as Nuxt API
  participant D as Postgres
  participant F as Friend
  O->>N: POST /api/friends {name}
  N->>D: invite_friend(name): 128 random bits, 7 days
  N-->>O: 201 Friend {invitationCode, …}
  O-->>F: the link /invite/<code>, by any channel
  F->>N: opens /invite/<code> · GET /api/invitations/:code (no session)
  N->>D: get_invitation(code)
  N-->>F: {name}, or 404 (unknown, expired, spent)
  Note over F: Continue with Google, or an email and a password and the emailed link: back to /invite/<code> through /confirm, a new account is a listener (7.1)
  F->>N: POST /api/invitations/:code/accept
  N->>D: accept_invitation(code): ties the account, copies its address, spends the code
  N-->>F: 204 · GET /api/me → friendships [{name, approved: false}]
  O->>N: GET /api/friends → status "waiting", accountEmail
  O->>N: POST /api/friends/:id/approve (or /refuse)
  N->>D: approve_friend · refuse_friend (the owner's own friends only)
  N-->>O: Friend "joined" (or "invited" again, the account untied)
```

- **Statuses** (`server/mappers/friend.ts`): `invited` (no account; `invitationExpiresAt` says until when the link works, null once there is none), `waiting` (an account accepted, its address in `accountEmail`) and `joined` (the owner approved it). What an approved friend reaches comes with sharing to accounts, not built yet.
- **The code** is made by the database (`invite_friend`, `renew_invitation`) and stored as it is: the owner reads it in `invitationCode` and can copy the link again until it is accepted, which spends it. A hash would have made a lost link a new link, and protected little: whoever reads a code still waits for the owner's approval. **A new link** (`POST /api/friends/:id/invitation`) replaces an unspent one, for an expired link or a friend with a new Google account. A joined friend keeps their account until the new link is accepted: by the same account, the approval stays; by another, it takes the old one's place and waits again, the old account left a listener with nothing.
- **One acceptance per link.** The function locks the friend's row and spends the code, so a second account on the same link gets `404`, as for an unknown or expired code: the invitation page tells none apart. An owner cannot accept (`403`), and an account that is already another friend of the same owner gets `409`.
- **The owner's checks** (`server/services/friends.service.ts`): the service reads the friend first, to answer `404` for another owner's friend and `409` with a reason (approving before anyone accepted, refusing an account already approved), then calls the function, which holds the same rules.
- **The Friends page** (`pages/friends.vue`, a section of the header): **Invite a friend** asks for a name (`FriendNameDialog`), then shows the link in `FriendLinkDialog` with Copy, or Share on touch screens (`useShareLink`, kind `invitation`: `/invite/<code>`). The friends are a list in a card, as the library's tracks are, each with their initials (`UAvatar`). Each row (`FriendRow`) shows the state `lib/friends.ts` reads from the friend: `invited` splits into a link that works (**Copy link**), an expired one and none left after a refusal (both **New link**); `waiting` shows the address with **Approve** and **Refuse** (confirmed first), `joined` the address, and a new link made after an account accepted can be copied from the menu. The menu also holds New link, Rename and Remove (confirmed). Waiting friends come first. **The dot on "Friends"** in the header counts them, from the same cached list (`useFriends`), read again when the page opens and whenever the app comes back to the screen, as the dot on "Versions" is.
- **The invitation page** (`pages/invite/[code].vue`, layout `auth`): signed out, it greets the friend by name ("Marco, you have music waiting") under who invited them, their picture, name, tagline and bio (`InvitationGreeting`, 7.21), with **Continue with Google** (7.1: Google's own button signs the friend in on the page itself; where the sign-in goes through Supabase instead, the page says that Google's screens will name Supabase's address, `<project-ref>.supabase.co`, rather than the app's, [13.10](13-deployment.md#1310-signing-in-with-google)); an **email and password** form; **Sign in** for an account that exists. Leaving the page, for Google through Supabase or for `/login`, saves it as the page to come back to (the cookie of `useSupabaseCookieRedirect`, which `/confirm` and `/login` read), so the code survives the round trip. Signed in, now or on arrival, it accepts and opens Shared with me. A link that no longer works (the API's `404`, unknown, expired and spent alike, and a malformed code), an owner's session (`403`, or the role read first, so an owner's own link stays unspent) and an account already another friend of that owner (`409`) each get their own message.
- **Joining with an email and a password** (`pages/invite/[code].vue`, `pages/confirm.vue`, `20261211103152_friend_email_sign_up.sql`): the form (the password typed twice, to the rules above) calls `signUp` with the invitation's code in the account's metadata (`user_metadata.invitation`) and `/confirm` as the address to come back to. In production the *Before User Created* hook lets an email sign-up in only with a code that still works (unspent, unexpired), so the form and the API make no account that no invitation reached; Google's need none. Supabase answers without a session and emails the confirmation (`supabase/templates/confirmation.html`); the page says to check the inbox, with **Use another address** and **Sign in**. An address that has an account already makes nothing and changes nothing, its password included, and gets no email: Supabase answers `422 user_already_exists`, and the page says so above the form, with **Sign in**, back to the invitation. The email's link goes to `/confirm` with a one-time `token_hash` and the code: `/confirm` saves `/invite/<code>` as the page to come back to and verifies the token (`verifyOtp`, type `email`), which confirms the address and signs the friend in, in whichever browser opened it, so the invitation page accepts as after Google. A used or expired link (15 minutes) says so, with **Back to the invitation**, where signing up again sends a new one while the invitation works. The code is only checked at sign-up: `accept_invitation` spends it, as for Google. Confirming the address keeps whoever holds a link from making an account on someone else's address, which Supabase would then hand to that person's Google sign-in.
- **Sending to a friend** (`friend_items`, `20261204000000_friend_items.sql`): **Send to…** (`FriendSendDialog`, opened from a track's menu in the library or a playlist's or group's page through `useSendToFriends`) ticks friends who joined and sends with `POST /api/friends/items { friendIds, trackId | playlistId }`; an invited or waiting friend is listed greyed, and the database refuses them too (its insert policy asks for an approved account), as it refuses another owner's friend or item. Sending again changes nothing (one row per friend and item). On the Friends page, a joined friend's row counts what they were sent (`sentCounts` in `lib/friends.ts`): the count, and **Sent to them** in their menu, open `FriendSentDialog`, which lists it with **Unsend** (`DELETE /api/friends/items/:id`). The **Sent** tab (`FriendSentList`, beside the friends' own: a section under them would grow with every item sent and push them down) lists every item once (`sentByItem`), the one sent last first, with the friends who have it; its **Send to…** opens the same dialog, to send it to more friends or take it back. The three, and Send to…, share one list (`useSentItems`, `GET /api/friends/items`), so an Unsend in one shows in the others; the page reads it again when it opens. Removing the friend, the track or the playlist deletes the rows.
- **Shared with me** (`pages/shared.vue`): what was sent to the friend (`GET /api/shared-with-me`, `get_shared_with_me()`: the shareable fields, signed covers, each owner's card), under each sender (`lib/shared-with-me.ts`), newest first; each opens on `/t/<id>` or `/p/<id>` (7.14). With nothing sent, "Waiting for approval", with the address the owner will see, while every invitation the listener accepted waits for its owner (`listenerStatus` in `lib/account.ts`); then "Nothing has been shared with you yet", as for an account no invitation reached (a stranger who signed in with Google). The account and the items are read again when the page opens and whenever the app comes back to the screen.
- **Passing on a link** (`ShareButton`): the friend's share button, the owner's own action (`useShareLink`, 7.14), on each row of Shared with me, on a track's page, in a playlist's or group's header and on each track of a playlist; not on a group's rows, where it would sit beside the heart. It shows where the API answers `canShare`, which the database decides (`can_share`, `20261207000000_friend_share_links.sql`): the item is not private and was sent to them; a playlist's track is not private itself and the playlist, private or not, was sent to them. The visibility could not decide it: a private item sent to a friend opens for them as an unlisted one does, yet its link opens for nobody else. It opens nothing new: the link already works for whoever has it, and **Unsend** takes the button away but does not close the link (making the item private does, unless a playlist that is not private still holds the track).
- **What the listener learns** (`GET /api/me`): their role and, per owner who invited them, the name that owner gave them, whether they approved, and that owner's name, tagline, bio and picture as their profile sets them (7.21); never the owner's friends, nor any `friends` row (RLS gives a listener none).


## 7.21 The account's menu and the profile

**The menu** (`AccountMenu`, `AccountMenuBody`), opened by the account's picture in the owner's header and the listener's layout: a popover under it from `md`, a panel from the bottom on phones (the Android back button closes it). Who is signed in with **Edit profile** (a listener's: **Profile**), the theme's three choices at once (light, dark, as the device: `colorMode.preference`), then for an owner **Statistics**, **Storage** (its dialog), **Export & import**, **Player log (troubleshooting)** and, with a mouse, **Keyboard shortcuts**; for a listener **Player log (troubleshooting)** alone (a temporary diagnostic, [16](16-troubleshooting.md#16-troubleshooting), opened in their own layout, since playback can go wrong on a friend's phone too); for both, **Install app** while the app can be installed (below); **Sign out**.

**Installing the app** (`useInstallApp`, `lib/install-app.ts`, `plugins/install-app.client.ts`):
- **Where it is offered:** the menu's **Install app**, and on touch screens a banner at the top of each role's main page (`InstallAppBanner`: the library, Shared with me). Closed, the banner stays closed on that browser (`chronovault:install-banner-dismissed`); the menu still offers the install.
- **Chrome, Edge, Samsung Internet** (Android, desktop) fire `beforeinstallprompt` when the app can be installed, only while it is not installed on the device: the plugin, listening from the start, keeps the event (Chrome then shows no offer of its own) and the tap opens the browser's dialog. It works once; accepted, nothing is offered any more. An app installed but opened in a browser tab gets no event, so no offer.
- **Apple's browsers and Firefox on Android** hand the page no dialog: Install app opens `InstallAppDialog`, the steps of their own menu (on an iPhone or iPad, any browser's Share menu → Add to Home Screen, since iOS 16.4; Firefox, ⋮ → Add app to Home screen). Safari cannot tell the page that the app is already on the home screen, so there the offer stays.
- **Running as the app** (`display-mode: standalone`, or Safari's `navigator.standalone` from the home screen): nothing is offered.

**The profile** (`pages/profile.vue`, `/profile`, in the layout of the account's role):
- **What friends see of an owner** (`profiles`, `20261203000000_profile_name_picture.sql`, `20261203100000_profile_tagline_bio.sql`): the name (until chosen, the one Google sent in `auth.identities`, or the email before the @), a **tagline** (one line, up to 80 characters) and a **bio** (up to 1000; a long one shows four lines and Read more on the invitation), and the picture (uploaded, else Google's, else Chronovault's default one, `public/avatar-default.svg`: the artwork's night with a figure in spectral blue, drawn by `PersonAvatar`; the Friends page's rows keep the friends' initials, names the owner gives). `private.profile_card` puts them together, for the user (`get_profile`, with when the account was made) and for friends (`get_invitation`, `get_friendships`); the server turns them into a `Person` (`server/mappers/profile.ts`), showing a Google picture only from `lh3.googleusercontent.com` (in the CSP's `img-src` for it).
- **The owner's two views,** switched at the top (`UTabs`):
  - **You:** `ProfileHero` (a cover in the artwork's colours, the picture over its edge with a camera, the name, tagline and bio) with what only the owner sees, the library's numbers; then, side by side and of one height, **Latest uploads** (the last 3, each to play, `GET /api/me/library`) and **Account** (email, how it signs in from the session's `app_metadata.providers`, **Change password** for a password account, which is `/reset-password`'s emailed link, 7.1, and member since).
  - **As a friend:** the same `ProfileHero` without the numbers or the camera, which is all a friend sees, and where they see it: on their invitation, drawn by the invitation page's own `InvitationGreeting`, and over what is shared with them.
- **Edit profile** (`ProfileEditDialog`, from the button or the camera): the photo (`ProfilePicture`: the cover's crop editor, a 400px WebP uploaded by the browser to the public `avatars` bucket under a new `<own id>/<uuid>.webp`, then `PATCH /api/me { picturePath }`, which deletes the picture replaced; Remove photo sends `null`), then the name, tagline and bio with their lengths, saved together (`PATCH /api/me { name, tagline, bio }`, validated with `profileUpdateSchema` first). A public bucket, because the invitation page shows the owner's picture to a friend without an account ([8.5](08-data-model-and-security.md#85-security-guarantees)).
- **A listener's profile:** their picture and name (Google's, or the email's: an owner names them, so nothing to edit), their account and **Invited by** (each owner by name, tagline and picture, approved or waiting). The role middleware lets both roles open `/profile` (`lib/account.ts`).
- **The account's cache** (`useAccount`): `PATCH /api/me` answers with the account, which replaces the cached one, so the header's picture and the page change at once.

---

← [6. Project structure](06-project-structure.md) · [Contents](../README.md#documentation) · [8. Data model and security](08-data-model-and-security.md) →

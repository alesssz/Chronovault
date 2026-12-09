# 6. Project structure

```
Chronovault/
├── app/                              # Frontend (Nuxt 4 srcDir)
│   ├── app.vue · error.vue           # Root component · fatal error page (the app's layout when signed in, the sign-in frame for a visitor)
│   ├── app.config.ts                 # Nuxt UI theme: gold, spectral blue, night blue (5.6)
│   ├── assets/css/main.css           # Tailwind + Nuxt UI, fonts and colour scales, base scale, room for the tab bar and the player bar
│   ├── components/
│   │   ├── AppHeader.vue · AppTabBar.vue (the sections on phones) · InvitationGreeting.vue (the top of an invitation) · PersonAvatar.vue (an account's picture, else the default one) · ConfirmDialog.vue · LeaveDialog.vue · StorageDialog.vue · CoverCropDialog.vue · CoverViewer.vue · DragHandle.vue
│   │   ├── AppLogo.vue · AppMark.vue  # the Chronovault logo (mark + name + tagline) · the mark alone (5.6)
│   │   ├── KeyboardShortcutsDialog.vue  # the list of the player's keyboard shortcuts (the ? key)
│   │   ├── IconButton.vue · ThemeButton.vue  # icon-only buttons with their tooltip · light/dark switch
│   │   ├── SaveBar.vue · LibraryFilters.vue  # the editors' Save bar below 768px · the library's filters and sort
│   │   ├── HelpAccordion.vue · GenreReference.vue  # a closed help panel (Nuxt UI accordion) · the genres and
│   │   │                             #   subgenres in one, searchable (the metadata import page, 7.18)
│   │   ├── OwnSubgenres.vue          # the user's own subgenres, to rename or delete (top of GenreReference)
│   │   ├── player/                   # PlayerBar, PlayerExpanded (the full-screen dialog) around PlayerView (the view itself, a shared
│   │   │                             #   track's page too), PlayerQueue + PlayerQueueList (Up next),
│   │   │                             #   PlayerWaveform, PlayerControls, PlayerVolume, PlayerCastButton
│   │   ├── lyrics/                   # LyricsView, LyricsSyncEditor (tap to sync: the screen around lib/lyrics-sync.ts),
│   │   │                             #   LyricsSyncTimeline (markers), LyricsLrcDialog (LRC import / export),
│   │   │                             #   LyricsSyncClock (the editor's playback time, rendered alone)
│   │   ├── playlist/                 # PlaylistCover (custom or mosaic), PlaylistCreateDialog,
│   │   │                             #   PlaylistEditor (owner page of both purposes) + PlaylistTrackRow (one row of its list)
│   │   │                             #   + PlaylistDetailsDialog (its "Edit details": title, description, visibility)
│   │   │                             #   + PlaylistAddTracksDialog (its "Add tracks / versions": the library, searchable),
│   │   │                             #   PlaylistGrid (cards),
│   │   │                             #   PlaylistVersionFeedback (a group's votes, plays and comments)
│   │   ├── account/                  # AccountMenu (the picture and its menu) + AccountMenuBody (what the menu holds, 7.21)
│   │   ├── profile/                  # ProfileHero (cover, picture, name, tagline, bio), ProfileEditDialog (Edit profile),
│   │   │                             #   ProfilePicture (the owner's photo: crop, upload to the avatars bucket, remove)
│   │   ├── friend/                   # FriendSendDialog (Send to…: the friends who joined) · FriendSentDialog (what one was sent, Unsend) · FriendSentList (the Friends page's Sent tab)
│   │   │                             #   FriendRow (one friend: state, the action it asks for, the menu), FriendNameDialog
│   │   │                             #   (invite, rename), FriendLinkDialog (the link just made, to copy or share: 7.20)
│   │   ├── share/                    # ShareLinkBox (editors' sharing box), ShareUnavailable, ShareVersionVote (a group's vote
│   │   │                             #   panel: the pick, saved, and its note), ShareHeader (a shared playlist's header: cover, title,
│   │   │                             #   actions), ShareButton (a friend passes on a link: 7.20) (public pages, Shared with me)
│   │   ├── stats/                    # StatsDailyChart (one number per day: views, plays), StatsBreakdown (referrers, countries, devices)
│   │   └── track/                    # TrackList, TrackCover, TrackTitle (a title cut before its last word), TrackCoverPicker, TrackShowcase (the full-screen view's
│   │                                 #   body from tablet width), the editor's TrackEditSidebar (file,
│   │                                 #   sharing, deletion) with TrackReplaceAudioDialog (Replace audio, 7.19),
│   │                                 #   TrackGenreSelect (genre field, the fixed list) and
│   │                                 #   TrackSubgenreSelect (subgenre field, custom subgenres created in it)
│   ├── composables/                  # useTrackUploader (upload queue), useAudioReplace (Replace audio, 7.19),
│   │                                 #   useGenres, usePlaylists, useShareLink,
│   │                                 #   useQueueActions (Play next / Add to queue with toasts), useTrackDownload,
│   │                                 #   useAsyncTask, useEditForm, useLeaveConfirm (LeaveDialog: unsaved work, 7.8),
│   │                                 #   useCoverEditor, useCoverStorage, useSortableList,
│   │                                 #   useSharePage (useSharedItem, useShareMeta), useSignedInRedirect (see 5.5),
│   │                                 #   touch: useCloseOnBack (Android back), useSwipeToDismiss, useTrackSwipe (7.5), useScreenWakeLock,
│   │                                 #   useLongPress (a long press on a library row starts selecting, 7.17),
│   │                                 #   useRemotePlayback (Cast to a TV or speaker, 7.5), useVersionVote (a visitor's pick, 7.17),
│   │                                 #   useUnseenFeedback (new votes: the dot on "Versions", 7.17),
│   │                                 #   useFriends (the owner's friends: the Friends page, the dot on "Friends", 7.20),
│   │                                 #   useSections (the sections and their dots: the header, the phones' tab bar),
│   │                                 #   useAccount (the role and a listener's friendships, read once per session: 7.1), useSignOut,
│   │                                 #   useSendToFriends (which item Send to… sends: the dialog lives in the layout, 7.20), useSentItems (what was sent, one list for Send to… and the Friends page),
│   │                                 #   useVersionFeedback (a group's feedback on its owner page, the visit recorded: 7.17),
│   │                                 #   useKeyboardShortcuts (useKeyboardClaim, useShortcutsHelp: 7.5),
│   │                                 #   usePageTitle (browser tab titles: "Library · Chronovault")
│   ├── layouts/                      # default (header + player), auth (sign-in, invitations, the error page's frame for a visitor),
│   │                                 #   public (share pages + full-screen view, Back for a signed-in visitor), listener (a friend's account: logo, theme, Sign out)
│   ├── middleware/role.global.ts     # each role its own pages: a listener only Shared with me (7.1)
│   ├── lib/                          # Browser code without Vue
│   │   ├── audio-engine.ts           #   the single <audio> element and its events
│   │   ├── audio-analysis.ts         #   tags, cover, duration, peaks
│   │   ├── prepare-audio.ts          #   analysis + WAV → FLAC before an upload or a replace (7.3, 7.19)
│   │   ├── direct-upload.ts          #   PUT to a presigned URL with progress and retries
│   │   ├── bytes.ts                  #   concatBytes, asciiAt (binary file code)
│   │   ├── image.ts                  #   crop geometry, square WebP covers
│   │   ├── queue-storage.ts          #   saved play queue (localStorage)
│   │   ├── queue-order.ts            #   shuffle rules: shuffle, unshuffle, new round
│   │   ├── player/                   #   the player store's parts (7.5): queue.ts (queue and order) · playback.ts
│   │   │                             #   (loaded track, engine, expired URLs) · sources.ts · settings.ts · types.ts
│   │   ├── lyrics-sync.ts            #   the sync editor's rows and actions: stamp, undo, replay, nudge… (7.9)
│   │   ├── library-request.ts        #   the library read, shared while the app opens and by callers asking at once (7.2)
│   │   ├── library-filter.ts         #   the library's search, filters and sort, and each track's playlists kept current (7.2)
│   │   ├── concurrency.ts            #   mapSettled: one request per track, five at a time (bulk actions, import)
│   │   ├── feedback-playlist.ts      #   name of the "Share for feedback" playlist
│   │   ├── friends.ts                #   a friend's state on the Friends page (a link working, expired or spent), waiting first; what was sent, per friend and per item (7.20)
│   │   ├── shared-with-me.ts         #   Shared with me: items under each sender, the line under a title, the page each opens on
│   │   ├── relative-time.ts          #   "2 days ago", "October 2026" (the profile)
│   │   ├── account.ts                #   which pages each role reaches; what a listener's Shared with me says (7.1, 7.20)
│   │   ├── track-title.ts            #   where a title is cut on a narrow line: before its last word or closing (…)
│   │   ├── play-tracker.ts           #   when listening becomes a play (30 s or half; completed at 90%)
│   │   ├── keyboard-shortcuts.ts     #   the player's shortcuts: which key does what, and when a key is someone else's
│   │   ├── listener-id.ts            #   this browser's random id, for plays and votes
│   │   ├── reset-session.ts          #   whether a session may choose a new password: opened by a reset link a moment ago
│   │   ├── storage-keys.ts           #   every localStorage key, and the move of keys under the legacy chronoplayer: prefix
│   │   ├── web-analytics.ts          #   which pages Vercel Web Analytics may count
│   │   ├── save-file.ts              #   hands a file built in the browser to the user
│   │   ├── metadata-files.ts         #   metadata export and import: reads and writes Excel, CSV and JSON (7.18)
│   │   ├── haptics.ts                #   short vibrations as touch feedback (Android)
│   │   ├── tags/                     #   tags for downloads: track-tags · flac-tags · id3-tags · wav-tags
│   │   ├── media-session.ts · theme.ts  #   lock-screen card · waveform colours from the theme
│   │   ├── google-cast.ts            #   Google Cast Web Sender SDK, loaded on demand (only /cast-test, temporary)
│   │   └── flac/                     #   wav.ts (parser) · encoder.ts (encode + verify) · seektable.ts · flac.worker.ts · convert.ts
│   ├── pages/
│   │   ├── index.vue                 # Library
│   │   ├── login.vue · confirm.vue   # Sign-in (password, Google) / forgot password · auth callback
│   │   ├── reset-password.vue        # New password, from the reset email's link
│   │   ├── tracks/new.vue            # Upload
│   │   ├── tracks/import.vue         # Export & import metadata: every track's metadata in one file, and back (7.18)
│   │   ├── tracks/[id]/edit.vue      # Track editor (details, lyrics, sync)
│   │   ├── playlists/index.vue       # Playlists
│   │   ├── playlists/[id].vue        # Playlist editor (PlaylistEditor)
│   │   ├── versions/index.vue        # Versions (groups made by "Share for feedback")
│   │   ├── versions/[id].vue         # Group of versions (PlaylistEditor)
│   │   ├── stats.vue                 # Statistics (visits and plays of the share links)
│   │   ├── friends.vue               # Friends: invitations, and the accounts to approve (7.20)
│   │   ├── invite/[code].vue         # The invitation a friend opens: Continue with Google, then accepted (7.20)
│   │   ├── shared.vue                # Shared with me: what friends sent, under each sender (7.20)
│   │   ├── profile.vue               # Profile: what friends see, the last uploads, the account; "As a friend" (7.21)
│   │   ├── cast-test.vue             # TEMPORARY Cast diagnostic page, signed in, linked from nowhere (16)
│   │   ├── t/[id].vue                # Public track page (SSR)
│   │   └── p/[id].vue                # Public playlist page (SSR)
│   ├── plugins/                      # 00.storage-keys.client.ts (moves keys saved under the legacy prefix; runs first) · media-session.client.ts · queue-persistence.client.ts · web-analytics.client.ts
│   │                                 #   · play-counter.client.ts (reports plays, 7.16) · keyboard-shortcuts.client.ts (7.5)
│   ├── services/api.ts               # Typed API client (the only place that knows the URLs)
│   ├── stores/player.ts              # Player store: puts together the parts in lib/player/ behind one API
│   └── utils/                        # errors (human-readable messages) · clipboard · visibility (labels, icons) · playlist-purpose
├── server/                           # Backend (Nitro)
│   ├── api/                          # HTTP routes (see section 9)
│   ├── services/                     # tracks · genres · playlists · sharing · friends (invitations, approval) · profiles (the account, name and photo, 7.21) · friend-items (sending to friends, Shared with me) · storage-cleanup · covers · analytics (+ analytics-demo)
│   │                                 #   · plays (Statistics) · feedback (plays, votes, new feedback)
│   │                                 #   · playback (streaming addresses, cover file removal)
│   ├── repositories/                 # tracks · genres · playlists · profiles (the user's role, name and photo) · friend-items (what was sent, Shared with me) · friends (friends, invitations, friendships) · sharing · storage (covers) · audio-storage (R2, signed streaming addresses) · web-analytics (Vercel API) · keepalive · feedback (plays, votes, visits)
│   │                                 #   · pages (readAllPages: lists past PostgREST's 1000 rows)
│   ├── mappers/                      # track.ts · playlist.ts · friend.ts · profile.ts (rows ↔ domain types) · cover-urls.ts (cacheable cover addresses)
│   ├── plugins/                      # content-security-policy.ts (the pages' CSP and its nonce, 8.5)
│   ├── dev/stale-service-worker.ts   # development only: a /sw.js that unregisters a production service worker left on the port
│   └── utils/                        # auth (requireAuth, requireSession, visitorClient) · cron-auth (Vercel Cron's secret) · validation · errors · audio-storage · covers (cache headers) · web-analytics (data source)
│                                     #   · storage-cleanup (the orphans' minimum age, from the runtime config)
│                                     #   · content-security-policy (the policy, built from the runtime config)
├── shared/                           # Pure code used by client and server
│   ├── brand.ts                      # Name, tagline, colours, fallback cover, the mark's geometry (5.6)
│   ├── schemas/                      # track.ts · playlist.ts · analytics.ts · feedback.ts · friend.ts · profile.ts (Zod)
│   ├── types/                        # track.ts · playlist.ts · friend.ts (accounts, friends, invitations) · storage.ts · analytics.ts · database.types.ts (generated)
│   └── utils/                        # lyrics (LRC) · peaks · storage-paths · audio-files · time · text · numbers · arrays
│                                     #   · metadata-import (columns, cells, matching by title: 7.18)
├── supabase/
│   ├── config.toml                   # Local stack (ports, auth settings, S3 protocol)
│   ├── migrations/                   # Versioned schema (section 8.2)
│   ├── seed.sql                      # Local demo user
│   ├── templates/recovery.html       # The reset email (also pasted into the Supabase project, 13.4)
│   └── tests/database/               # pgTAP: rls.test.sql · listener_role.test.sql (owners and listeners) · friends.test.sql (invitations, approval) · playlists.test.sql · plays_votes.test.sql · function_privileges.test.sql · feedback_seen.test.sql · write_caps.test.sql · storage_paths.test.sql · playlist_track_rules.test.sql · track_genres.test.sql (genres and subgenres)
├── test/
│   ├── unit/                         # Vitest in Node: app/, server/, shared/, scripts/, config/ (nuxt.config.ts, brand checks, pnpm and Node versions of the Dockerfile)
│   ├── nuxt/                         # Vitest in a Nuxt environment: components and composables
│   └── e2e/                          # Playwright: auth, listener, password-reset, library, sharing, playlists, queue, persistent-queue, cover-cache, cover-crop, download, lrc-transfer, storage, stats, versions, feedback, feedback-badge, share-player, library-virtual-scroll, track-change, track-registration, upload-leave, text-input, unsaved-changes, playlist-writes, lyrics-scroll, sync-tab, keyboard, streaming, keepalive, security-headers, theme-contrast, lyrics-readability, desktop-layout, responsive (phone + tablet)
│                                     #   · fixtures.ts (the specs' test/expect: a test fails on any CSP violation; the contexts it opens close with it)
│                                     #   · helpers.ts (tracks, playlists and friends through the API, accounts, generated WAVs)
│                                     #   · test-accounts.ts (deletes the test accounts before and after a run)
│                                     #   · test-owners.ts (makes them owners during a run) · local-db.ts (SQL on the local database)
│                                     #   · migrations.ts (stops the run when the local database lacks a migration)
├── scripts/
│   ├── stack.mjs                     # pnpm local / docker / stop
│   ├── lib/local-stack.mjs           # Docker check, Supabase status, .env writing
│   ├── check-migrations.mjs          # pnpm db:check-migrations · lib/local-migrations.mjs (the migrations the local database lacks)
│   ├── reset-local.mjs               # pnpm db:reset / db:reset:database / storage:clean (11.5)
│   ├── lib/local-storage.mjs         # the local Storage's files on disk, and which ones no row points to
│   ├── setup-env.mjs                 # pnpm env:local
│   ├── gen-types.mjs                 # pnpm db:types
│   ├── check-r2.mjs                  # pnpm r2:check
│   ├── urls.mjs                      # pnpm urls: the main addresses · lib/project-urls.mjs
│   ├── doctor.mjs                    # pnpm run doctor (prerequisites check) · lib/doctor-checks.mjs
│   ├── phone-setup.mjs               # pnpm phone:setup (what the phone commands need, 11.8) · lib/phone-tools.mjs
│   ├── merge-main.mjs                # pnpm merge:main (pull request, CI, merge, clean-up)
│   ├── lib/merge-message.mjs         # cumulative merge commit message
│   ├── lib/pull-request.mjs          # the pull request's title, reading its checks
│   └── generate-brand.mjs            # pnpm generate:brand (favicon, PWA icons, fallback cover)
├── brand/chronovault.jpg             # The Chronovault artwork: source of the fallback cover
├── docs/                             # This documentation: 00-setup.md … 16-troubleshooting.md, one file per section (index in README.md)
│   └── backlog.md                    # Work known and waiting, one entry per point (UI-n, FEAT-n…); deleted when done
├── public/                           # Favicon, PWA icons, fallback cover (generated, see 5.6) · avatar-default.svg (the default profile picture, hand-drawn) · cast-test.wav (the /cast-test page's WAV)
├── README.md · CLAUDE.md             # Introduction and index of these docs · guidance for Claude Code (a summary of 14)
├── Dockerfile · compose.yaml · .dockerignore
├── Makefile · package.json · pnpm-lock.yaml · pnpm-workspace.yaml
├── vercel.json                       # Vercel Cron: GET /api/keepalive every day at 06:00 UTC (13.7)
├── .nvmrc · .nuxtrc                  # Node 24 (nvm) · the @nuxt/test-utils setup
├── nuxt.config.ts · vitest.config.ts · playwright.config.ts · eslint.config.mjs · tsconfig.json
├── .env.example · .env.r2.example    # Templates (the real .env files are git-ignored)
└── .github/                          # workflows/ci.yml (checks, 12; production migrations, 13.5) · workflows/audit.yml (dependency audit: weekly and on every branch that changes them, 11.6)
                                      #   · workflows/database-size.yml (production database size, weekly, 13.9) · actions/setup (the setup every job shares, 12) · dependabot.yml (weekly GitHub Actions updates, 11.6)
```

---

← [5. Architecture](05-architecture.md) · [Contents](../README.md#documentation) · [7. Data flows](07-data-flows.md) →

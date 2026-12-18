# Backlog

Work that is known and waiting: bugs, interface fixes, features, backend and data changes, tooling, docs. One entry per point, each small enough to be picked up and finished on its own, with what is wrong (or missing), where, the options and the one recommended.

This page is not a numbered section of the docs: it changes all the time, and it empties as work gets done. Known limitations and large directions (a TV page, richer casting…) stay in [15](15-limitations-and-next-steps.md); a direction becomes entries here once it is cut into pieces that can be done one at a time.

## How this page works

- **One point, one branch.** A point is taken up on its own branch from `main` ([14.1](14-conventions.md#141-git-workflow)), named after its kind (`fix/…`, `feat/…`, `chore/…`, `docs/…`); several small points may share one.
- **Done means deleted.** The branch that does a point removes its entry from this page, in the same commit as the change. What the change did is told by the commit and by the section it touched (features, data flows…), not here.
- **IDs are never reused.** Each entry has an area prefix and a number (`UI-5`, `BE-2`), kept for good: "UI-5" means the same thing in a branch name, a commit or a chat. Gaps in the numbering are points already done. Each area counts on its own; the next number is one above the highest ever used in that area (`git log -S "UI-" -- docs/backlog.md` finds deleted ones).
- **Areas** appear when they get their first entry and go when they empty:

  | Prefix | Area |
  |---|---|
  | `UI` | Interface: layout, interaction, accessibility, on desktop and phones |
  | `FEAT` | New features, or changes to what an existing one does |
  | `BE` | Server: API routes, services, storage, performance |
  | `DATA` | Database: schema, migrations, security rules |
  | `OPS` | Tooling, CI, deployment, local stack, dependencies |
  | `DOCS` | Documentation |

  A point that touches several areas goes where most of the work is.
- **Priority** is high (broken, or in the way of using the app), medium (worse than it should be) or low (polish). Within an area entries are in the order they were added, not by priority.
- **An empty page is the goal.** When the last entry goes, each area says "Nothing pending." and the page stays as the place for the next ones.

### Template

```markdown
### UI-n Short statement of the problem

**Priority:** high | medium | low · **Kind:** e.g. layout bug, phones, missing feature · **Found:** YYYY-MM-DD

**What is wrong.** What happens, where it shows, how to see it (sizes, steps, data), and why it matters.

**Where.** Files and parts of them ([Name.vue](../app/…)).

**Options.**
- A) …
- B) …

**Recommended.** Which option, why, and how to check it is done.
```

## Interface (UI)

Nothing pending.

## Features (FEAT)

### FEAT-12 With Android's battery saver, a locked phone plays only a track or two

**Priority:** medium · **Kind:** phones, playback · **Found:** 2026-12-14

**What is wrong.** A few minutes after the screen goes off, Android cuts the network of an app whose battery use is *optimized*, the default ([7.5](07-data-flows.md#75-playback)). Only the next track is kept ready, downloaded 10 seconds into the current one: the first change after locking works, the next download fails, and playback stops at the following track until the screen is on (it then resumes, with a notice pointing to Chrome's *Unrestricted* setting). A friend listening to a shared playlist in the car, on battery, hears about two tracks. Seen in the player's log on 2026-12-14: requests about four minutes after locking hung for two minutes, then failed with `Failed to fetch`.

**Where.** The next track asked for ahead ([playback.ts](../app/lib/player/playback.ts), `prefetch`; [player.ts](../app/stores/player.ts), `comingNext`), [audio-download.ts](../app/lib/player/audio-download.ts); 7.5, 15.1.

**Options.**
- A) **A stock of tracks on the phone:** when the screen goes off, while the network is still there, download the next few tracks (3–4, about 20 minutes) to the phone's disk (Cache Storage or the origin private file system, not memory: 30–40 MB each in FLAC), play them from there, and try again to top the stock up whenever a download can get through (Android lets the network back for short maintenance windows). Costs mobile data for tracks that may never be played, and a cap to choose.
- B) **Leave it to the notice:** the resume and the toast already tell the person what to change.
- C) **An app of its own** (FEAT-13): Android keeps a media app's network with the screen off, so no stock is needed once the app plays; much more work, weighed there.

**Recommended.** Measure first, with OPS-10's probe and phone test: whether and how often a request gets through while the screen is off. If windows come every few minutes, A) with a stock of three tracks; if not, A) still stretches playback by the stock's length, against the data it may waste. Done when, on a phone with the default battery setting, a playlist plays at least the stock's length with the screen off.

### FEAT-13 No app of its own: nothing to listen with in the car, and the browser's limits on Android

**Priority:** low · **Kind:** phones, playback, casting, distribution · **Found:** 2026-12-16

**What is wrong.** Chronovault reaches phones as a web page or an installed PWA, so it lives inside the browser and has the browser's limits.
- **For the owner:** listening to the library in the car, the way one would open Spotify or Suno, means a browser tab that Android may stop with the screen off.
- **On Android, two open problems:** Chrome loses its network a few minutes after the screen goes off, so playback stops at the next track not yet downloaded (FEAT-12); and casting from Chrome does not work, since the Remote Playback API never sees the Chromecast built-in TV that Chrome's own menu lists ([7.5](07-data-flows.md#75-playback), [16](16-troubleshooting.md#16-troubleshooting)). An app of its own removes both: Android keeps the network of a media playback *foreground service* (the one with the play/pause notification, as Spotify has) with the screen off, and Google's native Cast SDK replaces the Remote Playback API.
- **On iPhones** nothing is known to be wrong: at least three friends use the web app there and have reported no problem, though nobody has checked the cases that would show one.

**Where.**
- **With Capacitor:** a new `android/` folder (and `ios/` for option D), a native audio plugin behind the player's `PlaybackEngine` interface ([player.ts](../app/stores/player.ts), [playback.ts](../app/lib/player/playback.ts)), a native Cast plugin beside `useRemotePlayback` ([PlayerCastButton.vue](../app/components/player/PlayerCastButton.vue)), native Google sign-in ([GoogleSignIn.vue](../app/components/GoogleSignIn.vue)).
- **With a native app:** a `mobile/` project in this repository (a pnpm workspace), the pure logic of `app/lib` moved to `shared/`, and the API taking the app's bearer token beside the cookies ([auth.ts](../server/utils/auth.ts), `requireAuth` and `visitorClient`).
- Docs 5, 6, 7.1, 7.5, 13, 15.

**What an app would take.**
- **Capacitor** (open source, free) wraps the existing Nuxt app in a native shell whose screen is a WebView (a browser without an address bar), and lets the JavaScript call native code through plugins. The interface stays the same code; only playback, casting and sign-in become native, and only inside the app (`Capacitor.isNativePlatform()`): the website keeps its `<audio>` element.
  - *Loading the Vercel address* (`server.url`): server rendering, the API and Supabase's cookies work as today, and every deploy reaches the app at once; a new APK only when the native part changes. Apple often refuses such an app (guideline 4.2, below).
  - *The client built into the app:* opens without network, but the API is then called from another origin, so the session must travel as a bearer token instead of cookies.
- **A native app** (React Native with Expo) is a second interface, written in React, calling the same API. The website stays in every case: share links open in any browser, invitations go through a web page, and tracks are uploaded and edited from a computer. See *The native app, for listening* below.
- **Google sign-in** is refused inside a WebView (`disallowed_useragent`): a native sign-in SDK or plugin, whose ID token `signInWithIdToken` turns into a session, as Google's button on the website already does.
- **Tests:** the e2e tests cover the website only; the native parts are checked by hand on a real phone, as casting is today.

**Distribution and cost.**
- **Android, free:** a signed APK sent to friends (a link, a chat), or Firebase App Distribution (invitations by email, a notification for each new version). Each friend allows "install unknown apps" once, and Play Protect may warn; without a store, updates of the native part are installed by hand. F-Droid is out: it refuses proprietary libraries such as the Cast SDK. Google has announced that apps installed outside the Play Store must come from verified developers, country by country from 2026: check how far it has gone before relying on a free APK.
- **Android, Play Store:** US$25 once. Automatic installs and updates, no warnings. A new personal developer account must run a closed test with at least 12 testers for 14 days before publishing; the store also asks for a public privacy policy, the *Data safety* form, account deletion from the app and from a web link (the app has neither a privacy page nor account deletion today), and a target SDK raised every year.
- **iPhone:** the Apple Developer Program, US$99 a year, for any way of reaching friends: TestFlight (invitations or a public link; each build expires after 90 days, so a new one every three months; a light review of the first build), the App Store unlisted (reached only by its link, asked of Apple, full review) or listed. Without paying, Xcode installs it on one's own devices only, for 7 days. App Review refuses apps that are only a website wrapped (guideline 4.2) and asks for a privacy-friendly alternative beside Google sign-in (guideline 4.8; the email and password sign-in may count, to check).
- **Hosting:** unchanged (Vercel, Supabase, R2).

**Capacitor against a native app.** Native here means React Native with Expo (Flutter compares about the same; Kotlin and Swift mean writing it twice). The time estimates are rough, for part-time work.

| | Capacitor (Android, loading the Vercel address) | Native, for listening (option E) | Native, full rewrite |
|---|---|---|---|
| **What is written** | Plugins for the player, casting and sign-in | The owner's library to play (read only), Shared with me, the player, synced lyrics, the vote, sign-in | All of `app/` (about 24,500 lines of Vue and TypeScript) |
| **Interfaces kept up** | One, today's Vue | Two: the full website and a smaller app | Two, both complete |
| **Time** | A few weeks | Two or three months | Several months |
| **Server changes** | None: the cookies work as today | The API takes the app's token beside the cookies | The same |
| **A new feature** | Written once | Its logic once (`shared/`), its screen twice when it concerns listening | Always twice |
| **FEAT-12** (stops with the screen off) | Solved by a foreground service | Solved (`react-native-track-player`) | Solved |
| **Casting** | Native Cast SDK, through a plugin | `react-native-google-cast`, AirPlay on iPhones | The same |
| **Offline listening** | Possible, clumsier (a file plugin) | Natural | Natural |
| **Look and smoothness** | The website's: enough for a player | A real app's | A real app's |
| **Google sign-in** | A native plugin (the WebView is refused) | Google's native SDK | The same |
| **Updates** | Every deploy at once; a new APK only for the native part | JavaScript through Expo Updates, without the store; a new build only for the native part | The same |
| **Adding iOS** | The player and casting written again in Swift | Nearly free: the same code runs on both | Nearly free |
| **Apple's review** | At risk under guideline 4.2 when loading a remote address | No issue | No issue |
| **Tests** | Today's e2e tests, the native part checked by hand | A second suite for the app | Two complete suites |
| **Cost** | US$0 with an APK, US$25 with the Play Store, US$99 a year for iOS | The same | The same |

For Android alone, Capacitor gives the same results on FEAT-12 and casting in a fraction of the time. But the app is meant for the owner's own listening too, and for friends on iPhones: there the native app comes out ahead, one code base for both platforms, nothing for Apple's review to object to, offline listening within reach, at the price of a second, smaller interface and the server's token support. The full rewrite never comes out ahead: the website stays anyway, so it is months of work for everything twice.

**The native app, for listening (option E).**
- **Who it is for:** the owner first (the library to play, in the car or anywhere, instead of Spotify or Suno), then the friends (Shared with me and the vote). It plays and reads; it never uploads or edits.
- **What stays on the website:** uploads and the FLAC conversion, editing tracks, covers and metadata, import and export, the synced lyrics editor, making and changing playlists and groups of versions, friends and invitations, statistics, storage, the profile, and the share pages for anyone without the app.
- **How it works:** the app signs in with the same account (the Supabase client, the session in the phone's secure storage) and calls the same API with `Authorization: Bearer <token>`; RLS is unchanged, since the server still acts as the user. It asks the same `…/playback` routes for a track's signed address and plays it with `react-native-track-player`; plays (`POST /api/plays`) and votes go through the same routes, so a friend on the website and in the app is still one listener (FEAT-5). Nothing is synced: whatever changes on the website shows in the app at the next refresh. Share links may open the app where it is installed (Android App Links, iOS Universal Links).
- **Written once, in `shared/`:** server, data, rules, types (`shared/types`) and validation (`shared/schemas`) are already shared. The pure logic of `app/lib`, which uses neither Vue nor the browser, moves to `shared/` so the website and the app import the same code: `queue-order.ts`, `library-filter.ts`, `library-request.ts`, `play-tracker.ts` (what counts as a play), `track-title.ts`, `relative-time.ts`, `friends.ts`, `shared-with-me.ts`, `concurrency.ts`, `player/types.ts`, `player/sources.ts`. The logic inside `player/queue.ts` (the queue) and `lyrics-sync.ts` (the line to highlight) is split from its Vue `ref`s first, then moves too: Vue wraps it in refs, React in hooks.
- **Written again, in React Native:** the screens (library, player bar, full-screen player, synced lyrics, filters), the store (Pinia becomes a React store, around the same shared functions), playback (`audio-engine.ts`, `player/playback.ts` and `media-session.ts` are built on the browser's `<audio>`; `react-native-track-player` does most of their work natively: queue, lock screen, notification, background audio), and local storage (`localStorage` becomes AsyncStorage or MMKV).
- **Android and iPhone** run the same code; Expo handles what differs (a foreground service on Android, the background audio mode on iOS). **Formats on iPhones:** iOS's native player plays FLAC, MP3, M4A/AAC and WAV, but not OGG/Opus or WebM, which uploads accept: count those tracks first, then convert them (a small conversion service beside the API, not the API moved) or use a player with its own decoder.
- **In the car:**
  - *Over Bluetooth* it works from the start: background audio, the steering wheel's buttons and the title on the car's display go through the media session `react-native-track-player` makes.
  - *Android Auto and CarPlay* (the app on the car's screen, its library browsable) are a later piece: a media browser service on Android, CarPlay templates on iOS (e.g. `react-native-carplay`), and Apple grants CarPlay to audio apps only on request (an entitlement). Only if Bluetooth is not enough.
- **Steps, each an entry and a branch of its own:**
  1. Move the pure logic of `app/lib` to `shared/`, splitting the queue's and the lyrics' logic from Vue. Worth doing on its own, app or not: the website then imports it from there, and its tests move with it.
  2. The API takes a bearer token beside the cookies, with unit tests and an e2e test calling it with a token.
  3. The app: sign-in, and the owner's library to play (list, search, filters, playlists).
  4. The player, with the queue, the lock screen, the notification and plays counted: from here it plays in the car.
  5. Shared with me, synced lyrics, the vote: the friends' part.
  6. Casting.
  7. Distribution: an APK for Android, then TestFlight for the friends on iPhones.
  8. Later, if wanted: offline listening, Android Auto and CarPlay.

**Options.**
- A) **Stay a web app.** Nothing to build, distribute or keep up; FEAT-12 is worked around inside the browser (a stock of tracks on the phone) and casting waits for 15.2. The Android problems stay partly unsolved, and the car means a browser tab.
- B) **A TWA (Trusted Web Activity)**, the PWA packaged for the Play Store with Bubblewrap or PWABuilder: a day or two of work, but it is still Chrome inside, with the same limits. It fixes neither problem; only for being on the store.
- C) **Capacitor, Android only, loading the Vercel address, sent as an APK.** A few weeks; US$0, or US$25 with the Play Store. Fixes both Android problems, plays in the car over Bluetooth; nothing for iPhones, no offline listening.
- D) **C) plus iOS.** The native player and casting again in Swift, US$99 a year, a TestFlight build every 90 days, and App Review's conditions to meet, with a remote address at risk.
- E) **A native app for listening** (React Native with Expo), described above: the owner's library and the friends' part, on Android and iPhones. Two or three months; a second, smaller interface, its logic shared with the website.
- F) **A full native rewrite:** the whole interface written again, beside the website that stays anyway. Several months, and every feature twice, for little that E) would not give.

**Recommended.** The website first, the app decided afterwards on what is left. Decided on 2026-12-17:
1. **Fix what can be fixed in the browser:** FEAT-14 (the resume from the lock screen on iPhones), OPS-10's phone test and FEAT-12 (playback with the screen off on Android).
2. **Then choose, on what they leave unsolved:** C) if Android alone needs it and soon (the car, casting); E) for a real app, practice with React, and iPhones within reach the day the US$99 a year is paid, built for Android first. Without the Apple Developer Program, friends on iPhones stay on the website either way.
3. **The iPhone check** goes on meanwhile: ask the friends on iOS to play a playlist, lock the phone and leave it 10–15 minutes, both from Safari and from the icon on the home screen if they added one (does it keep playing and move on to the next tracks?), and to try AirPlay if they have a device for it. First result, on 2026-12-17: a resume from the lock screen fails (FEAT-14).

Done when the choice is made: for A), this entry is deleted with a line in 15.1 saying why there is no app; for C) or E), it is cut into one entry per step, this entry then deleted, and the direction added to 15.2.

### FEAT-14 On an iPhone, playback paused with the screen locked does not start again from the lock screen

**Priority:** medium · **Kind:** iPhone, playback · **Found:** 2026-12-17

**What is wrong.** Reported by a friend on an iPhone, signed in, listening from Shared with me in the app added to the Home Screen: while a track plays with the screen locked, a pause from the lock screen works, but pressing play again does nothing. Playback starts again only after unlocking and pressing play in the app. Nothing stops by itself: only a resume from the lock screen fails. The player's log would tell why, but a listener cannot open it: its menu entry is the owner's, and `/player-log` sends a listener back to Shared with me.

**Where.**
- The lock screen's commands: [media-session.client.ts](../app/plugins/media-session.client.ts) (`play received` in the log), then `play()` and `recoverSource` in [playback.ts](../app/lib/player/playback.ts).
- The log's reach: `redirectForRole` in [account.ts](../app/lib/account.ts) (`OPEN_TO_ALL`), the owner's entries in [AccountMenuBody.vue](../app/components/account/AccountMenuBody.vue).

**Two explanations, to tell apart with the log.**
- 1) **iOS suspends the hidden page once it is silent.** A web page keeps running with the screen locked only while it plays: paused, it is suspended within seconds, and the lock screen's play may never reach it. Reports say the app added to the Home Screen suffers more than Safari. The log would show no `play received` after the press. Little to do from a web page: an app of its own (FEAT-13) plays through iOS's own player, whose lock-screen commands always reach it.
- 2) **iOS refuses `play()`, and the recovery makes it final.** When `play()` is refused, the player loads a fresh signed address from the server and calls `play()` again; after that network round trip iOS no longer counts it as the person's command and refuses it too, and the player ends in an error. The log would show `play received`, then `play() refused: NotAllowedError`. Fixable in the player: retry without waiting on the network first, or leave the track paused and ready instead of in error.

**Options.**
- A) **The log first:** a listener can now open the player's log too (an entry in their menu, `/player-log` open to every role). The friend repeats the steps (also from Safari, to compare), opens the log and sends it. Then 1) is recorded as a limit of iPhones in 15.1 and moves FEAT-13's iPhone build up, or 2) is fixed in the player.
- B) **Fix 2) blind:** quicker if it is 2), wasted if it is 1).

**Recommended.** A). The log is temporary anyway (OPS-10), so opening it to listeners for a few days costs nothing; done, waiting for the friend's log. Done when the log has shown which explanation holds, and either the resume from the lock screen works on the friend's iPhone or the limit is recorded in 15.1.

## Database (DATA)

### DATA-1 Plays are kept forever, though the statistics read 30 days

**Priority:** low, until the size check fails · **Kind:** data growth · **Found:** 2026-11-26

**What is wrong.** Every play is a row of `plays`, kept for good. The statistics read the last 7 or 30 days ([plays.service.ts](../server/services/plays.service.ts)); only a group of versions reads all of its plays, for its whole story ([feedback.service.ts](../server/services/feedback.service.ts), `listPlaylistPlayRows`). Visitors' plays are capped at 100 different listeners per track and day ([8.5](08-data-model-and-security.md#85-security-guarantees)), which bounds abuse but not ordinary growth: the table only gets bigger, toward the Free plan's 500 MB database, past which every write of the app fails. The weekly *Database size* workflow fails, and GitHub emails, once `plays` passes 100 MiB ([13.9](13-deployment.md#139-watching-the-databases-size)): that is when this entry is picked up.

**Where.** A migration: a function that deletes or rolls up old rows, run on a schedule; `listPlaylistPlayRows` and whatever reads a group's history; pgTAP tests; [7.16](07-data-flows.md#716-statistics), [8.1](08-data-model-and-security.md#81-entities).

**Options.**
- A) A daily job in the database (`pg_cron`, which Supabase offers on every plan) that deletes plays older than, say, 90 days, except those of groups of versions, whose story is read whole. The server never holds the service key, so the job has to live in Postgres, not behind a route.
- B) The same, but old rows are first added up into a small daily table (track, playlist, kind of listener, day, plays, completed) that a group's history reads alongside the recent rows: nothing is lost, at the cost of a second read path.

**Recommended.** A): nothing the app shows changes, and B)'s second read path is not worth it until someone wants all-time totals. Done when a pgTAP test shows the job deleting a visitor's 91-day-old play of a plain playlist and keeping a recent one and an old one of a group, the job is listed by `select * from cron.job`, and the next *Database size* run passes.

### DATA-2 Accounts that no invitation reached are kept forever

**Priority:** low, until such accounts appear · **Kind:** data growth, privacy · **Found:** 2026-11-30

**What is wrong.** With sign-ups open to Google for friends ([13.4](13-deployment.md#134-after-the-first-deploy)), so anyone pressing *Continue with Google* on the sign-in page gets a listener account: a row in `auth.users` and one in `profiles`, with the person's Google address and name. Such an account reaches nothing, but it is kept for good, and the app holds the address of someone nobody invited. The same goes for an account the owner refused, or one replaced by a friend's new link. Picked up when the owner's count of listeners shows accounts that are not friends (`select count(*) from profiles where role = 'listener'` against the friends that joined).

**Where.** A migration: a function that deletes the accounts to drop, run daily; pgTAP tests; [8.1](08-data-model-and-security.md#81-entities), [8.5](08-data-model-and-security.md#85-security-guarantees).

**Options.**
- A) A daily job in the database (`pg_cron`, as in DATA-1) that deletes from `auth.users` the listeners created more than 7 days ago that no friend row points to, owners never. Deleting the user deletes the `profiles` row with it. The server never holds the service key, so the job has to live in Postgres.
- B) Nothing, and an occasional look in the Supabase dashboard: fine while they are a handful.

**Recommended.** A), once there are more than a few. Before writing it, check on a throwaway project that a `pg_cron` job may delete from `auth.users` on Supabase, and that the user's sessions go with it. Done when a pgTAP test shows the job deleting an 8-day-old listener no friend points to and keeping a recent one, a friend's (waiting or approved) and every owner, and the job is listed by `select * from cron.job`.

## Tooling (OPS)

### OPS-4 Production cannot be emptied in one go (database, covers, R2)

**Priority:** low · **Kind:** deployment, storage · **Found:** 2026-11-22

**What is wrong.** Starting production over (after test uploads, or before opening it to other people) means three separate manual steps: the database on Supabase, the `covers` bucket in Supabase Storage, and the `chronovault-audio` bucket on R2, whose dashboard deletes objects page by page. Forgetting one leaves tracks without files, or files without tracks: on R2 these are paid for per GB and can never be reached again.

**Where.** A new script in [scripts/](../scripts/), reusing the `aws4fetch` client and the `.env.r2` credentials of [check-r2.mjs](../scripts/check-r2.mjs); a target in the [Makefile](../Makefile) and a script in [package.json](../package.json); a new subsection in [13-deployment.md](13-deployment.md), and [03-commands.md](03-commands.md).

**Options.**
- A) One command (`pnpm prod:reset`, `make prod-reset`) that shows the linked project ref, the number of users and tracks and the number of objects in `covers` and on R2, asks the user to type the project ref, then: empties `covers` (`supabase storage rm -r ss:///covers --remote --experimental`, so no service key enters the repository); resets the database (`supabase db reset --remote --no-seed`: the demo user, whose password is public, must never exist in production); empties the R2 bucket (list and delete, 1,000 objects at a time). `covers` goes first because Storage lists files through their rows, which the database reset may remove; R2 is listed directly and does not depend on them. Each step can be run again if one fails half way. The CLI asks before changing a hosted project and refuses unattended, so each step passes `--yes` once the ref is typed.
- B) A checklist of the three manual steps in 13-deployment. Nothing to maintain, but nothing makes sure they are all done, and emptying a large R2 bucket by hand is slow.

**Recommended.** A). It refuses to run when `CI` is set or `.env.r2` is missing, and no other target calls it. Before writing it, check on a throwaway Supabase project and R2 bucket, never on production, what `supabase db reset --remote` does to `auth.users` and `storage.objects`, and that the `.env.r2` token (*Object Read & Write*) can list and delete. Done when, on that throwaway pair with a few uploads, the command leaves no users, no tracks and no objects in either bucket, `supabase migration list --remote` shows every migration applied, and a new account can sign up and upload.

### OPS-9 The app's Gmail account has no recovery email or passkey

**Priority:** medium · **Kind:** accounts, email · **Found:** 2026-12-11

**What is wrong.** Every email the app sends (a new friend's confirmation, "Forgot password?") goes through the Gmail account made for the app, its app password in Supabase's SMTP settings ([13.4](13-deployment.md#134-after-the-first-deploy)). The account can be recovered only through its phone number: no recovery email, no passkey. Losing it (a lost phone, Google locking an account it cannot verify) stops every confirmation and reset email, so no friend could join with a password and none could reset one. Adding them is refused for now: Google answers "could not verify your identity" to security changes on an account this new, a protection that usually lifts after some days of ordinary use.

**Where.** The Google Account of the app's Gmail address → **Security and sign-in** → *How you sign in to Google*; nothing in the repository.

**Options.**
- A) **A recovery email, then a passkey:** the recovery email first (an address of the owner's other than the app's), a passkey next (the Mac's or the phone's), then *Security Checkup*. Meanwhile no other security change, which could restart the wait, and an ordinary sign-in now and then from the same computer.
- B) **The phone number alone:** nothing to do, but one lost SIM away from losing the app's email.

**Recommended.** A), tried again from about 2026-12-18, the recovery email first; if Google still refuses, a week later. The account stays the app's sender only: the services' own accounts (Supabase, Vercel, Cloudflare, Google Cloud) stay on another address, since a mailbox whose app password sits in Supabase must not also be the way to reset them. Done when *Security Checkup* shows a recovery email and a passkey, and a test "Forgot password?" still arrives from the app's address.

### OPS-10 The resume on screen is not checked on a phone, and the player's log is still in the app

**Priority:** medium · **Kind:** phones, playback, diagnostics · **Found:** 2026-12-15

**What is wrong.** Playback that Android's battery saver stopped with the screen off now resumes once the screen is on, with a notice ([7.5](07-data-flows.md#75-playback)): tested in unit and e2e tests, never on a phone, where the stop comes from Android itself. Until it is, the player's log stays in the app (Account menu → *Player log (troubleshooting)*, [16](16-troubleshooting.md#16-troubleshooting)), a temporary diagnostic that should go once it has told what it can, FEAT-14's iPhone included. The same phone test can also measure what FEAT-12 needs to know: whether Android lets the network back now and then while the screen is off. Due from 2026-12-18, together with OPS-9.

**Where.**
- The log, with its network probe (`startNetworkProbe`, started from the plugin): [player-log.ts](../app/lib/player-log.ts), [player-log.client.ts](../app/plugins/player-log.client.ts), [player-log.vue](../app/pages/player-log.vue) and its `ssr: false` route in `nuxt.config.ts`, the menu entry in [AccountMenuBody.vue](../app/components/account/AccountMenuBody.vue), its key in [storage-keys.ts](../app/lib/storage-keys.ts), the `logPlayer` calls in playback.ts and [media-session.client.ts](../app/plugins/media-session.client.ts).
- Its tests: `player-log.test.ts`, `player-log.spec.ts`, and `track-change.spec.ts`, whose locked-screen cases read the log.
- Docs 5, 6, 12, 15.1, 16.

**Options.**
- A) **A temporary probe, then the test, then the log removed:**
  1. Done: while a track waits for the screen after a stop for want of network, the probe asks the server's health check every 30 seconds (Chrome may space hidden timers to one a minute) and logs each answer with the minutes since the screen went off: `back after 7 min` or `still none after 8 min`. It only measures: playback still waits for the screen, so the resume is tested as it will ship.
  2. On the phone, the steps of the reminder PDF (*prova ripresa allo sblocco*): Chrome's battery set to *Optimized*, the phone off its charger, a Bluetooth speaker, *Play all* on six tracks or more. Lock it and wait for the stop (about 10 minutes), then 15 minutes more. Unlock: playback must start again by itself, with "Playback stopped with the screen off". Set *Unrestricted* again, then copy the log.
  3. From the log: the resume confirmed (or fixed); FEAT-12's recommendation updated with what the probe saw.
  4. A branch that removes the probe, the log, its page and plugin, its key (with a clean-up of the stored log, as `00.storage-keys.client.ts` does for legacy keys), its tests, and its rows in 5, 6, 12 and 16. The locked-screen e2e cases then assert on the player bar and the requests made, not on the log.
- B) **The test without the probe:** simpler, but FEAT-12 then needs a second test with the same setup.

**Recommended.** A): one test on the phone answers both questions. Done when the log shows the track loaded again and `play() accepted` after `page visible`, FEAT-12 says how often the network came back, FEAT-14's log has been read, and no `player-log` or `logPlayer` is left in the repository.

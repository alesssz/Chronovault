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

### FEAT-5 Plays and votes by friends are counted per browser

**Priority:** low · **Kind:** feedback, statistics · **Found:** 2026-11-30

**What is wrong.** Plays and version votes are counted per browser ([15.1](15-limitations-and-next-steps.md#151-known-limitations)): the owner sees "3 listeners" and a vote with whatever name the voter typed, if any. A friend signed in, opening what was sent to them from Shared with me ([7.20](07-data-flows.md#720-friends-and-invitations)), is known, yet still counts once per device and types their name by hand.

**Where.**
- **A migration:**
  - `plays.listener` gains `friend`, with `listener_id` the friend's user id; `version_votes.voter_id` the same, and its name the friend's. `cast_version_vote` and the play recording learn both.
  - The current caps (100 visitors per track a day, 50 votes per group) count a friend once.
- **Statistics** ([7.16](07-data-flows.md#716-statistics)): a breakdown by friend.
- **The Versions page's feedback** ([7.17](07-data-flows.md#717-draft-versions-and-feedback)): the friend's name on their vote.
- **Docs:** 7.16, 7.17, 8.1, 15.1.

**Options.**
- A) **Plays and votes from Shared with me count as that friend:** one listener on any device, the name already known (the vote panel shows it instead of asking). Plays through a plain link stay per browser.
- B) **Keep browser ids and only fill in the vote's name:** less to change, but one friend still counts twice on two devices.

**Recommended.** A). Done when, in the e2e tests, a friend playing a track from Shared with me in two browser contexts counts as one listener in the statistics, and their vote shows their name on the Versions page without being typed.

### FEAT-9 Google's sign-in names `<project-ref>.supabase.co`, not the app

**Priority:** low · **Kind:** sign-in, trust · **Found:** 2026-12-02

**What is wrong.** "Continue with Google" sends the browser to Google, which comes back to Supabase's callback, so Google's screens say "Choose an account to continue to `<project-ref>.supabase.co`" ([13.10](13-deployment.md#1310-signing-in-with-google)). A friend opening an invitation ([7.20](07-data-flows.md#720-friends-and-invitations)) is asked to trust an address that names neither the app nor its owner, which looks like phishing; the invitation page can only warn about it. Google shows the app's name instead of a domain only for a brand it has verified, and verifying one needs a home page and a privacy policy on a domain the owner proves is theirs: `chronovault-music.vercel.app` is Vercel's.

**Where.** The sign-in page and the invitation page ([login.vue](../app/pages/login.vue), [invite/[code].vue](../app/pages/invite/%5Bcode%5D.vue)), where "Continue with Google" starts; the Content Security Policy ([content-security-policy.ts](../server/utils/content-security-policy.ts)); the Google client's *Authorized JavaScript origins* and Supabase's Google provider (13.10); [7.1](07-data-flows.md#71-authentication-and-route-protection); e2e tests.

**Options.**
- A) **Google's own button, signing in with its ID token:** Google Identity Services draws "Sign in with Google" on the app's page and hands it an ID token, which `supabase.auth.signInWithIdToken({ provider: 'google', token, nonce })` turns into a session. Nothing goes through Supabase's callback, so Google names the app's own address (`chronovault-music.vercel.app`). Free. To do: Google's script on the two pages and its hosts in the CSP (`accounts.google.com`), a nonce made per sign-in (hashed for Google, plain for Supabase), the app's origins in the Google client, the invitation's code carried without the redirect, the button's look (Google's, not the app's); and a try on an iPhone with the app installed, where popups are fragile (Google's redirect mode posts the token to a route of the app instead).
- B) **A domain of the owner's and Google's brand verification:** Google then shows "Chronovault". About 10 € a year for the domain, a public home page and a privacy policy on it, and a review by Google; combined with A, or with Supabase's custom domain, so the callback is on that domain too.
- C) **Supabase's custom domain** (`auth.<domain>`): the current flow unchanged, Google naming that domain. A paid add-on, outside the Free plan the project runs on.

**Recommended.** A): free, and the address shown is the one the friend's link opened. Done when, with Google's screens checked by hand in a private window (they cannot run in CI), "Continue with Google" on the sign-in page and on an invitation names the app's address and ends signed in, the invitation accepted; the installed app on an iPhone signs in too; and no request is blocked by the CSP (the e2e tests, which stub Google's script).

### FEAT-12 With Android's battery saver, a locked phone plays only a track or two

**Priority:** medium · **Kind:** phones, playback · **Found:** 2026-12-14

**What is wrong.** A few minutes after the screen goes off, Android cuts the network of an app whose battery use is *optimized*, the default ([7.5](07-data-flows.md#75-playback)). Only the next track is kept ready, downloaded 10 seconds into the current one: the first change after locking works, the next download fails, and playback stops at the following track until the screen is on (it then resumes, with a notice pointing to Chrome's *Unrestricted* setting). A friend listening to a shared playlist in the car, on battery, hears about two tracks. Seen in the player's log on 2026-12-14: requests about four minutes after locking hung for two minutes, then failed with `Failed to fetch`.

**Where.** The next track asked for ahead ([playback.ts](../app/lib/player/playback.ts), `prefetch`; [player.ts](../app/stores/player.ts), `comingNext`), [audio-download.ts](../app/lib/player/audio-download.ts); 7.5, 15.1.

**Options.**
- A) **A stock of tracks on the phone:** when the screen goes off, while the network is still there, download the next few tracks (3–4, about 20 minutes) to the phone's disk (Cache Storage or the origin private file system, not memory: 30–40 MB each in FLAC), play them from there, and try again to top the stock up whenever a download can get through (Android lets the network back for short maintenance windows). Costs mobile data for tracks that may never be played, and a cap to choose.
- B) **Leave it to the notice:** the resume and the toast already tell the person what to change.

**Recommended.** Measure first, with OPS-10's probe and phone test: whether and how often a request gets through while the screen is off. If windows come every few minutes, A) with a stock of three tracks; if not, A) still stretches playback by the stock's length, against the data it may waste. Done when, on a phone with the default battery setting, a playlist plays at least the stock's length with the screen off.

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

**What is wrong.** Playback that Android's battery saver stopped with the screen off now resumes once the screen is on, with a notice ([7.5](07-data-flows.md#75-playback)): tested in unit and e2e tests, never on a phone, where the stop comes from Android itself. Until it is, the player's log stays in the app (Account menu → *Player log*, [16](16-troubleshooting.md#16-troubleshooting)), a temporary diagnostic that should go once it has told what it can. The same phone test can also measure what FEAT-12 needs to know: whether Android lets the network back now and then while the screen is off. Due from 2026-12-18, together with OPS-9.

**Where.**
- The probe: [playback.ts](../app/lib/player/playback.ts) (`stoppedOffscreen`, `resumeAfterOffscreenStop`).
- The log: [player-log.ts](../app/lib/player-log.ts), [player-log.client.ts](../app/plugins/player-log.client.ts), [player-log.vue](../app/pages/player-log.vue) and its `ssr: false` route in `nuxt.config.ts`, the menu entry in [AccountMenuBody.vue](../app/components/account/AccountMenuBody.vue), its key in [storage-keys.ts](../app/lib/storage-keys.ts), the `logPlayer` calls in playback.ts and [media-session.client.ts](../app/plugins/media-session.client.ts).
- Its tests: `player-log.test.ts`, `player-log.spec.ts`, and `track-change.spec.ts`, whose locked-screen cases read the log.
- Docs 5, 6, 12, 15.1, 16.

**Options.**
- A) **A temporary probe, then the test, then the log removed:**
  1. While a track waits for the screen after a stop for want of network, ask for its data again every 30 seconds (Chrome may space hidden timers to one a minute) and log each answer with the minutes since the screen went off: `network back after 7 min` or `still no network`. The probe only measures: playback still waits for the screen, so the resume is tested as it will ship.
  2. On the phone, the steps of the reminder PDF (*prova ripresa allo sblocco*): Chrome's battery set to *Optimized*, the phone off its charger, a Bluetooth speaker, *Play all* on six tracks or more. Lock it and wait for the stop (about 10 minutes), then 15 minutes more. Unlock: playback must start again by itself, with "Playback stopped with the screen off". Set *Unrestricted* again, then copy the log.
  3. From the log: the resume confirmed (or fixed); FEAT-12's recommendation updated with what the probe saw.
  4. A branch that removes the probe, the log, its page and plugin, its key (with a clean-up of the stored log, as `00.storage-keys.client.ts` does for legacy keys), its tests, and its rows in 5, 6, 12 and 16. The locked-screen e2e cases then assert on the player bar and the requests made, not on the log.
- B) **The test without the probe:** simpler, but FEAT-12 then needs a second test with the same setup.

**Recommended.** A): one test on the phone answers both questions. Done when the log shows the track loaded again and `play() accepted` after `page visible`, FEAT-12 says how often the network came back, and no `player-log` or `logPlayer` is left in the repository.

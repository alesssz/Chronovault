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

### UI-50 A page loading shows nothing, as if the app had stopped

**Priority:** medium · **Kind:** loading states · **Found:** 2026-12-06

**What is wrong.** In production a page can take a second or two to show, on the first visit most of all, and meanwhile there is nothing to say that the app is working. The signed-in pages are rendered in the browser (`ssr: false`, [5.3](05-architecture.md#53-where-everything-runs)): on a first visit the browser gets no page of its own until the code arrives, and then each page waits for its data. Only the library (`USkeleton`) and the player bar have placeholders. Playlists, Versions and Friends show an empty area until their data comes (their empty state rightly waits for the end of loading, but nothing is drawn meanwhile), and so do Statistics, the track editor, a playlist's page, Shared with me and the profile. `NuxtLoadingIndicator` (`app.vue`) draws a thin bar only on a navigation inside the app, and stops when the route is ready, not when its data is.

**Where.**
- **Before the app starts:** Nuxt's `spaLoadingTemplate` (`app/spa-loading-template.html`, absent), the HTML a browser-rendered route gets before the code runs.
- **While a page loads its data:** `pages/playlists/index.vue` and `pages/versions/index.vue` (`PlaylistGrid`), `pages/friends.vue`, `pages/stats.vue`, `pages/tracks/[id]/edit.vue`, `components/playlist/PlaylistEditor.vue`, `pages/shared.vue`, the profile page: each knows its `status` (`useAsyncData`).

**Options.**
- A) **Placeholders shaped like the content**, per page while it loads (a grid of cards, rows, the editor's form), from a few shared components (a card grid, a list of rows), plus a loading screen before the app starts: the logo on the theme's background (`spa-loading-template.html`, static, light or dark by `prefers-color-scheme`).
- B) **One spinner** in the middle of every page while it loads.
- C) **The loading screen alone**, before the app starts.

**Recommended.** A): placeholders in the content's shape say what is coming and leave nothing to jump when it arrives, which a spinner does not; the loading screen covers the first visit, when there is no app yet to draw them. Done when, with the network slowed (DevTools, *Slow 4G*), no page is ever blank: the loading screen, then each page's placeholders, then its content in the same place; and an end-to-end test holds a page's request back (`page.route`) and sees the placeholders, then the content.

### UI-52 The Friends page spends its first rows on a lone button and a pair of tabs

**Priority:** low · **Kind:** layout, phones · **Found:** 2026-12-06

**What is wrong.** On a phone the Friends page (the owner's) stacks three rows before its list: the title with its sentence, "Invite a friend" on a row of its own, then the Friends and Sent tabs on another, only as wide as their names. The button and the tabs each take a row of mostly empty space, and the list starts lower than it needs to.

**Where.** `pages/friends.vue`: the header (`flex-wrap`, the button wrapping under the title block) and `UTabs` (`w-fit`).

**Options.**
- A) **As the owner's playlist page:** Invite beside the title, its icon alone on phones (its name from `sm`), the sentence under them; the tabs the whole width on phones, an equal share each, as the share pages' buttons.
- B) **The tabs and Invite on one row:** the tabs on the left, the button on the right.
- C) **Invite as a floating button** at the bottom right on phones.

**Recommended.** A): the pattern the playlist page already has (the page's action beside its title), and tabs that fill their row instead of leaving most of it empty. Done when, at 390 px, no row holds a lone button, Invite sits on the title's row, the tabs span the row, and the list starts higher than now; checked in `responsive.spec.ts` (phone).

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

### FEAT-10 Friends can join with Google only, not with an email and a password

**Priority:** medium · **Kind:** sign-in, invitations · **Found:** 2026-12-03

**What is wrong.** The invitation page offers only **Continue with Google** ([7.20](07-data-flows.md#720-friends-and-invitations)), and in production the *Before User Created* hook refuses every new account that does not come from Google ([13.4](13-deployment.md#134-after-the-first-deploy)): a friend without a Google account, or who would rather not use it, cannot join. The sign-in page's password form serves accounts that have a password, and a friend's has none. "Forgot password?" cannot give them one either: Supabase's own email sender delivers only to the project team's addresses.

**Where.**
- **A migration:** a new `hook_before_user_created` that also lets in an email sign-up carrying an invitation code that still works (sent in the sign-up's metadata); reading `friends` from the hook needs a grant to `supabase_auth_admin`, or a security definer function it calls. pgTAP tests for the hook.
- **The invitation page** ([invite/[code].vue](../app/pages/invite/%5Bcode%5D.vue)): beside Continue with Google, an email and password form that makes the account; the confirmation link comes back through `/confirm` to the invitation, which is accepted as now. "Already have an account? Sign in" stays.
- **Emails:** a confirmation template (`supabase/templates/confirmation.html`, as `recovery.html` is) in `config.toml` and in the dashboard; **Confirm email** on; a custom SMTP server in the dashboard (13.4).
- **Tests:** `invitation.spec.ts` (the form, the email read from Mailpit, sign-in with the password), `listener.spec.ts`.
- **Docs:** 7.1, 7.20, 13.4, 01.

**Options.**
- A) **Email and password on the invitation, the address confirmed by email,** through a free SMTP server: Gmail with an app password, on a Gmail account made for the app (500 emails a day, no domain needed; friends see that address, not the owner's own, and the app password opens no personal mailbox), an iCloud Mail alias (`smtp.mail.me.com`, port 587, the main iCloud address as user and the alias as sender, an app-specific password from the Apple ID; about 1,000 a day, no new account or phone needed, untried with Supabase), or Brevo (300 a day; a Gmail sender address fails its checks there, so it wants a domain). The confirmation proves the friend owns the address, and the same server makes "Forgot password?" reach friends.
- B) **The same without confirming the address:** no SMTP, but whoever holds a link could make an account on someone else's address, and Supabase would then hand a Google sign-in with that address to an account whose password they know. A forgotten password would also stay forgotten.
- C) **The owner sets the friend's password:** needs the service key on the server, which the app never holds ([5](05-architecture.md)). Excluded.

**Recommended.** A) with Gmail's SMTP on a dedicated account: free, no domain, and the only option that keeps an address proven. Its settings (Authentication → Emails → SMTP Settings): `smtp.gmail.com`, port 465, the full address as both user and sender (Gmail rewrites any other sender), the app password, sender name Chronovault; the account needs 2-Step Verification for app passwords to be offered. **The account is half made:** on 2026-12-03 Google created it under a temporary `@id.gle` identifier (its credentials are in the owner's password manager) but refused the phone number for the rest ("used too many times"), a block that usually lifts in a day or two. Around 2026-12-05, signing in with that identifier: create the Gmail address, turn on 2-Step Verification (an authenticator app or a passkey can stand in for the phone), then make the app password. Failing that, the iCloud alias, or for a while the owner's own Gmail with an app password (friends see the owner's address, and the password opens a personal mailbox), swapped later in the SMTP settings alone. The code does not wait for it: locally every email lands in Mailpit, and only switching **Confirm email** on in production needs the server. With a domain later (FEAT-9 B), Resend replaces it. The hook still refuses an email sign-up without a working code, so the form makes no accounts that no invitation reached ([DATA-2](#data-2-accounts-that-no-invitation-reached-are-kept-forever)). Done when, in the e2e tests, a friend creates an account from an invitation with an email and a password, confirms it from the email in Mailpit, lands on Shared with me waiting for approval, and once approved signs out and back in with the password; "Forgot password?" reaches them; pgTAP shows the hook refusing an email sign-up with no code, a spent one or an expired one, and letting Google's through as before.

### FEAT-11 A friend cannot pass on the link of what was sent to them

**Priority:** medium · **Kind:** sharing, missing feature · **Found:** 2026-12-07

**What is wrong.** What an owner sends a friend opens on its share page, `/t/<id>` or `/p/<id>` ([7.20](07-data-flows.md#720-friends-and-invitations)). When it is unlisted or public, that address works for anyone, without an account ([7.14](07-data-flows.md#714-sharing)), but the friend has no button to share it, as the owner does: they copy it from the browser's address bar, which the installed app does not show. A track inside a playlist has no address of its own there, so its link cannot be had at all, even when the track is unlisted.

**Where.**
- **A migration:** each item says whether the friend may share it: not private, and sent to them (a playlist's tracks: each one not private itself, the playlist sent to them). In `get_shared_track`, `get_shared_playlist`, `get_shared_playlist_tracks` and `get_shared_with_me`; pgTAP tests ([friend_items.test.sql](../supabase/tests/database/friend_items.test.sql)).
  - The visibility the pages get today cannot decide it: [toSharedTrack](../server/mappers/track.ts) and [toSharedPlaylist](../server/mappers/playlist.ts) give `unlisted` for anything not public, a private item sent to a friend included, whose link would not open for anyone else.
  - A yes or no, true for the friend only: a visitor with a playlist's link still does not learn which of its tracks are private.
- **Shared with me** ([shared.vue](../app/pages/shared.vue)): each row.
- **The share pages:** the track's ([PlayerView.vue](../app/components/player/PlayerView.vue), its `shared` mode), the playlist's or group's header, and each row of its list ([p/[id].vue](../app/pages/p/%5Bid%5D.vue)).
- **The button:** the owner's own, "Share link" on phones and "Copy share link" elsewhere ([useShareLink.ts](../app/composables/useShareLink.ts)).
- **Docs:** 01, 7.14, 7.20, 8.1.

**Options.**
- A) **The button on everything the friend may share:** tracks, playlists, groups of versions, and the single tracks inside a playlist or group.
- B) **On whole items only:** nothing on a playlist's rows, so `get_shared_playlist_tracks` stays as it is, but one track of a playlist cannot be passed on.

**Recommended.** A): the friend shares as the owner would. It opens nothing new: the link already works for whoever has it, and **Unsend** does not close it, as now (making the item private does, unless a playlist that is not private still holds the track). Done when, in the e2e tests, a friend copies the link of an unlisted track, of an unlisted playlist and of an unlisted track inside a playlist (a private playlist included), and each opens in a browser with no account; a private track or playlist sent to them, and a private track inside an unlisted playlist, show no button; nor does a visitor without an account see one.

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

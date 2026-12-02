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

### FEAT-4 What was sent to a friend is only as safe as each link: no "Shared with me"

**Priority:** medium · **Kind:** sharing, missing feature · **Found:** 2026-11-30

**What is wrong.** Sharing is one link per item (`/t/<id>`, `/p/<id>`, [7.14](07-data-flows.md#714-sharing)). A friend who over time gets a few tracks, a playlist and a group of versions has to keep every link; a lost one means asking the owner for it again, and nothing shows a person everything they were sent. A friend now has an account ([7.20](07-data-flows.md#720-friends-and-invitations)): what is sent to them should be there when they sign in, on any device, the installed app included.

**Where.**
- **A migration:**
  - `friend_items`: the friend (`friends`, [7.20](07-data-flows.md#720-friends-and-invitations)), a track **or** a playlist (a group of versions is a playlist), sent at, one row per friend and item. Deleting the friend, the track or the playlist deletes the row.
  - RLS: the owner adds and removes rows for their own friends and their own items only.
  - `security definer` functions for a listener, keyed on the signed-in user (`friends.user_id = auth.uid()`, set when they accepted the invitation) and on the owner's approval, so a friend waiting for it reaches nothing: the items sent to them, by any owner, with the same shareable fields as `get_shared_*` and never `suno_prompt` or `mastered`; one playlist or group sent to them, with its tracks; the audio path of a track reached that way, so the server signs only what was sent ([7.14](07-data-flows.md#714-sharing)).
  - pgTAP tests.
- **Server:** repository, service and routes for the owner (sending, unsending) and for the listener (`/api/shared-with-me/…`), behind the role checks ([7.1](07-data-flows.md#71-authentication-and-route-protection)).
- **Pages:**
  - the listener's **Shared with me** (`pages/shared.vue`, empty until then), newest first, by owner;
  - a track plays in place; a playlist or group opens at `/shared/p/<id>`, signed in, reusing the share pages' components (`SharePlayer`, `TrackShowcase`, the playlist list, the hearts).
- **Owner's side:** **Send to…** in a track's menu, on the playlist page and on a group's page (the owner's friends, those not joined yet included: what is sent to them is there once they are approved); on the Friends page, what each friend was sent, each with *Unsend*.
- **Docs:** [7.14](07-data-flows.md#714-sharing), [8.1](08-data-model-and-security.md#81-entities), [8.3](08-data-model-and-security.md#83-database-functions), [8.5](08-data-model-and-security.md#85-security-guarantees), [01-features.md](01-features.md), [06-project-structure.md](06-project-structure.md).

**Options.**
- A) **"Shared with me" for friends' accounts.**
  - **What it reaches:** sending an item lets that friend reach it **whatever its visibility**, as a private track inside a shared playlist is reached today, so sending a private track is how to share it with one person only.
  - **Downloads:** none, as on the share pages; whether a signed-in friend may download what was sent to them is decided in an entry of its own.
  - **Revoking:** *Unsend* removes one item; removing the friend removes everything.
- B) **A page per friend reached by a link** (`/f/<code>`), without accounts: one link to keep instead of many, but it can still be lost, and an installed app opens on the sign-in page, which such a friend cannot pass. Set aside: friends' accounts need neither an email service nor sign-ups open to everyone (7.20).
- C) **A playlist per friend**, unlisted, as can be done today: nothing to build, but it holds tracks only, and the friend still keeps a link.

**Recommended.** A). Done when:
- pgTAP shows a listener reading only the items sent to them, only shareable fields, and nothing of another friend's, nor anything while waiting for approval;
- pgTAP shows that an owner can neither send another owner's track nor send to another owner's friend;
- the e2e tests have an owner send a private track, a playlist and a group to a friend. The friend's account lands on Shared with me with the three, newest first; the track plays, with no Download; the group opens and takes a vote; after *Unsend* the item is gone, and its `/shared/p/<id>` answers `404`.

### FEAT-5 Plays and votes by friends are counted per browser

**Priority:** low · **Kind:** feedback, statistics · **Found:** 2026-11-30 · **Needs:** FEAT-4

**What is wrong.** Plays and version votes are counted per browser ([15.1](15-limitations-and-next-steps.md#151-known-limitations)): the owner sees "3 listeners" and a vote with whatever name the voter typed, if any. A friend signed in through FEAT-4 is known, yet would still count once per device and type their name by hand.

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

### FEAT-8 No profile page: the account is a menu, and has no name or picture

**Priority:** low · **Kind:** accounts, missing feature · **Found:** 2026-12-02

**What is wrong.** What belongs to the account is scattered in the account menu (the email as a label, Statistics, Storage, Export & import metadata, Keyboard shortcuts, Sign out), and the theme is a button of its own in the header (an entry of that menu on phones). The account has no name or picture of its own: friends will see the owner only by email, where the invitation page would rather say who invited them ("Anna invited you") and FEAT-4's Shared with me who sent what. Changing the password exists only through the "Forgot password?" email, and nothing shows how one signs in (password, Google, both).

**Where.**
- **Database:** a migration giving `profiles` a `display_name` (1–60) and an `avatar_path` (in the `covers` bucket, or none to use the Google picture from `user_metadata`); a column grant so each user updates those two of their own row only, the role staying unwritable; the friend's side reading the owner's name through the `security definer` functions (`get_invitation`, `get_friendships`); pgTAP tests.
- **Server:** `GET /api/me` gains the name and the picture; `PATCH /api/me` changes them; the avatar's upload as a cover's.
- **App:** a `/profile` page, opened by the account button (on phones the header's only door to the account, the sections being in the tab bar), with:
  - **who you are:** picture, name (as friends see it), email, how you sign in, Change password;
  - **your library at a glance:** tracks, playlists, groups of versions, friends, the storage used, with links to Statistics and Storage;
  - **preferences:** theme (light, dark, as the device), keyboard shortcuts (with a mouse);
  - **your data:** Export & import metadata, the storage clean-up;
  - **Sign out.**
- **A listener's profile** is the same page with less: picture, name, how they sign in, the owners who invited them (approved or waiting, `GET /api/me`), Sign out.
- **Docs:** [7.1](07-data-flows.md#71-authentication-and-route-protection), [8](08-data-model-and-security.md), [9](09-api-reference.md), [01-features.md](01-features.md).

**Options.**
- A) **A profile page that takes over the account menu:** the account button opens `/profile`, and the menu's entries become its sections. One place for everything about the account, and room to add to it.
- B) **A small profile dialog** for the name and picture only, the account menu kept as it is: less to build, but the menu keeps growing, and on phones it is one more popup.
- C) **Name and picture from Google only:** nothing to edit, but a password account has neither, and the owner cannot choose how friends see them.

**Recommended.** A), before FEAT-4, so the friend's pages can name who sent what. The name starts as the Google one when there is one. Done when the account button opens the profile; the name and picture changed there show on reload and in a friend's `GET /api/me` (pgTAP: a user changes their own name and picture only, never their role or another's); every entry of today's account menu is reachable from the page; and the e2e tests open it on desktop and phone.

### FEAT-9 Google's sign-in names `<project-ref>.supabase.co`, not the app

**Priority:** low · **Kind:** sign-in, trust · **Found:** 2026-12-02

**What is wrong.** "Continue with Google" sends the browser to Google, which comes back to Supabase's callback, so Google's screens say "Choose an account to continue to `<project-ref>.supabase.co`" ([13.10](13-deployment.md#1310-signing-in-with-google)). A friend opening an invitation ([7.20](07-data-flows.md#720-friends-and-invitations)) is asked to trust an address that names neither the app nor its owner, which looks like phishing; the invitation page can only warn about it. Google shows the app's name instead of a domain only for a brand it has verified, and verifying one needs a home page and a privacy policy on a domain the owner proves is theirs: `chronovault-music.vercel.app` is Vercel's.

**Where.** The sign-in page and the invitation page ([login.vue](../app/pages/login.vue), [invite/[code].vue](../app/pages/invite/%5Bcode%5D.vue)), where "Continue with Google" starts; the Content Security Policy ([content-security-policy.ts](../server/utils/content-security-policy.ts)); the Google client's *Authorized JavaScript origins* and Supabase's Google provider (13.10); [7.1](07-data-flows.md#71-authentication-and-route-protection); e2e tests.

**Options.**
- A) **Google's own button, signing in with its ID token:** Google Identity Services draws "Sign in with Google" on the app's page and hands it an ID token, which `supabase.auth.signInWithIdToken({ provider: 'google', token, nonce })` turns into a session. Nothing goes through Supabase's callback, so Google names the app's own address (`chronovault-music.vercel.app`). Free. To do: Google's script on the two pages and its hosts in the CSP (`accounts.google.com`), a nonce made per sign-in (hashed for Google, plain for Supabase), the app's origins in the Google client, the invitation's code carried without the redirect, the button's look (Google's, not the app's); and a try on an iPhone with the app installed, where popups are fragile (Google's redirect mode posts the token to a route of the app instead).
- B) **A domain of the owner's and Google's brand verification:** Google then shows "Chronovault". About 10 € a year for the domain, a public home page and a privacy policy on it, and a review by Google; combined with A, or with Supabase's custom domain, so the callback is on that domain too.
- C) **Supabase's custom domain** (`auth.<domain>`): the current flow unchanged, Google naming that domain. A paid add-on, outside the Free plan the project runs on.

**Recommended.** A): free, and the address shown is the one the friend's link opened. Done when, with Google's screens checked by hand in a private window (they cannot run in CI), "Continue with Google" on the sign-in page and on an invitation names the app's address and ends signed in, the invitation accepted; the installed app on an iPhone signs in too; and no request is blocked by the CSP (the e2e tests, which stub Google's script).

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

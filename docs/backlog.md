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

## Features (FEAT)

### FEAT-4 What was sent to a friend is only as safe as each link: no "Shared with me"

**Priority:** medium · **Kind:** sharing, missing feature · **Found:** 2026-11-30 · **Needs:** FEAT-7

**What is wrong.** Sharing is one link per item (`/t/<id>`, `/p/<id>`, [7.14](07-data-flows.md#714-sharing)). A friend who over time gets a few tracks, a playlist and a group of versions has to keep every link; a lost one means asking the owner for it again, and nothing shows a person everything they were sent. With FEAT-7 a friend has an account: what is sent to them should be there when they sign in, on any device, the installed app included.

**Where.**
- **A migration:**
  - `friend_items`: the friend (FEAT-7's `friends`), a track **or** a playlist (a group of versions is a playlist), sent at, one row per friend and item. Deleting the friend, the track or the playlist deletes the row.
  - RLS: the owner adds and removes rows for their own friends and their own items only.
  - `security definer` functions for a listener, keyed on the signed-in user (`friends.user_id = auth.uid()`, set when they accepted the invitation, FEAT-7) and on the owner's approval, so a friend waiting for it reaches nothing: the items sent to them, by any owner, with the same shareable fields as `get_shared_*` and never `suno_prompt` or `mastered`; one playlist or group sent to them, with its tracks; the audio path of a track reached that way, so the server signs only what was sent ([7.14](07-data-flows.md#714-sharing)).
  - pgTAP tests.
- **Server:** repository, service and routes for the owner (sending, unsending) and for the listener (`/api/shared-with-me/…`), behind FEAT-7's role checks.
- **Pages:**
  - the listener's **Shared with me** (FEAT-7's empty page), newest first, by owner;
  - a track plays in place; a playlist or group opens at `/shared/p/<id>`, signed in, reusing the share pages' components (`SharePlayer`, `TrackShowcase`, the playlist list, the hearts).
- **Owner's side:** **Send to…** in a track's menu, on the playlist page and on a group's page (the friends of FEAT-7, those not joined yet included: what is sent to them is there once they are approved); on the Friends page, what each friend was sent, each with *Unsend*.
- **Docs:** [7.14](07-data-flows.md#714-sharing), [8.1](08-data-model-and-security.md#81-entities), [8.3](08-data-model-and-security.md#83-database-functions), [8.5](08-data-model-and-security.md#85-security-guarantees), [01-features.md](01-features.md), [06-project-structure.md](06-project-structure.md).

**Options.**
- A) **"Shared with me" for friends' accounts.**
  - **What it reaches:** sending an item lets that friend reach it **whatever its visibility**, as a private track inside a shared playlist is reached today, so sending a private track is how to share it with one person only.
  - **Downloads:** none (FEAT-6); whether a signed-in friend may download what was sent to them is decided then, in its own entry.
  - **Revoking:** *Unsend* removes one item; removing the friend (FEAT-7) removes everything.
- B) **A page per friend reached by a link** (`/f/<code>`), without accounts: one link to keep instead of many, but it can still be lost, and an installed app opens on the sign-in page, which such a friend cannot pass. Set aside once FEAT-7 showed that accounts need neither an email service nor open sign-ups.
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
  - `plays.listener` gains `friend`, with `listener_id` the friend's user id; `version_votes.voter_id` the same, and its name the friend's (FEAT-7). `cast_version_vote` and the play recording learn both.
  - The current caps (100 visitors per track a day, 50 votes per group) count a friend once.
- **Statistics** ([7.16](07-data-flows.md#716-statistics)): a breakdown by friend.
- **The Versions page's feedback** ([7.17](07-data-flows.md#717-draft-versions-and-feedback)): the friend's name on their vote.
- **Docs:** 7.16, 7.17, 8.1, 15.1.

**Options.**
- A) **Plays and votes from Shared with me count as that friend:** one listener on any device, the name already known (the vote panel shows it instead of asking). Plays through a plain link stay per browser.
- B) **Keep browser ids and only fill in the vote's name:** less to change, but one friend still counts twice on two devices.

**Recommended.** A). Done when, in the e2e tests, a friend playing a track from Shared with me in two browser contexts counts as one listener in the statistics, and their vote shows their name on the Versions page without being typed.

### FEAT-6 Anyone with a link can download the file: downloads should need the owner's sign-in

**Priority:** medium · **Kind:** sharing, change to a feature · **Found:** 2026-11-30

**What is wrong.**
- **Today:** the share pages offer **Download** to anyone holding the link ([7.14](07-data-flows.md#714-sharing)): an unlisted track on its page, and every track of a shared playlist or group of versions except public ones, private tracks included.
- **The decision:** a link is for listening. Only the owner, signed in, downloads files, from the library; friends' accounts (FEAT-4) get none either, until decided otherwise.
- **What it does not do:** taking the button away does not make the file impossible to save. The player still receives the audio's address (6 hours), which the browser's developer tools can save. Downloading stops being an ordinary action; it is not a protection, and the docs should say so rather than promise one.

**Where.**
- **Pages:** the Download in `SharePlayer` (`pages/t/[id].vue`) and on each row of a shared playlist (`PlaylistTrackRow.vue`, `pages/p/[id].vue`).
- **API:** `downloadable` and `fileExtension` leave `SharedTrack` and `SharedPlaylist` (`server/mappers/track.ts`, `shared/types/`).
- **Texts that promise downloads:** the visibility cards (`app/utils/visibility.ts`: "listen and download") and the playlist's share box (`ShareLinkBox.vue`).
- **Database:** `get_shared_playlist_tracks` returns each track's visibility only for that decision (`20261106000000_shared_track_downloads.sql`).
- **Tests:** `sharing.spec.ts`, the mappers' tests; the owner's download (`download.spec.ts`) stays.
- **Docs:** 7.14 (the table's download column), [01-features.md](01-features.md) (Download, Sharing), [09-api-reference.md](09-api-reference.md), [8.3](08-data-model-and-security.md#83-database-functions), [15.1](15-limitations-and-next-steps.md#151-known-limitations).

**Options.**
- A) **No download on any page without a session** (`/t`, `/p`). Visibility then decides who listens and whether search engines list the page, nothing else. A new migration takes the visibility back out of `get_shared_playlist_tracks` (applied migrations are never edited), so it no longer leaves the database for nothing.
- B) **Downloads kept on links, none for friends' accounts:** a plain link would then give more than a friend's own account.

**Recommended.** A). It can be done before FEAT-4, which then starts without downloads. Done when:
- no share page shows a Download, on a track or in a playlist or group, private tracks included;
- the shared API returns neither `downloadable` nor `fileExtension`;
- the visibility cards and the share box no longer mention downloading;
- the owner still downloads from the library and the edit page (`download.spec.ts` passes);
- pgTAP shows `get_shared_playlist_tracks` without the visibility.

**Later.** With friends' accounts (FEAT-4) the question comes back: whether a signed-in friend may download what was sent to them is decided in an entry of its own.

### FEAT-7 Friends cannot have an account: no listener role, no invitations

**Priority:** medium · **Kind:** accounts, sign-in · **Found:** 2026-11-30

**What is wrong.** Every account is an owner, with a library and uploads, and sign-ups are closed ([13.4](13-deployment.md#134-after-the-first-deploy)): a friend can only be given links. For FEAT-4 a friend needs an account that receives what is sent to them and can do nothing else. The owner does not know which Google account each friend uses, so the friend has to choose it.

**Where.**
- **A migration:**
  - `profiles`: one row per user, `role` `owner` or `listener`, made by a trigger on every new `auth.users` row as **listener**. The migration makes every account that already exists an owner (in production, yours). An account that starts as a listener can never upload, whoever lets it in. Users can read their own row and write none (no `insert`/`update` grant), and the role is never read from `user_metadata`, which every user can edit through `updateUser`.
  - `friends`: owner, name (1–60), the invitation (a random code of at least 128 bits, so it cannot be guessed, valid 7 days, used once), the user who accepted it, when the owner approved that user (both empty until then), created. Only the owner reads their rows, and may change only the name; the user and the approval change only through the functions below.
  - `security definer` functions:
    - `accept_invitation(code)`: ties the signed-in listener to that friend, **waiting for approval**, and spends the code; an unknown, expired or used code changes nothing. A friend who had already joined can be sent a new link (a new Google account, a lost one): accepting it puts the new account in place of the old one, waiting for approval again. What was sent stays, being tied to the friend, not to the account; the old account is left an empty listener.
    - `approve_friend(id)`, `refuse_friend(id)`, the owner's own friends only: approving lets the friend reach what was sent (FEAT-4); refusing unties the account, which is left an empty listener, and the friend is back to invited, with a new link to make.
  - RLS and storage rules: writing tracks, playlists, covers and audio needs the owner role (`is_owner()`), on top of `user_id = auth.uid()`.
  - Supabase's *Before User Created* hook, a Postgres function: refuses a new account that does not come from Google, so the password and emailed-link sign-ups stay shut while sign-ups are on.
  - pgTAP tests.
- **Supabase settings (production):** **Allow new users to sign up** on; the hook on (Authentication → Hooks); anonymous sign-ins off. [13.4](13-deployment.md#134-after-the-first-deploy) lists these Auth settings as the ones to check after any change in the dashboard, and [13.10](13-deployment.md#1310-signing-in-with-google) is rewritten to match.
- **Server, refusing by default:** `requireAuth` reads the role and refuses a listener (`403`), so every route that has a session today, and every new one, is the owner's unless it says otherwise. The listener's routes (FEAT-4's `/api/shared-with-me/…`) use a separate helper that admits them. The routes without a session (`/api/shared/…`, `/api/plays`, `/api/stream`, health, keepalive) stay as they are. The route that signs uploads to R2 (`/api/tracks/upload-url`, `…/audio/upload-url`) matters most: R2 does not know Supabase's users, so this check is the only one in front of it.
- **App:**
  - **`/invite/<code>`:** the invitation, by the name the owner gave the friend ("Marco, you have music waiting"), then **Continue with Google**. Back from Google, the page accepts the code and opens Shared with me.
  - **For a listener:** a shell with **Shared with me** only: no library, upload, playlists, versions, statistics or storage. `/` leads there, so the installed app opens on it after sign-in. It says "Waiting for approval" until the owner approves, then "Nothing has been shared with you yet" until FEAT-4 sends something; an account no invitation reached (a stranger's) sees the second.
  - **For the owner, a Friends page:**
    - **Invite:** a name, then the link to send (Copy, or the share sheet on phones).
    - **Per friend:** "invited", "waiting for approval" with the Google address that accepted and **Approve** / **Refuse**, or "joined" with that address; a new link at any time (replacing the account once accepted and approved); Remove.
    - **A badge** on Friends in the navigation counting the friends waiting for approval, as the feedback badge counts new votes, so an acceptance is noticed without opening the page.
  - **The sign-in page:** "Sign up" leaves it, since only Google makes accounts.
- **Local stack and tests:**
  - the seed makes the demo user an owner (the seed runs after the migrations, so the migration does not reach it);
  - the hook stays off locally, so the e2e tests keep signing up by email;
  - the e2e helpers make the accounts they sign up owners through the local database, as `test-accounts.ts` already deletes them; a listener's account is made the same way.
- **Docs:** [7.1](07-data-flows.md#71-authentication-and-route-protection), [8.1](08-data-model-and-security.md#81-entities), [8.3](08-data-model-and-security.md#83-database-functions), [8.5](08-data-model-and-security.md#85-security-guarantees), 13.4, 13.10, [01-features.md](01-features.md).

**Options.**
- A) **An invitation link, accounts with Google, sign-ups open to Google only, the owner approving.**
  - **How the friend gets in:** they open the link, sign in with whichever Google account they like, and the code ties that account to them; the owner sees which Google address it is and approves it.
  - **The gate is the role, not the sign-up:** anyone with a Google account could make an account, and it would be a listener that nobody sent anything to, able to read nothing and upload nothing. The hook cannot ask for an invitation instead: it sees the new user, not the page's address, which holds the code.
  - **Supabase's check:** the hook keeps every other way of making an account shut. It runs for every new user and never for an existing one (read in Supabase Auth's code). Switched off by mistake, it would let in password accounts, which production's email confirmation then leaves unusable, and which would be listeners anyway.
  - **A forwarded link:** an invitation works once, so whoever accepts it first is tied to that friend, but reaches nothing until the owner, seeing a Google address they do not expect, approves; Refuse undoes it.
- B) **Sign-ups stay closed; the owner adds each friend in Supabase** (Authentication → Users → *Add user*, the friend's Google address, *Auto Confirm User*), and the friend's Google sign-in joins that user, as the owner's own did (13.10). Nothing in Auth changes, but it needs the friend's Google address in advance, which the owner rarely knows.
- C) **Friends with passwords:** confirmation and reset emails need an SMTP service (Supabase's own sender writes only to the project team).

**Recommended.** A). Nobody needs to know an address in advance, a stranger who signs up gains nothing, and a forwarded link gains nothing without the owner's approval.
- **Before writing it:** in a throwaway Supabase project with Google set up, sign-ups on and the hook on:
  - a new Google account is made, as a listener;
  - a password sign-up is refused;
  - the existing owner still signs in, with the password and with Google;
  - a hook that fails (an error inside the function) refuses the sign-up rather than letting it through.
- **Google's screens** name `<project-ref>.supabase.co`, not the app (13.10): say so on the invitation page. Google's own sign-in button, with `signInWithIdToken`, might show the site's domain instead; try it in its own entry if it matters.
- **Strangers' accounts** take a row each and nothing else; DATA-2 deletes them if they ever appear.
- **Anonymous sessions:** the TV page planned in [15.2](15-limitations-and-next-steps.md#152-next-steps) signs the TV in anonymously. Turning anonymous sign-ins on for it makes users that the trigger makes listeners and that the hook may see: that work has to let them through the hook and keep them out of DATA-2's clean-up.
- **Security rests on the role**, since anyone with a Google account can make one: the checks below are written to catch a write left open, including one added later.
- **Done when:**
  - pgTAP shows a new user getting the listener role, and a listener unable to change it (on `profiles`, or through `user_metadata`);
  - pgTAP reads `pg_policies` and fails if any `insert`, `update` or `delete` policy on a table in `public` or on `storage.objects` lacks `is_owner()`, so a table added later without it fails CI; besides that, a listener tries to insert a track, a playlist, a subgenre and a `feedback_seen` row, and to upload a cover, and each is refused;
  - pgTAP shows `accept_invitation` tying the user once and waiting for approval, refusing an expired or used code, and a new link replacing the account and waiting again; `approve_friend` and `refuse_friend` working on the owner's own friends only; the owner unable to set a friend's user directly; a listener unable to read `friends`;
  - pgTAP shows the hook refusing a new user from `email` and accepting one from `google`;
  - a test lists the files in `server/api`, calls every route that has a session (all but an explicit list of public ones) as a listener and expects `403`, so a route added later that forgets the check fails CI; the two R2 upload routes are also checked by name, with a valid body, and no object appears in the bucket;
  - in the e2e tests, a listener accepting an invitation sees "Waiting for approval"; the owner sees the badge and the address, approves, and the listener's page becomes Shared with me; the listener sees none of the owner's pages (each leads back to Shared with me);
  - in the e2e tests, a second account using the same link is refused, and an account the owner refuses is left with nothing.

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

**Priority:** low, until such accounts appear · **Kind:** data growth, privacy · **Found:** 2026-11-30 · **Needs:** FEAT-7

**What is wrong.** With FEAT-7 sign-ups are open to Google, so anyone pressing *Continue with Google* on the sign-in page gets a listener account: a row in `auth.users` and one in `profiles`, with the person's Google address and name. Such an account reaches nothing, but it is kept for good, and the app holds the address of someone nobody invited. The same goes for an account the owner refused, or one replaced by a friend's new link. Picked up when the owner's count of listeners shows accounts that are not friends (`select count(*) from profiles where role = 'listener'` against the friends that joined).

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

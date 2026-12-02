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

### UI-49 On phones the header is crowded: four sections, Add, theme and account in one row

**Priority:** medium · **Kind:** phones, navigation · **Found:** 2026-12-02

**What is wrong.** With Friends the phone header holds seven buttons: the logo's mark, four section icons without names (Library, Playlists, Versions, Friends), Add, the theme switch and the account menu, with almost no room between the groups. Playlists and Versions are told apart by their icons alone, and each new section takes room from the others. On desktop the section names now show only from 1280px, where four of them fit beside Add.

**Where.** [AppHeader.vue](../app/components/AppHeader.vue) (the sections and the dots, the theme switch); a new tab bar beside it, in [default.vue](../app/layouts/default.vue); [PlayerBar.vue](../app/components/player/PlayerBar.vue) and `.has-player` in [main.css](../app/assets/css/main.css) (the player and the page's bottom padding sit above the tabs); what is already at the bottom on phones: the library's selection bar ([TrackList.vue](../app/components/track/TrackList.vue), [index.vue](../app/pages/index.vue)), the editors' [SaveBar.vue](../app/components/SaveBar.vue), the lyrics editor's Stamp line, the player's swipes; [responsive.spec.ts](../test/e2e/responsive.spec.ts); [01-features.md](01-features.md) (Interface), [7.5](07-data-flows.md#75-playback), [14.2](14-conventions.md#142-code-conventions) (sections and sub-pages).

**Options.**
- A) **A tab bar at the bottom below `md` (768px):** Library, Playlists, Versions and Friends with their names and their dots, the player bar right above it; the phone header keeps the logo, Add and the account. The selection bar takes the tab bar's place while selecting, sub-pages (an editor, Upload) hide it so Save stays within reach, the full-screen player covers it, and it keeps the safe area of the home indicator. Tablets and desktops keep the sections in the header.
- B) **Fewer buttons in the header:** Friends and the theme move into the account menu, beside Statistics and Storage, and the dot moves onto the account button. The smallest change, but Friends grows into a place used every week with FEAT-4, and it would be a tap further away.
- C) **A side menu (☰)** holding the sections and the account's entries: a clean header for good, but Library and Playlists, used all the time, take two taps.
- D) **Versions as a tab inside Playlists** (they are playlists in the database): one section fewer, but the groups and their "N new" badges would be less in view, and the addresses and tests change.

**Recommended.** A), with the theme switch moving into the account menu (or into the profile page, FEAT-8). Playlists, Versions and Friends stay three sections: listening, choosing between versions, and the people things are sent to are three different jobs. Done when, on a phone, the tabs are reachable on every section page with the player open, the selection bar and an editor's Save each take the bottom without overlapping the tabs, the header shows logo, Add and account only, and `responsive.spec.ts` checks it on the phone project, the tablet keeping the header's sections.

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
  - **Downloads:** none, as on the share pages; whether a signed-in friend may download what was sent to them is decided in an entry of its own.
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

### FEAT-7 Friends cannot join: no invitation page, no listener pages

**Priority:** medium · **Kind:** accounts, sign-in · **Found:** 2026-11-30

**What is wrong.** Sign-ups are closed ([13.4](13-deployment.md#134-after-the-first-deploy)), so a friend can only be given links. The database and the API are in place: every new account is a listener, writes nothing and gets `403` from every route that takes a session ([8.5](08-data-model-and-security.md#85-security-guarantees)); an owner invites a friend from the Friends page, a listener accepts the link through the API, and the owner approves or refuses that account on the page ([7.20](07-data-flows.md#720-friends-and-invitations)); the *Before User Created* hook that lets in Google accounts only exists, switched off. What is missing is what the friend sees: no invitation page, no pages for a listener, and production's sign-ups and hook are off. For FEAT-4 a friend needs an account that receives what is sent to them.

**Where.**
- **App:**
  - **`/invite/<code>`:** the invitation, by the name the owner gave the friend ("Marco, you have music waiting", `GET /api/invitations/:code`), then **Continue with Google**. The code has to survive the round trip through Google (in the address `/confirm` comes back to, as the requested page does today); back from Google, the page accepts it (`POST /api/invitations/:code/accept`) and opens Shared with me. An expired or spent link, and an owner's session, each get their own message.
  - **For a listener:** a shell with **Shared with me** only: no library, upload, playlists, versions, statistics or storage, chosen by the role (`GET /api/me`). `/` leads there, so the installed app opens on it after sign-in. It says "Waiting for approval" until the owner approves, then "Nothing has been shared with you yet" until FEAT-4 sends something; an account no invitation reached (a stranger's) sees the second.
  - **The sign-in page:** "Sign up" leaves it, since only Google makes accounts.
- **Supabase settings (production), once the pages are online:** **Allow new users to sign up** on; the hook on (Authentication → Hooks → Before User Created → Postgres, `public.hook_before_user_created`); anonymous sign-ins off. [13.4](13-deployment.md#134-after-the-first-deploy) lists these Auth settings as the ones to check after any change in the dashboard, and [13.10](13-deployment.md#1310-signing-in-with-google) is rewritten to match.
- **Docs:** [7.1](07-data-flows.md#71-authentication-and-route-protection) and [7.20](07-data-flows.md#720-friends-and-invitations) (the friend's pages), 13.4, 13.10, [16](16-troubleshooting.md) (a broken hook, below), [01-features.md](01-features.md) (the Friends row's last sentence).

**Options.**
- A) **An invitation link, accounts with Google, sign-ups open to Google only, the owner approving.**
  - **How the friend gets in:** they open the link, sign in with whichever Google account they like, and the code ties that account to them; the owner sees which Google address it is and approves it.
  - **The gate is the role, not the sign-up:** anyone with a Google account could make an account, and it would be a listener that nobody sent anything to, able to read nothing and upload nothing. The hook cannot ask for an invitation instead: it sees the new user, not the page's address, which holds the code.
  - **Supabase's check:** the hook keeps every other way of making an account shut. It runs for every new user and never for an existing one (read in Supabase Auth's code, and seen in the trial below). Switched off by mistake, it would let in password accounts, which production's email confirmation then leaves unusable, and which would be listeners anyway.
  - **A forwarded link:** an invitation works once, so whoever accepts it first is tied to that friend, but reaches nothing until the owner, seeing a Google address they do not expect, approves; Refuse undoes it.
- B) **Sign-ups stay closed; the owner adds each friend in Supabase** (Authentication → Users → *Add user*, the friend's Google address, *Auto Confirm User*), and the friend's Google sign-in joins that user, as the owner's own did (13.10). Nothing in Auth changes, but it needs the friend's Google address in advance, which the owner rarely knows.
- C) **Friends with passwords:** confirmation and reset emails need an SMTP service (Supabase's own sender writes only to the project team).

**Recommended.** A). Nobody needs to know an address in advance, a stranger who signs up gains nothing, and a forwarded link gains nothing without the owner's approval.
- **Tried on 2026-11-30**, on a throwaway Supabase project with production's Google client, sign-ups on, email confirmation on, a `profiles` trigger and the hook on:
  - a new Google account was made, and the trigger gave it the listener role;
  - a password sign-up through `/auth/v1/signup` was refused, `403` with the hook's message;
  - the existing owner (made before the hook was on, *Auto Confirm User*) signed in with the password, and with Google, which joined the same user without calling the hook;
  - a hook that failed answered `500` (`unexpected_failure`, "Error running hook URI") and made no user.
- **What the trial taught:**
  - **The hook runs as `supabase_auth_admin`:** a table it reads or writes needs a grant and an RLS policy for that role, or the hook fails. The trial's log table had RLS on and no policy, and every sign-up failed until it got one. Hence a hook that writes nothing.
  - **A broken hook shuts every new sign-up, Google's too:** nobody gets in by mistake, but an invited friend sees an error on `/confirm`. Section 16 gets a row for it: check the function, its grants, and that Authentication → Hooks still names it.
  - **Sign-in can be tried without the app:** with the Site URL pointing where nothing answers, opening `https://<project-ref>.supabase.co/auth/v1/authorize?provider=google` ends on an address with `#access_token=` (signed in) or `error=` (refused).
- **Google's screens** name `<project-ref>.supabase.co`, not the app (13.10): say so on the invitation page. Google's own sign-in button, with `signInWithIdToken`, might show the site's domain instead; try it in its own entry if it matters.
- **Strangers' accounts** take a row each and nothing else; DATA-2 deletes them if they ever appear.
- **Anonymous sessions:** the TV page planned in [15.2](15-limitations-and-next-steps.md#152-next-steps) signs the TV in anonymously. Turning anonymous sign-ins on for it makes users that the trigger makes listeners and that the hook may see: that work has to let them through the hook and keep them out of DATA-2's clean-up.
- **Security rests on the role**, since anyone with a Google account can make one: the checks that keep a write from being left open, one added later included, are in place (`listener_role.test.sql`, `listener.spec.ts`) and must keep passing.
- **Done when,** in the e2e tests, a listener opening an invitation sees the friend's name and, once accepted, "Waiting for approval"; the owner approves them on the Friends page, and the listener's page becomes Shared with me; the listener sees none of the owner's pages (each leads back to Shared with me); an expired link says so. The rules underneath are tested already (`friends.test.sql`, and the invitation through the API in `listener.spec.ts`).

### FEAT-8 No profile page: the account is a menu, and has no name or picture

**Priority:** low · **Kind:** accounts, missing feature · **Found:** 2026-12-02

**What is wrong.** What belongs to the account is scattered in the account menu (the email as a label, Statistics, Storage, Export & import metadata, Keyboard shortcuts, Sign out), and the theme is a button of its own in the header. The account has no name or picture of its own: friends will see the owner only by email, where FEAT-7's invitation page would rather say who invited them ("Anna invited you") and FEAT-4's Shared with me who sent what. Changing the password exists only through the "Forgot password?" email, and nothing shows how one signs in (password, Google, both).

**Where.**
- **Database:** a migration giving `profiles` a `display_name` (1–60) and an `avatar_path` (in the `covers` bucket, or none to use the Google picture from `user_metadata`); a column grant so each user updates those two of their own row only, the role staying unwritable; the friend's side reading the owner's name through the `security definer` functions (`get_invitation`, `get_friendships`); pgTAP tests.
- **Server:** `GET /api/me` gains the name and the picture; `PATCH /api/me` changes them; the avatar's upload as a cover's.
- **App:** a `/profile` page, opened by the account button (on phones its only door with UI-49's tab bar), with:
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

**Recommended.** A), after UI-49 (which decides what stays in the phone header) and before FEAT-4, so the friend's pages can name who sent what. The name starts as the Google one when there is one. Done when the account button opens the profile; the name and picture changed there show on reload and in a friend's `GET /api/me` (pgTAP: a user changes their own name and picture only, never their role or another's); every entry of today's account menu is reachable from the page; and the e2e tests open it on desktop and phone.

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

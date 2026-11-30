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

### FEAT-4 What was sent to a friend is only as safe as each link: no page per person

**Priority:** medium · **Kind:** sharing, missing feature · **Found:** 2026-11-30

**What is wrong.** Sharing is one link per item (`/t/<id>`, `/p/<id>`, [7.14](07-data-flows.md#714-sharing)). A friend who over time gets a few tracks, a playlist and a group of versions has to keep every link; a lost one means asking the owner for it again, and nothing shows a person everything they were sent. Accounts would solve it but cost far more (see **Later** below); a friend has no password today and needs none.

**Where.**
- A migration:
  - `friends`: owner, name (1–60, unique per owner), `link_id` (random UUID, unique), created;
  - `friend_items`: friend, a track **or** a playlist (a group of versions is a playlist), sent at, one row per friend and item. Deleting the friend, the track or the playlist deletes the row.
  - RLS: the owner only, and only their own tracks and playlists can be sent.
  - A `security definer` function reading a friend's page by `link_id`, with the same shareable fields as `get_shared_*` and nothing for an unknown link; one signing the audio of that friend's items only, as the playlist share does ([7.14](07-data-flows.md#714-sharing)).
  - pgTAP tests.
- **Server:** repository, service and routes for the owner (friends, sending, removing) and public routes by `link_id` (`/api/friend/…`).
- **Pages:**
  - `/f/<link_id>`: a public layout, `noindex`, left out of the auth middleware;
  - a playlist or group opens inside it, at `/f/<link_id>/p/<id>`, reusing the share pages' components (`SharePlayer`, `TrackShowcase`, the playlist list, the hearts).
- **Owner's side:**
  - **Send to…** in a track's menu, on the playlist page and on a group's page (the friends, then *New friend…*);
  - a **Friends** page: per friend, Copy link, New link, Remove, and what they were sent, each with *Unsend*.
- **Docs:** [7.14](07-data-flows.md#714-sharing), [8.1](08-data-model-and-security.md#81-entities), [8.5](08-data-model-and-security.md#85-security-guarantees), [01-features.md](01-features.md), [06-project-structure.md](06-project-structure.md).

**Options.**
- A) **A page per friend, without accounts.**
  - **The friend's side:** one link per friend, saved once, which lists everything sent, newest first. A track plays in place; a playlist or group opens inside the page.
  - **What it reaches:** sending an item lets that friend reach it **whatever its visibility**, as a private track inside a shared playlist is reached today, so sending a private track is how to share it with one person only. Nothing on it can be downloaded (FEAT-6).
  - **Revoking:** *New link* replaces `link_id`, and the old link answers `404` at once (audio addresses already handed out last their 6 hours, as in 7.14). *Unsend* removes one item.
- B) **A playlist per friend**, unlisted, as can be done today: nothing to build, but it holds tracks only (no playlists, no groups of versions inside) and stays the friend's only if they keep that link.
- C) **Accounts for friends now:** see **Later**. Every friend needs a sign-in, and the work is several times A's.

**Recommended.** A). It keeps what works (a link, no password), and the friend now keeps one link instead of one per item.
- **`link_id` is not the friend's id**, so a new link keeps what was sent, and an account can later be tied to the same friend.
- **Done when** the following hold:
  - pgTAP shows the page function returning only that friend's items and only shareable fields (never `suno_prompt` or `mastered`), and nothing for an unknown link;
  - pgTAP shows that an owner can neither send another owner's track nor add to another owner's friend;
  - the e2e tests send a private track, a playlist and a group to a friend. In a context without a session, `/f/<link>` lists the three newest first; the track plays, with no Download; the group opens inside the page and takes a vote; after *New link* the old link answers `404`.

**Later.** FEAT-5 adds the friend's name to their plays and votes. **Accounts for friends** ([15.2](15-limitations-and-next-steps.md#152-next-steps)) start from these two: a friend row gains the user who signs in, and the friend's page becomes their "Shared with me". This entry, and FEAT-5, come first.

### FEAT-5 Plays and votes through a friend's page are anonymous

**Priority:** low · **Kind:** feedback, statistics · **Found:** 2026-11-30 · **Needs:** FEAT-4

**What is wrong.** Plays and version votes are counted per browser ([15.1](15-limitations-and-next-steps.md#151-known-limitations)): the owner sees "3 listeners" and a vote with whatever name the voter typed, if any. On a friend's page (FEAT-4) the link itself says who is listening, but the counts would still be per browser and the name typed by hand.

**Where.**
- **A migration:**
  - `plays.listener` gains `friend`, with `listener_id` the friend's id; `version_votes.voter_id` likewise. `cast_version_vote` and the play recording learn both.
  - The current caps (100 visitors per track a day, 50 votes per group) count a friend once.
- **Statistics** ([7.16](07-data-flows.md#716-statistics)): a breakdown by friend.
- **The Versions page's feedback** ([7.17](07-data-flows.md#717-draft-versions-and-feedback)): the friend's name on their vote.
- **Docs:** 7.16, 7.17, 8.1, 15.1.

**Options.**
- A) **Plays and votes through `/f/<link>` count as that friend:** one listener on any device, the name already known (the vote panel shows it instead of asking). A forwarded link counts as the friend it belongs to, which is how a link already works.
- B) **Keep browser ids and only fill in the vote's name** from the friend: less to change, but one friend still counts twice on two devices.

**Recommended.** A). Done when, in the e2e tests, a friend playing a track on their page in two browser contexts counts as one listener in the statistics, and their vote shows their name on the Versions page without being typed.

### FEAT-6 Anyone with a link can download the file: downloads should need the owner's sign-in

**Priority:** medium · **Kind:** sharing, change to a feature · **Found:** 2026-11-30

**What is wrong.**
- **Today:** the share pages offer **Download** to anyone holding the link ([7.14](07-data-flows.md#714-sharing)): an unlisted track on its page, and every track of a shared playlist or group of versions except public ones, private tracks included.
- **The decision:** a link is for listening. Only a signed-in user, the owner from the library, downloads files, so the friend pages of FEAT-4 offer none either.
- **What it does not do:** taking the button away does not make the file impossible to save. The player still receives the audio's address (6 hours), which the browser's developer tools can save. Downloading stops being an ordinary action; it is not a protection, and the docs should say so rather than promise one.

**Where.**
- **Pages:** the Download in `SharePlayer` (`pages/t/[id].vue`) and on each row of a shared playlist (`PlaylistTrackRow.vue`, `pages/p/[id].vue`).
- **API:** `downloadable` and `fileExtension` leave `SharedTrack` and `SharedPlaylist` (`server/mappers/track.ts`, `shared/types/`).
- **Texts that promise downloads:** the visibility cards (`app/utils/visibility.ts`: "listen and download") and the playlist's share box (`ShareLinkBox.vue`).
- **Database:** `get_shared_playlist_tracks` returns each track's visibility only for that decision (`20261106000000_shared_track_downloads.sql`).
- **Tests:** `sharing.spec.ts`, the mappers' tests; the owner's download (`download.spec.ts`) stays.
- **Docs:** 7.14 (the table's download column), [01-features.md](01-features.md) (Download, Sharing), [09-api-reference.md](09-api-reference.md), [8.3](08-data-model-and-security.md#83-database-functions), [15.1](15-limitations-and-next-steps.md#151-known-limitations).

**Options.**
- A) **No download on any page without a session** (`/t`, `/p`, and `/f` once it exists). Visibility then decides who listens and whether search engines list the page, nothing else. A new migration takes the visibility back out of `get_shared_playlist_tracks` (applied migrations are never edited), so it no longer leaves the database for nothing.
- B) **Only the friend pages without download**, `/t` and `/p` keeping it: a plain link would then give more than a friend's own page.

**Recommended.** A). It can be done before FEAT-4, which then has nothing to leave out. Done when:
- no share page shows a Download, on a track or in a playlist or group, private tracks included;
- the shared API returns neither `downloadable` nor `fileExtension`;
- the visibility cards and the share box no longer mention downloading;
- the owner still downloads from the library and the edit page (`download.spec.ts` passes);
- pgTAP shows `get_shared_playlist_tracks` without the visibility.

**Later.** With accounts for friends ([15.2](15-limitations-and-next-steps.md#152-next-steps)) the question comes back: whether a signed-in friend may download what was sent to them is decided there.

## Database (DATA)

### DATA-1 Plays are kept forever, though the statistics read 30 days

**Priority:** low, until the size check fails · **Kind:** data growth · **Found:** 2026-11-26

**What is wrong.** Every play is a row of `plays`, kept for good. The statistics read the last 7 or 30 days ([plays.service.ts](../server/services/plays.service.ts)); only a group of versions reads all of its plays, for its whole story ([feedback.service.ts](../server/services/feedback.service.ts), `listPlaylistPlayRows`). Visitors' plays are capped at 100 different listeners per track and day ([8.5](08-data-model-and-security.md#85-security-guarantees)), which bounds abuse but not ordinary growth: the table only gets bigger, toward the Free plan's 500 MB database, past which every write of the app fails. The weekly *Database size* workflow fails, and GitHub emails, once `plays` passes 100 MiB ([13.9](13-deployment.md#139-watching-the-databases-size)): that is when this entry is picked up.

**Where.** A migration: a function that deletes or rolls up old rows, run on a schedule; `listPlaylistPlayRows` and whatever reads a group's history; pgTAP tests; [7.16](07-data-flows.md#716-statistics), [8.1](08-data-model-and-security.md#81-entities).

**Options.**
- A) A daily job in the database (`pg_cron`, which Supabase offers on every plan) that deletes plays older than, say, 90 days, except those of groups of versions, whose story is read whole. The server never holds the service key, so the job has to live in Postgres, not behind a route.
- B) The same, but old rows are first added up into a small daily table (track, playlist, kind of listener, day, plays, completed) that a group's history reads alongside the recent rows: nothing is lost, at the cost of a second read path.

**Recommended.** A): nothing the app shows changes, and B)'s second read path is not worth it until someone wants all-time totals. Done when a pgTAP test shows the job deleting a visitor's 91-day-old play of a plain playlist and keeping a recent one and an old one of a group, the job is listed by `select * from cron.job`, and the next *Database size* run passes.

## Tooling (OPS)

### OPS-4 Production cannot be emptied in one go (database, covers, R2)

**Priority:** low · **Kind:** deployment, storage · **Found:** 2026-11-22

**What is wrong.** Starting production over (after test uploads, or before opening it to other people) means three separate manual steps: the database on Supabase, the `covers` bucket in Supabase Storage, and the `chronovault-audio` bucket on R2, whose dashboard deletes objects page by page. Forgetting one leaves tracks without files, or files without tracks: on R2 these are paid for per GB and can never be reached again.

**Where.** A new script in [scripts/](../scripts/), reusing the `aws4fetch` client and the `.env.r2` credentials of [check-r2.mjs](../scripts/check-r2.mjs); a target in the [Makefile](../Makefile) and a script in [package.json](../package.json); a new subsection in [13-deployment.md](13-deployment.md), and [03-commands.md](03-commands.md).

**Options.**
- A) One command (`pnpm prod:reset`, `make prod-reset`) that shows the linked project ref, the number of users and tracks and the number of objects in `covers` and on R2, asks the user to type the project ref, then: empties `covers` (`supabase storage rm -r ss:///covers --remote --experimental`, so no service key enters the repository); resets the database (`supabase db reset --remote --no-seed`: the demo user, whose password is public, must never exist in production); empties the R2 bucket (list and delete, 1,000 objects at a time). `covers` goes first because Storage lists files through their rows, which the database reset may remove; R2 is listed directly and does not depend on them. Each step can be run again if one fails half way. The CLI asks before changing a hosted project and refuses unattended, so each step passes `--yes` once the ref is typed.
- B) A checklist of the three manual steps in 13-deployment. Nothing to maintain, but nothing makes sure they are all done, and emptying a large R2 bucket by hand is slow.

**Recommended.** A). It refuses to run when `CI` is set or `.env.r2` is missing, and no other target calls it. Before writing it, check on a throwaway Supabase project and R2 bucket, never on production, what `supabase db reset --remote` does to `auth.users` and `storage.objects`, and that the `.env.r2` token (*Object Read & Write*) can list and delete. Done when, on that throwaway pair with a few uploads, the command leaves no users, no tracks and no objects in either bucket, `supabase migration list --remote` shows every migration applied, and a new account can sign up and upload.

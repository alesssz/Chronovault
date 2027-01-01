# 13. Deployment (Supabase + Cloudflare R2 + Vercel)

## 13.1 Supabase Cloud

1. Create a project on [supabase.com](https://supabase.com) (free plan). Keep the Data API enabled.
2. Link it and apply the migrations:
   ```bash
   pnpm exec supabase login
   make db-link ref=<project-ref>      # the ref is in the dashboard URL
   make db-push                        # answer y: it asks before changing a hosted project
   pnpm exec supabase migration list --remote   # every migration Local = Remote
   ```
   `seed.sql` (demo user) is **not** applied in production. The CLI (3.x) targets the local stack unless told otherwise: `--remote` is the linked project, `--remote=<address>` a database by its address.
3. Copy the *Project URL* and the *publishable key* (Project Settings → API).
4. Storage needs no setup: the migrations create the `covers` bucket and its policies. Only small WebP covers are stored here, so the 50 MB per-file limit of the free plan does not matter.
5. **Let CI apply the next migrations** (13.5). It needs only the database's address, password included:
   - The address: the project's **Connect** button → the connection string, URI format, method **Session pooler** (`postgresql://postgres.<project-ref>:[YOUR-PASSWORD]@aws-0-<region>.pooler.supabase.com:5432/postgres`), with the database password (set when the project was made; *Project Settings → Database → Reset database password* makes a new one, letters and digits only) in place of `[YOUR-PASSWORD]`. The Session pooler, because the direct connection is IPv6 only on the Free plan and GitHub's runners have no IPv6; not the Transaction pooler (port 6543), unfit for migrations.
   - Check it from a terminal, without it showing on screen or in the history:
     ```bash
     read -rs SUPABASE_DB_URL      # paste the address, Enter (nothing shows)
     echo ${#SUPABASE_DB_URL}      # its length, about 110: not 0
     pnpm exec supabase migration list --remote="$SUPABASE_DB_URL"   # every migration Local = Remote
     unset SUPABASE_DB_URL
     ```
   - GitHub → *Settings → Environments → New environment* **`production`**: *Deployment branches and tags* → *Selected branches and tags* → rule `main` (only `main`'s runs can read it; no required reviewers, no wait timer). Add the **environment secret `SUPABASE_DB_URL`** with the address.

   No access token: without `supabase link`, `db push --remote=<address>` needs nothing else, and a token able to link would also read the project's secret key. A new database password means updating the secret.

## 13.2 Cloudflare R2 (audio files)

Dashboard labels may change slightly over time.

1. **R2 Object Storage**: enable R2 (Cloudflare may ask for a payment method even within the free tier).
2. **Create bucket** `chronovault-audio`, location *Automatic*, storage class *Standard*. Keep public access **disabled**.
3. **Bucket → Settings → CORS policy** (the browser uploads with PUT and streams with GET + `Range`):
   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:3100", "https://<your-domain>"],
       "AllowedMethods": ["GET", "HEAD", "PUT"],
       "AllowedHeaders": ["content-type", "range"],
       "ExposeHeaders": ["ETag", "Content-Length", "Content-Range", "Accept-Ranges"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```
   Origins must include the scheme (`https://`) and no trailing slash.
4. **R2 Overview → Account Details → API Tokens → Manage → Create Account API token** (an *Account* token, not a *User* one: it does not stop working with the user who made it):
   - *Permissions* **Object Read & Write**, *Specify bucket(s)* **Apply to specific buckets only** → `chronovault-audio`. Not *Admin*, not *All buckets*: a leaked token then reaches the audio and nothing else of the account.
   - *TTL* **Forever**: an expiry would stop production on that day. No *Client IP Address Filtering*: Vercel's functions have no fixed address.
   - Copy the *Access Key ID*, the *Secret Access Key* (shown once: keep it in a password manager) and the *Default* S3 endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`. The *Token value* is not needed.
5. Copy `.env.r2.example` to `.env.r2`, fill it in and run `make r2-check` (`site=https://<your-domain>` for a deployment of your own): every line must be ✔. It uploads, streams and deletes a test file with the token, and asks the bucket's CORS about `http://localhost:3100` and the site.
6. **Replacing the token** (lost, leaked, or of unknown scope): create a new one as in step 4, put it in `.env.r2` and run `make r2-check`; set it on Vercel (13.3, step 2) and redeploy production; play a track; only then delete the old token in the same list, and play a track again after reloading the page (the addresses it had were signed with the old key). The list must end with one token for the bucket.

## 13.3 Vercel

1. Import the GitHub repository: the Nuxt preset is detected automatically.
2. *Environment Variables*: `SUPABASE_URL`, `SUPABASE_KEY` and the five `NUXT_AUDIO_STORAGE_*` values from `.env.r2` (pasting the file's content into the *Key* field fills the five rows).
   - The five `NUXT_AUDIO_STORAGE_*` for **Production only**, marked *Sensitive*. A preview build runs any branch's dependencies (Dependabot's included) during `nuxt build`; with them it would hold the key that writes the production audio. Previews then play no audio, and need none to check the pages.
   - `CRON_SECRET`, **Production only**, *Sensitive*: a random value of at least 16 characters, kept nowhere else: the steps are in 13.7. Vercel Cron sends it to `/api/keepalive` (13.7); without it that route answers `500` on Vercel.
   - A variable's environments cannot be changed once it is *Sensitive*: delete it and add it again. Changed variables reach only the next deployment: redeploy production (*Deployments* → the current one → *⋯ → Redeploy*).
3. *Settings → Node.js Version* (under "Build and Deployment" or "General", depending on the dashboard version): 24.x.
4. pnpm is pinned in `packageManager`; if Vercel does not pick it up, add `ENABLE_EXPERIMENTAL_COREPACK=1`.
5. Deploy and open `https://<your-domain>/api/health`. Every push to `main` deploys again automatically.
6. **Deployment Checks** (the project's *Settings → Build and Deployment → Deployment Checks* → *Add Checks* → provider GitHub): require **Migrate production database**, the CI job that applies the migrations (13.5). Vercel then builds each production deployment as soon as `main` changes but puts it online (on the production domains) only once that job passed on the same commit, so the new code never meets the old schema; until then the previous deployment stays live. No change to the workflow is needed: Vercel reads the job's result from GitHub by its name (rename the job, update the check). Production's *automatic aliasing* must stay on. In an emergency a deployment's page offers *Force Promote*.
7. The functions run in **London (`lhr1`)**, set in `nuxt.config.ts` (`nitro.vercel.functions.regions`), next to the Supabase project (eu-west-2): every API call reaches the database several times. A Supabase project in another region needs the nearest [Vercel region](https://vercel.com/docs/regions) there instead. Check it: the deployment's *Functions* tab shows the region.

## 13.4 After the first deploy

1. Supabase → **Authentication → URL Configuration**: *Site URL* `https://<your-domain>`, *Redirect URLs* `https://<your-domain>/confirm` and `https://<your-domain>/reset-password` (an address not listed sends the email's link to the Site URL instead).
   - **Authentication → Emails → Reset Password**: subject `Reset your Chronovault password`, body the content of `supabase/templates/recovery.html`. Its link opens `/reset-password` straight away, so it works on any device; Supabase's default one works only in the browser that asked for it. Local Supabase reads the same file from `config.toml`; the project's dashboard is the only copy online, so change both together. A saved template reaches the emails a minute or two later: a test sent sooner still gets the old one.
   - **Authentication → Emails → Confirm signup**: subject `Confirm your email for Chronovault`, body the content of `supabase/templates/confirmation.html`. Its link opens `/confirm` straight away with the invitation the account was made from, so it works on any device (7.20).
   - **Email sender.** Supabase's built-in one delivers only to the project team's addresses, a few per hour: friends need a custom SMTP server (Authentication → Emails → SMTP Settings). A Gmail account made for the app does, free and without a domain: turn on its 2-Step Verification, make an app password (Google shows it in four groups: enter the 16 characters without spaces), then host `smtp.gmail.com`, port `465`, the full address as both username and sender email (Gmail rewrites any other sender), sender name `Chronovault`. Check with "Forgot password?" for your own account: the email comes from that address. Then give the account a recovery email (one of yours, not a service account's) and a passkey on your own phone (*Security → How you sign in to Google*): with its phone number alone, a lost SIM would stop every email the app sends. Google may refuse them on an account this new ("could not verify your identity") for a week or so. Never change the account's password: that revokes the app password, and the emails stop.
2. Add `https://<your-domain>` to the R2 CORS origins (if not done yet) and run `make r2-check site=https://<your-domain>`.
3. **Accounts:** create your own from the Supabase dashboard (Authentication → Users → Add user, *Auto Confirm User*) first, while sign-ups are still as Supabase made them. Then:
   - **Without Google** (13.10 not done): turn off **Allow new users to sign up** (Authentication → Sign In / Providers). Nobody else can then create an account; shared links keep working without one, and friends cannot join.
   - **For friends** (7.20): once the invitation page is online, turn **Allow new users to sign up** on and the hook on: Authentication → **Hooks** → *Before User Created* → type **Postgres**, schema `public`, function `hook_before_user_created`. It lets in Google's new accounts (once Google works, 13.10) and email sign-ups carrying an invitation that still works, and refuses every other, so the API makes no account that no invitation reached; each new account is a listener, which reads nothing until an owner who invited it approves it. With the email sender and the Confirm signup template above in place, turn **Confirm email** on (Authentication → Sign In / Providers → Email): a password account works only once its address is confirmed. Check, in a private window: `/login` has no "Sign up"; an invitation's **Continue with Google**, with an account of yours that is not the owner's, ends on Shared with me, "Waiting for approval", the friend's row on your Friends page showing that address; an invitation's email and password form, with another address of yours, says to check the inbox, and the email's link, opened on your phone, ends the same way. These Auth settings (sign-ups, the hook, Confirm email, anonymous sign-ins off) are the ones to check again after any change in the dashboard.
4. **Sign-in hardening** (the account is what an attacker wants; `supabase/config.toml` sets the same locally where it can):
   - Authentication → Sign In / Providers: *Allow anonymous sign-ins* and *Allow manual linking* off, Email the only provider, with Google if set up (13.10). Under **Email**: *Secure password change* on (a session over a day old must sign in again before choosing a password, whatever page or API asks: `/reset-password` itself already takes one only from a fresh reset link, [8.5](08-data-model-and-security.md#85-security-guarantees)), *Secure email change* on, *Minimum password length* **10** and *Password Requirements* **Lowercase, uppercase letters, digits and symbols** (the rules the forms that choose a password tick as it is typed, `app/lib/password.ts`: lower, a password the form let through would be refused by nothing, higher, the form would let through what Auth refuses; a password chosen before keeps working), *Email OTP Length* 10 and *Email OTP Expiration* 900 seconds: the email's link carries a `token_hash`, but Auth also accepts the code it stands for, and 6 digits valid for an hour can be guessed from enough addresses despite the per-IP limits.
   - Authentication → URL Configuration: the two *Redirect URLs* above exactly, no `*`: a reset link carries its token to whichever address is allowed.
   - Vercel → the project → **Firewall**: one *Rate Limit* rule (the Hobby plan allows one) on the anonymous API, *Request Path* starting with `/api/shared` or equal to `/api/plays`, 120 requests per 60 seconds per IP, answered `429`; `/api/covers` stays out (the library loads one per track). Then *Publish*. **Settings → Deployment Protection**: *Standard Protection* (previews need a Vercel login; the production domain stays public).
5. Upload a track online and open it in a private window via its share link.

## 13.5 Updating production

- **Code and migrations alike:** push the branch and run `pnpm merge:main`. Once CI passes, GitHub merges it into `main`, and then, in this order:
  1. CI runs on `main`. When the merged code is exactly the branch's last commit, which already passed CI before the merge (the branch held `main`, as a branch made from an up-to-date `main` does), its checks are skipped (*Already tested before the merge*); otherwise it tests the merged code again: lint, types, unit, database and end-to-end tests;
  2. its **Migrate production database** job applies the migrations of `supabase/migrations` that production lacks (`supabase db push --remote=<address>`, with the `production` environment's secret, 13.1), none most of the time; the seed is never applied;
  3. Vercel, which built the deployment at the merge, puts it online once that job passed (Deployment Checks, 13.3).

  About two minutes from merge to live, or eight when `main` moved on while the branch waited and the checks run again. Vercel never touches the database. A failed check or migration leaves the previous deployment live; after a failed migration, `migration list` shows which ones production has (16).
- **Migrations suit the code already live**, which keeps running against the new schema for those minutes: add first (a new column, table or function), switch the code over, and drop what the old code used in a later merge (*expand and contract*). A rename is an add, then a drop.
- **By hand** (`make db-link ref=<project-ref>` once, then `make db-push`) only to repair: the job would apply the same migrations at the next merge anyway, and `migration list` shows where production stands.
- Writing a migration: `make db-migration name=<description>` → write the SQL → `make db-migrate` → `make db-test` → `make db-types`.
- A new **SQL function**: decide who may call it ([8.3](08-data-model-and-security.md#83-database-functions)). Meant for the API: keep it in `public`, revoke it from `public` and grant it to the roles that need it. A helper of other functions: revoke it from `public`, `anon` and `authenticated` by name. A helper of policies: create it in `private`. Then add API functions to the lists in `function_privileges.test.sql`, or `make db-test` fails.

## 13.6 Statistics (Vercel Web Analytics)

Optional. Without it the app works as usual and the Statistics page explains what is missing.

1. Vercel → the project → **Analytics** → *Enable* (Web Analytics). The package step it suggests is already done in this repository.
2. Vercel → **Account Settings → Tokens** → *Create*: scope it to the account or team that owns the project, and give it an expiration. The token can do more than read statistics: it lives only in the server environment, never in the code or in a `NUXT_PUBLIC_*` variable.
3. The project's **Settings → General** shows the *Project ID* (`prj_…`); for a project owned by a team, the team's settings show the *Team ID* (`team_…`).
4. *Environment Variables* (Production): `NUXT_ANALYTICS_TOKEN` (mark it *Sensitive*), `NUXT_ANALYTICS_PROJECT_ID`, and `NUXT_ANALYTICS_TEAM_ID` if needed. Redeploy.
5. Open a share link in a private window (signed out), wait a few minutes, then open Statistics.

On the Hobby plan Web Analytics includes 50,000 events a month and keeps one month of data (hence the 7/30-day periods); only share pages are counted, so the allowance goes a long way.

## 13.7 Keeping Supabase awake

Supabase **pauses a Free-plan project after a week without database activity** ([Supabase: Project Pausing](https://supabase.com/docs/guides/platform/project-pausing)): sign-in, the library and the share links stop working (the audio stays on R2, but nobody can get its addresses) until the project is restored by hand. A quiet week, with nobody signed in and no visitors on the share links, is enough.

`vercel.json` declares a **Vercel Cron** job that calls `GET /api/keepalive` every day at 06:00 UTC (the Hobby plan allows daily jobs, run at some point within that hour). The route reads one genre as the anonymous role, which is real database activity; `/api/health` would not do, since it never reaches the database.

**Only Vercel Cron gets through** (`server/utils/cron-auth.ts`): with `CRON_SECRET` set (13.3, step 2), Vercel sends it as `Authorization: Bearer …` and the route refuses any other request with `401`. What it reads is public anyway; the secret keeps a stranger from spending the project's function invocations and database queries in a loop. On Vercel without the variable the route answers `500` to everyone, the cron included, so a forgotten variable shows in the cron logs instead of leaving the route open; elsewhere (development, the e2e tests, Docker) it stays open without one.

- **Set it up once**, all in one terminal window: the secret stays in a shell variable, so copying the next command does not replace it on the clipboard, and it never shows on screen.
  1. `S=$(openssl rand -hex 32)`, then `printf %s "$S" | pbcopy` (macOS; no newline at the end).
  2. Vercel → *Settings → Environment Variables*: add `CRON_SECRET` (or *⋯ → Edit* an existing one) and paste the value, with nothing copied in between.
  3. *Deployments* → the deployment marked *Production* / *Current* (the top one may be a branch preview) → *⋯ → Redeploy*, and wait for *Ready*.
  4. Back in the same window: `curl -s -o /dev/null -w "%{http_code}\n" -H "Authorization: Bearer $S" https://<your-domain>/api/keepalive` answers `200`; without the header (or in the browser) `401` is right; `500` means the variable has not reached the deployment.
  5. `unset S; echo -n | pbcopy`.

- **Check it:** Vercel → the project → **Settings → Cron Jobs** lists the job, with *Run* and a link to its logs. Cron jobs run on the production deployment only. In the logs, open a `/api/keepalive` row: the cron's has the user agent `vercel-cron/1.0` and status `200`; rows with a browser's user agent are visits, `401`. *Run* may send nothing at all (no new row): then the `curl` above is the check, since Vercel Cron sends the same variable. Runtime logs are kept briefly on the Hobby plan, so the daily call (06:00–07:00 UTC) is seen only soon after it runs.
- **If Supabase pauses the project anyway** (an email warns about a week before, and another confirms the pause): Supabase dashboard → the project → *Restore*. Then check the Cron Jobs page: a failing job means the database was not reached (`500` in its logs; with `CRON_SECRET is not set` next to it, the variable is missing) or the secret does not match (`401`: set the variable again and redeploy).

## 13.8 The GitHub repository

The repository is **public**: the code, every commit and its author's email can be read by anyone. Nothing secret is in it (keys live in `.env*`, git-ignored, and in Vercel's settings), and the settings below keep it that way.

- **Commit identity:** commits carry the GitHub *noreply* address (`32982604+alesssz@users.noreply.github.com`), set per clone and held by a pre-commit hook that refuses any other ([0.3](00-setup.md#03-getting-the-code)). A commit with another address is public as soon as it is pushed, and Vercel refuses to deploy it ([16](16-troubleshooting.md#16-troubleshooting)). The merge commits GitHub makes itself (auto-merge) take the account's email for web operations instead: keep **Keep my email addresses private** on (github.com → *Settings → Emails*), so that it is the noreply one; the page then says "All web-based Git operations will be linked to …noreply…".
- **`main` is protected by a ruleset** (*Settings → Rules → Rulesets*, target the default branch, *Active*, no bypass list): **Restrict deletions**, **Block force pushes**, **Require a pull request before merging** (0 approvals: the project has a single maintainer) and **Require status checks to pass**, with the two CI jobs: *Lint, types and unit tests* and *Database and end-to-end tests*, the latter gathering the two halves of the end-to-end tests, so splitting them differently needs no change here (the Audit job is left out: it runs only when the dependencies change, and a required check that never runs would block every other pull request). Nothing reaches `main`, the production branch, without a green CI: not a push, not a merge. `pnpm merge:main` works within it ([14.1](14-conventions.md#141-git-workflow)).
- **Environment `production`** (*Settings → Environments*): the database's address as the secret `SUPABASE_DB_URL` (13.1), readable only by runs on `main`: CI's migrate job and the weekly size check (13.9). Nothing else of production lives on GitHub: the app's keys are in Vercel.
- **Features** (*Settings → General → Features*): wiki, projects and discussions off; the documentation lives in `docs/`.
- **Pull request settings** (*Settings → General → Pull Requests*): **Allow merge commits** (`pnpm merge:main` merges with one, `--no-ff`), **Allow auto-merge** (GitHub merges a pull request by itself once the required checks pass) and **Automatically delete head branches**.
- **Advanced Security** (*Settings → Advanced Security*, free on public repositories):
  - **Secret scanning and push protection**: GitHub refuses a push that contains a known kind of key (Supabase, Cloudflare, Vercel tokens…), and alerts on any already in the history.
  - **Dependabot alerts and security updates**: an alert for each advisory that touches a GitHub Action or an npm package of `pnpm-lock.yaml`, and a pull request with the fixed release when one exists. The Audit workflow checks the same npm packages on every branch that changes them, before the merge ([11.6](11-local-development.md#116-updating-dependencies)).
  - **CodeQL default setup**: static analysis of the code on every push to `main` and on pull requests.
  - **Private vulnerability reporting**: the way to report a security problem (*Security → Report a vulnerability*), as the README says, without a public issue.
- **Actions** (*Settings → Actions → General*): only actions created by GitHub may run, the workflow token reads only by default (the one job that writes asks for `actions: write` itself, 13.9) and cannot approve pull requests, and a workflow from an outside contributor's fork waits for approval. The workflows use nothing else (`.github/actions/setup` installs pnpm with npm). Every action is pinned to a commit hash.
- **`pnpm github:check`** (or `make github-check`, `scripts/github-check.mjs`, through `gh`, read-only) compares the settings with the ones above, and reports the open alerts, whether the scheduled workflows are still enabled (13.9), and the last runs on `main`.
- **Dependabot** opens one grouped pull request a week for the GitHub Actions of the workflows and of `.github/actions/setup`, pinned to commit hashes ([11.6](11-local-development.md#116-updating-dependencies)); CI checks it, and it is merged from GitHub. If `main` moved on meanwhile, a comment `@dependabot rebase` on the pull request brings it up to date.
- **Vercel's Git fork protection** stays on (Vercel → the project → *Settings → Git*): a pull request from someone else's fork is not built with the project's environment variables until you approve it.

## 13.9 Watching the database's size

The Free plan's database holds **500 MB**; past it, every write of the app fails (uploads, edits, plays). Plays are kept forever, so that table only grows ([backlog, DATA-1](backlog.md)).

- **What runs:** `.github/workflows/database-size.yml`, every Monday at 07:00 UTC and by hand from the Actions tab (*Database size → Run workflow*). It reads the database's size and the `plays` table's with `psql` (already on GitHub's runners), through the environment `production`'s `SUPABASE_DB_URL` (13.1), the address CI's migrate job uses: nothing to set up. No checkout and no dependencies run beside the address, and the query only reads.
- **The alert:** above **400 MiB for the database** (80% of the plan) or **100 MiB for `plays`**, the run fails, and GitHub emails you about a failed scheduled run. The run's summary shows both sizes, and the number of plays, every week. The limits are the `env` at the top of the job.
- **When it fails:** a failing `plays` is DATA-1's cue: delete old plays (its options). A failing database with a small `plays` means something else grew: the Supabase dashboard's SQL Editor tells what: `select relnamespace::regnamespace as schema, relname, pg_size_pretty(pg_total_relation_size(oid)) from pg_class where relkind = 'r' order by pg_total_relation_size(oid) desc limit 10;`. A connection error is the migrate job's too: rebuild the secret ([16](16-troubleshooting.md#16-troubleshooting)).
- **Kept enabled:** GitHub disables the scheduled workflows of a public repository after 60 days without activity (commits), which would silence this alert and the Audit when the project is quiet. A second job of the same workflow enables both every week through the API (`actions: write`, its only permission), which restarts that count; GitHub does not document this, so `pnpm github:check` also reports a scheduled workflow that is no longer enabled, and `gh workflow enable <file>` turns it back on.

## 13.10 Signing in with Google

"Continue with Google" on the sign-in page and on an invitation (7.20). Supabase gives a Google account the user whose confirmed email it shares, as a second way into the same library. Any other Google account is a new account: refused while sign-ups are closed (Supabase sends it back to `/confirm` with `signup_disabled`), made a listener once they are open with the hook on (13.4, step 3), which is how a friend joins. Google itself stops no one: for the sign-in scopes alone, its Testing mode does not limit who may sign in. Nothing changes for the password, which keeps working.

1. **Google Cloud** ([console.cloud.google.com](https://console.cloud.google.com), signed in with the Google account that will sign in): a new project (e.g. `chronovault`), then **Google Auth Platform**:
   - *Branding*: app name `Chronovault`, your address as support and developer contact. No logo: a logo needs Google's verification.
   - *Audience*: **External**, left in **Testing**, which never needs Google's review. For the email, profile and `openid` scopes alone, Google lets any account sign in, listed under *Test users* or not, and never expires the consent: the test-user list restricts nothing here, and closed sign-ups (step 2) are what keep other accounts out.
   - **What the screens show:** with Google's own button (step 3), the app's address; through Supabase (no client id, an iPhone's home screen, Google's script blocked), "Continue to `<project-ref>.supabase.co`", the callback's address, and the invitation page says so before a friend leaves for Google. Neither shows the app's name: Google shows one only for an app it has verified.
   - *Data Access*: nothing to add (the email, profile and `openid` scopes Supabase asks for need no review).
   - *Clients* → *Create client*: type **Web application**. *Authorized JavaScript origins*: `https://<your-domain>` for Google's own button, plus `http://localhost` and `http://localhost:3100` to try it locally (Google asks for both). *Authorized redirect URIs*: the **Callback URL** shown in Supabase under Authentication → Sign In / Providers → Google (`https://<project-ref>.supabase.co/auth/v1/callback`), still used by the round trip through Supabase. Copy the client ID and the **client secret** straight into step 2: Google shows the secret only now.
2. **Supabase** → Authentication → Sign In / Providers → **Google**: on, *Client IDs* the client ID, *Client Secret* the secret, *Skip nonce checks* off, *Save*. **Allow new users to sign up** stays off until friends may join (13.4, step 3). `https://<your-domain>/confirm` is already among the Redirect URLs (13.4).
3. **Vercel** → *Environment Variables*: `NUXT_PUBLIC_GOOGLE_SIGN_IN` = `true` and `NUXT_PUBLIC_GOOGLE_CLIENT_ID` = the client ID, **Production** only (previews would come back to the Site URL, not listed as their own redirect, and their addresses are not among the JavaScript origins). Neither is secret: one shows the button, the other is in every Google sign-in. Vercel warns that the public prefix exposes the value to the browser; keep the prefix, which is what makes Nuxt read it as `runtimeConfig.public.googleSignIn`, and pick the *Config* type it offers. Redeploy production (13.3, step 2).
4. **Check**, in a private window: open `https://<your-domain>/playlists`, sign in with Google, and land on the playlists with your own library; Google's popup names your domain, not Supabase's, and the browser's console shows nothing blocked by the Content Security Policy. Supabase → Authentication → Users: your user now lists the providers *email* and *google*. Another Google account passes Google's screens and lands on `/confirm` with "No Chronovault account uses this email, and new accounts are closed" while sign-ups are off; once they are on, on Shared with me as a listener.

Without step 3 the button stays hidden; with it but without step 2, Supabase answers that the provider is not enabled. Locally the provider is off (`[auth.external.google]` in `supabase/config.toml`, which says how to try it with a client of your own).

---

← [12. Testing](12-testing.md) · [Contents](../README.md#documentation) · [14. Development conventions](14-conventions.md) →

# 11. Local development in detail

## 11.1 Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | **24.11+** (or 22.21+) | `.nvmrc` pins 24; older versions make Nuxt print a warning |
| pnpm | 12 | `npm i -g pnpm@12.14.0` (pinned in `packageManager`); `corepack enable` also works where Node ships Corepack (Homebrew's Node does not) |
| Docker Desktop | recent | Runs the local Supabase stack (and the app in Docker mode) |
| GitHub CLI (`gh`) | to merge branches only | `pnpm merge:main` opens the pull request and waits for CI through it; signed in once ([0.3](00-setup.md#03-getting-the-code)) |
| GNU Make | optional | macOS: comes with `xcode-select --install`. Windows: `winget install ezwinports.make` (not part of Git for Windows). Every target has a `pnpm` equivalent |
| Playwright's Chromium | for e2e tests only | Not your own Chrome: Playwright downloads its own (~150 MB, in `~/Library/Caches/ms-playwright` on macOS). `make test-e2e` installs it when missing |

**Setting up a computer, from installing these tools to the first start, stopping and wiping:** [0. Setup](00-setup.md#0-setup), with the steps for macOS and Windows in [0.2](00-setup.md#02-from-a-blank-computer). `node scripts/doctor.mjs` checks every item of this table and prints the fix for your system.

The Supabase CLI is a dev dependency: no global install needed. pnpm keeps its package store in the project (`.pnpm-store/`, git-ignored, see `pnpm-workspace.yaml`); `node_modules` holds hard links to it, so the space is not used twice even if a file manager counts it twice.

## 11.2 Step by step (what `pnpm local` automates)

The two pieces of [5.3](05-architecture.md#53-where-everything-runs), one after the other: Supabase in Docker (`db:start`, then `.env` from its status), then Nuxt on the host (`dev`), which serves the pages and the API together.

```bash
pnpm install
pnpm db:start        # on this computer only (11.4); first time: pulls the Supabase Docker images (a few minutes)
pnpm env:local       # writes .env from `supabase status`
pnpm db:types        # optional: regenerate database types
pnpm dev             # http://localhost:3100
```

or `make setup` followed by `make dev`.

## 11.3 How the Docker mode works

Supabase always runs in the containers managed by the Supabase CLI; only the second piece, Nuxt (pages and API), changes place. `pnpm docker` builds the app image from the `Dockerfile` (multi-stage: dependencies and build in the first stage, only the self-contained `.output/` in the final `node:24-alpine` image, run as the unprivileged `node` user, with a health check on `/api/health`) and starts it with `compose.yaml` on port 8180.

**The image is rebuilt on every `pnpm docker`, skipping what did not change.** The pnpm store is a BuildKit cache (packages are never downloaded twice), and `.dockerignore` leaves out of the build context everything the build does not read: documentation, tests, migrations, the brand's source artwork, `*.md`, and the Dockerfile, `compose.yaml` and `Makefile` themselves. Editing any of them does not invalidate the image's `pnpm install` and `pnpm build` steps, so the next `pnpm docker` reuses the image; a change to the code or the dependencies rebuilds them. The pnpm the image installs and its Node major are pinned in the Dockerfile; a unit test checks they agree with `packageManager` and `.nvmrc` (`test/unit/config/tool-versions.test.ts`).

Inside a container `127.0.0.1` is the container itself, so the app reaches Supabase through `host.docker.internal`. The browser uses the same URLs (including the presigned audio URLs), so the host must resolve that name too: Docker Desktop on Windows adds it to the hosts file, on macOS it has to be added once by hand (see [Troubleshooting](16-troubleshooting.md#16-troubleshooting)). The script writes them to `.env.docker`.

**Checked on macOS with Docker Desktop only.** Supabase's ports are open on this computer only (11.4), and Docker Desktop still reaches them through `host.docker.internal`, from the container and from the Mac alike. On Linux with Docker Engine, `host-gateway` is the Docker bridge's own address, where a port open on 127.0.0.1 does not answer: there the app container cannot reach Supabase, and `pnpm local` is the way to run the app. Windows' Docker Desktop is expected to behave as the Mac's, untested.

## 11.4 Local services

| Service | URL |
|---|---|
| App (dev) · App (Docker) | http://localhost:3100 · http://localhost:8180 |
| Supabase API | http://127.0.0.1:54321 |
| Supabase Studio (tables, users, files, SQL editor) | http://127.0.0.1:54323 |
| Mailpit (emails sent by local Auth) | http://127.0.0.1:54324 |
| Postgres (direct) | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |

`pnpm db:status` prints all URLs and keys.

**On this computer only.** Docker publishes a container's ports on every address of the computer unless its network says otherwise, and `supabase/config.toml` has no setting for it: on a shared Wi-Fi anyone could open Studio, which asks for no password, or the database with its default password. So every command that starts Supabase (`pnpm local`, `pnpm docker`, `pnpm db:start`, `pnpm db:reset`; `scripts/lib/local-network.mjs`) first creates the network the CLI would create, `supabase_network_chronovault`, with Docker's option to publish on `127.0.0.1` (`com.docker.network.bridge.host_binding_ipv4`), and `supabase start` uses it. Created without the CLI's labels, it outlives `supabase stop`; `supabase db reset` keeps it. A network found without the option is the CLI's own, from a start made before this check or by a bare `pnpm exec supabase start`: the command stops and asks for `pnpm db:stop` first (the data is kept), since the running stack would otherwise stay open. The app container is published on `127.0.0.1:8180` too (`compose.yaml`). `make phone` is unaffected: `adb reverse` carries the phone's ports over the USB cable to this computer's own 127.0.0.1. CI starts Supabase its own way, on a throwaway machine.

The app's ports are the common defaults plus 100, so they do not collide with other local projects that keep 3000 or 8080: **3100** dev, **8180** Docker, **3200** e2e. To change one, update every place it is written:

| Port | Where |
|---|---|
| 3100 (dev, and `pnpm preview`) | `package.json` (`dev` and `preview` scripts, `--port`), `Makefile` (`phone`), `supabase/config.toml` (`site_url`, `additional_redirect_urls`), `playwright.config.ts` (`E2E_DEV=1`), `scripts/stack.mjs` (start-up message), `scripts/check-r2.mjs` (default origin), the R2 CORS policy ([13.2](13-deployment.md#132-cloudflare-r2-audio-files)) |
| 8180 (Docker) | `compose.yaml` (`ports`), `scripts/stack.mjs` (`DOCKER_APP_URL`) |
| 3200 (e2e) | `playwright.config.ts`, `supabase/config.toml` (`additional_redirect_urls`: the reset email's link, followed by `password-reset.spec.ts`) |

Plus the `Makefile` help texts, the README and these docs. The dev port goes on the command line, not in `devServer.port` in `nuxt.config.ts`: the Nuxt test environment reads that config too, and a fixed port there makes the component test suites time out when they run in parallel. Inside the app container Nuxt still listens on 3000 (`Dockerfile`); only the host side changes.

## 11.5 Local data

- Data survives `pnpm stop` and restarts: it lives in Docker volumes.
- The **demo user** (`demo@chronovault.local` / `chronovault`) is created by `supabase/seed.sql` when the database is first created or reset.
- **New migrations: `pnpm db:migrate`** (or `make db-migrate`) applies them and keeps every account and track. Until then `pnpm local`, `pnpm docker`, `pnpm test:db`, `pnpm db:types` and the e2e tests stop, naming the migrations the database lacks: code that expects a column the database does not have fails in ways that look like its own bugs (a button never drawn, a field always empty). `pnpm db:reset` starts **all the local data** afresh and deletes it, so use it only when you mean it; it asks first.
- **Files live apart from the database.** Locally, Storage keeps each uploaded file (the `audio` bucket, which stands in for R2, and `covers`) on disk in its container, at `<bucket>/<name>/<version>`, and the file's row in `storage.objects` points to it. A database reset alone (`supabase db reset`, now `pnpm db:reset:database`) removes the rows but not the files, which Storage can then neither list nor delete. Hence the three commands: `pnpm db:reset` deletes the stack's Docker volumes and starts it again (`supabase stop --no-backup`, then `supabase start`: migrations, seed, empty storage); `pnpm db:reset:database` resets the database only; `pnpm storage:clean` deletes only the files no row points to, keeping the database. `storage:clean` reads the disk layout from the container's settings and refuses to delete anything when no file matches a row (a Storage version that lays files out differently) (`scripts/lib/local-storage.mjs`).
- The e2e tests run against this same stack, with accounts of their own at `@chronovault.test` that they delete before and after each run (12): the local data stays yours.
- Local and production data are separate (see [5.3](05-architecture.md#53-where-everything-runs)).
- **Emails** the local Auth sends (a new account's confirmation, "Forgot password?") land in Mailpit (11.4), never in a real inbox. Their text is in `supabase/templates/confirmation.html` and `recovery.html`; Auth reads them, like the rest of `supabase/config.toml`, only when Supabase starts: after changing either, `pnpm stop` then `pnpm local`.

## 11.6 Updating dependencies

1. On a branch: `pnpm outdated` lists what is behind; `pnpm update` moves every package to the newest version its range in `package.json` allows, indirect dependencies included. That is the safe step: no major version changes.
2. Then `pnpm check`, and the end-to-end tests on a production build (`pnpm test:e2e`): the waveform (wavesurfer.js), tag reading (music-metadata) and the PWA are only really exercised there.
3. Major versions one at a time, each with the same checks.

**Security advisories: `pnpm audit`** checks the lockfile against the advisory database.

- **When it runs:** `.github/workflows/audit.yml` runs it on GitHub every Monday at 06:00 UTC, on every push, to any branch, that changes `package.json`, `pnpm-lock.yaml` or `pnpm-workspace.yaml`, and by hand from the Actions tab (the schedule is kept enabled by the size check's workflow, [13.9](13-deployment.md#139-watching-the-databases-size)). The branch's own push counts: a vulnerable version added on a branch fails its run there, next to the CI, before it can reach production. The pull request `pnpm merge:main` opens reads that run, so a failed audit stops the script and nothing is merged; a pull request from a fork, whose branch is not pushed here, is audited on its own (`pull_request`), while one from a branch here skips that second run.
- **When it fails:** a new advisory fails the run, and GitHub emails you about a failed scheduled run; its job summary also lists the outdated packages. Then, on a branch: `pnpm update` when the fix is within the ranges (an indirect dependency included, e.g. `pnpm update serialize-javascript`), or a version change as in steps 1–3. When only a dependency's own range holds the fix back, and the code it would change is not used here, `overrides` in `pnpm-workspace.yaml` forces the fixed version, with its reason and the condition to remove it (today `tar` 8 under `@mapbox/node-pre-gyp`).
- **When no fix is within reach** and the issue cannot be exploited here, list the advisory under `auditConfig.ignoreGhsas` in `pnpm-workspace.yaml` with its reason and the condition to remove it, and dismiss its Dependabot alert (*Security → Dependabot*) with the same reason, as "Vulnerable code is not actually used" or "Risk is tolerable", so the repository and GitHub tell the same story. These five are left out today:

| Advisory | Package | Why it is left out | Remove when |
|---|---|---|---|
| GHSA-3g3m-2fjr-6pw4 (moderate) | `glob` 11 and 13, via `workbox-build` (the PWA's build) and `js-beautify` (under `@vue/test-utils`) | Build and test tools walking the project's own files, with no abort signal; fixed in `glob` 14 only, and both are at their latest | they move to `glob` ≥14.0.2 |
| GHSA-g3hv-75wg-m249 (moderate) | `minimatch` 5 and 10, via `glob`, `filelist` (under `jake`), `editorconfig` (under `js-beautify`), `readdir-glob` (under `archiver`) | Build and test tools matching the project's own patterns, never a user's; fixed in `minimatch` 11 only | they move to `minimatch` ≥11.0.1 |
| GHSA-c6wh-w8c3-cv3g (moderate) | `glob` 11 and 13, as above | The ignore patterns are the tools' own and relative; only absolute ones are affected | they move to `glob` ≥14.0.6 |
| GHSA-qxr8-q827-836c (moderate) | `glob` 13, via `js-beautify` | Only its command line calls `glob`, with fixed patterns, and nothing here runs it | it moves to `glob` ≥14.0.6 |
| GHSA-c859-jr93-m5j4 (moderate) | `minimatch` 10, via `glob`, `editorconfig`, `readdir-glob` | Only `editorconfig` calls the affected `escape()`, under `js-beautify`'s command line, which nothing here runs | they move to `minimatch` ≥11.0.8 |

None of these packages reaches the production build (`.output`).

**Dependabot alongside the audit.** GitHub's dependency graph reads `pnpm-lock.yaml`, so Dependabot raises an alert for each advisory that touches an npm package and, when a fixed release exists, opens a pull request with it (security updates, [13.8](13-deployment.md#138-the-github-repository)). The audit stays the check that blocks: it fails the branch that brings an advisory in, before the merge, and the advisories left out are kept in the repository with their reason (the table above), where a dismissed alert's reason lives on GitHub only. Version updates by Dependabot (`.github/dependabot.yml`) cover the GitHub Actions only, those of the workflows and those of the setup they share (`.github/actions/setup`): one grouped pull request a week, checked by CI. The actions are pinned to a commit hash with the release in a comment (`@<sha> # v7.0.1`), and the pull request moves both. npm updates stay manual, as above.

**What pnpm refuses to install** (`pnpm-workspace.yaml`, each setting with its reason). The lockfile is checked against these rules on every install, CI, Docker and Vercel included, so a version that breaks them fails the build even when the lockfile already lists it.

- **Versions younger than a day** (`minimumReleaseAge: 1440`): a compromised release is usually found and pulled within hours, so pnpm waits. A new release (e.g. of the Supabase CLI, which announces itself in the terminal) is simply skipped by `pnpm update` until it is a day old. pnpm 12 does this by default too, but then installs a younger version when nothing older fits, and lists it under `minimumReleaseAgeExclude` without a word; set explicitly, the rule asks first instead, and fails where it cannot ask. Asking for a new version by name (`pnpm add -D pkg@x.y.z`) brings up that question: answering yes writes the version into `minimumReleaseAgeExclude`. Do not commit that list: wait a day instead.
- **A trust downgrade** (`trustPolicy: no-downgrade`): a version published with less proof of where it came from than an earlier one of the same package (no trusted publishing or provenance where the package had them), as a release pushed with a stolen npm token would be. Two old versions are known to fail it without being a takeover, and are listed under `trustPolicyExclude` with their reason: `semver` 6.3.1 (a fix npm's own team published by hand in 2023, under Babel) and `@trickfilm400/rollup-plugin-off-main-thread` 3.0.0-pre1 (under `workbox-build`, the PWA). Only those exact versions: a later release of either is checked. A new failure is a reason to look at the package's recent releases before anything else.
- **Dependencies of dependencies from outside the registry** (`blockExoticSubdeps: true`): a package may not pull its own dependencies from a git repository or a tarball URL, which neither check above can cover.
- **Install scripts**, except for the packages listed under `allowBuilds`, which need them to download or build native binaries.

**Peer warnings accepted on purpose** (`peerDependencyRules` in `pnpm-workspace.yaml`, so `pnpm install` stays quiet): `@vercel/analytics` 2.0.1, the latest stable, declares `vue-router ^4`, while Nuxt 4 brings vue-router 5. The part the app uses (`injectAnalytics`) only calls Nuxt's router (`useRouter`, `useRoute`, `afterEach`), unchanged in 5, and Vercel's own 2.1 betas already accept `^4 || ^5`; whether page views are counted can only be seen on the Vercel deployment ([7.16](07-data-flows.md#716-statistics)). When a stable `@vercel/analytics` declares vue-router 5, update it and remove the rule. `pnpm peers check` lists any other mismatch (today: "No peer dependency issues found").

**Major versions held back on purpose** (as of November 2026):

| Package | Stays on | Why |
|---|---|---|
| `typescript` | 6 (`~6.0.3`) | TypeScript 7, the native rewrite, drops the internal files tools load: `vue-tsc` (3.3) fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` (`typescript/lib/tsc`), so `pnpm typecheck` cannot run. Move when `vue-tsc` supports it |
| `@vite-pwa/nuxt` | 1 | Version 2 rebuilds the module on `unplugin-pwa`: its 2.0.0 was published broken, and five fixes followed in two weeks. The service worker decides what an installed app loads, so a regression there reaches every phone with the app installed. Move once 2.x has gone a few weeks without a fix, checking the e2e tests and that an installed app still picks up a new deployment |
| `h3` | 1 | Nitro, Nuxt 4's server, runs on h3 1 (`^1.15.11`) and the server code uses its helpers (`createError`, `H3Event`); an h3 2 copy next to it would make errors Nitro does not recognise (500s). Move with Nuxt |

## 11.7 The README's screenshots

The screenshots in `docs/screenshots/` are taken from the local stack, signed in as the seeded demo user with tracks whose rights the project holds uploaded to it; never from production, and never showing another account.

1. `pnpm local`; `pnpm db:migrate` first if a pull brought new migrations.
2. Playwright (a dev dependency) driving Chromium: phone screens at 390 × 844, desktop at 1440 × 900, `deviceScaleFactor: 2`, `colorScheme: 'dark'`, `locale: 'en-US'`; a track playing for a few seconds, so the waveform shows progress.
3. Screens dominated by cover art as JPEG (`type: 'jpeg', quality: 85`): a PNG of them weighs four times as much.

---

← [10. Configuration](10-configuration.md) · [Contents](../README.md#documentation) · [12. Testing](12-testing.md) →

## 11.8 Phone screens

Three ways to see the app of `pnpm local` as a phone shows it. Each answers a different question:

| Command | The question |
|---|---|
| `make phone` | Does it work on a phone, in a phone's browser, by touch? |
| `make phone-mirror` | The same, while working at the computer |
| `make responsive` | Does the layout hold at every phone and tablet width? |

### The real phone: `make phone`

An Android phone on a USB cable opens the app in its own Chrome, at `http://localhost:3100`: `adb` forwards the phone's ports 3100 (the app) and 54321 (Supabase's API: sign-in, covers and audio) to this computer's (`adb reverse`).

- **Pros:** the phone's own browser, fonts and screen height (the address bar coming and going); everything only a phone does works: touch, swipes, long press, vibration, the screen kept on with the lyrics, the share sheet, the sound from its speaker.
- **Cons:** a cable and one phone at a time; Android only (an iPhone has no such forwarding); the forwarding ends with the cable, so `make phone` again after plugging back in.
- **Use:** `pnpm local`, plug the phone in, `make phone`, then `http://localhost:3100` in the phone's Chrome, or any of its browsers: the forwarding is the phone's, not one app's. A share link copied on the phone opens there; a visitor without an account is an incognito tab, or a second browser left signed out. `chrome://inspect` on this computer, *inspect* under the phone's tab, opens the developer tools on that page.

**Why `localhost`, not the computer's address on the Wi-Fi.** The app tells the browser that Supabase is at `127.0.0.1:54321`, which on the phone is the phone itself: sign-in, covers and audio would fail. And a browser treats a plain `http://192.168…` address as insecure, so the share sheet and the screen wake lock are missing there, where `localhost` has them.

### Its screen at the computer: `make phone-mirror`

`make phone`, then the phone's screen in a window here (scrcpy), until the window is closed. A click is a tap, the wheel scrolls, the keyboard types into the phone, and the sound comes through this computer (Android 11 and later). The phone's screen stays on while it is mirrored.

- **Pros:** the real phone's checks without reaching for it; typing with the keyboard; the window beside the code and the developer tools.
- **Cons:** the phone still on the cable; gestures through a mouse (a swipe is a drag, a long press a held click, two fingers none); Android only.
- **Use:** `make phone-mirror`. A phone that goes away while mirrored (the cable, a USB reset) ends it with a message: plug it back in and run it again. Chrome's incognito tabs stay black in the window: Android keeps them out of every screen capture. A second browser left signed out plays the visitor instead, or Chrome's `chrome://flags` → *Incognito Screenshot* lets them through.

### Several sizes, no phone: `make responsive`

Responsively App draws the pages at several phone and tablet sizes side by side, and repeats a scroll or a click in all of them.

- **Pros:** no phone; every width at once, so what wraps, gets cut or moves shows at a glance; screenshots of every size together.
- **Cons:** it is the desktop Chrome engine at a phone's size, not a phone's browser: nothing only a phone does (gestures, vibration, the share sheet, the screen wake lock), and its "iPhone" is a size, not Safari. Chrome's own device toolbar (DevTools) does the same one size at a time.
- **Use:** `make responsive` opens it on macOS and Linux; on Windows start it from the Start menu. Type `http://localhost:3100` in its address bar: it takes no address from the command line.

### Setup

**On the computer, once:** `make phone-setup` (or `pnpm phone:setup`), then a new terminal. It installs what is missing of `adb` (`make phone` and `make phone-mirror`), scrcpy (`make phone-mirror`) and Responsively App (`make responsive`), printing each command before running it. On macOS it needs Homebrew, on Windows winget; on Linux `sudo` asks for the password, and what comes from a GitHub release (checked against its SHA-256) goes under `~/.local`. By hand, the same is:

| | macOS | Linux | Windows |
|---|---|---|---|
| `adb` | `brew install --cask android-platform-tools` | Debian, Ubuntu: `sudo apt install adb android-sdk-platform-tools-common` (the second brings the USB rules), then `sudo usermod -aG plugdev $LOGNAME` and sign in again · Fedora: `sudo dnf install android-tools` · Arch: `sudo pacman -S android-tools` | `winget install --exact Google.PlatformTools`; if Windows does not recognise the phone, the USB driver from its maker ([Android's list](https://developer.android.com/studio/run/oem-usb)) |
| scrcpy | `brew install scrcpy` | the release archive from the [project's page](https://github.com/Genymobile/scrcpy/blob/master/doc/linux.md) (the `apt` and `snap` packages are old) · Arch: `sudo pacman -S scrcpy` | `winget install --exact Genymobile.scrcpy` (brings its own `adb`) |
| Responsively App | `brew install --cask responsively` | the AppImage from its [releases](https://github.com/responsively-org/responsively-app-releases/releases) | `winget install --exact Responsively.ResponsivelyApp` |

On Windows the phone commands run from Git Bash, not WSL (the `Makefile`'s header allows either for the others): WSL does not see a phone on USB.

**On the phone, once.** Settings → About phone → tap **Build number** seven times (Developer options), then Settings → System → Developer options → **USB debugging** on. Plug it in, unlocked, and run `adb devices`: the phone asks "Allow USB debugging?". With "Always allow from this computer" ticked the permission stays, and `adb devices` lists the phone as `device`, not `unauthorized`. Chrome's own `chrome://inspect` may never bring that question up on recent phones, and it holds the phone away from `adb` while its *Discover USB devices* is on: leave that off.

**Accounts.** The local database is not production's: sign in with a local account (`demo@chronovault.local` / `chronovault`, or one made locally), with email and password; a friend's account made from an invitation is confirmed from its email in Mailpit. "Continue with Google" shows only in production, where the provider is set up ([13.10](13-deployment.md#1310-signing-in-with-google)). The phone and Responsively each keep their own session.

### Not covered

Safari on an iPhone would need an HTTPS tunnel for the app and for Supabase. Vercel's branch previews do not help with the player either: they play no audio ([13.3](13-deployment.md#133-vercel)).

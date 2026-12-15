# 10. Configuration

## 10.1 Environment variables

| Variable | Used by | Description |
|---|---|---|
| `SUPABASE_URL` | browser + server | Supabase project URL (local: `http://127.0.0.1:54321`) |
| `SUPABASE_KEY` | browser + server | **Public** key (publishable / anon) |
| `NUXT_AUDIO_STORAGE_ENDPOINT` | server only | S3 endpoint: `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` in production, `http://127.0.0.1:54321/storage/v1/s3` locally |
| `NUXT_AUDIO_STORAGE_REGION` | server only | `auto` for R2, `local` locally |
| `NUXT_AUDIO_STORAGE_BUCKET` | server only | `chronovault-audio` on R2, `audio` locally |
| `NUXT_AUDIO_STORAGE_ACCESS_KEY_ID` | server only | R2 API token key id |
| `NUXT_AUDIO_STORAGE_SECRET_ACCESS_KEY` | server only | R2 API token secret. **Never commit it** |
| `NUXT_STORAGE_CLEANUP_MIN_AGE_HOURS` | server only, optional | Orphaned files younger than this are never deleted (default `24`; the e2e server uses `0`). Only a number counts: left empty or set to anything else, the default holds |
| `NUXT_ANALYTICS_TOKEN` | server only, optional | Vercel access token used to read Web Analytics (Statistics page). **Never commit it** |
| `NUXT_ANALYTICS_PROJECT_ID` | server only, optional | The Vercel project id (`prj_…`) |
| `NUXT_ANALYTICS_TEAM_ID` | server only, optional | The team id (`team_…`), only for a project owned by a team |
| `NUXT_PUBLIC_GOOGLE_SIGN_IN` | browser, optional | `true` shows "Continue with Google" on the sign-in page and on an invitation; only where the Supabase project has the Google provider on ([13.10](13-deployment.md#1310-signing-in-with-google)) |
| `NUXT_PUBLIC_GOOGLE_CLIENT_ID` | browser, optional | The Google client's id: with it, Google's own button, whose screens name the app's address; without it, the round trip through Supabase, whose screens name Supabase's (13.10). Public: Google shows it in every sign-in |
| `NUXT_PUBLIC_WEB_ANALYTICS` | browser, optional | Forces loading the Vercel Analytics script on or off (default: on only for builds made on Vercel) |

In the Docker mode the Supabase variables are named `NUXT_PUBLIC_SUPABASE_URL` / `NUXT_PUBLIC_SUPABASE_KEY` (runtime overrides of the build-time values). A missing audio storage variable makes audio routes answer `500 Audio storage is not configured` and logs which one is missing.

**Outside the app:** CI's migrate job and the weekly size check ([13.9](13-deployment.md#139-watching-the-databases-size)) read one secret, `SUPABASE_DB_URL` (the production database's Session pooler address, password included), from the GitHub environment `production` ([13.1](13-deployment.md#131-supabase-cloud)); it is no environment variable of the app and lives in no file.

## 10.2 Env files

| File | Git | Written by | Used by |
|---|---|---|---|
| `.env` | ignored | `pnpm local`, `pnpm env:local` | `pnpm dev`, e2e tests (`node --env-file=.env`) |
| `.env.docker` | ignored | `pnpm docker` | The app container (`compose.yaml`) |
| `.env.r2` | ignored | you, from `.env.r2.example` | `pnpm r2:check`, `make r2-check` |
| `.env.example` · `.env.r2.example` | committed | — | Templates with explanations |

`writeEnvFile` only updates the variables it manages: other lines you add to `.env` are kept.

## 10.3 Notable `nuxt.config.ts` settings

- `routeRules`: rendering modes ([5.4](05-architecture.md#54-rendering-modes)), `no-store` on `/api/**` (the cover routes override it with their own cache header) and the fixed security headers on `/**` ([8.5](08-data-model-and-security.md#85-security-guarantees)); the Content Security Policy needs a nonce per page, so a Nitro plugin sends it instead.
- `devServer.host: '127.0.0.1'`: the dev server's address, named explicitly. Left unset it resolves to an empty object, and `nuxt dev` (`@nuxt/cli` 4.0.1) stops on start-up with "options.hostname.toLowerCase is not a function". `localhost` can bind IPv6 only, which a phone on USB cannot reach from Windows ([11.8](11-local-development.md#118-phone-screens)). The address to open stays `http://localhost:3100`.
- `runtimeConfig.audioStorage`: server-only audio storage settings, filled from `NUXT_AUDIO_STORAGE_*`.
- `runtimeConfig.storageCleanup.minAgeHours`: minimum age of a deletable orphan (24 h).
- `runtimeConfig.analytics`: server-only Vercel Analytics token and project; `runtimeConfig.public.webAnalytics`: load the counting script (builds on Vercel only).
- `runtimeConfig.public.googleSignIn`: show "Continue with Google" (off by default, so a stack without Google credentials keeps the plain form).
- `runtimeConfig.public.googleClientId`: Google's own button for it (empty by default: the round trip through Supabase).
- `supabase.redirectOptions`: login at `/login`, callback at `/confirm`, public pages excluded; `types` points to the generated database types.
- `build.transpile: ['pinia']`: one copy of Pinia in the server bundle (without it, server-rendered pages fail with "no active Pinia").
- `vite.worker.format: 'es'`: the FLAC worker is an ES module worker.
- `vite.optimizeDeps.include`: every package the browser imports (FLAC worker included), pre-bundled when the dev server starts. A package missing from it is discovered on the first visit to a page that imports it, and Vite reloads that page. The list is kept by hand, and **checked by a unit test** (`test/unit/config/optimize-deps.test.ts`): it reads the runtime imports of `app/` and `shared/` (type-only imports, local and aliased paths and `?url` assets left out) and fails, naming the package and the files importing it, when one is missing, or when the list names a package nothing imports. `vue`, `vue-router` and `pinia` are not listed on purpose: Nuxt and `@pinia/nuxt` exclude them from pre-bundling themselves, so they never cause a reload.
- `typescript.appTsConfig.vueCompilerOptions.checkUnknownComponents`: a misnamed component is a type error.
- `icon`: every icon the code names (Lucide, and the Google mark from Logos) is bundled into the client (`clientBundle.scan`), so none is fetched at runtime; one the scan misses comes from the app's own `/api/_nuxt_icon`, never from Iconify's public API (`fallbackToApi: false`), which the Content Security Policy blocks and which would be a request to a third party: a fallback to it when the app's endpoint answers slowly would leave icons missing.
- `app.head` and `pwa.manifest`: name, description and night-blue theme colour from `shared/brand.ts` ([5.6](05-architecture.md#56-brand-and-theme)).
- `pwa`: manifest and a Workbox service worker that caches static assets only (audio comes from signed URLs, covers use the browser cache, the analytics script is left alone); `webp` is among them for the fallback cover.
- `app/assets/css/main.css`: base font size 125% (20 px); on phones (below `sm`, 640 px) 106.25% (17 px, the standard body size on iPhone) everywhere, full-screen player included, so about 15% more fits on a line. Form fields stay at 17 px there (`text-base`), above the 16 px under which iPhones zoom the page on focus.

---

← [9. API reference](09-api-reference.md) · [Contents](../README.md#documentation) · [11. Local development in detail](11-local-development.md) →

/**
 * Migrations the local database has not applied yet, checked before the app, the tests or the
 * type generator use it (`pnpm local`, `pnpm docker`, `pnpm test:db`, `pnpm db:types`, the e2e
 * tests' globalSetup).
 *
 * `supabase start` applies every migration only when it creates the database; one that arrives
 * later with a pull or a merge waits for `pnpm db:migrate`. Until then the code expects columns
 * and functions the database lacks, and the failures look like bugs in the code: a field always
 * empty, a button never drawn.
 */
import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { projectId } from './local-storage.mjs'

/** The folder the Supabase CLI reads migrations from. */
const MIGRATIONS_DIR = 'supabase/migrations'

/** The files of `files` whose version (the digits before the first `_`) is not in `applied`, in order. */
export function pendingMigrations(files, applied) {
  const done = new Set(applied)
  return files
    .filter(file => /^\d+_.*\.sql$/.test(file) && !done.has(file.slice(0, file.indexOf('_'))))
    .sort()
}

/** The versions the local database has applied, as the CLI records them. */
export function appliedMigrations() {
  const out = execFileSync('docker', [
    'exec',
    `supabase_db_${projectId()}`,
    'psql',
    '-U',
    'postgres',
    '-tAc',
    'select version from supabase_migrations.schema_migrations',
  ], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  return out.split('\n').map(line => line.trim()).filter(Boolean)
}

/**
 * Throws, saying which files are missing and how to apply them, when the local database lacks a
 * migration of the folder; also when it cannot be read (the stack not running).
 */
export function assertMigrationsApplied() {
  let applied
  try {
    applied = appliedMigrations()
  }
  catch (error) {
    throw new Error(
      `Could not read the local database's migrations (is Supabase running? \`pnpm db:start\`): ${String(error.stderr || error.message).trim().split('\n')[0]}`,
      { cause: error },
    )
  }
  const pending = pendingMigrations(readdirSync(MIGRATIONS_DIR), applied)
  if (pending.length === 0) return
  const one = pending.length === 1
  throw new Error([
    `The local database is missing ${one ? 'a migration' : `${pending.length} migrations`}:`,
    ...pending.map(file => `    ${file}`),
    `  Apply ${one ? 'it' : 'them'}, keeping the data: pnpm db:migrate`,
  ].join('\n'))
}

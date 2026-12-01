/**
 * SQL on the local stack's database, as its superuser, through `docker exec`: the e2e tests run
 * against the local Supabase stack only. Used before and after a run (test-accounts.ts,
 * test-owners.ts), never by the tests themselves.
 */
import { execFileSync } from 'node:child_process'
import { projectId } from '../../scripts/lib/local-storage.mjs'

/** Runs `sql` with psql in the database container, stopping at the first error; returns its output, one value per line. */
export function runSql(sql: string): string[] {
  return execFileSync('docker', ['exec', '-i', `supabase_db_${projectId()}`, 'psql', '-U', 'postgres', '-tAq', '-v', 'ON_ERROR_STOP=1', '-f', '-'], {
    encoding: 'utf8',
    input: sql,
    maxBuffer: 64 * 1024 * 1024,
  }).split('\n').map(line => line.trim()).filter(Boolean)
}

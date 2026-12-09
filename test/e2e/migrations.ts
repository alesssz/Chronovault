/**
 * Stops the run before any test when the local database lacks a migration (Playwright's
 * globalSetup): the tests would otherwise fail one by one on what the missing migration adds.
 */
import { assertMigrationsApplied } from '../../scripts/lib/local-migrations.mjs'

export default function checkMigrations(): void {
  assertMigrationsApplied()
}

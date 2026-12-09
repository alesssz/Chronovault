#!/usr/bin/env node
/**
 * `pnpm db:check-migrations`: fails when the local database lacks a migration of
 * supabase/migrations (see lib/local-migrations.mjs). Run before the pgTAP tests.
 */
import { assertMigrationsApplied } from './lib/local-migrations.mjs'

try {
  assertMigrationsApplied()
}
catch (error) {
  console.error(`✖ ${error.message}`)
  process.exitCode = 1
}

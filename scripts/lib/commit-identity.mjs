/**
 * The only email commits to this repository may carry: the GitHub noreply
 * address. The repository is public, and a computer's global git identity may
 * be another one (a work address), which must never reach the history.
 *
 * The pre-commit hook (.githooks/pre-commit) holds the same address, since a
 * shell hook cannot import it; test/unit/scripts/commit-identity.test.ts keeps
 * the two equal.
 */

/** The GitHub noreply address of the account that pushes here. */
export const COMMIT_EMAIL = '32982604+alesssz@users.noreply.github.com'

/** Whether a clone's `user.email` is the one commits may carry (as the hook compares: exactly). */
export function isCommitEmail(email) {
  return String(email ?? '').trim() === COMMIT_EMAIL
}

/** The command that sets this clone's commit email (never the global one). */
export const SET_COMMIT_EMAIL = `git config user.email "${COMMIT_EMAIL}"`

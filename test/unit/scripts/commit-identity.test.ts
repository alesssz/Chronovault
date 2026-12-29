/**
 * The commit identity: the address the scripts accept, and the pre-commit hook (.githooks/pre-commit)
 * run for real in a throwaway repository, its author and committer given through git's environment
 * so the developer's own configuration plays no part.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { COMMIT_EMAIL, isCommitEmail } from '../../../scripts/lib/commit-identity.mjs'

const HOOK = fileURLToPath(new URL('../../../.githooks/pre-commit', import.meta.url))
/** Any address but the noreply one, as a computer's global identity may be. */
const OTHER = 'someone@example.com'

describe('isCommitEmail', () => {
  it('accepts the noreply address only', () => {
    expect(isCommitEmail(COMMIT_EMAIL)).toBe(true)
    expect(isCommitEmail(`${COMMIT_EMAIL}\n`)).toBe(true)
    expect(isCommitEmail(OTHER)).toBe(false)
    expect(isCommitEmail('1+someone@users.noreply.github.com')).toBe(false)
    expect(isCommitEmail('')).toBe(false)
    expect(isCommitEmail(null)).toBe(false)
  })
})

describe('the pre-commit hook', () => {
  let repo: string

  beforeAll(() => {
    repo = mkdtempSync(join(tmpdir(), 'commit-identity-'))
    execFileSync('git', ['init', '-q', repo])
  })

  afterAll(() => {
    rmSync(repo, { recursive: true, force: true })
  })

  /** Runs the hook as git would before a commit by `author` and `committer`; returns its exit code and message. */
  function runHook(author: string, committer: string) {
    const result = spawnSync('sh', [HOOK], {
      cwd: repo,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'Test',
        GIT_AUTHOR_EMAIL: author,
        GIT_COMMITTER_NAME: 'Test',
        GIT_COMMITTER_EMAIL: committer,
      },
    })
    return { code: result.status, message: result.stderr }
  }

  it('holds the same address as the scripts', () => {
    expect(readFileSync(HOOK, 'utf8')).toContain(`ALLOWED="${COMMIT_EMAIL}"`)
  })

  it.skipIf(process.platform === 'win32')('is executable, as git runs it', () => {
    expect(statSync(HOOK).mode & 0o111).not.toBe(0)
  })

  it('lets a commit through when author and committer are the noreply address', () => {
    expect(runHook(COMMIT_EMAIL, COMMIT_EMAIL).code).toBe(0)
  })

  it.each([
    ['author', OTHER, COMMIT_EMAIL],
    ['committer', COMMIT_EMAIL, OTHER],
  ])('refuses another address as the %s', (_, author, committer) => {
    const { code, message } = runHook(author, committer)
    expect(code).toBe(1)
    expect(message).toContain(`expected <${COMMIT_EMAIL}>`)
  })
})

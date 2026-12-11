/**
 * How hard a new password is to guess (app/lib/password-strength.ts): zxcvbn-ts's score as the
 * meter's three levels, and its verdict on passwords that meet every rule yet are easy to guess.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { levelOf, loadStrengthCheck, type StrengthCheck } from '~/lib/password-strength'

describe('levelOf', () => {
  it.each([[0, 'weak'], [1, 'weak'], [2, 'weak'], [3, 'fair'], [4, 'strong']])('%i → %s', (score, level) => {
    expect(levelOf(score)).toBe(level)
  })
})

describe('loadStrengthCheck', () => {
  let check: StrengthCheck
  beforeAll(async () => {
    check = await loadStrengthCheck()
  })

  it('calls a common password weak, and says why', () => {
    expect(check('password123', [])).toMatchObject({ level: 'weak', hint: 'This is a commonly used password.' })
  })

  it('calls weak a password that meets every rule but is a common one dressed up', () => {
    expect(check('Password2026!', []).level).toBe('weak')
  })

  it('calls strong a few uncommon words', () => {
    expect(check('Tramonto!Verde7Gatto', [])).toEqual({ score: 4, level: 'strong', hint: null })
  })

  it('counts the person\'s own words as guessable', () => {
    expect(check('AnnaRossi1990!', []).level).not.toBe('weak')
    expect(check('AnnaRossi1990!', ['anna', 'rossi'])).toMatchObject({ level: 'weak', hint: 'There should not be any personal or page related data.' })
  })
})

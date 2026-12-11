/**
 * The rules of a new password (app/lib/password.ts), matched against what Supabase Auth accepts
 * with `lower_upper_letters_digits_symbols` and a minimum of 10: the same verdict for every
 * password below, as tried against the local Auth; then the forms' own rules, a maximum that
 * stays under Auth's 72 bytes and no piece of the person's name or email.
 */
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { PASSWORD_RULES, personalWords, withNewPassword } from '~/lib/password'

/** The ids of the rules a password misses, given the person's own words. */
const missing = (password: string, personal: string[] = []) =>
  PASSWORD_RULES.filter(rule => !rule.test(password, personal)).map(rule => rule.id)

describe('PASSWORD_RULES', () => {
  it.each([
    'Abcdefgh1-',
    'Abcdefgh1!',
    'Abcdefgh1_',
    'Abcdefgh1~',
    'Abcdefgh1\\',
    'Abcdefgh1`',
  ])('%s passes, as Supabase lets it', (password) => {
    expect(missing(password)).toEqual([])
  })

  it.each([
    ['Abcdefgh1 ', ['symbol']],
    ['Abcdefgh1€', ['symbol']],
    ['Abcdefgh1§', ['symbol']],
    ['Àbcdefgh1-', ['upper']],
    ['ABCDEFGH1-', ['lower']],
    ['abcdefgh1-', ['upper']],
    ['Abcdefghi-', ['digit']],
    ['Abcdef1-', ['length']],
    ['', ['length', 'lower', 'upper', 'digit', 'symbol']],
  ])('%s misses %j, as Supabase refuses it', (password, rules) => {
    expect(missing(password)).toEqual(rules)
  })

  it('takes up to 64 characters', () => {
    expect(missing(`Aa1-${'x'.repeat(60)}`)).toEqual([])
    expect(missing(`Aa1-${'x'.repeat(61)}`)).toEqual(['length'])
  })

  it('counts bytes too: 64 accented letters are over Auth\'s 72 bytes', () => {
    // 40 characters, 76 bytes: under the characters' maximum, over the bytes'.
    expect(missing(`Aa1-${'é'.repeat(36)}`)).toEqual(['length'])
    expect(missing(`Aa1-${'é'.repeat(34)}`)).toEqual([])
  })

  it('refuses a password holding a word of the person\'s, whatever its case', () => {
    expect(missing('AnnaRossi-1234', ['anna', 'rossi'])).toEqual(['personal'])
    expect(missing('Musica-del-2026', ['anna', 'rossi'])).toEqual([])
  })
})

describe('personalWords', () => {
  it('takes the pieces of 4 characters or more of a name and of an email before its @', () => {
    expect(personalWords('Anna Maria', 'anna.rossi99@example.com')).toEqual(['anna', 'maria', 'rossi99'])
  })

  it('leaves out short pieces, empty sources and the domain', () => {
    expect(personalWords('Lea', null, undefined, 'lea.bo@gmail.com')).toEqual([])
  })

  it('splits on any separator, accented letters kept', () => {
    expect(personalWords('Nicolò_Bianchi-Verdi')).toEqual(['nicolò', 'bianchi', 'verdi'])
  })
})

describe('withNewPassword', () => {
  const newPasswordSchema = withNewPassword({ email: z.email() }, () => ['rossi'])
  const email = 'friend@example.com'

  it('takes a strong password repeated the same, beside the form\'s other fields', () => {
    expect(newPasswordSchema.safeParse({ email, password: 'Abcdefgh1-', confirm: 'Abcdefgh1-' }).success).toBe(true)
  })

  it('refuses a weak password, on the password', () => {
    const result = newPasswordSchema.safeParse({ email, password: 'abcdefgh1-', confirm: 'abcdefgh1-' })
    expect(result.error?.issues.map(issue => issue.path.join('.'))).toEqual(['password'])
  })

  it('refuses a password holding the person\'s words, on the password', () => {
    const result = newPasswordSchema.safeParse({ email, password: 'Rossi-12345', confirm: 'Rossi-12345' })
    expect(result.error?.issues.map(issue => issue.path.join('.'))).toEqual(['password'])
  })

  it('refuses a repetition that differs, on the repetition', () => {
    const result = newPasswordSchema.safeParse({ email, password: 'Abcdefgh1-', confirm: 'Abcdefgh1!' })
    expect(result.error?.issues.map(issue => [issue.path.join('.'), issue.message])).toEqual([['confirm', 'The two passwords differ']])
  })

  it('keeps the form\'s other fields\' own rules', () => {
    const result = newPasswordSchema.safeParse({ email: 'not-an-email', password: 'Abcdefgh1-', confirm: 'Abcdefgh1-' })
    expect(result.error?.issues.map(issue => issue.path.join('.'))).toEqual(['email'])
  })
})

/**
 * The rules of a new password (an invitation's account, a reset), as Supabase Auth enforces them:
 * `minimum_password_length` and `password_requirements = "lower_upper_letters_digits_symbols"` in
 * supabase/config.toml, and the same settings in production (docs 13.4). The forms check them as
 * the friend types, so the server never refuses what the form let through: hence Supabase's own
 * character sets, ASCII only. An accented capital is no capital to it, and a space, `€` or `§` no
 * symbol. Signing in checks none of this: a password chosen before keeps working.
 *
 * Two rules are the forms' own. A maximum: Auth refuses a password over 72 bytes (bcrypt reads no
 * more), which accented letters or emoji reach before 72 characters, so the form says 64 and
 * counts the bytes too. And no piece of the friend's name or email, which is the first thing
 * someone who knows them would try; Auth cannot check it, and skipping it through the API only
 * weakens one's own account.
 */
import { z } from 'zod'

/** Supabase's minimum length. */
export const PASSWORD_MIN_LENGTH = 10
/** The forms' maximum, in characters. */
export const PASSWORD_MAX_LENGTH = 64
/** Auth's own maximum, in bytes of UTF-8: bcrypt's. */
const PASSWORD_MAX_BYTES = 72

/** The symbols Supabase counts, as its own error message lists them. */
const SYMBOLS = '!@#$%^&*()_+-=[]{};\'\\:"|<>?,./`~'

/** One rule: what the checklist says, and whether a password meets it, given the person's own words. */
export interface PasswordRule {
  id: 'length' | 'lower' | 'upper' | 'digit' | 'symbol' | 'personal'
  label: string
  test: (password: string, personal: readonly string[]) => boolean
}

/** Whether `password` holds one of `characters`. */
function hasOneOf(password: string, characters: string): boolean {
  return [...password].some(character => characters.includes(character))
}

/** Whether `password` fits between the minimum and both maximums. */
function fitsLength(password: string): boolean {
  return password.length >= PASSWORD_MIN_LENGTH
    && password.length <= PASSWORD_MAX_LENGTH
    && new TextEncoder().encode(password).length <= PASSWORD_MAX_BYTES
}

export const PASSWORD_RULES: readonly PasswordRule[] = [
  { id: 'length', label: `${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters`, test: fitsLength },
  { id: 'lower', label: 'Lowercase', test: password => /[a-z]/.test(password) },
  { id: 'upper', label: 'Uppercase', test: password => /[A-Z]/.test(password) },
  { id: 'digit', label: 'Number', test: password => /[0-9]/.test(password) },
  { id: 'symbol', label: 'Symbol', test: password => hasOneOf(password, SYMBOLS) },
  {
    id: 'personal',
    label: 'Not your name or email',
    test: (password, personal) => !personal.some(word => password.toLowerCase().includes(word)),
  },
]

/**
 * The words of a name or an email a password must not hold: their pieces of 4 letters or digits
 * or more, lowercased, from an email its part before the @ (`anna.rossi@…` → anna, rossi). Shorter
 * pieces would refuse ordinary words that happen to contain them.
 */
export function personalWords(...sources: (string | null | undefined)[]): string[] {
  const words = sources.flatMap((source) => {
    const text = (source ?? '').split('@')[0]!
    return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(piece => piece.length >= 4)
  })
  return [...new Set(words)]
}

/**
 * A form's schema with a new password and its repetition added to `shape` (the invitation's form
 * has the email too): the password meeting every rule, `personal` giving the person's own words
 * when the form is checked, the repetition the same.
 */
export function withNewPassword<Shape extends z.ZodRawShape>(shape: Shape, personal: () => readonly string[] = () => []) {
  return z.object({
    ...shape,
    password: z.string().refine(
      password => PASSWORD_RULES.every(rule => rule.test(password, personal())),
      'Meet every rule above',
    ),
    confirm: z.string(),
  }).refine(
    // TypeScript cannot see the two fields through the generic `Shape`; they are always there.
    (values) => {
      const { password, confirm } = values as { password: string, confirm: string }
      return password === confirm
    },
    { message: 'The two passwords differ', path: ['confirm'] },
  )
}

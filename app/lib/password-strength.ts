/**
 * How hard a new password is to guess, beside the rules it must meet (password.ts): zxcvbn-ts
 * estimates the guesses an attacker needs, recognising common passwords, words of English and
 * Italian, names, dates, sequences and keyboard patterns, which rules cannot. `Password2026!`
 * meets every rule and is still among the first an attacker tries. A hint only: it never stops a
 * form, the rules do.
 *
 * The dictionaries are a few megabytes, so they are imported on demand (a chunk of their own),
 * by the pages that choose a password and only there.
 */

/** What the meter shows: debole, discreta, forte. */
export type StrengthLevel = 'weak' | 'fair' | 'strong'

export interface Strength {
  /** zxcvbn's score, 0 to 4: how far the line under the field reaches. */
  score: number
  level: StrengthLevel
  /** What to change, in a few words: zxcvbn's warning, else its first suggestion; null when nothing to say. */
  hint: string | null
}

/**
 * zxcvbn's score (0 = too guessable … 4 = very unguessable) as the meter's three levels: strong
 * only at the top. Its 3 already passes words with a capital, digits and a symbol tacked on
 * (`ciaobella123A!`), the very pattern the rules nudge towards, so that is fair, and 2 and below,
 * `Password2026!` among them, weak.
 */
export function levelOf(score: number): StrengthLevel {
  if (score >= 4) return 'strong'
  return score === 3 ? 'fair' : 'weak'
}

/** Estimates a password, given the person's own words (name, email), which count as guessable. */
export type StrengthCheck = (password: string, personal: readonly string[]) => Strength

/** Loads zxcvbn-ts with its dictionaries (fetched once, then from the browser's cache); resolves to the function that estimates a password. */
export async function loadStrengthCheck(): Promise<StrengthCheck> {
  const [{ ZxcvbnFactory }, common, en, it] = await Promise.all([
    import('@zxcvbn-ts/core'),
    import('@zxcvbn-ts/language-common'),
    import('@zxcvbn-ts/language-en'),
    import('@zxcvbn-ts/language-it'),
  ])
  const zxcvbn = new ZxcvbnFactory({
    // The app's interface is in English: so are the hints.
    translations: en.translations,
    graphs: common.adjacencyGraphs,
    dictionary: { ...common.dictionary, ...en.dictionary, ...it.dictionary },
  })
  return (password, personal) => {
    const { score, feedback } = zxcvbn.check(password, [...personal])
    return { score, level: levelOf(score), hint: feedback.warning || feedback.suggestions[0] || null }
  }
}

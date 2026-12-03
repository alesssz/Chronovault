import { z } from 'zod'
import { optionalText, safeText } from './track'

/**
 * Validation of a profile's changes (PATCH /api/me). Limits mirror the
 * `profiles` table (supabase/migrations/…_profile_name_picture.sql,
 * …_profile_tagline_bio.sql).
 */

/** Longest name friends see. */
export const MAX_DISPLAY_NAME = 60
/** Longest tagline, the line under the name. */
export const MAX_TAGLINE = 80
/** Longest bio. */
export const MAX_BIO = 1000

/**
 * Body of PATCH /api/me, any of: the name friends see; the tagline under it
 * (one line) and the bio, each emptied to null; the uploaded picture's path
 * (`<userId>/<uuid>.webp` in the avatars bucket; null removes it). At least one.
 */
export const profileUpdateSchema = z.object({
  name: safeText().trim().min(1, 'Name is required').max(MAX_DISPLAY_NAME, `At most ${MAX_DISPLAY_NAME} characters`).optional(),
  tagline: safeText().trim().max(MAX_TAGLINE, `At most ${MAX_TAGLINE} characters`)
    .refine(v => !/[\r\n]/.test(v), 'One line only')
    .transform(v => (v === '' ? null : v)).nullable().optional(),
  bio: optionalText(MAX_BIO).optional(),
  picturePath: z.string().max(200).nullable().optional(),
}).refine(body => Object.values(body).some(value => value !== undefined), 'Nothing to change')

/** Validated body of PATCH /api/me. */
export type ProfileUpdate = z.output<typeof profileUpdateSchema>
/** What the client sends to PATCH /api/me. */
export type ProfileUpdateInput = z.input<typeof profileUpdateSchema>

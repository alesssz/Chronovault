/**
 * The pieces of lib/prepare-audio.ts the upload list and Replace audio show: which statuses
 * are steps still working, and the line saying what the WAV → FLAC step did.
 */
import { describe, expect, it } from 'vitest'
import { AUDIO_STEPS, conversionLabel, isAudioStep } from '~/lib/prepare-audio'

describe('isAudioStep', () => {
  it('is true for the working steps only', () => {
    for (const step of AUDIO_STEPS) expect(isAudioStep(step), step).toBe(true)
    for (const status of ['queued', 'idle', 'done', 'error']) expect(isAudioStep(status), status).toBe(false)
  })
})

describe('conversionLabel', () => {
  it('gives the sizes and the saving of a converted file', () => {
    expect(conversionLabel({ kind: 'flac', originalBytes: 70_000_000, flacBytes: 35_000_000 }))
      .toMatch(/^FLAC · lossless, verified bit for bit · .+ → .+ \(−50%\)$/)
  })

  it('says why a WAV was kept', () => {
    expect(conversionLabel({ kind: 'kept', reason: 'too many channels' })).toBe('Kept as WAV: too many channels')
  })
})

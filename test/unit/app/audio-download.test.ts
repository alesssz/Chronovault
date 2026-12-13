/**
 * A track's file downloaded whole into memory (app/lib/player/audio-download.ts): played from a
 * `blob:` address, refused beyond its size limit or when the storage says no, cancelled by its
 * signal, released on demand.
 */
import { describe, expect, it, vi } from 'vitest'
import { MAX_DOWNLOAD_BYTES, downloadAudio, releaseAudio } from '~/lib/player/audio-download'

/** A fetch answering `body` with `status`, and a declared size when given. */
function answering(body: string, status = 200, size?: number) {
  return vi.fn(async () => new Response(body, { status, headers: size === undefined ? {} : { 'content-length': String(size) } })) as unknown as typeof fetch
}

describe('downloadAudio', () => {
  it('holds the whole file at a blob: address, from the address it was given', async () => {
    const fetcher = answering('fLaC-bytes')
    const audio = await downloadAudio('https://audio/a', new AbortController().signal, fetcher)
    expect(fetcher).toHaveBeenCalledWith('https://audio/a', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(audio.url).toMatch(/^blob:/)
    expect(audio.size).toBe(10)
    releaseAudio(audio)
  })

  it('refuses what the storage refuses', async () => {
    await expect(downloadAudio('https://audio/a', new AbortController().signal, answering('', 403)))
      .rejects.toThrow('HTTP 403')
  })

  it('refuses a file larger than it holds, without reading it', async () => {
    await expect(downloadAudio('https://audio/a', new AbortController().signal, answering('x', 200, MAX_DOWNLOAD_BYTES + 1)))
      .rejects.toThrow('too large')
  })

  it('stops when its signal is cancelled', async () => {
    const abort = new AbortController()
    abort.abort()
    const fetcher = vi.fn(async (_src: string, init?: RequestInit) => {
      init?.signal?.throwIfAborted()
      return new Response('x')
    }) as unknown as typeof fetch
    await expect(downloadAudio('https://audio/a', abort.signal, fetcher)).rejects.toThrow()
  })
})

describe('releaseAudio', () => {
  it('frees a file, and does nothing without one', () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    releaseAudio({ url: 'blob:nodedata:1', size: 1 })
    expect(revoke).toHaveBeenCalledWith('blob:nodedata:1')
    releaseAudio(null)
    expect(revoke).toHaveBeenCalledTimes(1)
    revoke.mockRestore()
  })
})

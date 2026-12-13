/**
 * A track's audio file downloaded whole into memory, played from there through a `blob:` address.
 *
 * With the page hidden (the phone locked, another app in front), Chrome lets an audio element
 * download only while it plays: the next track's file, put in the element when the previous one
 * ends, would wait until the screen is on again, and playback stops between two tracks. A plain
 * request (fetch) is not held back, so the next track is downloaded ahead with one, and the
 * element plays it from memory: nothing left for it to download.
 *
 * The file is the same the element would stream: the same data, only earlier. A file larger than
 * MAX_DOWNLOAD_BYTES (a very long track) is not held in memory: it is streamed as before.
 */

/** Beyond this the file is streamed instead: a FLAC of about ten minutes. */
export const MAX_DOWNLOAD_BYTES = 120 * 1024 * 1024

/** A file in memory, at a `blob:` address until released. */
export interface DownloadedAudio {
  /** The `blob:` address the audio element plays. */
  url: string
  /** Its size in bytes. */
  size: number
}

/**
 * Downloads `src` whole; `signal` cancels it (a skip, another track). Rejects when the storage
 * refuses, the network fails, it is cancelled or the file is too large to hold.
 */
export async function downloadAudio(src: string, signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<DownloadedAudio> {
  const response = await fetcher(src, { signal })
  if (!response.ok) throw new Error(`Audio download refused (HTTP ${response.status})`)
  const declared = Number(response.headers.get('content-length'))
  if (declared > MAX_DOWNLOAD_BYTES) {
    // Not read: the body is left to the network stack, which drops it.
    void response.body?.cancel()
    throw new Error(`Audio too large to hold in memory (${declared} bytes)`)
  }
  const blob = await response.blob()
  return { url: URL.createObjectURL(blob), size: blob.size }
}

/** Frees a downloaded file: its address stops working. */
export function releaseAudio(audio: DownloadedAudio | null): void {
  if (audio) URL.revokeObjectURL(audio.url)
}

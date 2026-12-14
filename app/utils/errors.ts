/**
 * Human-readable message from any error: API errors (`data.message`),
 * standard JS errors or unknown values. Used for toasts and inline errors.
 */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (error && typeof error === 'object') {
    // $fetch errors carry the server response in `data` (our API: { message }).
    const data = (error as { data?: { message?: unknown } }).data
    if (data && typeof data.message === 'string' && data.message) return data.message
    // Any Error (network, browser API…).
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message) return message
  }
  if (typeof error === 'string' && error) return error
  return fallback
}

/**
 * HTTP status of a failed API call, or undefined for anything else
 * (network, browser errors).
 * Lets a caller react to one status, e.g. 409 "voting is closed".
 */
export function getErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object') return undefined
  // Both spellings: ofetch errors carry `statusCode`, fetch-like ones `status`.
  const { statusCode, status } = error as { statusCode?: unknown, status?: unknown }
  if (typeof statusCode === 'number') return statusCode
  return typeof status === 'number' ? status : undefined
}

/**
 * The request never got an answer: no network, or the system took it away (Android does, a few
 * minutes after the screen goes off, to save battery). An answer of any status is not one, nor is
 * a cancelled request.
 */
export function isNetworkError(error: unknown): boolean {
  if (getErrorStatus(error) !== undefined || isAbort(error) || isAbort((error as { cause?: unknown } | null)?.cause)) return false
  // fetch rejects with a TypeError ("Failed to fetch"); ofetch wraps it in a FetchError without a response.
  return error instanceof TypeError || (error instanceof Error && error.name === 'FetchError')
}

/** A request cancelled on purpose (an AbortController): ofetch keeps the AbortError as its error's cause. */
function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

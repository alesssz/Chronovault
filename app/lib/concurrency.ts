/**
 * Many requests, a few at a time: the library's bulk actions (Mark final,
 * Delete on a selection) and the metadata import send one request per track,
 * and a selection can hold the whole library. All at once, a few hundred
 * would queue in the browser and hit the server and the database together;
 * a few in flight finish about as soon, since the server is the bottleneck.
 */

/** Requests a bulk action keeps in flight. */
export const PARALLEL_REQUESTS = 5

/**
 * `Promise.allSettled(items.map(fn))` with at most `limit` calls running at
 * once: one result per item, in the items' order, each fulfilled or rejected
 * on its own (one failure does not stop the others).
 */
export async function mapSettled<T, R>(
  items: readonly T[],
  fn: (item: T) => Promise<R>,
  limit = PARALLEL_REQUESTS,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = Array.from({ length: items.length })
  let next = 0
  // Each worker takes the next item as soon as its own call ends.
  const worker = async () => {
    while (next < items.length) {
      const index = next++
      try {
        results[index] = { status: 'fulfilled', value: await fn(items[index]!) }
      }
      catch (reason) {
        results[index] = { status: 'rejected', reason }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

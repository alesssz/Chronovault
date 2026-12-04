/**
 * Bulk requests a few at a time (app/lib/concurrency.ts): never more than the
 * limit in flight, every item done once, results in the items' order, and a
 * failure kept to its own item.
 */
import { describe, expect, it } from 'vitest'
import { mapSettled, PARALLEL_REQUESTS } from '~/lib/concurrency'

/** A call that answers within a few milliseconds (every fourth item fails), counting how many run at once. */
function tracked() {
  let running = 0
  let most = 0
  const calls: number[] = []
  const fn = async (item: number) => {
    calls.push(item)
    running++
    most = Math.max(most, running)
    // Uneven lengths: later items can finish before earlier ones.
    await new Promise(resolve => setTimeout(resolve, (item % 3) + 1))
    running--
    if (item % 4 === 3) throw new Error(`no ${item}`)
    return item * 10
  }
  return { fn, calls, most: () => most }
}

describe('mapSettled', () => {
  it('keeps at most the limit in flight, and calls each item once', async () => {
    const items = Array.from({ length: 23 }, (_, i) => i)
    const { fn, calls, most } = tracked()

    await mapSettled(items, fn)

    expect(most()).toBe(PARALLEL_REQUESTS)
    expect([...calls].sort((a, b) => a - b)).toEqual(items)
  })

  it('answers in the items\' order, each failure on its own item', async () => {
    const { fn } = tracked()

    const results = await mapSettled([0, 1, 2, 3, 4], fn, 2)

    expect(results.map(r => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled', 'rejected', 'fulfilled'])
    expect(results[1]).toEqual({ status: 'fulfilled', value: 10 })
    expect(results[3]).toMatchObject({ status: 'rejected', reason: new Error('no 3') })
  })

  it('starts no more calls than there are items, and handles none', async () => {
    const { fn, most } = tracked()

    expect(await mapSettled([0, 1], fn, 10)).toHaveLength(2)
    expect(most()).toBe(2)
    expect(await mapSettled([], fn)).toEqual([])
  })
})

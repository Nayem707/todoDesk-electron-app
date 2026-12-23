/**
 * Run async work with a concurrency cap. Stops scheduling when signal aborts.
 * @template T, R
 * @param {T[]} items
 * @param {number} concurrency
 * @param {(item: T, index: number) => Promise<R>} worker
 * @param {AbortSignal} [signal]
 * @returns {Promise<R[]>}
 */
export async function mapPool(items, concurrency, worker, signal) {
  const limit = Math.max(1, Math.min(concurrency || 4, 8));
  const results = new Array(items.length);
  let next = 0;

  async function run() {
    while (next < items.length) {
      if (signal?.aborted) {
        return;
      }
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

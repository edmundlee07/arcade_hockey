/**
 * Slow work is written as generators that stop for breath every few thousandths
 * of a second, so that it can be spread over many frames without a stutter.
 * This does all of one at once, for when there is no time to wait.
 */
export function atOnce<T>(work: Generator<void, T>): T {
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

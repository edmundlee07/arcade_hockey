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

let limit = Infinity;
let [made, missed] = [0, false];
/** Whether there is time to make a picture that isn't there yet. There always is, except while `sparing`. */
export const spare = (): boolean => limit === Infinity || (!missed && (!made++ || performance.now() < limit)) || ((missed = true), false);

/**
 * Draws something only to have the pictures in it made, one or more of them
 * before the clock says `until`. False if some are still missing.
 */
export function sparing(until: number, draw: () => void): boolean {
  [limit, made, missed] = [until, 0, false];
  try {
    draw();
  } finally {
    limit = Infinity;
  }
  return !missed;
}

let blank: HTMLCanvasElement | null = null;
/** What to draw instead of a picture there was no time for. */
export const nothing = (): HTMLCanvasElement => {
  if (!blank) {
    blank = document.createElement('canvas');
    blank.width = blank.height = 1;
  }
  return blank;
};

import type { Line } from './booth';

/** Seconds to read one letter. */
const PACE = 0.062;

/** Shows the commentary one line at a time, long enough to read. */
export class Captions {
  on = true;
  now: Line | null = null;
  private left = 0;

  /** Shows it, unless something at least as important is up. Only a shout cuts off a shout. */
  say(line: Line): void {
    if (!this.on || (this.now && (line.weight < this.now.weight || (line.weight === this.now.weight && line.weight < 3)))) return;
    this.now = line;
    this.left = 0.7 + line.text.length * PACE;
  }

  /** Once a frame. Goes on to the reply once a line has been read. */
  update(dt: number): void {
    if (!this.now) return;
    this.left -= dt;
    if (this.left > 0) return;
    const { then } = this.now;
    this.now = null;
    if (then) this.say(then);
  }

  clear(): void {
    this.now = null;
  }
}

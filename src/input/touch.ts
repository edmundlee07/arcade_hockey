import type { Circle, Pads } from '../render/layout';
import type { Input } from '../sim/types';

/** Smallest drag that counts, as a share of the stick's size. */
const DEAD = 0.2;

/**
 * Thumb controls. The left half of the screen is a stick that appears under
 * the thumb. The right half is two buttons, and whichever is nearer wins, so
 * nobody has to look down to hit one.
 */
export class Touch {
  /** Where the stick is, and how far the thumb has moved it (-1 to 1). */
  readonly stick = { x: 0, y: 0, dx: 0, dy: 0, id: -1 };
  private readonly fingers = new Map<number, 1 | 2>();
  private readonly tapped = { 1: false, 2: false };

  down(id: number, x: number, y: number, pads: Pads, half: number): void {
    if (x < half) {
      if (this.stick.id >= 0) return;
      Object.assign(this.stick, { id, x, y, dx: 0, dy: 0 });
      return;
    }
    const button = near(pads.b1, x, y) < near(pads.b2, x, y) ? 1 : 2;
    this.fingers.set(id, button);
    this.tapped[button] = true;
  }

  move(id: number, x: number, y: number, pads: Pads): void {
    const s = this.stick;
    if (id === s.id) {
      const reach = pads.stick.r;
      let dx = x - s.x;
      let dy = y - s.y;
      const far = Math.hypot(dx, dy);
      // Drag the stick along, so turning round never needs a long swipe.
      if (far > reach) {
        s.x += dx * (1 - reach / far);
        s.y += dy * (1 - reach / far);
        dx *= reach / far;
        dy *= reach / far;
      }
      s.dx = dx / reach;
      s.dy = dy / reach;
    } else if (this.fingers.has(id)) {
      // Rolling the thumb from one button to the other works too.
      const button = near(pads.b1, x, y) < near(pads.b2, x, y) ? 1 : 2;
      if (button !== this.fingers.get(id)) this.tapped[button] = true;
      this.fingers.set(id, button);
    }
  }

  up(id: number): void {
    if (id === this.stick.id) Object.assign(this.stick, { id: -1, dx: 0, dy: 0 });
    this.fingers.delete(id);
  }

  clear(): void {
    Object.assign(this.stick, { id: -1, dx: 0, dy: 0 });
    this.fingers.clear();
    this.endStep();
  }

  holding(button: 1 | 2): boolean {
    if (this.tapped[button]) return true;
    for (const b of this.fingers.values()) if (b === button) return true;
    return false;
  }

  /** Adds the thumbs to whatever the keyboard is doing. Skating is all or nothing, like the keys. */
  read(out: Input): void {
    const { dx, dy } = this.stick;
    const far = Math.hypot(dx, dy);
    if (far > DEAD) {
      out.x = dx / far;
      out.y = dy / far;
    }
    out.b1 ||= this.holding(1);
    out.b2 ||= this.holding(2);
  }

  endStep(): void {
    this.tapped[1] = this.tapped[2] = false;
  }
}

const near = (c: Circle, x: number, y: number): number => Math.hypot(c.x - x, c.y - y) - c.r;

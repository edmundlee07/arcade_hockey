import type { Input } from '../sim/types';

/** Whose letters to show. Anything unknown is treated as the most common kind. */
export type Brand = 'xbox' | 'playstation' | 'nintendo';

/** What is printed on the buttons: pass, shoot, switch player, pause, and yes in a menu. */
export const PADS: Record<Brand, {
  b1: string; b2: string; b3: string; pause: string; pick: string;
  /** Colours of those first three. */
  colors: readonly [string, string, string];
}> = {
  xbox: { b1: 'A', b2: 'B', b3: 'X', pause: 'THE MENU BUTTON', pick: 'A', colors: ['#38a048', '#c83040', '#2f6cc8'] },
  playstation: { b1: 'X', b2: 'O', b3: 'SQUARE', pause: 'THE OPTIONS BUTTON', pick: 'X', colors: ['#4878d8', '#d04858', '#b8569c'] },
  nintendo: { b1: 'B', b2: 'A', b3: 'Y', pause: 'THE PLUS BUTTON', pick: 'A', colors: ['#585c6c', '#585c6c', '#585c6c'] },
};

export type PadPress = 'up' | 'down' | 'left' | 'right' | 'yes' | 'no' | 'start';

/** The parts of a controller this needs, so that it can be tested without one. */
interface Pad {
  readonly id: string;
  readonly index: number;
  readonly connected: boolean;
  readonly axes: readonly number[];
  readonly buttons: readonly { pressed: boolean; value: number }[];
  readonly vibrationActuator?: { playEffect?: (kind: 'dual-rumble', how: object) => Promise<unknown> } | null;
}

/** How far a stick has to lean before it counts, and how far back before it stops. Old sticks wander. */
const LEAN = 0.4;
const REST = 0.28;
/** Seconds a direction is held in a menu before it repeats, and between repeats. */
const WAIT = 0.42;
const AGAIN = 0.13;
/** Where the usual layout has things. */
const B = { bottom: 0, right: 1, left: 2, top: 3, lb: 4, rb: 5, lt: 6, rt: 7, start: 9, up: 12, down: 13, west: 14, east: 15 } as const;

export function brandOf(id: string): Brand {
  if (/054c|playstation|dualshock|dualsense|^wireless controller/i.test(id)) return 'playstation';
  if (/057e|nintendo|joy-?con|switch|^pro controller/i.test(id)) return 'nintendo';
  return 'xbox';
}

const list = (): readonly (Pad | null)[] => {
  try {
    return (navigator.getGamepads?.() ?? []) as unknown as (Pad | null)[];
  } catch {
    // Some pages that games are embedded in don't allow it.
    return [];
  }
};

/** Every controller plugged in or paired. Whoever picks one up is playing. */
export class Gamepads {
  /** The one used last. */
  brand: Brand = 'xbox';
  readonly held = { b1: false, b2: false, b3: false };
  private readonly tapped = { b1: false, b2: false, b3: false };
  private x = 0;
  private y = 0;
  private leaning = false;
  private last: Pad | null = null;
  /** The buttons that were down a moment ago on each. */
  private readonly before = new Map<number, Set<number>>();
  private way: PadPress | null = null;
  private repeat = 0;

  constructor(private readonly onPress: (press: PadPress) => void, private readonly read_: () => readonly (Pad | null)[] = list) {}

  /** Call every frame. Controllers don't say when they change, so they have to be asked. */
  poll(dt: number): void {
    const pads = this.read_();
    this.x = this.y = 0;
    this.held.b1 = this.held.b2 = this.held.b3 = false;
    const presses: PadPress[] = [];
    for (const pad of pads) {
      if (!pad?.connected) continue;
      const down = new Set<number>();
      pad.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.5) down.add(i); });
      const was = this.before.get(pad.index) ?? new Set<number>();
      this.before.set(pad.index, down);
      const fresh = (...which: number[]) => which.some((i) => down.has(i) && !was.has(i));
      const on = (...which: number[]) => which.some((i) => down.has(i));

      let [x, y] = [pad.axes[0] ?? 0, pad.axes[1] ?? 0];
      const far = Math.hypot(x, y);
      const leaning = far > (this.leaning && this.last?.index === pad.index ? REST : LEAN);
      if (!leaning) x = y = 0;
      const [dx, dy] = [(on(B.east) ? 1 : 0) - (on(B.west) ? 1 : 0), (on(B.down) ? 1 : 0) - (on(B.up) ? 1 : 0)];
      if (dx || dy) [x, y] = [dx, dy];
      if (!x && !y && !down.size) continue;

      this.last = pad;
      this.brand = brandOf(pad.id);
      this.leaning = leaning;
      this.x = x;
      this.y = y;
      // Pass with the bottom button, shoot with the one on the right, and switch player with the other two or the left bumper. The triggers pass and shoot as well.
      const [pass, shoot, swap] = [[B.bottom, B.lt], [B.right, B.rb, B.rt], [B.left, B.top, B.lb]] as const;
      this.held.b1 ||= on(...pass);
      this.held.b2 ||= on(...shoot);
      this.held.b3 ||= on(...swap);
      if (fresh(...pass)) this.tapped.b1 = true;
      if (fresh(...shoot)) this.tapped.b2 = true;
      if (fresh(...swap)) this.tapped.b3 = true;
      // Nintendo says yes with the button on the right.
      const [yes, no] = this.brand === 'nintendo' ? [B.right, B.bottom] : [B.bottom, B.right];
      if (fresh(B.start)) presses.push('start');
      if (fresh(yes)) presses.push('yes');
      if (fresh(no)) presses.push('no');
    }
    if (!this.x && !this.y) this.leaning = false;
    this.steer(dt, presses);
    for (const press of presses) this.onPress(press);
  }

  /** Turns leaning on the stick into single steps for menus. */
  private steer(dt: number, presses: PadPress[]): void {
    const { x, y } = this;
    const way = !x && !y ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
    this.repeat -= dt;
    if (way && (way !== this.way || this.repeat <= 0)) {
      this.repeat = way === this.way ? AGAIN : WAIT;
      presses.push(way);
    }
    this.way = way;
  }

  /** Adds the controller to whatever else is being pressed. Skating is all or nothing, like the keys. */
  read(out: Input): void {
    const far = Math.hypot(this.x, this.y);
    if (far) {
      out.x = this.x / far;
      out.y = this.y / far;
    }
    out.b1 ||= this.held.b1 || this.tapped.b1;
    out.b2 ||= this.held.b2 || this.tapped.b2;
    out.b3 ||= this.held.b3 || this.tapped.b3;
  }

  /** Call after each simulation step has read it. */
  endStep(): void {
    this.tapped.b1 = this.tapped.b2 = this.tapped.b3 = false;
  }

  /** Shakes the one in use, where the browser and the controller can. */
  rumble(ms: number, strength: number): void {
    try {
      this.last?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.7 }).catch(() => {});
    } catch { /* Not this one. */ }
  }
}

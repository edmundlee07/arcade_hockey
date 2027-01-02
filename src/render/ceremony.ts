import type { Kit } from '../data/teams';
import { CENTER_X, CENTER_Y, clamp } from '../sim/rink';
import type { Star } from '../sim/stars';
import type { Side } from '../sim/types';
import type { Camera } from './camera';
import { paperFor } from './effects';
import type { Effects } from './effects';
import { BODY, CLASP, Glory, Pose, Save } from './figure';
import { handOf, Mood } from './outfit';
import type { Show } from './show';
import type { Stage } from './stage';

/** The scenes before and after a match. */
export type SceneKind = 'cup' | 'home' | 'away' | 'mob' | 'shake' | 'lift' | 'lap' | 'banner' | 'stars';
/** Before any match with an organ and a crowd: both teams under the spotlights, visitors first. */
export const LINEUPS: readonly SceneKind[] = ['away', 'home'];
/** And after it. */
export const STARS: readonly SceneKind[] = ['stars'];
/** A Cup Final has more, in this order. */
export const OPENING: readonly SceneKind[] = ['cup', ...LINEUPS];
export const HONOURS: readonly SceneKind[] = ['mob', 'shake', 'lift', 'lap', 'banner'];
/** The computer's team only gets a short one. */
export const THEIRS: readonly SceneKind[] = ['shake', 'lift'];
export const LASTS: Record<SceneKind, number> = { cup: 3.4, home: 2.9, away: 2.6, mob: 3.6, shake: 6.7, lift: 5.4, lap: 4.8, banner: 5.6, stars: 6 };
/** When each spotlight comes on, in seconds. */
export const LIT: Partial<Record<SceneKind, readonly number[]>> = { home: [0.3, 0.62, 0.94, 1.26], away: [0.3, 0.62, 0.94, 1.26], stars: [0.45, 1.5, 2.55] };
/** Where everybody in a starting line-up stands across the ice, the goalie last. */
export const ROW = [-43.5, -14.5, 14.5, 48] as const;
/** And the three stars: the third, the second and the first. */
export const STEPS = [[-33, -6], [33, -6], [0, 6]] as const;

export interface Scene {
  readonly kind: SceneKind;
  /** Whose cup it is, and whether the person playing has won it. */
  readonly winner: Side;
  readonly mine: boolean;
  /** The three best players, best first. */
  readonly stars?: readonly Star[];
  age: number;
}

/** The moment the cup goes up. */
export const LIFTED = 2.35;
const REACHED = 1.35;
const TAKEN = 1.75;
/** How high it stands on its table, is held in front, and is held up. */
const [TABLE, LOW, HIGH] = [17.5, 24, 48.8];
const FRONT = Math.PI / 2;

const ease = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const between = (a: number, b: number, t: number): number => a + (b - a) * ease(t);

/**
 * The handshake line. The two teams stop seven times, and each time everybody
 * who has somebody in front of them shakes their hand, until everyone has met
 * everyone. In seconds: the first handshake, one to the next, and how long they
 * hold on. `gap` is between team mates, and `turn` how far they turn to each other.
 */
const LINE = { first: 0.5, beat: 0.86, hold: 0.44, gap: 30, turn: 0.42 } as const;
/** How far everybody is from where their hands meet: along the line, and to the side. */
const [BEFORE, BESIDE] = [[CLASP[0], -CLASP[1]], [CLASP[1], CLASP[0]]].map(([c, n]) => (c! * Math.cos(LINE.turn) + n! * Math.sin(LINE.turn)) * BODY) as [number, number];
/** When each of the handshakes begins. */
export const SHAKES: readonly number[] = Array.from({ length: 7 }, (_, i) => LINE.first + i * LINE.beat);
/** The steps of `GREETS` while they hold on: up and down, twice. */
const PUMPS = [4, 5, 4, 6, 4, 5, 4, 6, 4] as const;

/** Where somebody in the handshake line is, `who` being their place in it. `met` is who they are shaking hands with, or -1. */
export function inLine(winner: boolean, who: number, age: number): { x: number; y: number; angle: number; step: number; met: number } {
  const { first, beat, hold, gap, turn } = LINE;
  const now = Math.floor((age - first) / beat);
  /** Since the last handshake began. */
  const t = age - first - now * beat;
  const facing = (stop: number): boolean => stop >= 0 && stop - who >= 0 && stop - who < 4;
  // They let go before they move, and have stopped before they take hold.
  const going = ease((t - hold - 0.06) / (beat - hold - 0.1));
  const reach = Math.max(facing(now) ? 1 - Math.max(0, t - hold) / 0.14 : 0, facing(now + 1) ? 1 - (beat - t) / 0.2 : 0, 0);
  const holding = facing(now) && t < hold;
  const way = winner ? 1 : -1;
  return {
    x: way * ((now + going) * gap * 0.5 - who * gap - BEFORE),
    y: -way * BESIDE,
    angle: (winner ? 0 : Math.PI) + turn * (holding ? 1 : ease(reach)),
    step: holding ? PUMPS[Math.min(PUMPS.length - 1, Math.floor((t / hold) * PUMPS.length))]! : Math.min(3, Math.floor(reach * 4)),
    met: holding ? now - who : -1,
  };
}

/** Puts everybody in their places for each scene, and points the camera. */
export class Ceremony {
  /** Steps of the stride for whoever is skating. */
  private readonly rnd = Array.from({ length: 12 }, (_, i) => ((i * 7919 + 13) % 97) / 97);

  constructor(private readonly stage: Stage, private readonly cam: Camera, private readonly effects: Effects, private readonly show: Show) {}

  /** A cup on the ice, on its table, or in the air. */
  cup(x: number, y: number, z: number, angle = FRONT): void {
    this.stage.add(this.stage.figures.glory.cup, 2, 0, x, y, z, angle, { size: 1.1, onIce: z < 40 });
  }

  /** Somebody holding the cup up. */
  hero(kits: readonly [Kit, Kit], side: Side, x: number, y: number, angle: number, stride = -1): void {
    this.skater(kits, side, 0, Glory.Lift, x, y, angle, stride);
    this.cup(x + Math.cos(angle) * 2.6, y + Math.sin(angle) * 2.6, HIGH + (stride < 0 ? 0 : -1), angle);
  }

  skater(kits: readonly [Kit, Kit], side: Side, who: number, way: number, x: number, y: number, angle: number, stride = -1, z = 0): void {
    const mood = way === Glory.Easy ? Mood.Calm : Mood.Shout;
    this.stage.add(this.stage.figures.champion(way, stride), side, who, x, y, z, angle, { size: BODY, mood, hand: handOf(kits[side], who) });
  }

  act(scene: Scene, dt: number, kits: readonly [Kit, Kit], calm: boolean): void {
    const { stage, effects } = this;
    const { figures } = stage;
    const { age, winner, kind } = scene;
    const kit = kits[winner];
    const bounce = (i: number) => (calm ? 0 : Math.abs(Math.sin(age * 6.5 + i * 1.1)) * 4);
    const paper = paperFor(kit);
    const rain = (x: number, y: number, rate: number) => {
      if (scene.mine && !calm && Math.random() < dt * rate) effects.shower(x, y, paper);
    };
    const table = () => {
      stage.add(figures.glory.table, 2, 0, CENTER_X, CENTER_Y, 0, 0);
      for (const dir of [-1, 1]) stage.add(figures.standing, 2, dir > 0 ? 1 : 2, CENTER_X + dir * 36, CENTER_Y - 12, 0, FRONT - dir * 0.3);
    };

    /** One spotlight, from `since`. They flicker as they warm up. */
    const light = (i: number, x: number, y: number, size: number, since = 0) => {
      const t = calm ? 1 : age - since;
      stage.spots.set([x, y, size, t <= 0 ? 0 : t < 0.05 ? 0.7 : t < 0.1 ? 0.25 : Math.min(1, t * 4)], i * 4);
    };

    if (kind === 'cup') {
      stage.dark = 0.85;
      light(0, CENTER_X, CENTER_Y, 27);
      table();
      this.cup(CENTER_X, CENTER_Y, TABLE);
      this.glint(age, calm);
    } else if (kind === 'home' || kind === 'away') {
      const side = kind === 'home' ? 0 : 1;
      stage.dark = 1;
      ROW.forEach((dx, i) => {
        const [x, y] = [CENTER_X + dx, CENTER_Y + (i % 2) * 3];
        light(i, x, y, i < 3 ? 18 : 21, LIT[kind]![i]);
        if (i < 3) stage.add(figures.skater(Pose.Rest), side, i, x, y, 0, FRONT, { size: BODY, mood: Mood.Grit, hand: handOf(kits[side], i) });
        else stage.add(figures.goalie(Save.Tall), side, 3, x, y, 0, FRONT, { size: BODY });
      });
    } else if (kind === 'stars') {
      stage.dark = 1;
      STEPS.forEach(([dx, dy], i) => {
        const star = scene.stars?.[2 - i];
        if (!star) return;
        const since = LIT.stars![i]!;
        const [x, y] = [CENTER_X + dx, CENTER_Y + dy];
        light(i, x, y, 21, since);
        // They look up when it is their turn, and wave to everybody.
        const on = calm || age > since + 0.25;
        const angle = FRONT - dx * 0.006;
        if (star.who === 3) stage.add(figures.goalie(on ? Save.Raise : Save.Tall), star.side, 3, x, y, 0, angle, { size: BODY });
        else stage.add(figures.skater(on ? Pose.Cheer : Pose.Rest), star.side, star.who, x, y, 0, angle, { size: BODY, mood: on ? Mood.Shout : Mood.Calm, hand: handOf(kits[star.side], star.who) });
      });
      if (age > LIT.stars![2]!) rain(CENTER_X, CENTER_Y, 26);
    } else if (kind === 'shake') {
      for (const side of [0, 1] as const) for (let who = 0; who < 4; who++) {
        const { x, y, angle, step } = inLine(side === winner, who, age);
        // Everybody gives their right hand, whichever way they shoot.
        if (who < 3) stage.add(figures.glory.greeters[0][step]!, side, who, CENTER_X + x, CENTER_Y + y, 0, angle, { size: BODY });
        else stage.add(figures.glory.greeters[1][step]!, side, 3, CENTER_X + x, CENTER_Y + y, 0, angle, { size: BODY });
      }
    } else if (kind === 'mob') {
      // Everybody piles in, and everything they were holding goes up in the air.
      for (let i = 0; i < 3; i++) {
        const a = FRONT + (i - 1) * 2.1;
        const r = between(60, 12, age / 0.55);
        this.skater(kits, winner, i, Glory.Joy, CENTER_X + Math.cos(a) * r, CENTER_Y - Math.sin(a) * r * 0.8, a + (age < 0.5 ? Math.PI : Math.PI * 0.75), -1, bounce(i));
      }
      const late = between(150, 24, age / 1.7);
      stage.add(figures.goalie(Save.Tall), winner, 3, CENTER_X + late, CENTER_Y - 14, 0, Math.PI * 0.8, { size: BODY });
      for (let i = 0; i < 8; i++) {
        const [a, b] = [this.rnd[i]!, this.rnd[(i + 5) % 12]!];
        const t = age - 0.15 - b * 0.2;
        if (t < 0) continue;
        const up = 26 + (105 + a * 45) * t - 78 * t * t;
        const [x, y] = [CENTER_X + (a - 0.5) * (30 + Math.min(t, 1.8) * 65), CENTER_Y + (b - 0.55) * (20 + Math.min(t, 1.8) * 50)];
        // Three sticks and the gloves.
        if (i < 3) stage.add(figures.glory.sticks[up > 0 ? Math.floor(t * 9 + i) % 4 : 0]!, 2, 0, x, y, Math.max(0.6, up), i * 2 + (up > 0 ? t * 7 : 9), { size: BODY });
        else stage.add(figures.glory.gloves[up > 0 ? Math.floor(t * 8 + i) % 4 : 0]!, winner, 0, x, y, Math.max(0.6, up), i * 2 + (up > 0 ? t * 6 : 4), { size: BODY });
      }
      for (const [i, x] of [[0, -92], [1, 104]] as const) stage.add(figures.skater(Pose.Slump), winner === 0 ? 1 : 0, i, CENTER_X + x, CENTER_Y - 96, 0, FRONT, { size: BODY, mood: Mood.Hurt });
      rain(CENTER_X, CENTER_Y, 40);
    } else if (kind === 'lift') {
      table();
      // Round behind the officials.
      const x = between(CENTER_X - 80, CENTER_X, age / REACHED);
      const y = between(CENTER_Y - 100, CENTER_Y - 13, age / REACHED);
      const skating = age < REACHED;
      const up = ease((age - TAKEN) / (LIFTED - TAKEN));
      const way = age < REACHED + 0.1 ? Glory.Easy : up < 0.45 ? Glory.Hold : Glory.Lift;
      this.skater(kits, winner, 0, way, x, y, skating ? 0.82 : FRONT, skating ? age * 1.3 : -1);
      const own = age >= TAKEN;
      this.cup(CENTER_X, own ? between(CENTER_Y - 4, y + 2.6, up) : CENTER_Y, own ? (up < 0.45 ? between(LOW, LOW + 8, up / 0.45) : between(LOW + 8, HIGH, (up - 0.45) / 0.55)) : TABLE);
      const glad = age > LIFTED - 0.15;
      for (const [i, dx, dy] of [[1, -62, -30], [2, 62, -30]] as const) this.skater(kits, winner, i, glad ? Glory.Joy : Glory.Easy, CENTER_X + dx, CENTER_Y + dy, FRONT - dx * 0.006, -1, glad ? bounce(i) : 0);
      if (glad) rain(CENTER_X, CENTER_Y, 45);
      else this.glint(age, calm);
    } else if (kind === 'lap') {
      const y = CENTER_Y + 175 - age * 62;
      const x = CENTER_X + 138;
      this.hero(kits, winner, x, y, -FRONT, age * 0.85);
      this.skater(kits, winner, 1, Glory.Joy, x - 24, y + 36, -FRONT, age * 0.9 + 0.4);
      this.skater(kits, winner, 2, Glory.Joy, x + 7, y + 58, -FRONT, age * 0.9 + 0.15);
      stage.add(figures.goalie(Save.Tall), winner, 3, x - 20, y + 90, 0, -FRONT, { size: BODY });
      if (dt > 0) effects.spray(x, y + 6, 0, 30, 1);
      rain(x, y, 40);
    } else {
      this.hero(kits, winner, CENTER_X, CENTER_Y + 8, FRONT);
      for (const [i, dx] of [[1, -29], [2, 29]] as const) this.skater(kits, winner, i, Glory.Joy, CENTER_X + dx, CENTER_Y - 6, FRONT - dx * 0.008, -1, bounce(i) * 0.6);
      stage.add(figures.goalie(Save.Tall), winner, 3, CENTER_X + 56, CENTER_Y - 18, 0, FRONT + 0.3, { size: BODY });
      rain(CENTER_X, CENTER_Y, 40);
    }
  }

  /** Light catching the silver. */
  private glint(age: number, calm: boolean): void {
    const t = (age % 1.3) / 0.45;
    if (calm || t > 1) return;
    const n = Math.floor(age / 1.3) % 3;
    const size = Math.sin(t * Math.PI);
    const [x, z] = [CENTER_X + [-3, 3.4, -1][n]!, TABLE + [15, 12, 18][n]!];
    for (let i = -3; i <= 3; i++) for (const [dx, dz] of [[i, 0], [0, i]]) this.stage.bits.dot(x + dx! * size, CENTER_Y + 7, z + dz! * size, (4 - Math.abs(i)) * 0.16, [1, 1, 1], 1);
  }

  /** `beside` leaves the left side of the picture free. */
  look(scene: Scene, calm: boolean, beside: boolean): void {
    const { cam } = this;
    const { kind } = scene;
    const age = calm ? 1 : scene.age;
    /** Far enough back to fit so much either side of the middle. */
    const fit = (tall: number, across: number) => Math.max(tall, (across * cam.height) / cam.width);
    if (kind === 'cup') {
      const tall = fit(34 - age * 2.2, 25);
      return cam.closeup({ x: CENTER_X, y: CENTER_Y, z: 25 + tall * 0.14, tall, pitch: 0.12, yaw: -0.55 + age * 0.2 });
    }
    if (kind === 'home' || kind === 'away') {
      const tall = fit(43, 59);
      const way = kind === 'home' ? 1 : -1;
      return cam.closeup({ x: CENTER_X + 2 + way * (5 - age * 3.4), y: CENTER_Y, z: 27 - tall * 0.16, tall, pitch: 0.1, yaw: way * (0.32 - age * 0.12) });
    }
    if (kind === 'stars') return cam.closeup({ x: CENTER_X, y: CENTER_Y, z: 24, tall: fit(50 - age * 0.8, 50), pitch: 0.12, yaw: -0.14 + age * 0.045 });
    if (kind === 'shake') {
      // From where nobody is in front of the hands, and closer for the two goalies at the end.
      const near = ease(age / LASTS.shake);
      return cam.closeup({ x: CENTER_X, y: CENTER_Y, z: 26, tall: fit(41 - near * 5, 40 - near * 10), pitch: 0.2, yaw: 0.34 + near * 0.16 });
    }
    if (kind === 'mob') return cam.closeup({ x: CENTER_X, y: CENTER_Y, z: 34, tall: fit(64 - age * 4, 44), pitch: 0.2, yaw: -0.4 + age * 0.16 });
    if (kind === 'lift') {
      const near = ease((age - 1.2) / 1.6);
      const tall = fit(62 - near * (scene.mine ? 20 : 14), 60 - near * 22);
      return cam.closeup({ x: CENTER_X, y: CENTER_Y - 6, z: 27 + near * 9, tall, pitch: 0.13, yaw: 0.3 - age * 0.09 });
    }
    if (kind === 'lap') {
      return cam.closeup({ x: CENTER_X + 131, y: CENTER_Y + 175 - scene.age * 62 + 20, z: 31, tall: fit(46, 40), pitch: 0.12, yaw: 2.45 - age * 0.1 });
    }
    const tall = fit(beside ? 54 : 60, 50);
    const wide = (tall * cam.width) / cam.height;
    cam.closeup({ x: CENTER_X + (beside ? 10 - wide * 0.46 : 10), y: CENTER_Y, z: beside ? 32 : 30 + tall * 0.46, tall, pitch: 0.14, yaw: 0 }, 0, 0);
  }

  /** The bang as the cup goes up. */
  cheer(kit: Kit): void {
    this.show.fireworks(CENTER_Y - 70, kit, 9, 110);
    this.show.spotlights(9, [kit.trim, '#f8c030']);
    if (!this.show.calm) this.effects.confetti(CENTER_X, CENTER_Y - 10, paperFor(kit));
  }
}

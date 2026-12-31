import type { Kit } from '../data/teams';
import { CENTER_X, CENTER_Y, clamp } from '../sim/rink';
import type { Side } from '../sim/types';
import type { Camera } from './camera';
import type { Effects } from './effects';
import { BODY, Glory, Pose, Save } from './figure';
import { handOf, Mood } from './outfit';
import { rgb } from './palette';
import type { Show } from './show';
import type { Stage } from './stage';

/** The scenes before and after a Cup Final, in the order they are played. */
export type SceneKind = 'cup' | 'home' | 'away' | 'mob' | 'lift' | 'lap' | 'banner';
export const OPENING: readonly SceneKind[] = ['cup', 'home', 'away'];
export const HONOURS: readonly SceneKind[] = ['mob', 'lift', 'lap', 'banner'];
/** The computer's team only gets a short one. */
export const THEIRS: readonly SceneKind[] = ['lift'];
export const LASTS: Record<SceneKind, number> = { cup: 3.4, home: 2.3, away: 2.3, mob: 3.6, lift: 5.4, lap: 5.6, banner: 6.5 };

export interface Scene {
  readonly kind: SceneKind;
  /** Whose cup it is, and whether the person playing has won it. */
  readonly winner: Side;
  readonly mine: boolean;
  age: number;
}

/** The moment the cup goes up. */
export const LIFTED = 2.35;
const REACHED = 1.35;
const TAKEN = 1.75;
/** How high it stands on its table, is held in front, and is held up. */
const [TABLE, LOW, HIGH] = [17.5, 23, 46.5];
const FRONT = Math.PI / 2;

const ease = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const between = (a: number, b: number, t: number): number => a + (b - a) * ease(t);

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
    this.stage.add(this.stage.figures.champion(way, stride), side, who, x, y, z, angle, { size: BODY, mood: way === Glory.Easy ? Mood.Calm : Mood.Shout, hand: handOf(kits[side], who) });
  }

  act(scene: Scene, dt: number, kits: readonly [Kit, Kit], calm: boolean): void {
    const { stage, effects } = this;
    const { figures } = stage;
    const { age, winner, kind } = scene;
    const kit = kits[winner];
    const bounce = (i: number) => (calm ? 0 : Math.abs(Math.sin(age * 6.5 + i * 1.1)) * 4);
    const paper = [kit.trim, kit.jersey, '#f8c030', '#ffffff'];
    const rain = (x: number, y: number, rate: number) => {
      if (scene.mine && !calm && Math.random() < dt * rate) effects.shower(x, y, paper);
    };
    const table = () => {
      stage.add(figures.glory.table, 2, 0, CENTER_X, CENTER_Y, 0, 0);
      for (const dir of [-1, 1]) stage.add(figures.standing, 2, dir > 0 ? 1 : 2, CENTER_X + dir * 36, CENTER_Y - 12, 0, FRONT - dir * 0.3);
    };

    if (kind === 'cup') {
      table();
      this.cup(CENTER_X, CENTER_Y, TABLE);
      this.glint(age, calm);
    } else if (kind === 'home' || kind === 'away') {
      const side = kind === 'home' ? 0 : 1;
      for (let i = 0; i < 3; i++) {
        stage.add(figures.skater(Pose.Rest), side, i, CENTER_X + (i - 1.5) * 29, CENTER_Y + (i % 2) * 3, 0, FRONT, { size: BODY, mood: Mood.Grit, hand: handOf(kits[side], i) });
      }
      stage.add(figures.goalie(Save.Tall), side, 3, CENTER_X + 45, CENTER_Y, 0, FRONT, { size: BODY });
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
        else for (const [dx, size] of [[0, 2.3], [2.6, 1.7]] as const) stage.bits.dot(x + dx, y, Math.max(1.6, up), size, rgb(kit.gloves).map((v) => v / 255), 1);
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
      const tall = fit(39, 44);
      const way = kind === 'home' ? 1 : -1;
      return cam.closeup({ x: CENTER_X + way * (12 - age * 9), y: CENTER_Y, z: 21 - tall * 0.1, tall, pitch: 0.1, yaw: way * (0.32 - age * 0.12) });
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
    if (!this.show.calm) this.effects.confetti(CENTER_X, CENTER_Y - 10, [kit.trim, kit.jersey, '#f8c030', '#ffffff']);
  }
}

import { bulk, NET } from '../data/tuning';
import { CENTER_X, goalLineY, outward } from '../sim/rink';
import type { Side } from '../sim/types';
import { bumps, scatter, tint } from './arena';
import type { ArenaMeshes, Color, Mesh, V } from './arena';

/**
 * The goals. The frame is bent pipe and the netting is one sheet hung from it,
 * so it sags where nothing holds it up. The rule book's goal is in the arena;
 * the other two have been outside for years, or came out of the garage.
 */
export type Goal = 'pro' | 'old' | 'garage';

/** How the netting is woven, as told to the shader: small diamonds, or bigger squares. Below 2, which would be stuff. */
export const Weave = { Diamond: 1, Square: 1.7 } as const;

export const GOAL_HEIGHT = 25;
const NONE = [0, 0, 0, 0] as const;
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Paint on something round, lit from above and to the left. */
function gloss(hex: string, n: V, light = 1): Color {
  const l = n[0] * -0.42 + n[1] * 0.3 + n[2] * 0.82;
  const [r, g, b] = tint(hex, light * (0.7 + 0.36 * Math.max(0, l)));
  const shine = Math.max(0, l - 0.86) * 2.2;
  return [r + (1 - r) * shine, g + (1 - g) * shine, b + (1 - b) * shine, 1];
}

/** Turns corners into bends. */
function bend(path: readonly V[], r: number, steps = 4): V[] {
  const out: V[] = [path[0]!];
  for (let i = 1; i + 1 < path.length; i++) {
    const [a, b, c] = [path[i - 1]!, path[i]!, path[i + 1]!];
    const toward = (p: V): V => {
      const long = Math.hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2]);
      const t = Math.min(0.5, r / long);
      return [mix(b[0], p[0], t), mix(b[1], p[1], t), mix(b[2], p[2], t)];
    };
    const [from, to] = [toward(a), toward(c)];
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      out.push([0, 1, 2].map((n) => mix(mix(from[n]!, b[n]!, t), mix(b[n]!, to[n]!, t), t)) as unknown as V);
    }
  }
  out.push(path.at(-1)!);
  return out;
}

/** A pipe along a path. `paint` can change colour as it goes, by how far along it is and which way it faces. */
export function pipe(m: Mesh, path: readonly V[], r: number, paint: string | ((along: number, face: number) => string), sides = 8, light = 1): void {
  const rings = path.map((p, i) => {
    const [a, b] = [path[Math.max(0, i - 1)]!, path[Math.min(path.length - 1, i + 1)]!];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const d = [(b[0] - a[0]) / long, (b[1] - a[1]) / long, (b[2] - a[2]) / long] as const;
    // Two ways across it: one as level as can be, and one square to both.
    const flat = Math.hypot(d[0], d[1]);
    const s: V = flat > 0.05 ? [-d[1] / flat, d[0] / flat, 0] : [1, 0, 0];
    const u: V = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
    return Array.from({ length: sides + 1 }, (_, k) => {
      const t = (k / sides) * Math.PI * 2;
      const n: V = [s[0] * Math.cos(t) + u[0] * Math.sin(t), s[1] * Math.cos(t) + u[1] * Math.sin(t), s[2] * Math.cos(t) + u[2] * Math.sin(t)];
      return { n, at: [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r] as V };
    });
  });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < sides; k++) {
    const [a, b, c, d] = [rings[i]![k]!, rings[i + 1]![k]!, rings[i + 1]![k + 1]!, rings[i]![k + 1]!];
    const hex = typeof paint === 'string' ? paint : paint(i, k);
    m.quad(a.at, b.at, c.at, d.at, NONE, gloss(hex, a.n, light), gloss(hex, d.n, light));
  }
}

/** A path cut into short pieces, so its paint can change. */
function cutUp(path: readonly V[], step: number): V[] {
  const out: V[] = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i]!, path[i + 1]!];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step));
    for (let k = 0; k < n; k++) out.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n), mix(a[2], b[2], k / n)]);
  }
  out.push(path.at(-1)!);
  return out;
}

/** So many points spread evenly along a path. */
function spread(path: readonly V[], n: number): { at: V; along: number }[] {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1], path[i]![2] - path[i - 1]![2]));
  const all = lengths.at(-1)!;
  return Array.from({ length: n + 1 }, (_, k) => {
    const want = (k / n) * all;
    let i = 1;
    while (i < path.length - 1 && lengths[i]! < want) i++;
    const t = (want - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]! || 1);
    const [a, b] = [path[i - 1]!, path[i]!];
    return { at: [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], along: want };
  });
}

export function buildNet(all: ArenaMeshes, side: Side, goal: Goal = 'pro'): void {
  const { solid, nets } = all;
  const [line, out] = [goalLineY(side), outward(side)];
  const [w, high, deep, shelf] = [NET.halfWidth, GOAL_HEIGHT * bulk, NET.depth + 3 * bulk, 8 * bulk];
  const b = bulk;
  /** Across from the middle, back from the goal line, and up. */
  const at = (x: number, back: number, z: number): V => [CENTER_X + x, line - out * back, z];
  const rnd = scatter(610 + side * 77);
  const pro = goal === 'pro';
  const old = goal === 'old';

  // Along the ice the frame comes out past the posts, then turns in to a flat back.
  const base = bend([at(-w, 0, 1.1 * b), at(-w - 1.4 * b, deep * 0.34, 1.1 * b), at(-w + 0.4 * b, deep * 0.8, 1.1 * b), at(-w + 6 * b, deep, 1.1 * b), at(0, deep - 0.8 * b, 1.1 * b), at(w - 6 * b, deep, 1.1 * b), at(w - 0.4 * b, deep * 0.8, 1.1 * b), at(w + 1.4 * b, deep * 0.34, 1.1 * b), at(w, 0, 1.1 * b)], 3.4 * b, 3);
  const top = bend([at(-w, 0, high), at(-w + 0.6 * b, shelf, high), at(w - 0.6 * b, shelf, high), at(w, 0, high)], 5 * b, 4);
  const front = bend([at(-w, 0, 0), at(-w, 0, high), at(w, 0, high), at(w, 0, 0)], 1.6 * b, 3);
  const spine = bend([at(0, shelf, high), at(0, shelf + 1.6 * b, high * 0.7), at(0, deep, 1)], 5 * b, 3);

  const rust = ['#a4583c', '#8c4830', '#74402c'];
  const chipped = (i: number, k: number) => ((i * 31 + k * 17 + side * 5) % 11 < 3 ? rust[(i + k) % 3]! : (i * 13 + k * 7) % 9 ? '#b84440' : '#cc6058');
  if (pro) {
    pipe(solid, front, 1.25 * b, '#e0303c', 10);
    pipe(solid, top, 0.85 * b, '#eef0f6');
    pipe(solid, spine, 0.75 * b, '#eef0f6', 6);
    // The base wears a padded white sleeve, laced on in sections.
    pipe(solid, cutUp(base, 5 * b), 1.75 * b, (i) => (i % 5 === 4 ? '#c4cad8' : '#f4f6fa'));
    // Pegs hold it to the ice, but let go of anybody who hits it.
    for (const x of [-w, w]) solid.box(CENTER_X + x - 1.5 * b, line - 1.5 * b, -0.2, CENTER_X + x + 1.5 * b, line + 1.5 * b, 0.7, '#c4d83c');
  } else if (old) {
    pipe(solid, cutUp(front, 2.4 * b), 1.25 * b, chipped, 8);
    pipe(solid, cutUp(top, 4), 0.9 * b, chipped, 6);
    pipe(solid, cutUp(spine, 4), 0.8 * b, chipped, 6);
    pipe(solid, cutUp(base, 4), 1.1 * b, (i, k) => (k % 3 ? '#8c5444' : rust[i % 3]!), 6);
  } else {
    // Waste pipe from the hardware shop, red paint on the front of it, and tape where it came apart.
    const tape = (i: number) => (i % 13 === 4 || i % 13 === 5 ? '#a8b0c4' : '#d83c44');
    pipe(solid, cutUp(front, 2.4 * b), 1.4 * b, tape, 8);
    pipe(solid, cutUp(top, 4), 1.1 * b, '#e4e6f0', 7);
    pipe(solid, cutUp(spine, 4), 1.1 * b, (i) => (i === 3 ? '#a8b0c4' : '#e4e6f0'), 7);
    pipe(solid, base, 1.2 * b, '#d8dce8', 7);
    for (const x of [-w, w]) for (const z of [0.6 * b, high]) for (const back of [0, z > 5 ? shelf : -9]) if (back >= 0) {
      pipe(solid, [at(x * (back ? 0.97 : 1), back - 1.8 * b, z), at(x * (back ? 0.97 : 1), back + 1.8 * b, z)], 1.75 * b, '#f0f2f8', 8);
    }
  }

  // One sheet from the shelf down to the ice, pulled in a little between the pipes.
  const [ACROSS, DOWN] = [28, 7];
  const [upper, lower] = [spread(top, ACROSS), spread(base, ACROSS)];
  const weave = pro ? Weave.Diamond : Weave.Square;
  const twine = pro ? '#fcfeff' : old ? '#d4ccb4' : '#5cb47c';
  const slack = bumps(20 + side, 0.31);
  const drop = Math.hypot(deep - shelf, high);
  const sheet = (i: number, j: number): V => {
    const [s, t] = [i / ACROSS, j / DOWN];
    const [p, q] = [upper[i]!.at, lower[i]!.at];
    const loose = Math.sin(t * Math.PI) * Math.min(1, s * 5, (1 - s) * 5) * (pro ? 1.5 : 2.6) * b * (0.6 + slack(s * 3, t) * 0.9);
    const [x, y] = [mix(p[0], q[0], t), mix(p[1], q[1], t)];
    // Pulled towards the middle of the goal.
    const [dx, dy] = [CENTER_X - x, line - out * deep * 0.3 - y];
    const far = Math.hypot(dx, dy) || 1;
    return [x + (dx / far) * loose, y + (dy / far) * loose, mix(p[2], 0.4, t)];
  };
  const across = lower.at(-1)!.along;
  const shade = (i: number, j: number): Color => tint(twine, 0.82 + 0.2 * (1 - j / DOWN) + (Math.abs(i / ACROSS - 0.5) > 0.36 ? -0.07 : 0), weave);
  const hang = (i: number, j: number) => {
    const uv = [(i / ACROSS) * across, (j + 1) / DOWN * drop, ((i + 1) / ACROSS) * across, (j / DOWN) * drop] as const;
    nets.quad(sheet(i, j + 1), sheet(i + 1, j + 1), sheet(i + 1, j), sheet(i, j), uv, shade(i, j + 1), shade(i, j));
  };
  // A few winters have left holes in the old one.
  const hole = (i: number, j: number) => old && ((i === 8 && j === 3) || (i === 9 && j === 3) || (i === 9 && j === 4) || (i === 21 && j === 5));
  for (let i = 0; i < ACROSS; i++) for (let j = 0; j < DOWN; j++) if (!hole(i, j)) hang(i, j);
  // And the lid, which hangs down in the middle.
  const lid = (i: number, j: number): V => {
    const [s, t] = [i / 12, j / 4];
    return at(mix(-w, w, s) * (1 - 0.03 * t), shelf * t, high - Math.sin(s * Math.PI) * Math.sin(t * Math.PI) * 1.7 * b);
  };
  for (let i = 0; i < 12; i++) for (let j = 0; j < 4; j++) {
    nets.quad(lid(i, j), lid(i + 1, j), lid(i + 1, j + 1), lid(i, j + 1), [(i / 6) * w, (j / 4) * shelf, ((i + 1) / 6) * w, ((j + 1) / 4) * shelf], tint(twine, 1.02, weave));
  }

  if (pro) {
    // A canvas skirt, so that a puck can't slip out underneath.
    const [low, tall] = [spread(base, 30), 3.2 * b];
    for (let i = 3; i < 27; i++) {
      const [p, q] = [low[i]!.at, low[i + 1]!.at];
      const into = (v: V, by: number, z: number): V => [mix(v[0], CENTER_X, by), mix(v[1], line - out * deep * 0.4, by), z];
      solid.quad(into(p, 0, 1), into(q, 0, 1), into(q, 0.05, tall + b), into(p, 0.05, tall + b), NONE, tint(i % 6 === 5 ? '#c8cedc' : '#e8ecf4', 1), tint('#fafcff', 1));
    }
    // Cord wound round the posts and the bar, holding the net on.
    for (const x of [-w, w]) for (let z = 3 * b; z < high - 2 * b; z += 3.1 * b) pipe(solid, [at(x, 0.5 * b, z), at(x, 1.6 * b, z + 0.6 * b)], 0.95 * b, '#f4f6fa', 5);
    for (let x = -w + 4 * b; x < w - 3 * b; x += 3.6 * b) pipe(solid, [at(x, 0.6 * b, high), at(x + 0.6 * b, 1.7 * b, high - 0.2)], 0.95 * b, '#f4f6fa', 5);
    // A bottle, held on by a loop of tape.
    const x = 6 * b;
    pipe(solid, [at(x, shelf - 1.2 * b, high + 0.6 * b), at(x, shelf - 1.2 * b, high + 5 * b)], 1.5 * b, (i) => (i ? '#f0f4fa' : '#2c9c58'), 8);
    pipe(solid, [at(x, shelf - 1.2 * b, high + 5 * b), at(x, shelf - 1.2 * b, high + 6 * b)], 1.15 * b, '#d83040', 8);
    pipe(solid, [at(x, shelf - 1.2 * b, high + 6 * b), at(x + 0.4 * b, shelf - 1.2 * b, high + 7.6 * b)], 0.45 * b, '#f4f6fa', 5);
    solid.box(CENTER_X + x - 2 * b, line - out * (shelf - 1.2 * b) - 1.9 * b, high - 0.2, CENTER_X + x + 2 * b, line - out * (shelf - 1.2 * b) + 1.9 * b, high + 1.2 * b, '#20242e');
  } else {
    // Snow has settled along the bar and the pipes.
    const heap = (p: V, r: number) => pipe(solid, [[p[0], p[1], p[2]], [p[0], p[1], p[2] + r * 0.9]], r, old ? '#f8fcff' : '#dce6fc', 6);
    for (const { at: p } of spread(top, 22)) if (rnd() < 0.72) heap([p[0], p[1], p[2] + 0.4 * b], (0.9 + rnd() * 0.7) * b);
    for (const { at: p } of spread(base, 26)) if (rnd() < 0.8) heap([p[0], p[1], 0], (1.6 + rnd() * 1.5) * b);
    for (let i = 1; i < 12; i++) if (rnd() < 0.6) heap(at(mix(-w, w, i / 12), 0, high + 0.6 * b), (0.8 + rnd() * 0.5) * b);
  }
  if (old) {
    // Somebody's hat, and loose ends round the holes.
    const [x, z] = [w * (side ? 1 : -1), high + 1.2 * b];
    pipe(solid, [at(x, 0, z - 2.6 * b), at(x, 0, z - 0.6 * b)], 2.6 * b, '#f0f0f0', 8);
    pipe(solid, [at(x, 0, z - 0.6 * b), at(x, 0, z + 1.4 * b)], 2.4 * b, side ? '#c83040' : '#285898', 8);
    pipe(solid, [at(x, 0, z + 1.4 * b), at(x, 0, z + 2.8 * b)], 1.7 * b, side ? '#c83040' : '#285898', 8);
    pipe(solid, [at(x, 0, z + 2.6 * b), at(x, 0, z + 4.4 * b)], 1.2 * b, '#f0f0f0', 6);
    for (const [i, j] of [[8, 3], [10, 3], [21, 5]] as const) {
      const p = sheet(i, j);
      pipe(solid, [p, [p[0] + 0.8 * b, p[1], p[2] - 2 * b], [p[0] + 0.3 * b, p[1], p[2] - 3.8 * b]], 0.22 * b, '#c4bca4', 4);
    }
  } else if (!pro) {
    // A tin pie plate to shoot at, hung in the top corner.
    const [x, z] = [w * 0.62, high - 7 * b];
    pipe(solid, [at(x, 0.8 * b, high), at(x, 0.8 * b, z + 2.8 * b)], 0.18 * b, '#e4e6f0', 4);
    pipe(solid, [at(x, 0.5 * b, z), at(x, 1.1 * b, z)], 2.9 * b, '#b0b8cc', 10);
    pipe(solid, [at(x, 0.4 * b, z), at(x, 0.5 * b, z)], 2 * b, '#d83c44', 10);
  }
}

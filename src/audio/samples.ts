import { TEAM_IDS } from '../data/teams';
import { BUZZER, CAN, HORNS, lengthOf } from './horns';
import type { Horn } from './horns';

/**
 * The sounds of a real rink, worked out sample by sample instead of recorded:
 * steel shaving ice, wood knocking, glass rattling, and a crowd made of people.
 * Each is made in small slices, so that making them never holds up a frame.
 */
/** Slices for each second. Sounds with no high notes in them need only half as many, which takes half the time. */
const FULL = 32000;
let rate = FULL;
type Making = Generator<void, Float32Array>;
type Vowel = readonly [number, number, number];
type Tones = readonly (readonly [hertz: number, loud: number])[];

const { PI, random, sin, exp, round, max, min } = Math;
const spread = (by: number): number => 1 + (random() * 2 - 1) * by;
const blank = (seconds: number): Float32Array => new Float32Array(round(seconds * rate));
const hiss = (): number => random() * 2 - 1;

/** Lets one band of pitches through, like a mouth or a hollow body does. */
class Band {
  private a = 0;
  private b = 0;
  private g = 0;
  private k = 1;
  private s = 1;

  constructor(hertz: number, wide: number) {
    this.tune(hertz, wide);
  }

  tune(hertz: number, wide: number): void {
    this.g = Math.tan((PI * min(hertz, rate * 0.45)) / rate);
    this.k = wide;
    this.s = 1 / (1 + this.g * (this.g + wide));
  }

  run(x: number): number {
    const v = this.s * (this.a + this.g * (x - this.b));
    const low = this.b + this.g * v;
    this.a = 2 * v - this.a;
    this.b = 2 * low - this.b;
    return v * this.k;
  }
}

/** Brings the loudest moment to `peak`. */
function level(out: Float32Array, peak = 0.9): Float32Array {
  let most = 1e-6;
  for (const v of out) most = max(most, Math.abs(v));
  for (let i = 0; i < out.length; i++) out[i]! *= peak / most;
  return out;
}

/** A body sliding over ice. */
function* scrape(seconds: number, shape: (t: number) => number, pitch: number, deep: number): Making {
  const out = blank(seconds);
  const [body, grit, low] = [new Band(pitch, 0.8), new Band(5600, 0.7), new Band(380, 0.9)];
  let rough = 0;
  for (let i = 0; i < out.length; i++) {
    if (i % 4000 === 3999) yield;
    const bite = shape(i / out.length);
    if (i % 32 === 0) rough += (random() - rough) * 0.35;
    const crack = random() < (2600 * bite) / rate ? hiss() * random() * random() * 9 : 0;
    out[i] = bite * (body.run(hiss()) * (0.35 + rough) + grit.run(crack) + low.run(hiss()) * deep);
  }
  return out;
}

/** The plain part of the sound of a blade, from the snow it pushes up to the hiss of the edge. */
const WASH = [[700, 0.4], [1500, 0.42], [3000, 0.5], [5400, 0.42], [10000, 0.22]] as const;

interface Cut {
  /** How hard it bites, by seconds since it started. */
  bite: (t: number) => number;
  /** Where the edge rings when it first digs in, and by the time it leaves. */
  edge: readonly [from: number, to: number];
  ring: number;
  /** Ice giving way under the blade: when, how long and how loud. */
  crunches: readonly (readonly [at: number, long: number, loud: number])[];
}

/**
 * A blade cutting ice, put together from what real strides turned out to be
 * made of: a plain wash, an edge that rings somewhere between 2 and 6 kHz and
 * slides about as it carves, and low crunches part of the way through.
 */
function* carve(seconds: number, { bite, edge, ring, crunches }: Cut): Making {
  const out = blank(seconds);
  const wash = WASH.map(([hertz, loud]) => ({ band: new Band(hertz * spread(0.12), 1.1), loud: loud * spread(0.3) }));
  const [high, half] = [new Band(edge[0], 0.3), new Band(edge[0] / 2, 0.45)];
  const [low, mid] = [new Band(560 * spread(0.15), 0.8), new Band(1050 * spread(0.15), 0.8)];
  let [flutter, shake, slide, grind, crush, drift] = [0, 1, 0, 0, 0, 1];
  for (let i = 0; i < out.length; i++) {
    if (i % 3000 === 2999) yield;
    const t = i / rate;
    if (i % 64 === 0) {
      flutter += hiss() * 0.22 - flutter * 0.2;
      shake = exp(flutter);
      slide += hiss() * 0.035 - slide * 0.03;
      const at = edge[0] * (edge[1] / edge[0]) ** min(1, t / 0.45) * exp(slide);
      high.tune(at, 0.3);
      half.tune(at * 0.52, 0.45);
      drift += (exp(hiss() * 0.9) - drift) * 0.07;
      // The low end shakes much harder than the rest.
      grind += hiss() * 0.62 - grind * 0.26;
      crush = 0;
      for (const [start, long, loud] of crunches) crush += t > start && t < start + long ? sin((PI * (t - start)) / long) ** 0.6 * loud : 0;
      crush *= exp(grind);
    }
    const [air, other] = [hiss(), hiss()];
    let v = (high.run(other) + half.run(other) * 0.6) * ring * drift;
    for (const { band, loud } of wash) v += band.run(air) * loud;
    v = v * bite(t) * shake + (low.run(air) + mid.run(other) * 0.8) * crush;
    out[i] = v * min(1, (out.length - i) / 400);
  }
  return out;
}

/** Something solid being struck: its own notes, dying away, after a sharp click. */
function knock(out: Float32Array, at: number, notes: readonly (readonly [hertz: number, fade: number, loud: number])[], click: number, volume = 1): void {
  const from = round(at * rate);
  for (const [hertz, fade, loud] of notes) {
    const f = hertz * spread(0.07);
    const start = random() * 0.6;
    const long = min(out.length - from, round(fade * 7 * rate));
    for (let i = 0; i < long; i++) out[from + i]! += sin(start + (2 * PI * f * i) / rate) * exp(-i / (fade * rate)) * loud * volume;
  }
  for (let i = 0; i < 0.012 * rate && from + i < out.length; i++) out[from + i]! += hiss() * exp(-i / (0.0018 * rate)) * click * volume;
}

/** A soft, heavy weight landing. */
function thump(out: Float32Array, at: number, from: number, to: number, fade: number, volume: number): void {
  const start = round(at * rate);
  const cloth = new Band(260, 1.1);
  let turn = 0;
  for (let i = 0; start + i < out.length; i++) {
    const t = i / rate;
    turn += (to + (from - to) * exp(-t / 0.03)) / rate;
    out[start + i]! += (sin(turn * 2 * PI) + cloth.run(hiss()) * 1.6) * exp(-t / fade) * min(1, t / 0.002) * volume;
  }
}

/** One person's voice, added to a crowd. `wrap` carries the end round to the start, for loops. */
function* voice(out: Float32Array, from: number, seconds: number, mouth: Vowel, high: number, pitch: (t: number) => number, shape: (t: number) => number, volume: number, wrap = false): Generator<void, void> {
  const own = spread(0.1);
  const bands = mouth.map((f, i) => new Band(f * own, [0.16, 0.12, 0.12][i]!));
  const start = round(from * rate);
  const long = round(seconds * rate);
  const sway = random() * 6;
  let turn = random();
  let f = high;
  for (let i = 0; i < long; i++) {
    if (i % 6000 === 5999) yield;
    let at = start + i;
    if (at >= out.length) {
      if (!wrap) return;
      at %= out.length;
    }
    const t = i / long;
    if (i % 32 === 0) f = high * pitch(t) * (1 + 0.012 * sin(sway + (i / rate) * 34) + (random() - 0.5) * 0.012);
    turn += f / rate;
    if (turn >= 1) turn -= 1;
    // The buzz of the throat with some breath in it, shaped by the mouth.
    const throat = 1 - 2 * turn + hiss() * 0.6;
    out[at]! += (bands[0]!.run(throat) + bands[1]!.run(throat) * 0.7 + bands[2]!.run(throat) * 0.3) * shape(t) * volume;
  }
}

/** Men, women and children, from low to high. */
const throatOf = (): number => (random() < 0.55 ? 105 + random() * 55 : random() < 0.8 ? 185 + random() * 75 : 280 + random() * 80);
const VOWELS: readonly Vowel[] = [[650, 1100, 2500], [450, 1900, 2550], [330, 850, 2300], [520, 1500, 2450], [300, 2200, 2900], [570, 850, 2400]];
/** Swells in and dies away. */
const swell = (up: number, down: number) => (t: number): number => min(1, t / up) * min(1, (1 - t) / down);

/** How loud it is on average, whatever its peaks. */
function loudness(out: Float32Array): number {
  let sum = 1e-9;
  for (const v of out) sum += v * v;
  return Math.sqrt(sum / out.length);
}

/** Fades the end into the start, so that going round and round can't be heard. */
function loop(long: Float32Array, seconds: number): Float32Array {
  const out = long.slice(0, seconds * rate);
  const join = long.length - out.length;
  for (let i = 0; i < join; i++) {
    const t = i / join;
    out[i] = out[i]! * Math.sqrt(t) + long[out.length + i]! * Math.sqrt(1 - t);
  }
  return out;
}

/**
 * Thousands of people at once. No single voice can be made out any more, only
 * the mouths they all share, so each block of seats is breath through a few
 * mouth shapes that keep changing as fast as people speak. `restless` is how
 * much they change: a lot when talking, little when roaring together.
 */
function* seats(seconds: number, tones: Tones, restless: number, shape: (t: number) => number): Making {
  const out = blank(seconds);
  let soft = 0;
  for (let block = 0; block < 3; block++) {
    const mouths = tones.map(([hertz, loud]) => ({ band: new Band(hertz * spread(0.22), 1), loud, now: 1, to: 1, wait: 0 }));
    for (let i = 0; i < out.length; i++) {
      if (i % 3000 === 2999) yield;
      if (i % 32 === 0) {
        for (const m of mouths) {
          if (--m.wait < 0) {
            m.wait = 20 + random() * 110;
            m.to = exp(hiss() * restless);
          }
          m.now += (m.to - m.now) * 0.05;
        }
      }
      const air = hiss();
      let v = 0;
      for (const m of mouths) v += m.band.run(air) * m.loud * m.now;
      // The far side of a big building takes the edge off everything.
      soft += (v - soft) * 0.72;
      out[i]! += soft * shape(i / out.length);
    }
  }
  return out;
}

/** A whole building making the same noise, not quite together, with a few people near enough to pick out. */
function* shout(seconds: number, count: number, mouth: Vowel, pitch: (t: number) => number, late: number, up: number, down: number, louder = 1, tones?: Tones, hold?: (t: number) => number): Making {
  const near = blank(seconds);
  for (let i = 0; i < count; i++) {
    const wait = random() ** 1.5 * late;
    yield* voice(near, wait, (seconds - wait) * (0.55 + random() * 0.45), mouth, throatOf() * louder, pitch, swell(up * spread(0.4), down), 0.2 + random() ** 2 * 0.8);
    yield;
  }
  const [a, b, c] = mouth;
  const out = yield* seats(seconds, tones ?? [[a * 0.8, 0.35], [a * 1.25, 1], [b, 0.8], [c, 0.4], [3700, 0.16]], 0.45, hold ?? ((t) => min(1, t / (up * 1.6)) * (1 - t) ** (0.6 + down)));
  const mix = (0.42 * loudness(out)) / loudness(near);
  for (let i = 0; i < out.length; i++) out[i]! += near[i]! * mix;
  return level(out);
}

/** One person calling out. */
function* lone(): Making {
  const out = blank(0.55);
  yield* voice(out, 0, 0.5, [560, 1750, 2600], throatOf() * 1.2, (t) => 1.5 - t * 0.35, swell(0.08, 0.5), 1);
  yield;
  return level(out);
}

/** Pipes on compressed air. */
function* blow({ pipes, bright, blasts, air, climb, sag = 0, arena }: Horn): Making {
  const out = blank(lengthOf(blasts) + (arena ? 1.1 : 0.25));
  const reach = arena ? 4200 : 5200;
  const breath = new Band(1100, 1.4);
  // How far open the valve is, and how much pressure is behind it.
  const [open, bend] = [new Float32Array(out.length), new Float32Array(out.length)];
  for (let i = 0; i < out.length; i++) {
    if (i % 9000 === 8999) yield;
    const t = i / rate;
    let pressure = 1;
    for (const [start, long] of blasts) {
      const since = t - start;
      if (since < 0 || since > long + 0.2) continue;
      const left = max(0, long - since);
      open[i] = min(1, since / 0.045) * (since < long ? 1 : exp((long - since) / 0.04));
      pressure = 1 - climb[0] * exp(-since / climb[1]) - sag * max(0, 1 - left / 0.22) ** 2;
    }
    bend[i] = pressure;
  }
  yield;
  for (const [pipe, loud] of pipes) {
    // One turn of the note: brassy up to `bright`, and duller the higher it goes.
    const wave = new Float32Array(1024);
    for (let n = 1; n * pipe < reach; n++) {
      const start = random() * 6;
      for (let i = 0; i < 1024; i++) wave[i]! += (loud * sin(start + (2 * PI * n * i) / 1024)) / (1 + ((n * pipe) / bright) ** 2);
    }
    yield;
    // Two of each, not quite in tune, so that it beats slowly.
    for (const off of [1, 1.0025 + random() * 0.0015]) {
      let turn = random();
      for (let i = 0; i < out.length; i++) {
        if (i % 9000 === 8999) yield;
        turn += (pipe * off * bend[i]!) / rate;
        const at = (turn % 1) * 1024;
        const from = Math.floor(at);
        out[i]! += (wave[from]! + (wave[(from + 1) % 1024]! - wave[from]!) * (at - from)) * open[i]!;
      }
    }
  }
  for (let i = 0; i < out.length; i++) {
    if (i % 9000 === 8999) yield;
    out[i]! += breath.run(hiss()) * air * open[i]!;
  }
  return level(arena ? yield* fill(out, arena) : out);
}

/** A horn that is too big for its building: blown until it growls, hardest at first, and heard again from the far end. */
function* fill(dry: Float32Array, { drive, punch, echoes }: NonNullable<Horn['arena']>): Making {
  const out = blank(dry.length / rate);
  const size = loudness(dry);
  // Chest, throat and teeth, so that it is as deep and as sharp as the real thing.
  const parts = [[new Band(104, 0.5), 0.9], [new Band(1500, 0.9), 0.15], [new Band(4300, 1.1), 1.5]] as const;
  let flutter = 0;
  for (let i = 0; i < dry.length; i++) {
    if (i % 9000 === 8999) yield;
    const t = i / rate;
    // The air never comes quite evenly.
    flutter += (hiss() * 0.5 - flutter) * 0.004;
    const hard = drive * (1 + punch * exp(-t / 0.16)) * (1 + flutter * 1.6);
    const x = Math.tanh((dry[i]! / size) * hard * 0.6);
    let sum = x;
    for (const [band, loud] of parts) sum += band.run(x) * loud;
    out[i] = sum * (1 + 0.5 * exp(-t / 0.12));
  }
  // Each time it comes back there is less of the top left.
  for (const [late, loud] of echoes) {
    const from = Math.round(late * rate);
    let dull = 0;
    for (let i = from; i < out.length; i++) {
      if (i % 9000 === 8999) yield;
      dull += (out[i - from]! - dull) * 0.3;
      out[i]! += dull * loud;
    }
  }
  const end = Math.round(rate * 0.3);
  for (let i = 0; i < end; i++) out[out.length - 1 - i]! *= i / end;
  return out;
}

/** Two hands meeting. */
function clap(out: Float32Array, at: number, volume: number): void {
  const start = round(at * rate);
  const palm = new Band(800 + random() * 900, 0.55);
  for (let i = 0; i < 0.05 * rate; i++) {
    const t = i / rate;
    if (start + i >= out.length) return;
    out[start + i]! += palm.run(hiss()) * (exp(-t / 0.004) + 0.25 * exp(-t / 0.016)) * volume;
  }
}

const stick = (loud: number) => [[410, 0.02, 0.75 * loud], [960, 0.012, 0.6 * loud], [1870, 0.008, 0.45 * loud], [3150, 0.005, 0.3 * loud]] as const;

/** A sold-out building on its feet, as measured: a solid block from 600 to 3000 and little either side. */
const ROAR: Tones = [[110, 0.6], [700, 1], [1000, 0.8], [1650, 0.6], [2700, 0.4], [4600, 0.1]];

/** Every sound, and how it is made. A few of each kind where the ear would notice repeats. */
export const MAKERS = {
  /** A push: the edge bites at once, carves, lets go, and the other foot touches down softly behind it. */
  push: { copies: 10, make: function* (): Making {
    const full = 0.2 + random() * 0.15;
    const [first, touch, soft] = [0.65 + random() * 0.35, full + 0.17 + random() * 0.08, 0.14 + random() * 0.14];
    // Most edges ring low and slide lower. Now and then one sings.
    const from = random() < 0.25 ? 4600 + random() * 1500 : 2500 + random() * 1100;
    return level(yield* carve(0.8, {
      bite: (t) => min(1, t / 0.028) * (t < full ? first + (1 - first) * (t / full) : exp((full - t) * 14) + 0.07 * min(1, (0.8 - t) * 4)) + soft * exp(-(((t - touch) / 0.045) ** 2)),
      edge: [from, from * (0.6 + random() * 0.3)],
      ring: 1.5 + random() * 0.8,
      crunches: [0, 1].map(() => [0.04 + random() * full * 0.8, 0.05 + random() * 0.07, 0.6 + random() * 1.1] as const),
    }));
  } },
  /** Both skates thrown sideways: the edges shudder and snow piles up in front of them. */
  stop: { copies: 4, make: function* (): Making {
    const [gap, end] = [0.17 + random() * 0.05, 0.42 + random() * 0.1];
    return level(yield* carve(0.85, {
      // It grabs, slips for a moment, and grabs again.
      bite: (t) => min(1, t / 0.035) * (t < end ? 1 : exp((end - t) * 9)) * (1 - 0.65 * exp(-(((t - gap) / 0.028) ** 2))),
      edge: [2700 * spread(0.12), 1900],
      ring: 0.9,
      crunches: [0.03, 0.09, 0.24, 0.31, 0.39].map((at) => [at * spread(0.15), 0.06 + random() * 0.05, 1.1 + random() * 0.9] as const),
    }));
  } },
  /** Someone sliding along on their back. */
  slide: { copies: 2, make: function* (): Making {
    return level(yield* scrape(0.9, (t) => min(1, t / 0.1) * (1 - t) ** 1.3, 1300, 1.6));
  } },
  /** The steady whisper of a glide. Goes round and round. */
  glide: { copies: 1, make: function* (): Making {
    return level(loop(yield* carve(4.4, { bite: () => 1, edge: [2600, 2600], ring: 0.5, crunches: [] }), 4));
  } },
  /** A stick smacked down on the ice. */
  tap: { copies: 5, make: function* (): Making {
    const out = blank(0.16);
    // Too short for any note to be heard in it, or it sounds like a clock.
    knock(out, 0, [[340, 0.007, 0.5], [900, 0.004, 0.4], [2100, 0.003, 0.3]], 1.3);
    thump(out, 0, 180, 120, 0.02, 0.6);
    return level(out);
  } },
  /** Rubber on the blade of a stick. */
  tick: { copies: 4, make: function* (): Making {
    const out = blank(0.09);
    knock(out, 0, [[480, 0.005, 0.8], [1150, 0.003, 0.5], [2300, 0.002, 0.25]], 0.6);
    return level(out);
  } },
  /** Slapshot: stick into the ice, then through the puck, a hair apart. */
  slap: { copies: 3, make: function* (): Making {
    const out = blank(0.4);
    knock(out, 0, stick(0.8), 1, 0.6);
    knock(out, 0.014, [[290, 0.03, 1], [720, 0.02, 0.8], [1500, 0.012, 0.7], [2900, 0.007, 0.5]], 2);
    thump(out, 0.014, 170, 70, 0.05, 0.6);
    return level(out);
  } },
  /** A stick let go of, clattering down. */
  clatter: { copies: 3, make: function* (): Making {
    const out = blank(0.8);
    let at = 0;
    for (let i = 0, gap = 0.17; i < 6; i++, gap *= 0.66) {
      knock(out, at, stick(1), 0.8, 0.8 ** i * spread(0.25));
      at += gap * spread(0.2);
    }
    return level(out);
  } },
  /** Shoulder into chest: the weight, the hard plastic of the pads, and the cloth. */
  crunch: { copies: 4, make: function* (): Making {
    const out = blank(0.5);
    thump(out, 0, 150, 48, 0.085, 1);
    knock(out, 0.004, [[240, 0.03, 0.7], [560, 0.022, 0.6], [1050, 0.014, 0.5], [1750, 0.009, 0.35]], 1.1);
    knock(out, 0.028 + random() * 0.015, [[330, 0.024, 0.6], [840, 0.015, 0.5], [1480, 0.01, 0.3]], 0.7, 0.8);
    thump(out, 0.05, 110, 55, 0.05, 0.4);
    return level(out);
  } },
  /** The air going out of someone. */
  oof: { copies: 4, make: function* (): Making {
    const out = blank(0.28);
    const high = 118 + random() * 45;
    yield* voice(out, 0, 0.26, [540, 930, 2400], high, (t) => 1.25 - t * 0.5, (t) => min(1, t / 0.06) * (1 - t) ** 1.2, 1);
    const air = new Band(1100, 0.9);
    for (let i = 0; i < out.length; i++) out[i]! += air.run(hiss()) * 0.5 * (1 - i / out.length) ** 2;
    return level(out);
  } },
  /** The boards booming, and the panes above them shaking in their frames. */
  boards: { copies: 3, make: function* (): Making {
    const out = blank(0.9);
    knock(out, 0, [[82, 0.11, 1], [137, 0.09, 0.8], [228, 0.055, 0.6], [395, 0.03, 0.4]], 0.8);
    yield;
    let at = 0.012;
    for (let i = 0; i < 17; i++) {
      knock(out, at, [[870, 0.018, 0.5], [1630, 0.014, 0.5], [2780, 0.01, 0.4], [4300, 0.006, 0.3]], 0.4, 0.42 * 0.83 ** i);
      at += 0.027 * spread(0.45);
    }
    return level(out);
  } },
  /** A full building, talking about the game. One for each ear, going round and round. */
  murmur: { copies: 2, dull: true, make: function* (): Making {
    const near = blank(7);
    for (let who = 0; who < 11; who++) {
      const high = throatOf();
      const close = 0.15 + random() ** 3;
      for (let at = random() * 3; at < 7;) {
        // A few words, then somebody else's turn.
        for (let left = 3 + random() * 9; left > 0 && at < 7; left--) {
          const long = 0.11 + random() * 0.16;
          yield* voice(near, at, long, VOWELS[Math.floor(random() * VOWELS.length)]!, high * spread(0.18), (t) => 1.05 - t * 0.12, swell(0.25, 0.4), close, true);
          at += long * (0.9 + random() * 0.5);
        }
        at += 1 + random() * 3;
        yield;
      }
    }
    const out = loop(yield* seats(7.6, [[110, 0.5], [330, 0.2], [650, 1], [1050, 0.7], [1800, 0.42], [3000, 0.16]], 0.6, () => 1), 7);
    const mix = (0.3 * loudness(out)) / loudness(near);
    for (let i = 0; i < out.length; i++) out[i]! += near[i]! * mix;
    return level(out);
  } },
  ooh: { copies: 2, dull: true, make: () => shout(1.5, 12, [340, 860, 2300], (t) => 1.05 + 0.3 * sin(min(1, t * 2.2) * PI * 0.6) - t * 0.45, 0.16, 0.12, 0.5, 1.15) },
  /** Real ones take a second to build, and then nobody stops for a long while. */
  yeah: { copies: 2, dull: true, make: () => shout(6.5, 16, [690, 1500, 2550], (t) => 1.25 - (t - 0.3) ** 2 * 0.5, 1.6, 0.05, 0.5, 1.35, ROAR, (t) => (0.35 + 0.65 * min(1, t / 0.16)) * min(1, t / 0.02) * min(1, (1 - t) / 0.5) ** 1.3) },
  /** A quicker one, for a good hit. */
  cheer: { copies: 2, dull: true, make: () => shout(3.2, 16, [690, 1500, 2550], (t) => 1.25 - (t - 0.3) ** 2 * 0.5, 0.5, 0.05, 0.6, 1.35, ROAR) },
  groan: { copies: 2, dull: true, make: () => shout(1.8, 12, [610, 960, 2400], (t) => 1.15 - t * 0.42, 0.25, 0.15, 0.6) },
  boo: { copies: 2, dull: true, make: () => shout(2.4, 12, [310, 720, 2250], (t) => 1 - t * 0.12, 0.5, 0.12, 0.35) },
  /** One for each team, in the order of TEAM_IDS, and the one for the end of a period. */
  horn: { copies: TEAM_IDS.length + 2, dull: true, make: (copy) => blow(copy < TEAM_IDS.length ? HORNS[TEAM_IDS[copy]!] : copy === TEAM_IDS.length ? BUZZER : CAN) },
  /** One voice from the stands. */
  hey: { copies: 3, make: () => lone() },
  /** Someone whistling through their fingers. */
  whistle: { copies: 2, make: function* (): Making {
    const out = blank(0.55);
    const base = 2050 * spread(0.1);
    let turn = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / out.length;
      turn += (base * (t < 0.45 ? 1 + t * 0.9 : 1.4 - (t - 0.45) * 1.1)) / rate;
      out[i] = (sin(turn * 2 * PI) + hiss() * 0.12) * swell(0.08, 0.25)(t);
    }
    return level(out);
  } },
  /** Clapping that starts together and tails away. */
  applause: { copies: 2, dull: true, make: function* (): Making {
    const out = blank(4);
    for (let who = 0; who < 70; who++) {
      const beat = 0.19 + random() * 0.12;
      const stop = 1.2 + random() * 2.8;
      const near = 0.15 + random() ** 3;
      for (let at = random() * 0.5; at < stop; at += beat * spread(0.12)) clap(out, at, near * min(1, (stop - at) * 1.5));
      if (who % 6 === 5) yield;
    }
    return level(out);
  } },
  /** The whole building clapping once, for clapping along. */
  clap: { copies: 3, make: function* (): Making {
    const out = blank(0.2);
    for (let who = 0; who < 26; who++) {
      clap(out, random() ** 1.4 * 0.055, 0.2 + random() * 0.8);
      if (who % 5 === 4) yield;
    }
    return level(out);
  } },
} satisfies Record<string, { copies: number; dull?: boolean; make: (copy: number) => Making }>;

export type SampleName = keyof typeof MAKERS;
export const SAMPLE_NAMES = Object.keys(MAKERS) as SampleName[];

export const rateOf = (name: SampleName): number => ('dull' in MAKERS[name] ? FULL / 2 : FULL);

/** Makes one copy of a sound. Finish it before starting another. */
export function make(name: SampleName, copy = 0): Making {
  rate = rateOf(name);
  return MAKERS[name].make(copy);
}

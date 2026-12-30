/**
 * The sounds of a real rink, worked out sample by sample instead of recorded:
 * steel shaving ice, wood knocking, glass rattling, and a crowd made of people.
 * Each is made in small slices, so that making them never holds up a frame.
 */
export const RATE = 32000;
type Making = Generator<void, Float32Array>;
type Vowel = readonly [number, number, number];

const { PI, random, sin, exp, round, max, min } = Math;
const spread = (by: number): number => 1 + (random() * 2 - 1) * by;
const blank = (seconds: number): Float32Array => new Float32Array(round(seconds * RATE));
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
    this.g = Math.tan((PI * min(hertz, RATE * 0.45)) / RATE);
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

/**
 * A blade cutting ice. Under the hiss are thousands of tiny cracks as it
 * breaks, and those are what make it sound like ice and not like wind.
 * `shape` is how hard it bites, `pitch` where it sits, both over 0 to 1.
 */
function* scrape(seconds: number, shape: (t: number) => number, pitch: (t: number) => number, chatter: (t: number) => number, deep: number): Making {
  const out = blank(seconds);
  const [body, grit, low] = [new Band(3000, 0.8), new Band(5600, 0.7), new Band(380, 0.9)];
  let [rough, turn] = [0, 0];
  for (let i = 0; i < out.length; i++) {
    if (i % 12000 === 11999) yield;
    const t = i / out.length;
    const bite = shape(t);
    if (i % 32 === 0) {
      body.tune(pitch(t), 0.8);
      rough += (random() - rough) * 0.35;
    }
    turn += chatter(t) / RATE;
    const crack = random() < (2600 * bite) / RATE ? hiss() * random() * random() * 9 : 0;
    const shake = chatter(t) ? 0.62 + 0.38 * sin(turn * 2 * PI) : 1;
    out[i] = bite * shake * (body.run(hiss()) * (0.35 + rough) + grit.run(crack) + low.run(hiss()) * deep);
  }
  return out;
}

/** Something solid being struck: its own notes, dying away, after a sharp click. */
function knock(out: Float32Array, at: number, notes: readonly (readonly [hertz: number, fade: number, loud: number])[], click: number, volume = 1): void {
  const from = round(at * RATE);
  for (const [hertz, fade, loud] of notes) {
    const f = hertz * spread(0.07);
    const start = random() * 0.6;
    const long = min(out.length - from, round(fade * 7 * RATE));
    for (let i = 0; i < long; i++) out[from + i]! += sin(start + (2 * PI * f * i) / RATE) * exp(-i / (fade * RATE)) * loud * volume;
  }
  for (let i = 0; i < 0.012 * RATE && from + i < out.length; i++) out[from + i]! += hiss() * exp(-i / (0.0018 * RATE)) * click * volume;
}

/** A soft, heavy weight landing. */
function thump(out: Float32Array, at: number, from: number, to: number, fade: number, volume: number): void {
  const start = round(at * RATE);
  const cloth = new Band(260, 1.1);
  let turn = 0;
  for (let i = 0; start + i < out.length; i++) {
    const t = i / RATE;
    turn += (to + (from - to) * exp(-t / 0.03)) / RATE;
    out[start + i]! += (sin(turn * 2 * PI) + cloth.run(hiss()) * 1.6) * exp(-t / fade) * min(1, t / 0.002) * volume;
  }
}

/** One person's voice, added to a crowd. `wrap` carries the end round to the start, for loops. */
function voice(out: Float32Array, from: number, seconds: number, mouth: Vowel, high: number, pitch: (t: number) => number, shape: (t: number) => number, volume: number, wrap = false): void {
  const own = spread(0.1);
  const bands = mouth.map((f, i) => new Band(f * own, [0.16, 0.12, 0.12][i]!));
  const start = round(from * RATE);
  const long = round(seconds * RATE);
  const sway = random() * 6;
  let turn = random();
  let f = high;
  for (let i = 0; i < long; i++) {
    let at = start + i;
    if (at >= out.length) {
      if (!wrap) return;
      at %= out.length;
    }
    const t = i / long;
    if (i % 32 === 0) f = high * pitch(t) * (1 + 0.012 * sin(sway + (i / RATE) * 34) + (random() - 0.5) * 0.012);
    turn += f / RATE;
    if (turn >= 1) turn -= 1;
    // The buzz of the throat with some breath in it, shaped by the mouth.
    const throat = 1 - 2 * turn + hiss() * 0.25;
    out[at]! += (bands[0]!.run(throat) + bands[1]!.run(throat) * 0.7 + bands[2]!.run(throat) * 0.3) * shape(t) * volume;
  }
}

/** Men, women and children, from low to high. */
const throatOf = (): number => (random() < 0.55 ? 105 + random() * 55 : random() < 0.8 ? 185 + random() * 75 : 280 + random() * 80);
const VOWELS: readonly Vowel[] = [[650, 1100, 2500], [450, 1900, 2550], [330, 850, 2300], [520, 1500, 2450], [300, 2200, 2900], [570, 850, 2400]];
/** Swells in and dies away. */
const swell = (up: number, down: number) => (t: number): number => min(1, t / up) * min(1, (1 - t) / down);

/** Many people making the same noise, not quite together. */
function* shout(seconds: number, count: number, mouth: Vowel, pitch: (t: number) => number, late: number, up: number, down: number, louder = 1): Making {
  const out = blank(seconds);
  for (let i = 0; i < count; i++) {
    const wait = random() ** 1.5 * late;
    voice(out, wait, (seconds - wait) * (0.72 + random() * 0.28), mouth, throatOf() * louder, pitch, swell(up * spread(0.4), down), 0.4 + random() * 0.6);
    yield;
  }
  return level(out);
}

/** Two hands meeting. */
function clap(out: Float32Array, at: number, volume: number): void {
  const start = round(at * RATE);
  const palm = new Band(800 + random() * 900, 0.55);
  for (let i = 0; i < 0.05 * RATE; i++) {
    const t = i / RATE;
    if (start + i >= out.length) return;
    out[start + i]! += palm.run(hiss()) * (exp(-t / 0.004) + 0.25 * exp(-t / 0.016)) * volume;
  }
}

const stick = (loud: number) => [[410, 0.02, 0.75 * loud], [960, 0.012, 0.6 * loud], [1870, 0.008, 0.45 * loud], [3150, 0.005, 0.3 * loud]] as const;

/** Every sound, and how it is made. A few of each kind where the ear would notice repeats. */
export const MAKERS = {
  /** A push: it bites harder and harder, then flicks off the toe. */
  push: { copies: 6, make: function* (): Making {
    const peak = 0.6 + random() * 0.15;
    const base = 2100 * spread(0.12);
    return level(yield* scrape(0.26 * spread(0.15), (t) => (t < peak ? (t / peak) ** 1.4 : ((1 - t) / (1 - peak)) ** 1.6), (t) => base * (1 + t * 0.9), () => 0, 0.5));
  } },
  /** Both skates thrown sideways: a loud spray, shuddering as it slows. */
  stop: { copies: 3, make: function* (): Making {
    const base = 4600 * spread(0.1);
    return level(yield* scrape(0.62, (t) => min(1, t / 0.05) * (1 - t) ** 1.5, (t) => base * (1 - t * 0.62), (t) => 88 - t * 45, 0.9));
  } },
  /** Someone sliding along on their back. */
  slide: { copies: 2, make: function* (): Making {
    return level(yield* scrape(0.9, (t) => min(1, t / 0.1) * (1 - t) ** 1.3, () => 1300, () => 0, 1.6));
  } },
  /** The steady whisper of a glide. Goes round and round. */
  glide: { copies: 1, make: function* (): Making {
    return level(yield* scrape(2, () => 0.35, () => 2700, () => 0, 0.4));
  } },
  /** A stick smacked down on the ice. */
  tap: { copies: 5, make: function* (): Making {
    const out = blank(0.16);
    knock(out, 0, stick(1), 1.1);
    thump(out, 0, 210, 150, 0.018, 0.35);
    // The blade bounces.
    if (random() < 0.6) knock(out, 0.035 + random() * 0.02, stick(0.8), 0.6, 0.35);
    return level(out);
  } },
  /** Rubber on the blade of a stick. */
  tick: { copies: 4, make: function* (): Making {
    const out = blank(0.09);
    knock(out, 0, [[620, 0.011, 0.8], [1340, 0.007, 0.5], [2300, 0.004, 0.25]], 0.45);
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
    voice(out, 0, 0.26, [540, 930, 2400], high, (t) => 1.25 - t * 0.5, (t) => min(1, t / 0.06) * (1 - t) ** 1.2, 1);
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
  /** A few thousand people, talking about the game. Goes round and round. */
  murmur: { copies: 1, make: function* (): Making {
    const out = blank(7);
    for (let who = 0; who < 34; who++) {
      const high = throatOf();
      const near = 0.25 + random() ** 3;
      for (let at = random() * 2; at < 7;) {
        // A few words, then somebody else's turn.
        for (let left = 3 + random() * 9; left > 0 && at < 7; left--) {
          const long = 0.11 + random() * 0.16;
          const tune = spread(0.18);
          voice(out, at, long, VOWELS[Math.floor(random() * VOWELS.length)]!, high * tune, (t) => 1.05 - t * 0.12, swell(0.25, 0.4), near, true);
          at += long * (0.9 + random() * 0.5);
        }
        at += 0.4 + random() * 1.8;
        yield;
      }
    }
    // Everyone further away is only a hum.
    const [far, wide] = [new Band(480, 1.2), new Band(1300, 1.4)];
    level(out, 0.6);
    for (let i = 0; i < out.length; i++) {
      if (i % 30000 === 29999) yield;
      out[i]! += far.run(hiss()) * 0.32 + wide.run(hiss()) * 0.1;
    }
    return level(out);
  } },
  ooh: { copies: 2, make: () => shout(1.5, 30, [340, 860, 2300], (t) => 1.05 + 0.3 * sin(min(1, t * 2.2) * PI * 0.6) - t * 0.45, 0.16, 0.12, 0.5, 1.15) },
  yeah: { copies: 2, make: () => shout(3.2, 40, [690, 1500, 2550], (t) => 1.25 - (t - 0.3) ** 2 * 0.5, 0.5, 0.05, 0.6, 1.35) },
  groan: { copies: 1, make: () => shout(1.8, 28, [610, 960, 2400], (t) => 1.15 - t * 0.42, 0.25, 0.15, 0.6) },
  boo: { copies: 1, make: () => shout(2.4, 28, [310, 720, 2250], (t) => 1 - t * 0.12, 0.5, 0.12, 0.35) },
  /** One voice from the stands. */
  hey: { copies: 3, make: () => shout(0.55, 2, [560, 1750, 2600], (t) => 1.5 - t * 0.35, 0.05, 0.08, 0.5, 1.2) },
  /** Someone whistling through their fingers. */
  whistle: { copies: 2, make: function* (): Making {
    const out = blank(0.55);
    const base = 2050 * spread(0.1);
    let turn = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / out.length;
      turn += (base * (t < 0.45 ? 1 + t * 0.9 : 1.4 - (t - 0.45) * 1.1)) / RATE;
      out[i] = (sin(turn * 2 * PI) + hiss() * 0.12) * swell(0.08, 0.25)(t);
    }
    return level(out);
  } },
  /** Clapping that starts together and tails away. */
  applause: { copies: 2, make: function* (): Making {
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
    for (let who = 0; who < 26; who++) clap(out, random() ** 1.4 * 0.055, 0.2 + random() * 0.8);
    return level(out);
  } },
} satisfies Record<string, { copies: number; make: () => Making }>;

export type SampleName = keyof typeof MAKERS;
export const SAMPLE_NAMES = Object.keys(MAKERS) as SampleName[];

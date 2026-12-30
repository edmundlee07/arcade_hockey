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

/** Where the sound of a blade sits, from the snow it pushes up to the hiss of the edge. */
const EDGE = [[650, 0.85], [1400, 0.75], [2850, 1], [5400, 0.5], [10000, 0.17]] as const;

/**
 * A blade cutting ice, shaped after measuring real ones. It is smoother than
 * one would think: nearly plain noise, very wide, with a light flutter. What
 * gives it away is that its tone never stays put, as the edge digs in and lets
 * go. `shape` is how hard it bites over 0 to 1, `snow` how much is pushed
 * along, and `wander` how much the tone drifts.
 */
function* carve(seconds: number, shape: (t: number) => number, snow: number, wander: number): Making {
  const out = blank(seconds);
  const tones = EDGE.map(([hertz, loud], i) => ({ band: new Band(hertz * spread(0.12), 1.1), loud: loud * (i < 2 ? snow : 1), now: exp(hiss() * wander), to: 1, wait: 0 }));
  let [flutter, shake] = [0, 1];
  for (let i = 0; i < out.length; i++) {
    if (i % 3000 === 2999) yield;
    if (i % 64 === 0) {
      flutter += hiss() * 0.22 - flutter * 0.2;
      shake = exp(flutter);
      for (const tone of tones) {
        if (--tone.wait < 0) {
          tone.wait = 15 + random() * 45;
          tone.to = exp(hiss() * wander);
        }
        tone.now += (tone.to - tone.now) * 0.06;
      }
    }
    const air = hiss();
    let v = 0;
    for (const tone of tones) v += tone.band.run(air) * tone.loud * tone.now;
    out[i] = v * shape(i / out.length) * shake * min(1, (out.length - i) / 200);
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
function voice(out: Float32Array, from: number, seconds: number, mouth: Vowel, high: number, pitch: (t: number) => number, shape: (t: number) => number, volume: number, wrap = false): void {
  const own = spread(0.1);
  const bands = mouth.map((f, i) => new Band(f * own, [0.16, 0.12, 0.12][i]!));
  const start = round(from * rate);
  const long = round(seconds * rate);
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
function* shout(seconds: number, count: number, mouth: Vowel, pitch: (t: number) => number, late: number, up: number, down: number, louder = 1, tones?: Tones): Making {
  const near = blank(seconds);
  for (let i = 0; i < count; i++) {
    const wait = random() ** 1.5 * late;
    voice(near, wait, (seconds - wait) * (0.55 + random() * 0.45), mouth, throatOf() * louder, pitch, swell(up * spread(0.4), down), 0.2 + random() ** 2 * 0.8);
    yield;
  }
  const [a, b, c] = mouth;
  const out = yield* seats(seconds, tones ?? [[a * 0.8, 0.35], [a * 1.25, 1], [b, 0.8], [c, 0.4], [3700, 0.16]], 0.45, (t) => min(1, t / (up * 1.6)) * (1 - t) ** (0.6 + down));
  const mix = (0.42 * loudness(out)) / loudness(near);
  for (let i = 0; i < out.length; i++) out[i]! += near[i]! * mix;
  return level(out);
}

/** One person calling out. */
function* lone(): Making {
  const out = blank(0.55);
  voice(out, 0, 0.5, [560, 1750, 2600], throatOf() * 1.2, (t) => 1.5 - t * 0.35, swell(0.08, 0.5), 1);
  yield;
  return level(out);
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
  /** A push: the edge drops in, carves, and trails off as the foot leaves the ice. */
  push: { copies: 8, make: function* (): Making {
    const [first, full] = [0.6 + random() * 0.4, 0.42 + random() * 0.16];
    const bite = (t: number): number => min(1, t / 0.09) * (first + (1 - first) * min(1, t / full));
    return level(yield* carve(0.56 * spread(0.18), (t) => bite(t) * (t < full ? 1 : exp((full - t) * 7) * min(1, (1 - t) * 5)), 1, 0.95));
  } },
  /** Both skates thrown sideways: snow piling up in front of the blades. */
  stop: { copies: 4, make: function* (): Making {
    return level(yield* carve(0.75 * spread(0.12), (t) => min(1, t / 0.07) * (1 - t) ** 1.6, 1.7, 0.6));
  } },
  /** Someone sliding along on their back. */
  slide: { copies: 2, make: function* (): Making {
    return level(yield* scrape(0.9, (t) => min(1, t / 0.1) * (1 - t) ** 1.3, 1300, 1.6));
  } },
  /** The steady whisper of a glide. Goes round and round. */
  glide: { copies: 1, make: function* (): Making {
    return level(loop(yield* carve(4.4, () => 1, 1.1, 0.5), 4));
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
          voice(near, at, long, VOWELS[Math.floor(random() * VOWELS.length)]!, high * spread(0.18), (t) => 1.05 - t * 0.12, swell(0.25, 0.4), close, true);
          at += long * (0.9 + random() * 0.5);
        }
        at += 1 + random() * 3;
        yield;
      }
    }
    const out = loop(yield* seats(7.6, [[110, 0.5], [330, 0.2], [650, 1], [1050, 0.7], [1800, 0.42], [3000, 0.16]], 1, () => 1), 7);
    const mix = (0.3 * loudness(out)) / loudness(near);
    for (let i = 0; i < out.length; i++) out[i]! += near[i]! * mix;
    return level(out);
  } },
  ooh: { copies: 2, dull: true, make: () => shout(1.5, 12, [340, 860, 2300], (t) => 1.05 + 0.3 * sin(min(1, t * 2.2) * PI * 0.6) - t * 0.45, 0.16, 0.12, 0.5, 1.15) },
  yeah: { copies: 2, dull: true, make: () => shout(3.2, 16, [690, 1500, 2550], (t) => 1.25 - (t - 0.3) ** 2 * 0.5, 0.5, 0.05, 0.6, 1.35, ROAR) },
  groan: { copies: 2, dull: true, make: () => shout(1.8, 12, [610, 960, 2400], (t) => 1.15 - t * 0.42, 0.25, 0.15, 0.6) },
  boo: { copies: 2, dull: true, make: () => shout(2.4, 12, [310, 720, 2250], (t) => 1 - t * 0.12, 0.5, 0.12, 0.35) },
  /** The goal horn: four big pipes on compressed air, holding one steady chord until the valve shuts. */
  horn: { copies: 1, dull: true, make: function* (): Making {
    const out = blank(3.4);
    const breath = new Band(900, 1.4);
    for (const [pipe, loud] of [[98, 0.7], [155.6, 1], [196, 0.95], [233.1, 0.8]] as const) {
      // One turn of the note, brassy up to about 800 and dull above.
      const wave = new Float32Array(1024);
      for (let n = 1; n * pipe < 4200; n++) {
        const start = random() * 6;
        for (let i = 0; i < 1024; i++) wave[i]! += ((n === 1 ? 0.8 : 1) * loud * sin(start + (2 * PI * n * i) / 1024)) / (1 + ((n * pipe) / 850) ** 2);
      }
      yield;
      // Two of each, not quite in tune, so that it beats slowly.
      for (const off of [1, 1 + 0.002 + random() * 0.002]) {
        const late = random() * 0.05;
        let turn = random();
        for (let i = 0; i < out.length; i++) {
          if (i % 9000 === 8999) yield;
          const t = i / rate - late;
          if (t < 0) continue;
          // The pitch pushes up as the air reaches full pressure.
          turn += (pipe * off * (1 - 0.035 * exp(-t / 0.05))) / rate;
          const at = (turn % 1) * 1024;
          const from = Math.floor(at);
          out[i]! += (wave[from]! + (wave[(from + 1) % 1024]! - wave[from]!) * (at - from)) * min(1, t / 0.07) * min(1, max(0, 3.1 - t) / 0.18);
        }
      }
    }
    for (let i = 0; i < out.length; i++) out[i]! += breath.run(hiss()) * 0.5 * min(1, i / 900) * min(1, max(0, 3.15 * rate - i) / 5000);
    return level(out);
  } },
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
    for (let who = 0; who < 26; who++) clap(out, random() ** 1.4 * 0.055, 0.2 + random() * 0.8);
    return level(out);
  } },
} satisfies Record<string, { copies: number; dull?: boolean; make: () => Making }>;

export type SampleName = keyof typeof MAKERS;
export const SAMPLE_NAMES = Object.keys(MAKERS) as SampleName[];

export const rateOf = (name: SampleName): number => ('dull' in MAKERS[name] ? FULL / 2 : FULL);

/** Makes one copy of a sound. Finish it before starting another. */
export function make(name: SampleName): Making {
  rate = rateOf(name);
  return MAKERS[name].make();
}

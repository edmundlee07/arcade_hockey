import { PLACES } from '../data/places';
import type { Place } from '../data/places';
import { RINK } from '../data/tuning';
import { CENTER_X } from '../sim/rink';
import type { GameEvent } from '../sim/types';
import { HORNS, lengthOf } from './horns';
import { BUILDS, notesOf, STROLLS } from './music';
import { TEAM_IDS } from '../data/teams';
import type { TeamId } from '../data/teams';
import type { Drum, Note, Tune } from './music';
import { make, MAKERS, rateOf, SAMPLE_NAMES } from './samples';
import type { SampleName } from './samples';

export type SoundMode = 'on' | 'effects' | 'off';

/** How loud the crowd is when nothing is happening, and with the puck right by a net. */
const MURMUR = 0.17;
const TENSE = 0.4;
/** The same for the people round an outdoor rink, who are far fewer. */
const [CHATTER, LOUDER] = [0.14, 0.27];

/** Where a sound goes: seconds from now, how fast it starts, and how much of it echoes round the arena. */
interface Way { at?: number; attack?: number; wet?: number }
/**
 * Where things are in each recording, in seconds: from, and how long. Each has
 * a little to spare around it, as browsers unpack mp3 slightly early or late.
 * With two more numbers it is a surge: how long it takes to build, and to fade.
 */
const PIECES: Record<string, Partial<Record<SampleName, readonly (readonly [from: number, long: number, build?: number, fade?: number])[]>>> = {
  skates: {
    push: [[0, 0.85], [0.9, 0.85], [1.8, 0.85], [2.7, 0.85]],
    stop: [[3.6, 0.85]],
    glide: [[5, 4]],
  },
  crowd: {
    // One steady crowd. The roars and cheers are that same crowd, swelling.
    murmur: [[0.35, 9]],
    yeah: [[0.35, 6.6, 1.15, 2.6], [2.7, 6.6, 1.15, 2.6]],
    cheer: [[0.4, 3.2, 0.35, 2.2], [5.2, 3.2, 0.35, 2.2]],
  },
};
const pause = (ms: number): Promise<void> => new Promise((go) => setTimeout(go, ms));

/** For made sounds: `rate` plays it faster and higher, or slower and lower. `copy` asks for one in particular, exactly as it is. */
interface Play { at?: number; wet?: number; rate?: number; side?: number; copy?: number }

/** All sounds are made on the fly, so there is nothing to download. */
export class Sound {
  mode: SoundMode = 'on';
  /** How loud the crowd is, against a usual night. */
  house = 1;
  /** Outside there is no building to echo, no organ but on the radio, and only a few people watching. */
  venue: Place = 'arena';
  /** Whether there is a real crowd, with everything that comes with it. */
  private get full(): boolean {
    return !!PLACES[this.venue].full;
  }

  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private crowd!: GainNode;
  private openAir!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private organ!: GainNode;
  private pipe!: PeriodicWave;
  /** The same organ from further away, for during play: its filters, and how much of it is heard at once and off the walls. */
  private loft!: GainNode;
  private tin!: BiquadFilterNode;
  private felt!: BiquadFilterNode;
  private near!: GainNode;
  private far!: GainNode;
  /** Whether that is the one being played, how long until the next tune, and how long your side has been pressing. */
  private behind = false;
  private rest = 1;
  private pushed = 0;
  /** Seconds since it last built up, and the last quiet tune, so it isn't played twice running. */
  private built = 16;
  private lastTune: Tune | null = null;
  /** The empty space of the arena. */
  private hall!: ConvolverNode;
  private blades!: GainNode;
  /** The wind, for outside, and how much of everything the walls send back. */
  private wind!: GainNode;
  private walls!: GainNode;
  /** Where the sounds being made now come from: -1 left, 1 right. */
  private side = 0;
  private base = MURMUR;
  private swelling = 0;
  /** The made sounds, a few of each, and which was used last. */
  private readonly made: Partial<Record<SampleName, { copies: AudioBuffer[]; last: number }>> = {};
  /** Most of them are made before anybody presses a key, while there is nothing to hear yet. */
  private making: Generator<void> | null = null;
  /** When to go on with that. */
  private rested = 0;
  /** Sounds that are still to come out of a recording, so they aren't made as well. */
  private readonly coming = new Set<SampleName>();
  private readonly real = new Set<SampleName>();
  /** Two seconds of noise, and what the hall does to a clap in each ear. */
  private hissing!: Float32Array<ArrayBuffer>;
  private echoes: Float32Array<ArrayBuffer>[] = [];
  /** When sound was first allowed, and which sounds have been left running since. */
  private since = 0;
  private readonly running = new Set<SampleName>();
  /** Where the play is. Things further away are quieter. */
  private readonly ear = { x: CENTER_X, y: 0 };
  /** Seconds until someone in the crowd does something, and until everybody claps along. */
  private mood = 0;
  private lone = 3;
  private along = 12;
  /** The tune that is playing. Notes are handed over a moment before they are due. */
  private playing: { tune: Tune; notes: Note[]; seconds: number; from: number; next: number; loop: boolean } | null = null;

  /** `recordings` are used in place of our own sounds, if there are any: data: addresses, by their names in PIECES. */
  constructor(private readonly recordings: Readonly<Record<string, string>> = {}) {
    for (const name of Object.keys(recordings)) for (const piece of Object.keys(PIECES[name] ?? {})) this.coming.add(piece as SampleName);
    this.making = this.make();
  }

  /** Browsers only allow sound after a key press or click. */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    // Keeps a horn, a cheer and a hit all at once from crackling.
    const squeeze = ctx.createDynamicsCompressor();
    squeeze.threshold.value = -14;
    squeeze.ratio.value = 14;
    squeeze.attack.value = 0.002;
    const out = ctx.createGain();
    out.gain.value = 0.85;
    this.master.connect(squeeze).connect(out).connect(ctx.destination);
    this.hall = ctx.createConvolver();
    this.walls = ctx.createGain();
    this.hall.connect(this.walls).connect(this.master);

    while (this.making && !this.hissing) this.making.next();
    this.noise = ctx.createBuffer(1, this.hissing.length, ctx.sampleRate);
    this.noise.copyToChannel(this.hissing, 0);

    this.loft = this.rafters(ctx);
    this.sit(false);
    // Organ pipes: the note, plus quieter octaves and fifths above it.
    this.pipe = ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, 0.55, 0.3, 0.28, 0, 0.12, 0, 0.1]));

    // Wind is that same noise with only its low, hollow part left.
    const air = ctx.createBufferSource();
    air.buffer = this.noise;
    air.loop = true;
    const hollow = ctx.createBiquadFilter();
    hollow.type = 'bandpass';
    hollow.frequency.value = 330;
    hollow.Q.value = 1.1;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    air.connect(hollow).connect(this.wind).connect(this.master);
    air.start();

    // Both silent until their sounds have been made.
    this.crowd = ctx.createGain();
    this.crowd.gain.value = MURMUR;
    // Outdoors it loses the rumble of a full building, and is only voices.
    this.openAir = ctx.createBiquadFilter();
    this.openAir.type = 'highpass';
    this.openAir.frequency.value = 20;
    this.crowd.connect(this.openAir).connect(this.master);
    this.blades = ctx.createGain();
    this.blades.gain.value = 0;
    this.blades.connect(this.master);
    this.since = performance.now();
    // Whatever can't be unpacked is made instead.
    // One at a time and a moment later, as the picture is busy when a key is first pressed.
    void (async () => {
      for (const [name, address] of Object.entries(this.recordings)) {
        await pause(120);
        const pieces = PIECES[name] ?? {};
        const fine = await this.unpack(ctx, address, pieces).then(() => true, () => false);
        for (const piece of Object.keys(pieces) as SampleName[]) this.coming.delete(piece);
        if (!fine) this.making = this.make();
      }
    })();
  }

  /** Cuts a recording into its pieces. */
  private async unpack(ctx: AudioContext, address: string, pieces: (typeof PIECES)[string]): Promise<void> {
    const text = atob(address.slice(address.indexOf(',') + 1));
    const packed = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) packed[i] = text.charCodeAt(i);
    const all = await ctx.decodeAudioData(packed.buffer);
    for (const name of SAMPLE_NAMES) {
      if (!pieces[name]) continue;
      const copies: AudioBuffer[] = [];
      for (const [from, long, build, fade = 1] of pieces[name]) {
        const at = Math.round(from * all.sampleRate);
        const piece = ctx.createBuffer(all.numberOfChannels, Math.round(long * all.sampleRate), all.sampleRate);
        for (let c = 0; c < all.numberOfChannels; c++) piece.copyToChannel(all.getChannelData(c).subarray(at, at + piece.length), c);
        if (build) for (let c = 0; c < all.numberOfChannels; c++) {
          await pause(30);
          surge(piece.getChannelData(c), all.sampleRate, build, fade);
        }
        copies.push(piece);
      }
      this.made[name] = { copies, last: -1 };
      this.real.add(name);
    }
  }

  /** True once every sound has been made, a few seconds after the first key press. */
  get ready(): boolean {
    return !this.making && !(this.ctx && this.coming.size);
  }

  /** Makes whatever there isn't yet, a little at a time. */
  private *make(): Generator<void> {
    if (!this.hissing) {
      const data = new Float32Array(NOISE);
      for (let i = 0; i < NOISE; i++) data[i] = Math.random() * 2 - 1;
      this.hissing = data;
    }
    yield;
    if (!this.echoes.length) this.echoes = yield* echo();
    for (const name of SAMPLE_NAMES) {
      if (this.coming.has(name)) continue;
      const set = (this.made[name] ??= { copies: [], last: -1 });
      // A recording may have more of them, or fewer.
      for (let i = set.copies.length; !this.real.has(name) && i < MAKERS[name].copies; i++) {
        const data = yield* make(name, i);
        const buffer = new AudioBuffer({ length: data.length, sampleRate: rateOf(name) });
        buffer.getChannelData(0).set(data);
        set.copies.push(buffer);
        yield;
      }
    }
  }

  /** Puts to work what was made before there was sound, one thing at a time. */
  private settle(ctx: AudioContext): void {
    if (!this.hall.buffer) {
      // Nobody misses an echo in the first moment, and taking it in stops a phone for a while.
      if (this.echoes.length && performance.now() > this.since + 350) {
        const b = ctx.createBuffer(2, this.echoes[0]!.length, ctx.sampleRate);
        this.echoes.forEach((data, c) => b.copyToChannel(data, c));
        this.hall.buffer = b;
      }
      return;
    }
    // These two never stop, only get louder and quieter.
    for (const name of ['murmur', 'glide'] as const) {
      const set = this.made[name];
      if (!set || this.running.has(name) || (!this.real.has(name) && set.copies.length < MAKERS[name].copies)) continue;
      this.running.add(name);
      const out = name === 'murmur' ? this.crowd : this.blades;
      set.copies.forEach((copy, i) => {
        const loop = ctx.createBufferSource();
        loop.buffer = copy;
        loop.loop = true;
        // The crowd is all around: a different half of it in each ear.
        const pan = ctx.createStereoPanner();
        pan.pan.value = set.copies.length > 1 ? i * 1.7 - 0.85 : 0;
        loop.connect(pan).connect(out);
        loop.start();
      });
    }
  }

  /** True if the browser is still waiting for a click or a key before it allows sound. */
  get blocked(): boolean {
    return !this.muted && this.ctx?.state === 'suspended';
  }

  /** True if it would be heard, if only somebody had touched the page. */
  get waiting(): boolean {
    return !this.muted && this.ctx?.state !== 'running';
  }

  /**
   * Starts by itself where the browser allows that, such as for somebody who has
   * already clicked on the same site. Asks with an empty one first, as setting
   * everything up would be for nothing if it doesn't.
   */
  async startAlone(): Promise<void> {
    try {
      const ask = new AudioContext();
      for (let i = 0; i < 10 && ask.state !== 'running' && !this.ctx; i++) await pause(50);
      const fine = ask.state === 'running';
      void ask.close();
      if (fine) this.start();
    } catch { /* then it waits to be asked */ }
  }

  /** Carries on after being away, if there was anything to hear before. */
  wake(): void {
    void this.ctx?.resume();
  }

  /**
   * Where the quiet music goes: some of the top and bottom taken off, and the
   * slow shiver of an old electric organ, whose loudspeaker went round and round.
   */
  private rafters(ctx: AudioContext): GainNode {
    const way = ctx.createGain();
    this.tin = ctx.createBiquadFilter();
    this.tin.type = 'highpass';
    this.felt = ctx.createBiquadFilter();
    this.felt.type = 'lowpass';
    this.felt.Q.value = 0.5;
    const shiver = ctx.createDelay(0.02);
    shiver.delayTime.value = 0.004;
    const beat = ctx.createGain();
    beat.gain.value = 0.9;
    const turning = ctx.createOscillator();
    turning.frequency.value = 5.9;
    for (const [amount, what] of [[0.00013, shiver.delayTime], [0.1, beat.gain]] as const) {
      const share = ctx.createGain();
      share.gain.value = amount;
      turning.connect(share).connect(what);
    }
    turning.start();
    this.near = ctx.createGain();
    this.far = ctx.createGain();
    way.connect(this.tin).connect(this.felt).connect(shiver).connect(beat);
    beat.connect(this.near).connect(this.master);
    beat.connect(this.far).connect(this.hall);
    return way;
  }

  get muted(): boolean {
    return this.mode === 'off';
  }

  setMode(mode: SoundMode): void {
    this.mode = mode;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    if (mode !== 'on') this.hush();
  }

  /** Starts a tune after `wait` seconds, unless that same loop is already going. `under` is quietly, behind the play. */
  music(tune: Tune, loop = false, wait = 0.08, under = false): void {
    if (!this.ctx || this.mode !== 'on' || this.ctx.state !== 'running') return;
    if (loop && this.playing?.tune === tune) return;
    this.hush();
    if (under !== this.behind) {
      this.organ.disconnect();
      this.sit(under);
    }
    this.playing = { tune, ...notesOf(tune), from: this.ctx.currentTime + wait, next: 0, loop };
  }

  /** A fresh organ, as the old one may still be dying away. */
  private sit(under: boolean): void {
    this.behind = under;
    this.organ = this.ctx!.createGain();
    if (under) this.organ.connect(this.loft);
    else {
      this.organ.connect(this.master);
      this.organ.connect(this.hall);
    }
  }

  /**
   * The organist, while the puck is in play: a tune, a rest, and another one.
   * `push` is whether your side is pressing at the other end, which is worth
   * dropping everything for, now and then. Call every frame.
   */
  accompany(dt: number, live: boolean, push: boolean): void {
    if (!this.ctx || this.mode !== 'on') return;
    if (!live) {
      if (this.playing && this.behind) this.hush(0.18);
      this.rest = Math.max(this.rest, 0.9);
      return;
    }
    this.built += dt;
    this.pushed = push ? this.pushed + dt : 0;
    const build = this.pushed > 0.7 && this.built > 16;
    if (this.playing) {
      if (build && this.behind) this.strike(BUILDS, 0.3);
    } else if ((this.rest -= dt) <= 0) this.strike(build ? BUILDS : STROLLS, 0.05);
  }

  private strike(from: readonly Tune[], wait: number): void {
    const fresh = from.filter((t) => t !== this.lastTune);
    const tune = fresh[Math.floor(Math.random() * fresh.length)]!;
    this.lastTune = tune;
    if (from === BUILDS) this.built = 0;
    this.rest = 1.6 + Math.random() * 2;
    // Loud enough to fill the quiet parts, and still well under the crowd. Up in the rafters, or out of a little radio in the snow where there are none.
    const { full } = this;
    const t = this.ctx!.currentTime;
    this.tin.frequency.value = full ? 60 : 420;
    this.felt.frequency.value = full ? 2300 : 2900;
    this.near.gain.setValueAtTime(full ? 0.4 : 0.22, t);
    this.far.gain.setValueAtTime(full ? 0.5 : 0, t);
    this.music(tune, false, wait, true);
  }

  /** Stops the music, including notes already handed over, in about three times `fade` seconds. */
  hush(fade = 0.04): void {
    if (!this.ctx || !this.playing) return;
    this.playing = null;
    const old = this.organ;
    old.gain.setTargetAtTime(0, this.ctx.currentTime, fade);
    setTimeout(() => old.disconnect(), fade * 10000);
    this.sit(false);
  }

  /** Call every frame, to keep the music going and finish making the sounds. */
  update(): void {
    // A few thousandths of a second each frame, so that a phone never has to stop for it.
    // Before anybody has pressed a key there is no hurry, and the opening film to keep smooth.
    const now = performance.now();
    if (this.making && now > this.rested) {
      const [spend, ease] = this.ctx ? [4, 1] : [2, 4];
      while (this.making && performance.now() < now + spend) if (this.making.next().done) this.making = null;
      const done = performance.now();
      this.rested = done + (done - now) * ease;
    }
    if (this.ctx) this.settle(this.ctx);
    const p = this.playing;
    if (!p || !this.ctx) return;
    // Far enough that getting a whole rink ready in one go doesn't leave a hole in it. `hush` stops even what is handed over.
    const ahead = this.ctx.currentTime + 1.8;
    while (p.next < p.notes.length && p.from + p.notes[p.next]!.at < ahead) {
      const n = p.notes[p.next++]!;
      // After a stall, skip what was missed instead of playing it all at once.
      if (p.from + n.at > this.ctx.currentTime - 0.05) this.pipeNote(n, p.from + n.at);
      if (!p.loop || p.next < p.notes.length) continue;
      p.next = 0;
      p.from += p.seconds;
    }
    // All handed over isn't all heard: until it is, there is still something for `hush` to stop.
    if (p.next === p.notes.length && this.ctx.currentTime > p.from + p.seconds + 0.5) this.playing = null;
  }

  private drum(drum: Drum, at: number): void {
    const way = { at: at - this.ctx!.currentTime };
    this.side = 0;
    if (drum === 'k') this.tone('sine', 130, 42, 0.13, 0.4, way, this.organ);
    else if (drum === 'h') this.hiss(0.03, 7000, 0.05, way, this.organ);
    else if (drum === 's') this.hiss(0.09, 1900, 0.16, way, this.organ);
    else for (const late of [0, 0.011, 0.024]) this.hiss(0.05, 1300 + late * 9000, 0.17, { at: way.at + late }, this.organ);
  }

  private pipeNote(n: Note, at: number): void {
    if (n.drum) return this.drum(n.drum, Math.max(at, this.ctx!.currentTime));
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    if (n.low) o.type = 'triangle';
    else o.setPeriodicWave(this.pipe);
    o.frequency.value = n.hertz;
    g.gain.setValueAtTime(0, at);
    // Softly behind the play, as a hard start would click.
    g.gain.linearRampToValueAtTime(n.volume, at + (this.behind ? 0.03 : 0.012));
    g.gain.setValueAtTime(n.volume, at + Math.max(this.behind ? 0.04 : 0.02, n.length - 0.04));
    g.gain.linearRampToValueAtTime(0, at + n.length + 0.02);
    o.connect(g).connect(this.organ);
    o.start(at);
    o.stop(at + n.length + 0.05);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  /** Plays a made sound. Never the same copy twice running, and never at quite the same pitch. */
  private sample(name: SampleName, volume: number, { at = 0, wet = 0, rate = 1, side = this.side, copy }: Play = {}): void {
    const ctx = this.ctx!;
    const set = this.made[name];
    if (!set?.copies.length || volume < 0.01) return;
    set.last = copy ?? (set.last + 1 + Math.floor(Math.random() * Math.max(1, set.copies.length - 1))) % set.copies.length;
    const source = ctx.createBufferSource();
    source.buffer = set.copies[set.last]!;
    source.playbackRate.value = copy === undefined ? rate * (0.95 + Math.random() * 0.1) : rate;
    const g = ctx.createGain();
    g.gain.value = volume;
    let last: AudioNode = source.connect(g);
    if (side) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = side;
      last = g.connect(pan);
    }
    last.connect(this.master);
    if (wet) {
      const send = ctx.createGain();
      send.gain.value = wet;
      last.connect(send).connect(this.hall);
    }
    source.start(ctx.currentTime + at);
  }

  /** Points the next sounds left or right, and says how loud something there would be. */
  private place(x: number, y: number): number {
    this.side = Math.max(-0.7, Math.min(0.7, ((x - CENTER_X) / CENTER_X) * 0.8));
    return Math.max(0.1, 1 / (1 + (Math.hypot(x - this.ear.x, y - this.ear.y) / 140) ** 2));
  }

  /**
   * The rink around the play. Call every frame with how fast the player being
   * watched is going, how close the puck is to a net from 0 to 1, and where it is.
   */
  scene(dt: number, speed: number, danger: number, x: number, y: number): void {
    if (!this.ctx || this.muted) return;
    this.ear.x = x;
    this.ear.y = y;
    const t = this.ctx.currentTime;
    this.blades.gain.setTargetAtTime(speed < 30 ? 0 : Math.min(1, speed / 230) * 0.03, t, 0.08);
    const { full } = this;
    const [calm, tense] = full ? [MURMUR, TENSE] : [CHATTER, LOUDER];
    this.base = (calm + (tense - calm) * danger) * this.house;
    this.openAir.frequency.setTargetAtTime(full ? 20 : 340, t, 0.1);
    // It breathes a little, even when nothing is happening.
    this.mood += (Math.random() * 2 - 1) * 0.6 * Math.sqrt(dt) - this.mood * 0.35 * dt;
    this.base *= Math.exp(Math.max(-0.4, Math.min(0.4, this.mood * 0.5)));
    // A stadium has walls, but they are a long way off.
    this.walls.gain.setTargetAtTime({ arena: 1, classic: 0.6, pond: 0.12, backyard: 0.12 }[this.venue], t, 0.1);
    // It comes and goes in gusts. The lake is more open than the yard.
    this.wind.gain.setTargetAtTime({ arena: 0, classic: 0.03, pond: 0.085, backyard: 0.035 }[this.venue] * (1 + Math.max(-0.7, Math.min(0.9, this.mood))), t, 0.7);
    if (this.gust > 0) this.wind.gain.setTargetAtTime(0.03 + this.gust * 0.17, t, 0.3);
    if (t > this.swelling) this.crowd.gain.setTargetAtTime(this.base, t, 0.4);
    if ((this.lone -= dt) <= 0) {
      this.lone = 2.5 + Math.random() * 5;
      const what = Math.random();
      if (!full) {
        const side = Math.random() * 1.6 - 0.8;
        this.lone *= 0.8;
        if (this.venue === 'backyard' && what < 0.2) this.bark(0.1);
        else if (what < 0.75) this.sample('hey', 0.11, { side, rate: 0.95 + Math.random() * 0.5 });
        // Mittens, which don't clap very loud.
        else for (let i = 0; i < 5; i++) this.sample('clap', 0.07, { at: i * 0.24 + Math.random() * 0.03, side, rate: 0.72 });
      } else this.sample(what < 0.45 ? 'hey' : what < 0.7 ? 'whistle' : 'applause', what < 0.45 ? 0.16 : 0.07, { wet: 0.9, side: Math.random() * 1.6 - 0.8 });
    }
    if ((this.along -= dt) <= 0) {
      this.along = 16 + Math.random() * 14;
      // Never over a tune, as they would keep different time.
      if (danger < 0.3 && full && !this.playing) {
        this.clapAlong();
        this.rest = Math.max(this.rest, 6.6);
      }
    }
  }

  /** The building claps: one, two, one-two-three. */
  clapAlong(): void {
    if (!this.ctx || this.muted) return;
    for (let bar = 0; bar < 3; bar++) {
      for (const beat of [0, 0.5, 1, 1.25, 1.5]) this.sample('clap', 0.2 + bar * 0.06, { at: 0.1 + bar * 2 + beat, wet: 0.6, side: 0 });
    }
  }

  /**
   * One push of a skate, or both thrown sideways to stop. `power` is 0 to 1.
   * It sits just above the crowd: `mine`, the player being steered, is heard
   * clearly, and everyone else is only a hint of movement around them.
   */
  skate(x: number, y: number, power: number, stopping: boolean, mine: boolean): void {
    if (!this.ctx || this.muted) return;
    const near = this.place(x, y) * (mine ? 1 : 0.35);
    if (stopping) this.sample('stop', near * (0.16 + power * 0.2), { wet: 0.25 });
    else this.sample('push', near * (0.1 + power * 0.16), { wet: 0.25, rate: 0.95 + power * 0.08 });
  }

  /** Leaves a place quietly: `scene` brings its air back when play starts. */
  still(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(0, t, 0.3);
    this.walls.gain.setTargetAtTime(1, t, 0.3);
  }

  /** The dog next to the rink. */
  private bark(volume: number, at = 0): void {
    this.side = -0.5;
    for (const late of [0, 0.24]) {
      this.tone('sawtooth', 420, 190, 0.11, volume, { at: at + late, attack: 0.012 });
      this.hiss(0.09, 900, volume * 1.4, { at: at + late, attack: 0.01 });
    }
  }

  /** How hard it is snowing, from 0 to 1. */
  gust = 0;

  /** Air brakes and a two-note horn, or whatever is on a tractor. */
  private honk(): void {
    const notes = this.full ? [311, 392] : [466];
    for (const at of this.full ? [0] : [0, 0.2]) for (const f of notes) this.tone('square', f, f * 0.985, this.full ? 0.42 : 0.13, 0.13, { at, attack: 0.02, wet: 0.35 });
  }

  /** What a handful of people do: shout, clap in their mittens, and ring a bell. */
  private few(how: 'ooh' | 'yeah' | 'groan', volume: number): void {
    const many = how === 'yeah' ? 7 : 2;
    for (let i = 0; i < many; i++) {
      const side = (i % 2 ? 1 : -1) * (0.3 + Math.random() * 0.5);
      // Some of them are children.
      this.sample('hey', volume * (0.18 + Math.random() * 0.16), { at: 0.08 + i * 0.11 + Math.random() * 0.12, side, rate: how === 'groan' ? 0.78 : 0.95 + (i % 3) * 0.28 });
    }
    if (how === 'groan') return;
    for (let i = 0; i < many * 4; i++) this.sample('clap', volume * 0.09, { at: 0.35 + i * 0.09 + Math.random() * 0.07, side: (i % 2 ? 1 : -1) * 0.5, rate: 0.72 });
    if (how === 'ooh') return;
    if (this.venue === 'backyard') this.bark(0.2 * volume, 0.5);
    // A cowbell, shaken hard.
    this.side = 0.45;
    for (let i = 0; i < 14; i++) for (const [k, v] of [[1, 1], [1.51, 0.6]] as const) this.tone('square', 562 * k, 548 * k, 0.09, 0.05 * v * volume, { at: 0.2 + i * 0.115 + (i % 2) * 0.03 });
    this.side = 0;
  }

  /** The bench bangs its sticks on the boards for a good play. */
  private bench(count: number, volume: number, at: number): void {
    if (!this.full) return;
    for (let i = 0; i < count; i++) this.sample('tap', volume * (0.5 + Math.random() * 0.5), { at: at + i * 0.075 + Math.random() * 0.09, wet: 0.5, rate: 0.72, side: 0.55 });
  }

  /** `ours` is false when a goal is scored against the only person playing. `team` is whoever did it. */
  play(e: GameEvent, ours: boolean, team: TeamId): void {
    if (!this.ctx || this.muted) return;
    const p = e.power;
    const near = e.type === 'punch' ? 1 : 0.35 + 0.65 * this.place(e.x, e.y);
    if (e.type === 'punch') this.side = e.x * 0.3;
    switch (e.type) {
      case 'shot':
        this.sample('slap', 0.6 + p * 0.9, { wet: 0.4 * p, rate: 1.2 - p * 0.25 });
        // A full one has a boom behind it, and the puck hums away.
        if (p > 0.7) {
          this.tone('sine', 95, 38, 0.2, 0.5, { wet: 0.3 });
          this.hiss(0.35, 900, 0.14, { at: 0.03, attack: 0.08 });
        }
        break;
      case 'pass':
        this.sample('tap', 0.9 * near, { wet: 0.1 });
        break;
      case 'pickup':
        // Nothing for this one: a pass and then a catch, over and over, sound like a clock.
        break;
      case 'burst':
        for (const at of [0, 0.16]) this.sample('push', 0.3 * near, { at, wet: 0.25, rate: 1.08 });
        break;
      case 'board':
        if (this.venue === 'backyard' || this.venue === 'pond') {
          // Hollow planks, and none of them nailed down quite right.
          this.tone('triangle', 210 + Math.random() * 70, 120, 0.09, (0.25 + p * 0.5) * near);
          this.sample('tap', (0.4 + p * 0.8) * near, { rate: 0.6 });
          this.sample('clatter', p * 0.25 * near, { at: 0.05, rate: 1.2 });
          break;
        }
        this.sample('boards', (0.2 + p * 0.8) * near, { wet: 0.35, rate: 1.35 - p * 0.2 });
        this.sample('tick', (0.2 + p * 0.4) * near, { rate: 0.7 });
        break;
      case 'post':
        // Bells and pipes ring at odd, uneven pitches.
        [1, 2.76, 5.4, 8.9].forEach((k, i) => this.tone('sine', 640 * k, 636 * k, 1.1 / (i + 1), (0.3 + p * 0.2) / (1 + i * 0.7), { wet: 0.5 }));
        this.hiss(0.02, 5000, 0.5);
        this.react('ooh', 0.5);
        break;
      case 'save':
        // Rubber into a big leg pad.
        this.sample('crunch', 0.45 + p * 0.3, { wet: 0.2, rate: 1.3 });
        this.sample('tick', 0.4, { rate: 0.6 });
        if (p > 0.6) {
          this.react('ooh', 0.35 + p * 0.25);
          this.sample('applause', 0.22, { at: 0.5, wet: 0.5, side: 0 });
          this.bench(5, 0.2, 0.55);
        }
        break;
      case 'faceoff':
        break;
      case 'goal':
        this.side = 0;
        if (!this.full) {
          // Somebody has brought the team's own horn along, on the back of a truck.
          this.sample('horn', ours ? 1.2 : 0.8, { wet: 0.25, side: 0.3, copy: TEAM_IDS.indexOf(team) });
          this.few(ours ? 'yeah' : 'groan', 1);
          this.swell(ours ? 0.42 : 0.16, ours ? 4.5 : 1.5, 0.5);
          break;
        }
        if (!ours) {
          // The visitors get theirs too, from the far end of the building.
          this.sample('horn', 1, { wet: 0.9, copy: TEAM_IDS.indexOf(team) });
          this.react('groan', 0.4);
          this.around('boo', 0.28, 1.2);
          break;
        }
        this.celebrate(team);
        this.bench(14, 0.3, 0.5);
        break;
      case 'bump':
        this.sample('crunch', (0.3 + p * 0.6) * near, { wet: 0.12, rate: 1.25 });
        this.sample('tap', 0.2 * near);
        break;
      case 'hit': {
        // Shoulder, breath, stick and body, in the order they happen.
        const edge = Math.min(e.x, RINK.width - e.x, e.y, RINK.height - e.y);
        this.sample('crunch', 1.3, { wet: 0.45, rate: 0.92 });
        this.tone('sine', 120, 30, 0.34, 0.75, { wet: 0.4 });
        this.sample('oof', 0.7, { at: 0.05, wet: 0.15 });
        if (edge < 75 && this.venue !== 'pond') this.sample('boards', 0.95, { at: 0.03, wet: 0.45, rate: 0.95 });
        this.sample('clatter', 0.8, { at: 0.2, wet: 0.3 });
        this.sample('crunch', 0.4, { at: 0.34, wet: 0.2, rate: 1.15 });
        this.sample('slide', 0.5, { at: 0.36, wet: 0.1 });
        this.react('ooh', 0.75);
        if (this.full) this.sample('cheer', 0.22, { at: 0.75, wet: 0.7, side: 0 });
        this.sample('applause', 0.25, { at: 0.9, wet: 0.5, side: 0 });
        this.bench(8, 0.26, 0.6);
        break;
      }
      case 'punch':
        this.sample('crunch', 1.1, { wet: 0.15, rate: 1.4 });
        this.tone('sine', 210, 60, 0.09, 0.45);
        if (Math.random() < 0.4) this.sample('oof', 0.4, { at: 0.03, rate: 1.1 });
        break;
      case 'slam':
        // A goalie's stick, flat on the ice.
        this.sample('clatter', 1.1 * near, { wet: 0.4, rate: 0.85 });
        this.sample('tap', 1.4 * near, { wet: 0.3, rate: 0.7 });
        break;
      case 'fumble':
        this.sample('tick', 0.8 * near, { rate: 0.7 });
        this.sample('tap', 0.4 * near, { at: 0.04 });
        break;
      case 'pulled':
        this.react('ooh', 0.55);
        break;
      case 'gloves':
        this.side = 0;
        // A boxing bell, twice.
        for (const at of [0, 0.22]) [1, 2.4, 3.9].forEach((k, i) => this.tone('sine', 880 * k, 876 * k, 0.8 / (i + 1), 0.22 / (i + 1), { at, wet: 0.4 }));
        this.react('yeah', 0.5, 6);
        // Two sticks and four gloves, dropped.
        this.sample('clatter', 0.5, { at: 0.1, side: -0.3 });
        this.sample('clatter', 0.45, { at: 0.24, side: 0.3 });
        break;
      case 'return':
        this.tone('triangle', 520, 780, 0.12, 0.2);
        this.tone('triangle', 780, 1040, 0.12, 0.2, { at: 0.12 });
        break;
      case 'steal':
        this.sample('tap', 1.1 * near, { rate: 1.15 });
        this.sample('tick', 0.9 * near, { at: 0.04 });
        break;
      case 'drop':
        this.whistle();
        this.sample('tap', 0.45, { at: 0.08, rate: 0.8 });
        break;
      case 'horn':
        this.side = 0;
        if (!this.full) {
          // Somebody has a whistle, and somebody else brought a can with a little horn on it.
          this.whistle(1.1);
          if (p === 1) this.sample('horn', 0.26, { at: 0.32, wet: 0.3, side: -0.35, copy: TEAM_IDS.length + 1 });
          this.few('yeah', 0.6);
          break;
        }
        // Only a small one when a single shot has run out of time.
        if (p === 1) this.sample('horn', 0.58, { wet: 0.8, copy: TEAM_IDS.length });
        else this.sample('horn', 0.34, { wet: 0.6, rate: 0.8, copy: TEAM_IDS.length + 1 });
        this.swell(0.45, p === 1 ? 2.6 : 1.5);
        this.sample('applause', 0.4, { at: p === 1 ? 1.3 : 0.5, wet: 0.5 });
        break;
      case 'trip':
        // Wood on a boot, and somebody going down.
        this.sample('tap', 1.2 * near, { rate: 0.8 });
        if (p < 1) break;
        this.sample('oof', 0.45 * near, { at: 0.08 });
        this.sample('crunch', 0.6 * near, { at: 0.2, wet: 0.2, rate: 1.1 });
        this.sample('slide', 0.4 * near, { at: 0.24, wet: 0.1 });
        this.react('ooh', 0.6);
        break;
      case 'warning':
        this.sample('hey', 0.34, { at: 0.12, side: 0, rate: 0.82 });
        break;
      case 'delayed':
        // Whoever has been let down by it lets everybody know.
        this.react(ours ? 'groan' : 'ooh', 0.55);
        break;
      case 'penalty':
        this.side = 0;
        for (const at of [0, 0.34]) this.whistle(1.15, at);
        this.react(ours ? 'groan' : 'yeah', 0.5, 4);
        break;
      case 'hold':
        this.whistle(0.5);
        break;
      case 'hot':
        // Going up like a match, and then a roar.
        this.hiss(0.5, 2600, 0.3, { at: 0.55, attack: 0.02, wet: 0.3 });
        this.hiss(1.3, 420, 0.42, { at: 0.65, attack: 0.25, wet: 0.4 });
        this.tone('sawtooth', 90, 240, 0.7, 0.12, { at: 0.55, attack: 0.3 });
        break;
      case 'golden':
        this.side = 0;
        [784, 988, 1175, 1568].forEach((f, i) => {
          this.tone('triangle', f, f, 0.5, 0.2, { at: i * 0.085, wet: 0.5 });
          this.tone('sine', f * 3, f * 3, 0.3, 0.05, { at: i * 0.085, wet: 0.6 });
        });
        this.react('ooh', 0.6);
        break;
      case 'crack':
        // Lake ice sings when it goes.
        this.hiss(0.05, 3400, p * 0.7 * near, { wet: 0.4 });
        if (p < 0.3) break;
        this.tone('triangle', 1900, 160, 0.16, 0.5 * near, { wet: 0.7 });
        this.tone('sine', 620, 90, 0.7, 0.3 * near, { at: 0.05, wet: 0.8 });
        for (let i = 0; i < 5; i++) this.hiss(0.03, 2400 + i * 500, 0.24 * near, { at: 0.06 + i * 0.05 + Math.random() * 0.04, wet: 0.4 });
        break;
      case 'dog':
        this.bark(p === 1 ? 0.3 : 0.2, p === 1 ? 0 : 0.1);
        if (p === 1) this.bark(0.26, 0.6);
        this.side = 0;
        if (p > 0.6) this.few('yeah', 0.4);
        break;
      case 'squall':
        this.hiss(2.6, 520, 0.3, { attack: 1.1 });
        break;
      case 'splat':
        this.sample('crunch', 0.5 * p * near, { rate: 0.55 });
        this.tone('sine', 260, 70, 0.16, 0.5 * p * near);
        this.hiss(0.12, 620, 0.5 * p * near, { attack: 0.01 });
        if (p === 1) this.react('ooh', 0.4);
        break;
      case 'glass':
        this.shatter();
        this.react('yeah', 0.7, 3);
        break;
      case 'swept':
        // Another step up for each patch.
        this.hiss(0.22, 1800, 0.22, { attack: 0.04 });
        this.tone('triangle', 440 * 2 ** (p * 1.25), 440 * 2 ** (p * 1.25), 0.14, 0.26, { wet: 0.2 });
        if (p === 1) [880, 1109, 1319, 1760].forEach((f, i) => this.tone('triangle', f, f, 0.35, 0.2, { at: 0.12 + i * 0.09, wet: 0.4 }));
        break;
      case 'honk':
        this.honk();
        break;
    }
  }

  /** The official's whistle, with the pea rattling inside. */
  private whistle(volume = 1, at = 0): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const pea = ctx.createOscillator();
    const wobble = ctx.createGain();
    o.type = 'square';
    o.frequency.value = 2350;
    pea.frequency.value = 38;
    wobble.gain.value = 130;
    pea.connect(wobble).connect(o.frequency);
    o.connect(this.envelope(0.17 * volume, 0.28, { at, attack: 0.015, wet: 0.4 }));
    for (const n of [o, pea]) {
      n.start(ctx.currentTime + at);
      n.stop(ctx.currentTime + at + 0.3);
    }
  }

  /**
   * The horn comes first, on its own, with everybody already on their feet
   * under it. The roar only takes over as it ends. Both at once, all that could
   * be heard was the roar.
   */
  private celebrate(team: TeamId): void {
    const horn = lengthOf(HORNS[team].blasts);
    this.sample('horn', 1.15, { wet: 0.7, side: 0, copy: TEAM_IDS.indexOf(team) });
    this.around('yeah', 0.3, 0.07);
    this.around('yeah', 0.8, horn - 0.9);
    this.sample('applause', 0.5, { at: horn - 0.3, wet: 0.5, side: -0.2 });
    const t = this.ctx!.currentTime;
    this.swell(0.34, horn + 5, 0.3);
    this.crowd.gain.setTargetAtTime(0.66, t + horn - 0.5, 0.4);
  }

  /** From both sides of the building, a different crowd on each. */
  private around(what: SampleName, volume: number, at: number): void {
    for (const side of [-0.8, 0.8]) this.sample(what, volume * 0.75, { at: at + (side > 0 ? 0.03 : 0), wet: 0.6, side });
  }

  /** Everybody in the building at once. */
  private react(how: 'ooh' | 'yeah' | 'groan', volume: number, seconds = 1): void {
    if (!this.full) {
      this.few(how, volume);
      this.swell(0.12 + volume * 0.16, seconds, 0.3);
      return;
    }
    this.around(how, volume, 0.07);
    this.swell(0.3 + volume * 0.45, seconds, how === 'yeah' ? 0.45 : 0.12);
  }

  /** Something has been won: a box opening, and what is in it. */
  unlock(): void {
    if (!this.ctx || this.muted) return;
    this.side = 0;
    this.hiss(0.5, 1200, 0.16, { attack: 0.3 });
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone('triangle', f, f, i === 4 ? 0.9 : 0.22, 0.24, { at: 0.25 + i * 0.1, wet: 0.5 }));
    [1047, 1319, 1568].forEach((f) => this.tone('sine', f, f, 1.1, 0.09, { at: 0.75, wet: 0.7 }));
  }

  /** The last seconds of a period. */
  count(left: number): void {
    if (!this.ctx || this.muted) return;
    this.side = 0;
    this.tone('square', left ? 880 : 1320, left ? 870 : 1320, left ? 0.08 : 0.3, 0.09, { wet: 0.3 });
    this.tone('sine', 70, 45, 0.12, 0.4);
  }

  /** Fireworks: a bang and a crackle. */
  firework(): void {
    if (!this.ctx || this.muted) return;
    this.side = Math.random() * 1.2 - 0.6;
    this.tone('sine', 110, 36, 0.3, 0.4, { wet: 0.6 });
    this.hiss(0.2, 900, 0.22, { wet: 0.5 });
    for (let i = 0; i < 9; i++) this.hiss(0.015, 3000 + Math.random() * 3000, 0.1, { at: 0.12 + Math.random() * 0.45 });
  }

  /** Something flies into place on the screen. */
  slam(): void {
    if (!this.ctx || this.muted) return;
    this.side = 0;
    this.hiss(0.12, 1200, 0.16, { attack: 0.08 });
    this.tone('sine', 120, 50, 0.14, 0.4, { at: 0.1 });
  }

  /** A puck into a sheet of glass, which comes down `at` seconds later. */
  private shatter(at = 0): void {
    this.sample('boards', 1.2, { wet: 0.5, rate: 0.8 });
    this.hiss(0.09, 5200, 0.9, { wet: 0.4 });
    this.hiss(0.5, 7200, 0.4, { at: at + 0.04, wet: 0.5 });
    // Everything that hasn't landed yet.
    for (let i = 0; i < 26; i++) {
      const f = 2300 + Math.random() * 4600;
      this.tone('sine', f, f * 0.97, 0.09 + Math.random() * 0.14, 0.13 * (1 - i / 34), { at: at + 0.05 + Math.random() ** 1.6 * 0.95, wet: 0.4 });
    }
  }

  /** The screen itself, at the very beginning. */
  smash(at: number): void {
    if (!this.ctx || this.muted) return;
    this.side = 0;
    this.shatter(at);
  }

  /** A stick breaking, fists on the glass, or a bottle knocked off a net. */
  touch(what: 'snap' | 'bang' | 'bottle', x: number, y: number): void {
    if (!this.ctx || this.muted) return;
    const near = 0.35 + 0.65 * this.place(x, y);
    if (what === 'snap') {
      this.sample('slap', 0.9 * near, { rate: 1.7, wet: 0.3 });
      this.hiss(0.03, 2600, 0.3 * near, { at: 0.01 });
      for (const at of [0.22, 0.41]) this.sample('clatter', 0.55 * near, { at, rate: 1.15, wet: 0.2 });
      this.react('ooh', 0.35);
    } else if (what === 'bang') {
      // Dull thumps, and the panes rattling in their frames.
      for (let i = 0; i < 11; i++) {
        const at = 0.08 + i * 0.13 + Math.random() * 0.05;
        this.sample('boards', (0.1 + Math.random() * 0.1) * near, { at, rate: 1.5 + Math.random() * 0.3, wet: 0.3 });
      }
    } else {
      this.tone('triangle', 620, 280, 0.07, 0.3 * near, { at: 0.02 });
      for (const at of [0.62, 0.78]) this.sample('tick', 0.4 * near, { at, rate: 0.55 });
    }
  }

  /** A big lamp being thrown on, high up in the roof. */
  spotlight(): void {
    if (!this.ctx || this.muted) return;
    this.side = 0;
    this.sample('tap', 0.8, { wet: 0.9, rate: 0.5 });
    this.tone('sine', 70, 46, 0.22, 0.4, { wet: 0.6 });
    this.hiss(0.05, 3200, 0.1, { wet: 0.7 });
  }

  /** Warm applause, and sticks on the boards, for two teams shaking hands. */
  respect(): void {
    if (!this.ctx || this.muted) return;
    this.sample('applause', 0.5, { wet: 0.5, side: -0.2 });
    for (const [i, at] of [1.6, 3.4, 5.2].entries()) this.sample('applause', 0.4, { at, wet: 0.5, side: i % 2 ? -0.25 : 0.25, rate: 0.96 });
    this.bench(16, 0.24, 0.4);
  }
  /** Two bare hands. */
  clasp(): void {
    if (this.ctx && !this.muted) this.sample('clap', 0.06 + Math.random() * 0.05, { side: Math.random() * 0.8 - 0.4, rate: 0.58 + Math.random() * 0.12 });
  }

  /** A small tick for moving through menus. */
  tick(chosen = false): void {
    if (!this.ctx || this.muted) return;
    this.side = 0;
    if (!chosen) return this.tone('square', 523, 523, 0.03, 0.05);
    // Three quick notes up.
    [523, 659, 988].forEach((f, i) => this.tone('square', f, f, 0.07 + i * 0.02, 0.06, { at: i * 0.045 }));
  }

  /** The swipe before and after a replay. */
  whoosh(): void {
    if (!this.ctx || this.muted) return;
    this.side = 0;
    this.hiss(0.34, 800, 0.32, { attack: 0.16 });
    this.hiss(0.26, 2600, 0.14, { at: 0.06, attack: 0.1 });
    this.tone('sine', 90, 220, 0.24, 0.12, { attack: 0.1 });
  }

  /** The crowd again, as the puck goes in on the replay. */
  roar(): void {
    if (!this.ctx || this.muted) return;
    this.side = 0;
    this.react('yeah', 0.45);
  }

  /** Shapes a sound over time, places it left or right, and lets some of it echo. */
  private envelope(volume: number, seconds: number, { at = 0, attack = 0, wet = 0 }: Way = {}, out: AudioNode = this.master): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const t = ctx.currentTime + Math.max(0, at);
    if (attack) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(volume, t + attack);
    } else g.gain.setValueAtTime(volume, t);
    g.gain.setValueAtTime(volume, t + Math.max(attack, seconds * 0.35));
    g.gain.exponentialRampToValueAtTime(0.0005, t + seconds);
    let last: AudioNode = g;
    if (this.side) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = this.side;
      last = g.connect(pan);
    }
    last.connect(out);
    if (wet) {
      const send = ctx.createGain();
      send.gain.value = wet;
      last.connect(send).connect(this.hall);
    }
    return g;
  }

  private tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, way?: Way, out?: AudioNode): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const t = ctx.currentTime + Math.max(0, way?.at ?? 0);
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + seconds);
    o.connect(this.envelope(volume, seconds, way, out));
    o.start(t);
    o.stop(t + seconds);
  }

  private hiss(seconds: number, frequency: number, volume: number, way?: Way, out?: AudioNode): void {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    const t = ctx.currentTime + Math.max(0, way?.at ?? 0);
    n.buffer = this.noise;
    n.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = frequency;
    n.connect(f).connect(this.envelope(volume, seconds, way, out));
    n.start(t, Math.random());
    n.stop(t + seconds);
  }

  private swell(to: number, seconds: number, build = 0.12): void {
    const t = this.ctx!.currentTime;
    this.crowd.gain.cancelScheduledValues(t);
    this.crowd.gain.setTargetAtTime(Math.max(to, this.base), t, build);
    this.crowd.gain.setTargetAtTime(this.base, t + seconds, 0.7);
    this.swelling = t + seconds + 1.5;
  }
}

/** Turns a steady crowd into one that jumps up, holds, and settles again. */
function surge(data: Float32Array, rate: number, build: number, fade: number): void {
  for (let i = 0; i < data.length; i++) {
    const [t, left] = [i / rate, (data.length - i) / rate];
    data[i]! *= 1.15 * Math.min(1, t / 0.05) * (0.2 + 0.8 * Math.min(1, t / build) ** 1.3) * Math.min(1, left / fade) ** 1.4;
  }
}

/** How many dots of sound that is: two seconds, or near enough, whatever the speed of the device's sound. */
const NOISE = 96000;
/** What a clap sounds like in a big, hard building: a second and a half of fading noise, different in each ear. */
function* echo(): Generator<void, Float32Array<ArrayBuffer>[]> {
  const long = 72000;
  const ears = [new Float32Array(long), new Float32Array(long)];
  for (const data of ears) {
    let soft = 0;
    for (let i = 0; i < long; i++) {
      // Duller as it fades, the way walls and people soak up the high notes.
      const t = i / long;
      soft += (Math.random() * 2 - 1 - soft) * (0.6 - 0.45 * t);
      data[i] = soft * (1 - t) ** 3 * 0.4;
      if (i % 9000 === 8999) yield;
    }
  }
  return ears;
}

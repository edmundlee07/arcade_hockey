import { CENTER_X } from '../sim/rink';
import type { GameEvent } from '../sim/types';
import { notesOf } from './music';
import type { Drum, Note, Tune } from './music';

export type SoundMode = 'on' | 'effects' | 'off';

/** How loud the crowd is when nothing is happening, and with the puck right by a net. */
const MURMUR = 0.035;
const TENSE = 0.085;

/** Where a sound goes: seconds from now, how fast it starts, and how much of it echoes round the arena. */
interface Way { at?: number; attack?: number; wet?: number }

/** All sounds are made on the fly, so there is nothing to download. */
export class Sound {
  mode: SoundMode = 'on';
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private crowd!: GainNode;
  private noise!: AudioBuffer;
  private organ!: GainNode;
  private pipe!: PeriodicWave;
  /** Everything but the voices goes through here, so it can be turned down for them. */
  private bed!: GainNode;
  /** The empty space of the arena. */
  private hall!: ConvolverNode;
  private blades!: GainNode;
  /** Where the sounds being made now come from: -1 left, 1 right. */
  private side = 0;
  private base = MURMUR;
  private swelling = 0;
  /** The tune that is playing. Notes are handed over a moment before they are due. */
  private playing: { tune: Tune; notes: Note[]; seconds: number; from: number; next: number; loop: boolean } | null = null;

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
    squeeze.ratio.value = 5;
    this.master.connect(squeeze).connect(ctx.destination);
    this.bed = ctx.createGain();
    this.bed.connect(this.master);
    this.hall = ctx.createConvolver();
    this.hall.buffer = echo(ctx);
    this.hall.connect(this.bed);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.organ = ctx.createGain();
    this.organ.gain.value = 1;
    this.organ.connect(this.bed);
    this.organ.connect(this.hall);
    // Organ pipes: the note, plus quieter octaves and fifths above it.
    this.pipe = ctx.createPeriodicWave(new Float32Array(9), new Float32Array([0, 1, 0.55, 0.3, 0.28, 0, 0.12, 0, 0.1]));

    // A low crowd murmur that swells for goals.
    const murmur = ctx.createBufferSource();
    murmur.buffer = this.noise;
    murmur.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.7;
    this.crowd = ctx.createGain();
    this.crowd.gain.value = MURMUR;
    murmur.connect(filter).connect(this.crowd).connect(this.bed);
    murmur.start();

    // Steel on ice, silent until somebody skates.
    const ice = ctx.createBufferSource();
    ice.buffer = this.noise;
    ice.loop = true;
    const edge = ctx.createBiquadFilter();
    edge.type = 'bandpass';
    edge.frequency.value = 3400;
    edge.Q.value = 0.9;
    this.blades = ctx.createGain();
    this.blades.gain.value = 0;
    ice.connect(edge).connect(this.blades).connect(this.bed);
    ice.start();
  }

  get muted(): boolean {
    return this.mode === 'off';
  }

  setMode(mode: SoundMode): void {
    this.mode = mode;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    if (mode !== 'on') this.hush();
  }

  /** Turns everything down while someone is talking. */
  duck(talking: boolean): void {
    if (this.ctx) this.bed.gain.setTargetAtTime(talking ? 0.5 : 1, this.ctx.currentTime, talking ? 0.05 : 0.25);
  }

  /** Starts a tune after `wait` seconds, unless that same loop is already going. */
  music(tune: Tune, loop = false, wait = 0.08): void {
    if (!this.ctx || this.mode !== 'on' || this.ctx.state !== 'running') return;
    if (loop && this.playing?.tune === tune) return;
    this.hush();
    this.playing = { tune, ...notesOf(tune), from: this.ctx.currentTime + wait, next: 0, loop };
  }

  /** Stops the music, including notes already handed over. */
  hush(): void {
    if (!this.ctx || !this.playing) return;
    this.playing = null;
    const old = this.organ;
    old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    setTimeout(() => old.disconnect(), 400);
    this.organ = this.ctx.createGain();
    this.organ.connect(this.bed);
    this.organ.connect(this.hall);
  }

  /** Call every frame to keep the music going. */
  update(): void {
    const p = this.playing;
    if (!p || !this.ctx) return;
    const ahead = this.ctx.currentTime + 0.35;
    while (p.from + p.notes[p.next]!.at < ahead) {
      const n = p.notes[p.next++]!;
      // After a stall, skip what was missed instead of playing it all at once.
      if (p.from + n.at > this.ctx.currentTime - 0.05) this.pipeNote(n, p.from + n.at);
      if (p.next < p.notes.length) continue;
      if (!p.loop) {
        this.playing = null;
        return;
      }
      p.next = 0;
      p.from += p.seconds;
    }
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
    g.gain.linearRampToValueAtTime(n.volume, at + 0.012);
    g.gain.setValueAtTime(n.volume, at + Math.max(0.02, n.length - 0.04));
    g.gain.linearRampToValueAtTime(0, at + n.length + 0.02);
    o.connect(g).connect(this.organ);
    o.start(at);
    o.stop(at + n.length + 0.05);
  }

  suspend(): void {
    void this.ctx?.suspend();
  }

  /**
   * Skating, and how close the puck is to a net from 0 to 1. Call every frame.
   * `speed` is how fast the player being watched is going, and `push` is where
   * they are in a stride, so each push of a skate can be heard.
   */
  ice(speed: number, push: number, danger: number): void {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const beat = Math.abs(Math.sin(push));
    this.blades.gain.setTargetAtTime(speed < 30 ? 0 : Math.min(1, speed / 230) * (0.006 + 0.03 * beat ** 3), t, 0.03);
    this.base = MURMUR + (TENSE - MURMUR) * danger;
    if (t > this.swelling) this.crowd.gain.setTargetAtTime(this.base, t, 0.4);
  }

  /** `ours` is false when a goal is scored against the only person playing. */
  play(e: GameEvent, ours = true): void {
    if (!this.ctx || this.muted) return;
    const p = e.power;
    this.side = e.type === 'punch' ? e.x * 0.3 : Math.max(-0.7, Math.min(0.7, ((e.x - CENTER_X) / CENTER_X) * 0.8));
    switch (e.type) {
      case 'shot':
        // The crack of the stick, the thump behind it, and the puck humming away.
        this.hiss(0.03, 2600, 0.5 + p * 0.5);
        this.hiss(0.06 + p * 0.06, 1300 + p * 700, 0.35 + p * 0.5, { wet: 0.25 * p });
        this.tone('triangle', 210 + p * 80, 60, 0.1, 0.5 + p * 0.5, { wet: 0.3 * p });
        if (p > 0.7) {
          this.tone('sine', 95, 38, 0.22, 0.7, { wet: 0.3 });
          this.hiss(0.35, 900, 0.16, { at: 0.03, attack: 0.08 });
        }
        break;
      case 'pass':
        this.hiss(0.03, 2400, 0.5);
        this.tone('triangle', 260, 130, 0.06, 0.45);
        break;
      case 'pickup':
        this.tone('triangle', 340, 200, 0.05, 0.34);
        this.hiss(0.02, 3000, 0.25);
        break;
      case 'burst':
        this.hiss(0.09, 4200, 0.2, { attack: 0.02 });
        this.hiss(0.11, 3400, 0.18, { at: 0.11, attack: 0.02 });
        break;
      case 'board':
        this.tone('sine', 130, 48, 0.15, 0.35 + p * 0.6, { wet: 0.35 });
        this.hiss(0.05, 500, 0.3 * p + 0.1);
        // The glass rattles after a hard one.
        if (p > 0.35) for (let i = 0; i < 4; i++) this.hiss(0.035, 2100 + (i % 2) * 700, 0.16 * p * (1 - i * 0.2), { at: 0.04 + i * 0.045 });
        break;
      case 'post':
        // Bells and pipes ring at odd, uneven pitches.
        [1, 2.76, 5.4, 8.9].forEach((k, i) => this.tone('sine', 640 * k, 636 * k, 1.1 / (i + 1), (0.3 + p * 0.2) / (1 + i * 0.7), { wet: 0.5 }));
        this.hiss(0.02, 5000, 0.5);
        this.gasp(0.5);
        break;
      case 'save':
        this.tone('sine', 170, 55, 0.12, 0.6 + p * 0.3, { wet: 0.2 });
        this.hiss(0.08, 700, 0.45);
        this.hiss(0.03, 1800, 0.25);
        if (p > 0.6) this.gasp(0.55 + p * 0.25);
        break;
      case 'faceoff':
        break;
      case 'goal':
        this.side = 0;
        if (!ours) {
          this.horn([110, 138.6], 0.9, 0.09);
          this.gasp(0.6);
          break;
        }
        this.horn([116.5, 146.8, 174.6, 233.1], 1.7, 0.24);
        this.cheer(3.2);
        break;
      case 'bump':
        this.tone('sine', 115, 46, 0.12, 0.3 + p * 0.5, { wet: 0.15 });
        this.hiss(0.05, 420, 0.2 + p * 0.3);
        break;
      case 'hit':
        // A deep thump, crunching pads, then glass and a gasp from the seats.
        this.tone('sine', 150, 28, 0.38, 1.1, { wet: 0.5 });
        this.tone('square', 90, 40, 0.09, 0.3);
        this.hiss(0.14, 340, 0.95, { wet: 0.4 });
        this.hiss(0.06, 1500, 0.5);
        for (let i = 0; i < 5; i++) this.hiss(0.04, 1900 + (i % 2) * 900, 0.2 - i * 0.03, { at: 0.07 + i * 0.05, wet: 0.3 });
        this.gasp(0.8);
        break;
      case 'punch':
        this.tone('sine', 210, 60, 0.09, 0.75);
        this.hiss(0.05, 900, 0.65);
        this.hiss(0.09, 2400, 0.12, { attack: 0.05 });
        break;
      case 'gloves':
        this.side = 0;
        // A boxing bell, twice.
        for (const at of [0, 0.22]) [1, 2.4, 3.9].forEach((k, i) => this.tone('sine', 880 * k, 876 * k, 0.8 / (i + 1), 0.22 / (i + 1), { at, wet: 0.4 }));
        this.swell(0.26, 6);
        break;
      case 'return':
        this.tone('triangle', 520, 780, 0.12, 0.2);
        this.tone('triangle', 780, 1040, 0.12, 0.2, { at: 0.12 });
        break;
      case 'steal':
        this.tone('triangle', 460, 170, 0.07, 0.45);
        this.hiss(0.04, 2200, 0.35);
        break;
      case 'drop':
        this.whistle();
        break;
      case 'horn':
        this.side = 0;
        this.horn([146.8, 185, 220], 1.5, 0.17);
        this.swell(0.14, 1.5);
        break;
      case 'hold':
        this.whistle(0.5);
        break;
    }
  }

  /** Brass, slightly out of tune with itself, filling the building. */
  private horn(notes: readonly number[], seconds: number, volume: number): void {
    for (const f of notes) for (const off of [0.994, 1.006]) this.tone('sawtooth', f * off, f * off * 0.985, seconds, volume * 0.6, { attack: 0.05, wet: 0.7 });
    this.tone('sine', notes[0]! / 2, notes[0]! / 2, seconds, volume * 1.6, { attack: 0.05 });
  }

  /** The official's whistle, with the pea rattling inside. */
  private whistle(volume = 1): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const pea = ctx.createOscillator();
    const wobble = ctx.createGain();
    o.type = 'square';
    o.frequency.value = 2350;
    pea.frequency.value = 38;
    wobble.gain.value = 130;
    pea.connect(wobble).connect(o.frequency);
    o.connect(this.envelope(0.17 * volume, 0.28, { attack: 0.015, wet: 0.4 }));
    for (const n of [o, pea]) {
      n.start();
      n.stop(ctx.currentTime + 0.3);
    }
  }

  /** A crowd going "ooh": a dozen voices sliding down through the shape of a mouth. */
  private gasp(volume: number): void {
    this.voices(volume * 0.11, 0.9, [330, 820], 1.12, 0.8);
    this.swell(0.06 + volume * 0.12, 0.7);
  }

  /** And going "yeah", with clapping. */
  private cheer(seconds: number): void {
    this.voices(0.12, 1.5, [620, 1750], 0.9, 1.1);
    this.swell(0.34, seconds);
    this.hiss(seconds, 1500, 0.1, { attack: 0.25 });
    for (let i = 0; i < 46; i++) this.hiss(0.02, 1100 + Math.random() * 1500, 0.07 * Math.random() + 0.02, { at: 0.2 + Math.random() * seconds * 0.8 });
  }

  /** `from` and `to` are where their pitch starts and ends, against where each voice sits. */
  private voices(volume: number, seconds: number, mouth: readonly number[], from: number, to: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const out = this.envelope(volume, seconds, { attack: 0.12, wet: 0.8 });
    const shapes = mouth.map((f) => {
      const shape = ctx.createBiquadFilter();
      shape.type = 'bandpass';
      shape.frequency.value = f;
      shape.Q.value = 4;
      shape.connect(out);
      return shape;
    });
    for (let i = 0; i < 12; i++) {
      const o = ctx.createOscillator();
      const pitch = (i % 3 ? 135 : 235) * (0.85 + Math.random() * 0.35);
      const late = t + Math.random() * 0.12;
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(pitch * from, late);
      o.frequency.linearRampToValueAtTime(pitch * to, late + seconds);
      for (const shape of shapes) o.connect(shape);
      o.start(late);
      o.stop(t + seconds + 0.1);
    }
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
    this.voices(0.09, 1.1, [620, 1750], 0.9, 1.1);
    this.swell(0.16, 0.7);
  }

  /** Shapes a sound over time, places it left or right, and lets some of it echo. */
  private envelope(volume: number, seconds: number, { at = 0, attack = 0, wet = 0 }: Way = {}, out: AudioNode = this.bed): GainNode {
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

  private swell(to: number, seconds: number): void {
    const t = this.ctx!.currentTime;
    this.crowd.gain.cancelScheduledValues(t);
    this.crowd.gain.setTargetAtTime(Math.max(to, this.base), t, 0.06);
    this.crowd.gain.setTargetAtTime(this.base, t + seconds, 0.5);
    this.swelling = t + seconds + 1;
  }
}

/** What a clap sounds like in a big, hard building: a second and a half of fading noise, different in each ear. */
function echo(ctx: BaseAudioContext): AudioBuffer {
  const long = Math.round(ctx.sampleRate * 1.5);
  const b = ctx.createBuffer(2, long, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = b.getChannelData(c);
    let soft = 0;
    for (let i = 0; i < long; i++) {
      // Duller as it fades, the way walls and people soak up the high notes.
      const t = i / long;
      soft += (Math.random() * 2 - 1 - soft) * (0.6 - 0.45 * t);
      data[i] = soft * (1 - t) ** 3 * 0.4;
    }
  }
  return b;
}

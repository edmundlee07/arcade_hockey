import type { GameEvent } from '../sim/types';
import { notesOf } from './music';
import type { Note, Tune } from './music';

export type SoundMode = 'on' | 'effects' | 'off';

/** All sounds are made on the fly, so there is nothing to download. */
export class Sound {
  mode: SoundMode = 'on';
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private crowd!: GainNode;
  private noise!: AudioBuffer;
  private organ!: GainNode;
  private pipe!: PeriodicWave;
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
    this.master.connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.organ = ctx.createGain();
    this.organ.gain.value = 1;
    this.organ.connect(this.master);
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
    this.crowd.gain.value = 0.035;
    murmur.connect(filter).connect(this.crowd).connect(this.master);
    murmur.start();
  }

  get muted(): boolean {
    return this.mode === 'off';
  }

  setMode(mode: SoundMode): void {
    this.mode = mode;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    if (mode !== 'on') this.hush();
  }

  /** Starts a tune, unless that same loop is already going. */
  music(tune: Tune, loop = false): void {
    if (!this.ctx || this.mode !== 'on' || this.ctx.state !== 'running') return;
    if (loop && this.playing?.tune === tune) return;
    this.hush();
    this.playing = { tune, ...notesOf(tune), from: this.ctx.currentTime + 0.08, next: 0, loop };
  }

  /** Stops the music, including notes already handed over. */
  hush(): void {
    if (!this.ctx || !this.playing) return;
    this.playing = null;
    const old = this.organ;
    old.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    setTimeout(() => old.disconnect(), 400);
    this.organ = this.ctx.createGain();
    this.organ.connect(this.master);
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

  private pipeNote(n: Note, at: number): void {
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

  /** `ours` is false when a goal is scored against the only person playing. */
  play(e: GameEvent, ours = true): void {
    if (!this.ctx || this.muted) return;
    const p = e.power;
    switch (e.type) {
      case 'shot':
        this.hiss(0.05 + p * 0.05, 1500 + p * 900, 0.35 + p * 0.5);
        this.tone('triangle', 190 + p * 60, 70, 0.09, 0.5 + p * 0.4);
        break;
      case 'pass':
        this.hiss(0.04, 1800, 0.25);
        this.tone('triangle', 240, 130, 0.05, 0.25);
        break;
      case 'pickup':
        this.tone('triangle', 320, 210, 0.04, 0.18);
        break;
      case 'burst':
        this.hiss(0.16, 3800, 0.16);
        break;
      case 'board':
        this.tone('sine', 120, 55, 0.13, 0.35 + p * 0.6);
        this.hiss(0.05, 500, 0.3 * p + 0.1);
        break;
      case 'post':
        this.tone('square', 1480, 1440, 0.35, 0.14 + p * 0.1);
        this.tone('sine', 2230, 2200, 0.5, 0.2 + p * 0.15);
        this.swell(0.12, 0.5);
        break;
      case 'save':
        this.tone('sine', 150, 60, 0.1, 0.5 + p * 0.3);
        this.hiss(0.07, 700, 0.35);
        if (p > 0.6) this.swell(0.1, 0.5);
        break;
      case 'faceoff':
        break;
      case 'goal':
        if (!ours) {
          this.tone('sawtooth', 196, 110, 0.9, 0.12);
          this.swell(0.09, 0.8);
          break;
        }
        for (const f of [174.6, 220, 261.6]) this.tone('sawtooth', f, f * 0.985, 1.4, 0.15);
        this.swell(0.32, 1.8);
        break;
      case 'bump':
        this.tone('sine', 105, 48, 0.12, 0.3 + p * 0.5);
        this.hiss(0.05, 420, 0.2 + p * 0.3);
        break;
      case 'hit':
        this.tone('sine', 130, 34, 0.24, 1);
        this.hiss(0.11, 340, 0.8);
        this.hiss(0.05, 1500, 0.35);
        this.swell(0.16, 0.7);
        break;
      case 'punch':
        this.tone('sine', 190, 70, 0.07, 0.55);
        this.hiss(0.05, 900, 0.5);
        break;
      case 'gloves':
        this.tone('square', 988, 988, 0.16, 0.07);
        this.swell(0.26, 6);
        break;
      case 'return':
        this.tone('triangle', 520, 780, 0.12, 0.2);
        break;
      case 'steal':
        this.tone('triangle', 420, 180, 0.06, 0.4);
        this.hiss(0.04, 2200, 0.25);
        break;
      case 'drop':
        this.tone('square', 2350, 2300, 0.18, 0.06);
        break;
      case 'horn':
        for (const f of [146.8, 185]) this.tone('square', f, f, 1.1, 0.12);
        break;
      case 'hold':
        break;
    }
  }

  /** A small tick for moving through menus. */
  tick(chosen = false): void {
    if (!this.ctx || this.muted) return;
    this.tone('square', chosen ? 660 : 440, chosen ? 880 : 440, chosen ? 0.09 : 0.03, 0.06);
  }

  /** The swipe before and after a replay. */
  whoosh(): void {
    if (!this.ctx || this.muted) return;
    this.hiss(0.3, 900, 0.3);
    this.hiss(0.18, 2600, 0.12);
  }

  /** The crowd again, as the puck goes in on the replay. */
  roar(): void {
    if (this.ctx && !this.muted) this.swell(0.14, 0.6);
  }

  private envelope(volume: number, seconds: number): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(volume, t);
    g.gain.setValueAtTime(volume, t + seconds * 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    g.connect(this.master);
    return g;
  }

  private tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, ctx.currentTime);
    o.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + seconds);
    o.connect(this.envelope(volume, seconds));
    o.start();
    o.stop(ctx.currentTime + seconds);
  }

  private hiss(seconds: number, frequency: number, volume: number): void {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = frequency;
    n.connect(f).connect(this.envelope(volume, seconds));
    n.start(0, Math.random());
    n.stop(ctx.currentTime + seconds);
  }

  private swell(to: number, seconds: number): void {
    const t = this.ctx!.currentTime;
    this.crowd.gain.cancelScheduledValues(t);
    this.crowd.gain.setTargetAtTime(to, t, 0.06);
    this.crowd.gain.setTargetAtTime(0.035, t + seconds, 0.5);
  }
}

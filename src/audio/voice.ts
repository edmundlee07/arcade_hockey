import type { Line } from './booth';

/** Words take about this long, for captions when there is no voice to follow. */
const PACE = 0.062;

/**
 * Reads the commentary aloud with the voices already on the device, so there is
 * nothing to download. Where there are none, the captions still run.
 */
export class Voice {
  on = true;
  /** What is being said, for the caption, and how long ago it started. */
  now: Line | null = null;
  age = 0;
  /** Called as someone starts or stops talking, to turn the crowd down. */
  onTalk: (talking: boolean) => void = () => {};
  private length = 0;
  private aloud = false;
  private readonly synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;
  private pair: readonly [SpeechSynthesisVoice | null, SpeechSynthesisVoice | null] | null = null;

  /** Phones only talk if the first words come from a tap. */
  unlock(): void {
    if (!this.synth || this.pair) return;
    this.choose();
    this.synth.addEventListener?.('voiceschanged', () => this.choose());
    const hush = new SpeechSynthesisUtterance(' ');
    hush.volume = 0;
    this.synth.speak(hush);
  }

  /** Two different English voices if there are two, preferring those that work without a connection. */
  private choose(): void {
    const english = this.synth!.getVoices().filter((v) => /^en/i.test(v.lang) && !NOVELTY.test(v.name));
    english.sort((a, b) => Number(b.localService) - Number(a.localService) || Number(/US|CA/.test(b.lang)) - Number(/US|CA/.test(a.lang)));
    this.pair = [english[0] ?? null, english.find((v) => v.name !== english[0]?.name && v.localService) ?? english[0] ?? null];
  }

  /** Says it, unless something at least as important is being said. Only a shout cuts off a shout. */
  say(line: Line, aloud: boolean): void {
    if (!this.on || (this.now && (line.weight < this.now.weight || (line.weight === this.now.weight && line.weight < 3)))) return;
    this.stop();
    this.now = line;
    this.age = 0;
    this.length = 0.7 + line.text.length * PACE;
    // Some phones never list their voices, but still have one.
    if (!aloud || !this.synth || !this.pair || (!this.pair[0] && this.synth.getVoices().length)) return;
    const said = new SpeechSynthesisUtterance(line.text);
    said.voice = this.pair[line.who];
    said.lang = said.voice?.lang ?? 'en-US';
    const loud = line.weight === 3;
    // The same voice twice still has to sound like two people.
    said.pitch = line.who ? 0.75 : loud ? 1.3 : 1.05;
    said.rate = line.who ? 1.1 : loud ? 1.2 : 1.25;
    said.volume = loud ? 1 : 0.9;
    const read = this.length;
    said.onend = () => {
      // Long enough to read, even from a voice that finished early or never spoke.
      if (this.now === line) this.length = Math.max(read * 0.7, this.age + 0.3);
    };
    said.onerror = () => {
      if (this.now === line) this.length = read;
    };
    // Some voices are slower than the captions expect.
    this.length *= 1.5;
    this.aloud = true;
    this.onTalk(true);
    this.synth.speak(said);
  }

  /** Once a frame. Goes on to the expert's reply once a line is finished. */
  update(dt: number, aloud: boolean): void {
    if (!this.now) return;
    this.age += dt;
    if (this.age < this.length) return;
    const { then } = this.now;
    this.stop();
    if (then) this.say(then, aloud);
  }

  stop(): void {
    if (this.aloud) {
      this.synth!.cancel();
      this.onTalk(false);
    }
    this.aloud = false;
    this.now = null;
  }
}

/** Joke voices that some computers list among the real ones. */
const NOVELTY = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph/i;

import { clamp } from '../sim/rink';
import { fitting, letter, wideAt } from './lettering';
import { B } from './palette';

/** Who made it, on a black card before anything else, like at the start of a film. */
export const CREDIT = { who: "ED'S STUDIO", does: 'PRESENTS' } as const;
/** Seconds until the film starts behind the black, and until the last of the black is gone. */
export const ROLL = 3.1;
export const CLEAR = 3.8;
/** When the words start to go, and how long that takes. */
const LEAVE = 2.55;
const LEAVING = 0.45;

/** From 0 to 1 over `long` seconds, in the few steps that an old console would fade in. */
const fade = (age: number, from: number, long: number): number => Math.ceil(clamp((age - from) / long, 0, 1) * 10) / 10;

/** The card itself. Under the name of the game, which drops in while the last of it goes. */
export function drawCredit(g: CanvasRenderingContext2D, width: number, height: number, age: number, calm: boolean): void {
  const dark = 1 - fade(age, ROLL + 0.1, CLEAR - ROLL - 0.1);
  g.fillStyle = `rgba(4, 5, 14, ${dark})`;
  g.fillRect(0, 0, width, height);
  const out = 1 - fade(age, LEAVE, LEAVING);
  if (out <= 0) return;
  const mid = Math.round(width / 2);
  const tall = fitting(CREDIT.who, Math.min(64, Math.round(height * 0.14)), width * 0.82);
  const under = Math.max(10, Math.round(tall * 0.36));
  const gap = Math.round(tall * 0.42);
  const top = Math.round(height / 2 - (tall + gap * 2 + under) / 2);
  const lit = fade(age, 0.25, 0.6) * out;
  g.save();
  // One light on in a dark rink.
  for (let i = 5; i > 0; i--) {
    g.globalAlpha = lit * 0.16;
    g.fillStyle = B.navy;
    g.beginPath();
    g.ellipse(mid, top + tall / 2, width * 0.13 * i, height * 0.085 * i, 0, 0, 7);
    g.fill();
  }
  // Frost in the air.
  g.fillStyle = B.pale;
  for (let i = 0; i < 46; i++) {
    const near = ((i * 37) % 10) / 10;
    const drift = calm ? 0 : age * (5 + near * 9);
    const x = (((i * 0.618) % 1) * width + drift * 0.6) % width;
    const y = (((i * 0.382 + 0.1) % 1) * height + drift) % height;
    g.globalAlpha = lit * (0.1 + near * 0.3);
    g.fillRect(Math.round(x), Math.round(y), near > 0.7 ? 2 : 1, near > 0.7 ? 2 : 1);
  }
  g.globalAlpha = lit;
  letter(g, CREDIT.who, mid, top, tall, { top: B.white, low: B.silver }, 0.5);
  const wide = wideAt(CREDIT.who, tall);
  const shine = (age - 1.15) / 0.75;
  if (!calm && shine > 0 && shine < 1) {
    // Light runs along it once.
    const x = mid - wide / 2 - tall + (wide + tall * 2) * shine;
    g.save();
    g.beginPath();
    g.moveTo(x, top + tall + 2);
    g.lineTo(x + tall * 0.5, top - 2);
    g.lineTo(x + tall * 1.1, top - 2);
    g.lineTo(x + tall * 0.6, top + tall + 2);
    g.clip();
    letter(g, CREDIT.who, mid, top, tall, { top: B.sun, low: B.gold }, 0.5);
    g.restore();
  }
  // The centre line, painted from the middle out.
  const drawn = calm ? 1 : 1 - (1 - clamp((age - 0.7) / 0.6, 0, 1)) ** 3;
  const long = Math.round(wide * 0.5 * drawn);
  g.globalAlpha = out * (calm ? lit : 1);
  g.fillStyle = B.red;
  g.fillRect(mid - long, top + tall + gap, long * 2, 2);
  g.globalAlpha = fade(age, 1, 0.5) * out;
  letter(g, CREDIT.does.split('').join(' '), mid, top + tall + gap * 2, under, { top: B.pale }, 0.5);
  g.restore();
}

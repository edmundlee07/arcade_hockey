import { clamp } from '../sim/rink';
import { fitting, letter, wideAt } from './lettering';
import { B } from './palette';
import { Art } from './wordmark';

/** Who made it, on a black card before anything else, like at the start of a film. */
export const CREDIT = { who: "ED'S STUDIO", does: 'PRESENTS' } as const;
/** Seconds until the film starts behind the black, and until the last of the black is gone. */
export const ROLL = 2.3;
export const CLEAR = 2.85;
/** When all of it is there and nothing moves any more. */
export const STILL = 1.6;
/** When the stick slides in, and how long that takes. */
const SLIDE = 0.5;
const SLIDING = 0.55;
/** When the words start to go, and how long that takes. The film is already coming up by the end of it. */
const LEAVE = 2.15;
const LEAVING = 0.35;

/** From 0 to 1 over `long` seconds, in the few steps that an old console would fade in. */
const fade = (age: number, from: number, long: number): number => Math.ceil(clamp((age - from) / long, 0, 1) * 10) / 10;

/** The card itself. Under the name of the game, which drops in while the last of it goes. */
export function drawCredit(g: CanvasRenderingContext2D, width: number, height: number, age: number, calm: boolean): void {
  const dark = 1 - fade(age, ROLL, CLEAR - ROLL);
  g.fillStyle = `rgba(4, 5, 14, ${dark})`;
  g.fillRect(0, 0, width, height);
  const out = 1 - fade(age, LEAVE, LEAVING);
  if (out <= 0) return;
  const mid = Math.round(width / 2);
  const tall = fitting(CREDIT.who, Math.min(64, Math.round(height * 0.14)), width * 0.7);
  const under = Math.max(10, Math.round(tall * 0.36));
  const gap = Math.round(tall * 0.5);
  const top = Math.round(height / 2 - (tall + gap * 2 + under) / 2);
  const lit = fade(age, 0, 0.35) * out;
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
  const shine = (age - 0.95) / 0.6;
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
  // A stick slides in along the ice, and the name rests on it.
  const stick = drawnStick(Math.round(wide * 1.02), Math.max(4, Math.round(tall * 0.13)));
  const come = calm ? 1 : 1 - (1 - clamp((age - SLIDE) / SLIDING, 0, 1)) ** 3;
  g.globalAlpha = out * (calm ? lit : 1);
  const rest = mid - wide / 2 - wide * 0.03;
  g.drawImage(stick.picture, Math.round(rest - (1 - come) * (rest + stick.picture.width)), top + tall + gap - stick.shaft);
  g.globalAlpha = fade(age, 1, 0.3) * out;
  letter(g, CREDIT.does.split('').join(' '), mid, top + tall + gap * 2, under, { top: B.pale }, 0.5);
  g.restore();
}

interface Stick { picture: HTMLCanvasElement; /** How far down the middle of the shaft is. */ shaft: number }
let kept: (Stick & { key: string }) | null = null;

/** A wooden stick lying on its back: tape on the end of a shaft `long` dots long and `t` thick, and a taped blade curling up after it. */
function drawnStick(long: number, t: number): Stick {
  const key = `${long} ${t}`;
  if (kept?.key === key) return kept;
  const blade = Math.round(Math.max(long * 0.17, t * 5));
  const shaft = Math.round(blade * 0.72 + t * 2);
  const art = new Art(long + blade + t * 2, shaft + t * 2, 1);
  const [top, foot] = [shaft - t / 2, shaft + t / 2];
  // Along the blade from the heel, and out from the middle of it.
  const at = (along: number, off: number): [number, number] => {
    const turn = 0.5 + along * 0.32;
    return [long + Math.cos(turn) * along * blade - Math.sin(turn) * -off * t, shaft - Math.sin(turn) * along * blade + Math.cos(turn) * off * t];
  };
  const thick = (along: number) => 0.55 + Math.sin(Math.min(1, along * 1.5) * (Math.PI / 2)) * 0.5;
  const part = (from: number, to: number) => {
    const steps = Array.from({ length: 13 }, (_, i) => from + ((to - from) * i) / 12);
    const round = (a: number) => (a > 0.86 ? Math.sqrt(Math.max(0, 1 - ((a - 0.86) / 0.14) ** 2)) : 1);
    return art.poly(...steps.flatMap((a) => at(a, thick(a) * round(a))), ...steps.reverse().flatMap((a) => at(a, -thick(a) * round(a))));
  };
  const box = (x0: number, x1: number, more = 0) => art.poly(x0, top - more, x1, top - more, x1, foot + more, x0, foot + more);
  const wood = { y: top, tall: t, bands: [[0.3, '#f4cc80'], [0.72, '#d09848'], [1, '#8c5a24']] } as const;
  art.put(box(t, long + t * 0.35), wood).put(part(0, 1), '#d09848');
  // The maker's colours.
  art.put(box(long * 0.62, long * 0.84), '#e02840').put(box(long * 0.6, long * 0.61), '#f8b020').put(box(long * 0.85, long * 0.86), '#f8b020');
  const extra = Math.max(1, Math.round(t * 0.14));
  art.put(box(0, t * 5, extra), '#e8ecf8').put(box(0, t * 1.1, extra * 2), '#ffffff');
  for (let x = t * 2; x < t * 5; x += t) art.put(box(x, x + Math.max(1, t * 0.16), extra), '#a8b0c8');
  art.put(part(0.34, 1), '#f4f6ff');
  for (let a = 0.42; a < 0.95; a += 0.12) art.put(part(a, a + 0.025), '#a8b0c8');
  const picture = art.cut();
  kept = { key, picture, shaft: picture.height - Math.ceil(t / 2 + extra * 2) };
  return kept;
}

import { nothing, spare } from './slowly';

/** A 5 by 7 pixel font. Each letter is five columns, lowest bit at the top. */
const FONT: Record<string, string> = {
  '0': '3E4141413E', '1': '00427F4000', '2': '4261514946', '3': '2141454B31', '4': '1814127F10',
  '5': '2745454539', '6': '3C4A494930', '7': '0171090503', '8': '3649494936', '9': '064949291E',
  A: '7E1111117E', B: '7F49494936', C: '3E41414122', D: '7F4141221C', E: '7F49494941',
  F: '7F09090901', G: '3E4149497A', H: '7F0808087F', I: '00417F4100', J: '2040413F01',
  K: '7F08142241', L: '7F40404040', M: '7F020C027F', N: '7F0408107F', O: '3E4141413E',
  P: '7F09090906', Q: '3E4151215E', R: '7F09192946', S: '4649494931', T: '01017F0101',
  U: '3F4040403F', V: '1F2040201F', W: '3F4038403F', X: '6314081463', Y: '0708700807',
  Z: '6151494543', '!': '00005F0000', '.': '0060600000', ',': '0050300000', '-': '0808080808',
  ':': '0036360000', '/': '2010080402', '%': '2313086462', '+': '08083E0808', "'": '0005030000',
  '?': '0201510906', ';': '0056360000', '&': '3649552250', $: '242A7F2A12',
  // Arrows for the key caps.
  '^': '04027F0204', _: '10207F2010', '<': '081C2A0808', '>': '08082A1C08',
};

/** The small letters with two rows drawn twice, for phones, where they would be hard to read. No wider, so they still fit. */
const TALL = [0, 1, 2, 2, 3, 4, 4, 5, 6];
const SHORT = [0, 1, 2, 3, 4, 5, 6];
let tall = false;
/** Turned on for whatever is drawn over the picture on a phone, and not for lettering that is part of it. */
export const setTall = (on: boolean): void => void (tall = on);

type Canvas = HTMLCanvasElement;
const cache = new Map<string, Canvas>();

export function makeCanvas(width: number, height: number): [Canvas, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return [c, c.getContext('2d')!];
}

export const textWidth = (text: string, size = 1): number => (text.length * 6 - 1) * size;

/** Draws text once, then reuses the picture. */
function textImage(text: string, color: string, size: number, shadow: string): Canvas {
  const rows = tall && size === 1 ? TALL : SHORT;
  const key = `${size}${rows.length}${color}${shadow}${text}`;
  const found = cache.get(key);
  if (found) return found;
  if (!spare()) return nothing();
  if (cache.size > 300) cache.clear();
  const [c, g] = makeCanvas(textWidth(text, size) + size, (rows.length + 1) * size);
  const drop = Math.ceil(size / 3);
  for (const [offset, fill] of [[drop, shadow], [0, color]] as const) {
    if (!fill) continue;
    g.fillStyle = fill;
    for (let i = 0; i < text.length; i++) {
      const bits = FONT[text[i]!];
      if (!bits) continue;
      for (let col = 0; col < 5; col++) {
        const v = parseInt(bits.slice(col * 2, col * 2 + 2), 16);
        for (let row = 0; row < rows.length; row++) {
          if (v & (1 << rows[row]!)) g.fillRect((i * 6 + col) * size + offset, row * size + offset, size, size);
        }
      }
    }
  }
  cache.set(key, c);
  return c;
}

interface TextStyle { size?: number; align?: 0 | 0.5 | 1; shadow?: string; wide?: number }

/** `wide` stretches letters sideways, for the chunky score box lettering. */
export function drawText(
  g: CanvasRenderingContext2D, text: string, x: number, y: number, color: string,
  { size = 1, align = 0, shadow = '', wide = 1 }: TextStyle = {},
): void {
  const img = textImage(text, color, size, shadow);
  g.drawImage(img, Math.round(x - textWidth(text, size) * wide * align), Math.round(y) - (tall && size === 1 ? 1 : 0), img.width * wide, img.height);
}

/** White letters with a coloured edge, readable on the ice. */
export function drawLabel(g: CanvasRenderingContext2D, text: string, x: number, y: number, edge: string, wide: number): void {
  const style: TextStyle = { size: 2, align: 0.5, wide };
  for (const dx of [-2, 0, 2]) for (const dy of [-2, 0, 2]) if (dx || dy) drawText(g, text, x + dx, y + dy, edge, style);
  drawText(g, text, x, y, '#ffffff', style);
}

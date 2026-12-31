/**
 * Draws the app's icons. With `npm run dev` going, open /tools/icons.html and
 * save each picture over the one in `public`.
 */
import { initials } from '../src/render/wordmark';

/** How many dots across, so that every dot is a whole number of pixels. */
export const SIZES = [[180, 60], [192, 64], [512, 64]] as const;

export function icon(size: number, dots: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.scale(size / dots, size / dots);
  const box = (color: string, x: number, y: number, w: number, h: number) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  // Ice, with a blue line and the red one.
  box('#e4eefa', 0, 0, dots, dots);
  for (let i = 0; i < 14; i++) box('#c8d8f0', (i * 23) % 60, (i * 37) % 64, 5, 1);
  box('#2c5cd0', 0, 9, dots, 4);
  box('#d8304c', 0, dots - 14, dots, 3);
  // Kept to the middle, as some phones cut icons into a circle.
  const mark = initials(14);
  g.drawImage(mark, Math.round((dots - mark.width) / 2), Math.round((dots - mark.height) / 2));
  return canvas;
}

for (const [size, dots] of SIZES) {
  const canvas = icon(size, dots);
  canvas.title = `icon-${size}.png`;
  document.body.append(canvas);
}

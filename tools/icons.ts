/**
 * Draws the app's icons. With `npm run dev` going, open /tools/icons.html and
 * save each picture over the one in `public`.
 */
import { emblem } from '../src/render/wordmark';

/** How many dots across, so that every dot is a whole number of pixels. */
export const SIZES = [[180, 60], [192, 64], [512, 64]] as const;

export function icon(size: number, dots: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(emblem(dots), 0, 0, size, size);
  return canvas;
}

for (const [size, dots] of SIZES) {
  const canvas = icon(size, dots);
  canvas.title = `icon-${size}.png`;
  document.body.append(canvas);
}

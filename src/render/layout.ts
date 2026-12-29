import { RINK } from '../data/tuning';

export interface Rect { x: number; y: number; w: number; h: number }

export interface Layout {
  /** Size of the picture in game pixels. */
  width: number;
  height: number;
  /** Canvas pixels per game pixel. */
  detail: number;
  /** True when screen pixels line up exactly, so edges can stay razor sharp. */
  crisp: boolean;
  /** Where the rink is seen. */
  view: Rect;
  upright: boolean;
}

/** How much of the rink's 720 length is seen on a wide screen. */
const VIEW_HEIGHT = 480;
const VIEW_WIDTH = 384;
export const TOP_BAR = 30;
/** Upright screens keep this much below the rink for thumbs (stage 6). */
const THUMBS = 150;

/**
 * Chooses how big a game pixel is. A whole number of screen pixels looks best,
 * so that is used when it shows a sensible amount of rink. Otherwise the
 * picture is drawn larger and shrunk to fit, which hides uneven pixels.
 */
export function layoutFor(pixelWidth: number, pixelHeight: number): Layout {
  const upright = pixelWidth < pixelHeight * 1.12;
  const ideal = upright
    ? Math.min(pixelWidth / VIEW_WIDTH, pixelHeight / 420)
    : Math.min(pixelHeight / VIEW_HEIGHT, pixelWidth / (RINK.width + 200));
  const whole = Math.max(1, Math.round(ideal));
  const crisp = Math.abs(whole / ideal - 1) < 0.13;
  const scale = crisp ? whole : ideal;
  const width = Math.ceil(pixelWidth / scale);
  const height = Math.ceil(pixelHeight / scale);
  const thumbs = upright && height > 560 ? THUMBS : 0;
  return {
    width, height, crisp, upright,
    detail: crisp ? 1 : Math.min(3, Math.ceil(scale)),
    view: upright ? { x: 0, y: TOP_BAR, w: width, h: height - TOP_BAR - thumbs } : { x: 0, y: 0, w: width, h: height },
  };
}

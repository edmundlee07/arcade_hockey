import { RINK } from '../data/tuning';

export interface Rect { x: number; y: number; w: number; h: number }

export interface Layout {
  /** Size of the small picture, before the browser scales it up. */
  width: number;
  height: number;
  /** Where the rink is seen. */
  view: Rect;
  /** Score panels: beside the rink on wide screens, above it on upright ones. */
  left: Rect;
  right: Rect;
  upright: boolean;
}

const PANEL = 96;
const TOP_BAR = 30;
/** Upright screens keep this much below the rink for thumbs (stage 6). */
const THUMBS = 150;

/**
 * Picks a whole number of screen pixels per game pixel, so the art stays
 * crisp, and shows more or less of the arena to fill whatever is left.
 */
export function layoutFor(pixelWidth: number, pixelHeight: number): Layout {
  const scale = Math.max(1, Math.min(
    Math.round(pixelHeight / 360),
    Math.round(pixelWidth / RINK.width),
  ));
  const width = Math.max(1, Math.ceil(pixelWidth / scale));
  const height = Math.max(1, Math.ceil(pixelHeight / scale));
  const upright = width < RINK.width + PANEL * 2;
  if (!upright) {
    const side = Math.floor((width - RINK.width) / 2);
    const w = Math.min(150, side - 12);
    const h = Math.min(height - 16, 220);
    const y = Math.round((height - h) / 2);
    return {
      width, height, upright,
      view: { x: 0, y: 0, w: width, h: height },
      left: { x: Math.round((side - w) / 2), y, w, h },
      right: { x: width - side + Math.round((side - w) / 2), y, w, h },
    };
  }
  const thumbs = height > 520 ? THUMBS : 0;
  return {
    width, height, upright,
    view: { x: 0, y: TOP_BAR, w: width, h: height - TOP_BAR - thumbs },
    left: { x: 0, y: 0, w: width, h: TOP_BAR },
    right: { x: 0, y: height - thumbs, w: width, h: thumbs },
  };
}

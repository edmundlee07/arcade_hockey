export interface Rect { x: number; y: number; w: number; h: number }
export interface Circle { x: number; y: number; r: number }
/** Notches and rounded corners to keep clear of. */
export interface Insets { top: number; right: number; bottom: number; left: number }

/** Where the thumb controls sit, in game pixels. */
export interface Pads { stick: Circle; b1: Circle; b2: Circle; b3: Circle; pause: Rect }

export interface Layout {
  /** Size of the picture in game pixels. */
  width: number;
  height: number;
  /** Canvas pixels per game pixel. */
  detail: number;
  /** Screen pixels per game pixel. */
  scale: number;
  /** True when screen pixels line up exactly, so edges can stay razor sharp. */
  crisp: boolean;
  /** Where the rink is seen. */
  view: Rect;
  upright: boolean;
  /** Game pixels per CSS pixel, for sizing things to a finger. */
  unit: number;
  inset: Insets;
  pads: Pads | null;
}

/** Roughly how many game pixels the score and menus are laid out for. */
const VIEW_HEIGHT = 480;
/** A phone on its side is small, so everything on it is drawn bigger, and so it is in a small frame on a page. */
const SIDEWAYS = 360;
/** An older phone on its side is shorter still. This is the least that every screen fits in. */
const SHORTEST = 286;
const VIEW_WIDTH = 384;
/** Upright screens show a little less ice at the top, where the score box is. */
export const TOP_BAR = 30;
/** Upright phones keep this many CSS pixels below the rink for thumbs. */
const THUMBS = 156;

/**
 * Chooses how big a game pixel is. A whole number of screen pixels looks best,
 * so that is used when it shows a sensible amount of rink. Otherwise the
 * picture is drawn larger and shrunk to fit, which hides uneven pixels.
 */
export function layoutFor(cssWidth: number, cssHeight: number, ratio: number, touch: boolean, safe: Insets): Layout {
  const pixelWidth = cssWidth * ratio;
  const pixelHeight = cssHeight * ratio;
  const upright = pixelWidth < pixelHeight * 1.12;
  const sideways = touch && cssHeight >= SHORTEST ? Math.min(cssHeight, SIDEWAYS) : SIDEWAYS;
  const ideal = upright
    ? Math.min(pixelWidth / VIEW_WIDTH, pixelHeight / 420)
    : Math.min(pixelHeight / (cssHeight < (touch ? 480 : 420) ? sideways : VIEW_HEIGHT), pixelWidth / 560);
  const whole = Math.max(1, Math.round(ideal));
  const crisp = Math.abs(whole / ideal - 1) < 0.13;
  const scale = crisp ? whole : ideal;
  const width = Math.ceil(pixelWidth / scale);
  const height = Math.ceil(pixelHeight / scale);
  const unit = ratio / scale;
  const inset = {
    top: Math.ceil(safe.top * unit), right: Math.ceil(safe.right * unit),
    bottom: Math.ceil(safe.bottom * unit), left: Math.ceil(safe.left * unit),
  };
  // On a short screen the controls float over the rink instead.
  const thumbs = touch && upright && height > 560 ? Math.round(THUMBS * unit) + inset.bottom : 0;
  const view = { x: 0, y: 0, w: width, h: height - thumbs };
  return {
    width, height, scale, crisp, upright, unit, inset, view,
    detail: crisp ? 1 : Math.min(3, Math.ceil(scale)),
    pads: touch ? padsFor(width, height, unit, upright, inset) : null,
  };
}

function padsFor(width: number, height: number, unit: number, upright: boolean, inset: Insets): Pads {
  const u = (css: number) => Math.round(css * unit);
  const floor = height - inset.bottom;
  const right = width - inset.right;
  // A finger needs about 44 CSS pixels, so the pause target is bigger than it looks.
  const pause = u(46);
  return {
    stick: { x: inset.left + u(84), y: floor - u(upright ? 82 : 96), r: u(48) },
    b2: { x: right - u(58), y: floor - u(upright ? 96 : 118), r: u(43) },
    b1: { x: right - u(148), y: floor - u(upright ? 58 : 64), r: u(38) },
    // A smaller one above the first, which still stays below the rink on an upright phone.
    b3: { x: right - u(upright ? 152 : 158), y: floor - u(upright ? 128 : 136), r: u(28) },
    pause: { x: right - pause, y: inset.top, w: pause, h: pause },
  };
}

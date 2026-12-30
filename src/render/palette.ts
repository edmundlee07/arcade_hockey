export const C = {
  surround: '#101014',
  panel: '#08080c',
  ink: '#08080c',
  ice: '#c8d8f8',
  gold: '#f0b828',
  red: '#c83040',
  blue: '#3858c8',
  net: '#8c9098',
  white: '#ffffff',
  spray: '#ffffff',
  frost: '#a8c0f0',
  key: '#e86020',
  keyDark: '#a83c08',
  shadow: 'rgba(104, 144, 216, 0.8)',
  muted: '#a0a4b0',
  /** The raised silver edge around every box. */
  shine: '#e0e0e8',
  edge: '#8c8c98',
  dark: '#404048',
  /** The grey score boxes. */
  grey: '#909090',
  item: '#64646c',
  /** What marks each person's player. */
  one: '#0848e0',
  two: '#c80820',
} as const;

/** Muted shirts, so the crowd stays behind the game. */
export const CROWD = ['#20386c', '#2c5c98', '#702830', '#983830', '#4c4c5c', '#685444', '#38384c', '#2c4c48', '#885c30'];
export const CONFETTI = ['#e86020', '#f0b828', '#c83040', '#3858c8', '#28a088'];

/** Red, green and blue, 0 to 255. */
export const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

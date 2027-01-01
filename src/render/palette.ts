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

export const B = {
  ink: '#04060e', deep: '#080e24', navy: '#0c1430', mid: '#1c2a60', line: '#2c4c9c', pale: '#a4b4dc',
  white: '#ffffff', paper: '#f0f2fa', red: '#e01c34', gold: '#f8c030', ember: '#d87818',
  /** Small print on white, dark enough for where a lit bar shades to grey as well. */
  soft: '#3c4870',
  /** What letters fade to at their feet: white ones, quieter white ones, dark ones, and gold ones of two kinds. */
  silver: '#d8e2f8', sky: '#c4d4f8', dusk: '#1c2c64', amber: '#f8a820', honey: '#f8b428',
  /** The tops of gold letters: bright, pale, and flashing. */
  sun: '#ffe070', cream: '#ffe890', flash: '#fff0a0',
  /** Blues from dark to light, for rows, rules, and whatever is switched off. */
  night: '#101a40', row: '#162250', blue: '#24387c', steel: '#34488c', wave: '#5068a4', haze: '#6c88d0', mist: '#b8c8e8', frost: '#c8d0e4',
  /** Reds and oranges that aren't the main red: a glow, a blush, a hot orange, and the shaded sides of big letters. */
  hot: '#ff8060', pink: '#ffc8d0', blush: '#f08898', orange: '#f08020', flame: '#f06828', brick: '#a01024', wine: '#b01430', maroon: '#580818',
} as const;

/** How big letters are painted. */
export const LOOK = {
  white: { top: B.white, low: B.silver, edge: B.ink },
  cool: { top: B.white, low: B.sky, edge: B.ink },
  gold: { top: B.sun, low: B.amber, edge: B.ink },
  prize: { top: B.cream, low: B.amber, edge: B.ink },
  name: { top: B.cream, low: B.honey, edge: B.ink },
  dark: { top: B.navy, low: B.dusk },
} as const;

/** The score box in the corner. */
export const SCORE = {
  night: '#141a28', hot: '#ff5848', low: '#ccd8f8', rim: '#5c78c0', goal: '#d8a010', extra: '#c08c10', head: '#1c3c70',
  replay: '#b87c08', live: '#d01c30', badge: '#182450', puck: '#98a0b0', shots: '#242c3c', shotsLabel: '#101420',
  label: '#a8b0c8', rule: '#34406c', off: '#707890', offRole: '#505868', role: '#98a8d4',
} as const;

/** The panels, tiles and strips that words are put on. */
export const PANEL = {
  shadow: '#04060e90', head: '#182450', rimTop: '#5470b8', line: '#40589c', dot: '#1c2a58f4', top: '#0e1838f4',
  foot: '#0a1028f4', tileRim: '#203068', tileDot: '#22326c', tile: '#182452', plain: '#1c2a58', strip: '#121c44',
  stripRed: '#6c1028', stripLine: '#2c3c78',
} as const;

/** What is splashed about by things that happen on the ice. */
export const SPLASH = { dog: '#a86c30', octopus: '#d84868', slime: '#e86880', water: '#d8f0ff' } as const;

/** The caps of keys, when they are up and when they are held. */
export const CAP = { side: '#7484ac', face: '#d4dcf0', top: '#eef2fc', heldRim: '#f8a060' } as const;
/** The little ice resurfacer that crosses the loading screen, and who is driving it. */
export const ICER = { snow: '#e8f0fc', clean: '#e4f0fc', cab: '#e8ecf4', face: '#e8b088', hub: '#8890a0' } as const;
/** Real gold, for the prize. And the cloth of old banners. */
export const PRIZE = { dark: '#b07810', light: '#ffd848' } as const;
export const CLOTH = '#c8b890';

/** See-through darks and lights, for laying over the picture. */
export const over = (hex: string, amount: number): string => `rgba(${rgb(hex).join(', ')}, ${amount})`;
export const veil = (amount: number): string => `rgba(6, 8, 24, ${amount})`;
export const gleam = (amount: number): string => `rgba(255, 255, 255, ${amount})`;

/** Muted shirts, so the crowd stays behind the game. */
export const CROWD = ['#20386c', '#2c5c98', '#702830', '#983830', '#4c4c5c', '#685444', '#38384c', '#2c4c48', '#885c30'];

/** Red, green and blue, 0 to 255. */
export const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

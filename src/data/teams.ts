/** Every team spends 12 points, from 1 to 5 each, so none is simply the best. */
export interface Kit {
  city: string;
  name: string;
  short: string;
  /** Their home ice. */
  rink: string;
  jersey: string;
  trim: string;
  /** Thin edges between the other two. */
  third: string;
  /** The pattern of the sweater. */
  cut: 'yoke' | 'shoulders' | 'racing' | 'plain' | 'sash' | 'hoops' | 'barber' | 'chevron';
  /** Numbers and their edges, where the usual choice is hard to read. */
  ink?: readonly [string, string];
  pants: string;
  helmet: string;
  gloves: string;
  /** Colour behind white text, when the jersey doesn't suit it. */
  plate?: string;
  speed: number;
  shot: number;
  hits: number;
  goalie: number;
  /** Centre, left wing, right wing and goalie. */
  players: readonly [string, string, string, string];
  /** Who jumps on when they take their goalie off. */
  spare: string;
  /** Teams with the same one can't both wear their usual sweaters. */
  tone: 'red' | 'blue' | 'black';
  /** Colour for the score box when the other team has already taken theirs. */
  second: string;
}

/** Six hockey cities. The nicknames, badges and players are invented. */
export const TEAMS = {
  privateers: {
    city: 'BOSTON', name: 'PRIVATEERS', short: 'BOS', rink: 'HARBOR ICE HALL', speed: 2, shot: 3, hits: 5, goalie: 2,
    jersey: '#24242c', trim: '#f8b818', third: '#f4f4f0', cut: 'yoke', pants: '#101014', helmet: '#24242c', gloves: '#18181e', plate: '#a87404',
    tone: 'black', second: '#34343c', players: ['DOYLE', 'HARLOW', 'QUINBY', 'FENN'], spare: 'GRADY',
  },
  hounds: {
    city: 'CHICAGO', name: 'HOUNDS', short: 'CHI', rink: 'LAKEFRONT DOME', speed: 5, shot: 3, hits: 1, goalie: 3,
    jersey: '#b80c20', trim: '#101014', third: '#f4f4f0', cut: 'shoulders', pants: '#101014', helmet: '#101014', gloves: '#101014',
    tone: 'red', second: '#34343c', players: ['NOWAK', 'BRANDT', 'OAKES', 'LISKA'], spare: 'TATE',
  },
  motors: {
    city: 'DETROIT', name: 'MOTORS', short: 'DET', rink: 'FOUNDRY ARENA', speed: 4, shot: 2, hits: 4, goalie: 2,
    jersey: '#e01828', trim: '#ffffff', third: '#20222c', cut: 'racing', pants: '#c01020', helmet: '#e01828', gloves: '#e01828',
    tone: 'red', second: '#6c7484', players: ['MERCER', 'STROUD', 'KOWAL', 'VANCE'], spare: 'KEANE',
  },
  owls: {
    city: 'MONTREAL', name: 'OWLS', short: 'MTL', rink: 'MOUNT SNOW FORUM', speed: 3, shot: 2, hits: 2, goalie: 5,
    jersey: '#d01830', trim: '#2848b8', third: '#f4f4f0', cut: 'plain', pants: '#182c80', helmet: '#182c80', gloves: '#182c80',
    tone: 'red', second: '#2444a8', players: ['BELROSE', 'DUMONT', 'CHARLET', 'OUIMET'], spare: 'LAVOIE',
  },
  pigeons: {
    city: 'NEW YORK', name: 'PIGEONS', short: 'NYC', rink: 'UNION STREET ICE', speed: 4, shot: 4, hits: 2, goalie: 2,
    jersey: '#1c4cc8', trim: '#e02838', third: '#f4f4f0', cut: 'sash', pants: '#b81c2c', helmet: '#1c4cc8', gloves: '#1c4cc8',
    tone: 'blue', second: '#c02838', players: ['RIZZO', 'CALLAN', 'PARKS', 'STEIN'], spare: 'NAGY',
  },
  beavers: {
    city: 'TORONTO', name: 'BEAVERS', short: 'TOR', rink: 'SKYLINE GARDEN', speed: 3, shot: 3, hits: 3, goalie: 3,
    jersey: '#14389c', trim: '#ffffff', third: '#90b0e0', cut: 'hoops', pants: '#14389c', helmet: '#14389c', gloves: '#14389c',
    tone: 'blue', second: '#7890a8', players: ['MACRAE', 'HOLLIS', 'SINGH', 'YORKE'], spare: 'PETRIE',
  },
} satisfies Record<string, Kit>;

export type TeamId = keyof typeof TEAMS;
export const TEAM_IDS = Object.keys(TEAMS) as TeamId[];
export const kitOf = (id: TeamId): Kit => TEAMS[id];
export const plate = (kit: Kit): string => kit.plate ?? kit.jersey;
/** Whether its second colour is the black that everything is outlined in, which wouldn't show. */
export const isDark = (kit: Kit): boolean => kit.trim === '#101014';
/** The colour for the edge of a board about that team. */
export const edgeOf = (kit: Kit): string => (isDark(kit) ? plate(kit) : kit.trim);

export const WEARS = ['home', 'away', 'alternate'] as const;
/** The ones everybody has, and two that have to be earned. */
export const ALL_WEARS = [...WEARS, 'retro', 'secret'] as const;
export type Wear = (typeof ALL_WEARS)[number];
type Uniform = Pick<Kit, 'jersey' | 'trim' | 'third' | 'cut' | 'pants' | 'helmet' | 'gloves' | 'ink'>;

const WHITE = '#f4f4f8';
/** The other sweaters of each team. The usual one is worn at home. The old one is from the attic. */
const UNIFORMS: Record<TeamId, Record<Exclude<Wear, 'home'>, Uniform>> = {
  privateers: {
    away: { jersey: WHITE, trim: '#f8b818', third: '#24242c', cut: 'yoke', pants: '#101014', helmet: WHITE, gloves: '#24242c' },
    // Treasure gold, with old leather.
    alternate: { jersey: '#eca820', trim: '#4c2c18', third: '#f4e8c8', cut: 'barber', pants: '#4c2c18', helmet: '#4c2c18', gloves: '#4c2c18', ink: ['#4c2c18', '#f4e8c8'] },
    // What the dockers played in: rope, tar and tobacco.
    retro: { jersey: '#6c4426', trim: '#f0c860', third: '#201814', cut: 'hoops', pants: '#c8a468', helmet: '#6c4426', gloves: '#c8a468', ink: ['#f8ecc8', '#201814'] },
    // A ship that went down with all hands, and still sails.
    secret: { jersey: '#146870', trim: '#58f0c8', third: '#d8fff0', cut: 'sash', pants: '#081c24', helmet: '#146870', gloves: '#58f0c8', ink: ['#d8fff0', '#081c24'] },
  },
  hounds: {
    away: { jersey: WHITE, trim: '#b80c20', third: '#101014', cut: 'shoulders', pants: '#101014', helmet: WHITE, gloves: '#b80c20' },
    // Out at midnight.
    alternate: { jersey: '#1c1c24', trim: '#c01024', third: '#e8dcb8', cut: 'chevron', pants: '#101014', helmet: '#1c1c24', gloves: '#c01024', ink: ['#e8dcb8', '#c01024'] },
    // Striped like the pole outside a barber's.
    retro: { jersey: '#e4cc98', trim: '#a01020', third: '#101014', cut: 'barber', pants: '#6c4426', helmet: '#a01020', gloves: '#8c5c34', ink: ['#101014', '#f4e8c8'] },
    // A hot dog with everything on it: relish, mustard and ketchup.
    secret: { jersey: '#4c9c30', trim: '#f8c820', third: '#d83020', cut: 'racing', pants: '#a83c1c', helmet: '#f8c820', gloves: '#d83020', ink: ['#f8f0d0', '#1c3c14'] },
  },
  motors: {
    away: { jersey: WHITE, trim: '#e01828', third: '#20222c', cut: 'racing', pants: '#c01020', helmet: WHITE, gloves: '#e01828' },
    // Bare steel, before the paint goes on.
    alternate: { jersey: '#8c98a8', trim: '#20222c', third: '#e01828', cut: 'racing', pants: '#20222c', helmet: '#20222c', gloves: '#e01828', ink: ['#f4f4f0', '#20222c'] },
    // The first one off the line.
    retro: { jersey: '#e6d09a', trim: '#30343c', third: '#b01824', cut: 'hoops', pants: '#30343c', helmet: '#e6d09a', gloves: '#8c5c34', ink: ['#b01824', '#f0e4c4'] },
    // Downtown at two in the morning, with the windows down.
    secret: { jersey: '#1c1838', trim: '#ff349c', third: '#28e0f0', cut: 'racing', pants: '#141028', helmet: '#1c1838', gloves: '#ff349c', ink: ['#28e0f0', '#141028'] },
  },
  owls: {
    away: { jersey: WHITE, trim: '#d01830', third: '#2848b8', cut: 'plain', pants: '#182c80', helmet: WHITE, gloves: '#d01830', ink: ['#182c80', WHITE] },
    // A clear winter sky.
    alternate: { jersey: '#84b4e8', trim: '#d01830', third: '#f4f4f0', cut: 'barber', pants: '#182c80', helmet: '#84b4e8', gloves: '#d01830' },
    // Knitted by somebody's aunt, in stripes.
    retro: { jersey: '#24347c', trim: '#c82030', third: '#f0e8d0', cut: 'barber', pants: '#e8dcb8', helmet: '#24347c', gloves: '#8c5c34', ink: ['#f0e8d0', '#24347c'] },
    // The northern lights, which only owls are up for.
    secret: { jersey: '#7838b8', trim: '#48f0a0', third: '#e0a0f8', cut: 'chevron', pants: '#241450', helmet: '#7838b8', gloves: '#48f0a0', ink: ['#f4f4f0', '#241450'] },
  },
  pigeons: {
    away: { jersey: WHITE, trim: '#1c4cc8', third: '#e02838', cut: 'sash', pants: '#1c4cc8', helmet: WHITE, gloves: '#1c4cc8', ink: ['#1c4cc8', WHITE] },
    // The green of an old copper statue.
    alternate: { jersey: '#349880', trim: '#142850', third: '#e8a060', cut: 'sash', pants: '#142850', helmet: '#142850', gloves: '#142850', ink: ['#f4f4f0', '#142850'] },
    // Rooftops and rain.
    retro: { jersey: '#7c848c', trim: '#c02838', third: '#f0e8d0', cut: 'chevron', pants: '#4c3828', helmet: '#7c848c', gloves: '#8c5c34', ink: ['#f0e8d0', '#30343c'] },
    // A cab stuck behind another cab.
    secret: { jersey: '#f8c818', trim: '#101014', third: '#f4f4f0', cut: 'hoops', pants: '#101014', helmet: '#f8c818', gloves: '#101014', ink: ['#101014', '#fff0b0'] },
  },
  beavers: {
    away: { jersey: WHITE, trim: '#14389c', third: '#90b0e0', cut: 'hoops', pants: '#14389c', helmet: WHITE, gloves: '#14389c' },
    // Deep woods and cut timber.
    alternate: { jersey: '#1c5c34', trim: '#ecdcb4', third: '#7c4c28', cut: 'chevron', pants: '#54341c', helmet: '#1c5c34', gloves: '#7c4c28' },
    // A lumberjack's shirt.
    retro: { jersey: '#a82c28', trim: '#1c1c20', third: '#f0e4c8', cut: 'hoops', pants: '#4c3420', helmet: '#1c1c20', gloves: '#8c5c34', ink: ['#f0e4c8', '#1c1c20'] },
    // Straight from the tree, over a stack of pancakes.
    secret: { jersey: '#cc7820', trim: '#f8dca0', third: '#6c2c0c', cut: 'yoke', pants: '#6c2c0c', helmet: '#f8dca0', gloves: '#6c2c0c', ink: ['#fff4d8', '#6c2c0c'] },
  },
};

export const dressed = (id: TeamId, wear: Wear): Kit => (wear === 'home' ? TEAMS[id] : { ...TEAMS[id], ...UNIFORMS[id][wear] });

type Triple = readonly [number, number, number];
/**
 * What eyes without one kind of cone make of red, green and blue light: no red, no green
 * and no blue, from Machado, Oliveira and Fernandes (2009).
 */
const EYES: readonly (readonly [Triple, Triple, Triple])[] = [
  [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
];
/** Where a colour is in OKLab, in which things that look as different are as far apart. */
function seen(hex: string, eyes: readonly [Triple, Triple, Triple]): Triple {
  const light = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const by = (row: Triple, v: readonly number[]) => row[0] * v[0]! + row[1] * v[1]! + row[2] * v[2]!;
  const rgb = eyes.map((row) => Math.max(0, Math.min(1, by(row, light))));
  const lms = ([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]] as const).map((row) => Math.cbrt(by(row, rgb)));
  return [by([0.2104542553, 0.793617785, -0.0040720468], lms), by([1.9779984951, -2.428592205, 0.4505937099], lms), by([0.0259040371, 0.7827717662, -0.808675766], lms)];
}
/** How different two colours look to whoever finds them hardest to tell apart. Below about 0.1, they pass for the same at a glance. */
export const contrast = (a: string, b: string): number =>
  Math.min(...EYES.map((eyes) => {
    const [p, q] = [seen(a, eyes), seen(b, eyes)];
    return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  }));

/** Whether two sweaters are too close in colour to tell apart at a glance, for anybody. */
const clashes = new Map<string, boolean>();
function clash(a: string, b: string): boolean {
  let same = clashes.get(a + b);
  if (same === undefined) clashes.set(a + b, (same = alike(a, b)));
  return same;
}
function alike(a: string, b: string): boolean {
  const part = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return Math.hypot(...[1, 3, 5].map((i) => part(a, i) - part(b, i))) < 115 || contrast(a, b) < 0.1;
}

/** What the visitors may wear against a home team in this. There is always something. */
export const wearsFor = ([home, away]: readonly [TeamId, TeamId], mine: Wear): Wear[] =>
  WEARS.filter((wear) => !clash(dressed(home, mine).jersey, dressed(away, wear).jersey));

/** The usual colours of both teams, for the rink, the crowd and the score box. */
export function coloursFor([home, away]: readonly [TeamId, TeamId]): [Kit, Kit] {
  const [a, b] = [kitOf(home), kitOf(away)];
  return [a, a.tone === b.tone ? { ...b, plate: b.second } : b];
}

/** What both teams wear. If the visitors' choice is too like the home team's, they change. */
export function kitsFor(teams: readonly [TeamId, TeamId], [mine, theirs]: readonly [Wear, Wear] = ['home', 'home']): [Kit, Kit] {
  const free = wearsFor(teams, mine);
  const [a, b] = coloursFor(teams);
  return [
    { ...dressed(teams[0], mine), plate: plate(a) },
    { ...dressed(teams[1], free.includes(theirs) ? theirs : free[0]!), plate: plate(b) },
  ];
}

/** Centre, left wing, right wing and goalie are 0 to 3. The skater who comes on for the goalie takes the goalie's place. */
export const slotOf = (index: number): number => (index < 6 ? index % 3 : 3);
/** The name and number of a skater in a match. */
export const nameOf = (kit: Kit, index: number): string => (index < 6 ? kit.players[index % 3]! : kit.spare);
export const shirtOf = (kit: Kit, index: number): string => (index < 6 ? numberOf(kit, index % 3) : String((kit.spare.charCodeAt(0) % 40) + 40));

/** Every team has its own sweater numbers. */
export const numberOf = (kit: Kit, slot: number): string =>
  String(((kit.name.charCodeAt(slot) * 7 + slot * 31) % 97) + 2).padStart(2, '0');

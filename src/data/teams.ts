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
  cut: 'yoke' | 'shoulders' | 'racing' | 'plain' | 'sash' | 'hoops';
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
  /** Teams with the same one can't both wear their usual sweaters. */
  tone: 'red' | 'blue' | 'black';
  /** Colour for the score box when the other team has already taken theirs. */
  second: string;
}

/** Six hockey cities. The nicknames, badges and players are invented. */
export const TEAMS = {
  privateers: {
    city: 'BOSTON', name: 'PRIVATEERS', short: 'BOS', rink: 'HARBOR ICE HALL', speed: 2, shot: 3, hits: 5, goalie: 2,
    jersey: '#24242c', trim: '#f8b818', third: '#f4f4f0', cut: 'yoke', pants: '#101014', helmet: '#24242c', gloves: '#f8b818', plate: '#a87404',
    tone: 'black', second: '#34343c', players: ['DOYLE', 'HARLOW', 'QUINBY', 'FENN'],
  },
  hounds: {
    city: 'CHICAGO', name: 'HOUNDS', short: 'CHI', rink: 'LAKEFRONT DOME', speed: 5, shot: 3, hits: 1, goalie: 3,
    jersey: '#b80c20', trim: '#101014', third: '#f4f4f0', cut: 'shoulders', pants: '#101014', helmet: '#101014', gloves: '#101014',
    tone: 'red', second: '#34343c', players: ['NOWAK', 'BRANDT', 'OAKES', 'LISKA'],
  },
  motors: {
    city: 'DETROIT', name: 'MOTORS', short: 'DET', rink: 'FOUNDRY ARENA', speed: 4, shot: 2, hits: 4, goalie: 2,
    jersey: '#e01828', trim: '#ffffff', third: '#20222c', cut: 'racing', pants: '#c01020', helmet: '#e01828', gloves: '#ffffff',
    tone: 'red', second: '#6c7484', players: ['MERCER', 'STROUD', 'KOWAL', 'VANCE'],
  },
  owls: {
    city: 'MONTREAL', name: 'OWLS', short: 'MTL', rink: 'MOUNT SNOW FORUM', speed: 3, shot: 2, hits: 2, goalie: 5,
    jersey: '#d01830', trim: '#2848b8', third: '#f4f4f0', cut: 'plain', pants: '#182c80', helmet: '#182c80', gloves: '#182c80',
    tone: 'red', second: '#2444a8', players: ['BELROSE', 'DUMONT', 'CHARLET', 'OUIMET'],
  },
  pigeons: {
    city: 'NEW YORK', name: 'PIGEONS', short: 'NYC', rink: 'UNION STREET ICE', speed: 4, shot: 4, hits: 2, goalie: 2,
    jersey: '#1c4cc8', trim: '#e02838', third: '#f4f4f0', cut: 'sash', pants: '#b81c2c', helmet: '#1c4cc8', gloves: '#e02838',
    tone: 'blue', second: '#c02838', players: ['RIZZO', 'CALLAN', 'PARKS', 'STEIN'],
  },
  beavers: {
    city: 'TORONTO', name: 'BEAVERS', short: 'TOR', rink: 'SKYLINE GARDEN', speed: 3, shot: 3, hits: 3, goalie: 3,
    jersey: '#14389c', trim: '#ffffff', third: '#90b0e0', cut: 'hoops', pants: '#14389c', helmet: '#14389c', gloves: '#ffffff',
    tone: 'blue', second: '#7890a8', players: ['MACRAE', 'HOLLIS', 'SINGH', 'YORKE'],
  },
} satisfies Record<string, Kit>;

export type TeamId = keyof typeof TEAMS;
export const TEAM_IDS = Object.keys(TEAMS) as TeamId[];
export const kitOf = (id: TeamId): Kit => TEAMS[id];
export const plate = (kit: Kit): string => kit.plate ?? kit.jersey;

/** What both teams wear. If the colours are too alike, the visitors change to white. */
export function kitsFor([home, away]: readonly [TeamId, TeamId]): [Kit, Kit] {
  const [a, b] = [kitOf(home), kitOf(away)];
  if (a.tone !== b.tone) return [a, b];
  return [a, { ...b, jersey: '#f4f4f8', helmet: '#f4f4f8', trim: b.jersey, third: b.trim === '#ffffff' ? b.second : b.trim, gloves: b.second, plate: b.second }];
}

/** Every team has its own sweater numbers. */
export const numberOf = (kit: Kit, slot: number): string =>
  String(((kit.name.charCodeAt(slot) * 7 + slot * 31) % 97) + 2).padStart(2, '0');

/** Every team spends 12 points, from 1 to 5 each, so none is simply the best. */
export interface Kit {
  city: string;
  name: string;
  short: string;
  jersey: string;
  trim: string;
  pants: string;
  helmet: string;
  gloves: string;
  /** Colour behind white text, when the jersey is too pale for it. */
  plate?: string;
  speed: number;
  shot: number;
  hits: number;
  goalie: number;
}

export const TEAMS = {
  foghorns: {
    city: 'SALTPORT', name: 'FOGHORNS', short: 'SAL', speed: 3, shot: 3, hits: 3, goalie: 3,
    jersey: '#f2641c', trim: '#ffffff', pants: '#23324f', helmet: '#23324f', gloves: '#23324f',
  },
  volts: {
    city: 'NEON BAY', name: 'VOLTS', short: 'NEO', speed: 5, shot: 3, hits: 1, goalie: 3,
    jersey: '#8b3fd9', trim: '#c8ff3d', pants: '#2a1748', helmet: '#c8ff3d', gloves: '#2a1748',
  },
  hammers: {
    city: 'IRONVALE', name: 'HAMMERS', short: 'IRN', speed: 2, shot: 3, hits: 5, goalie: 2,
    jersey: '#2f55c8', trim: '#ffd23f', pants: '#1c2440', helmet: '#ffd23f', gloves: '#1c2440',
  },
  axes: {
    city: 'PINECREST', name: 'AXES', short: 'PIN', speed: 2, shot: 5, hits: 3, goalie: 2,
    jersey: '#1f8a4c', trim: '#f3ead0', pants: '#4a2f1c', helmet: '#f3ead0', gloves: '#4a2f1c',
  },
  pike: {
    city: 'COLDWATER', name: 'PIKE', short: 'COL', speed: 3, shot: 2, hits: 2, goalie: 5,
    jersey: '#e9eef2', trim: '#12a5b5', pants: '#0f5f73', helmet: '#0f5f73', gloves: '#12a5b5', plate: '#128797',
  },
  express: {
    city: 'JUNCTION CITY', name: 'EXPRESS', short: 'JCT', speed: 4, shot: 2, hits: 4, goalie: 2,
    jersey: '#33373f', trim: '#ff4d4d', pants: '#17191e', helmet: '#d9dee3', gloves: '#d93636', plate: '#5f6672',
  },
  rams: {
    city: 'SUMMIT', name: 'RAMS', short: 'SUM', speed: 3, shot: 4, hits: 4, goalie: 1,
    jersey: '#b5162f', trim: '#f2f2f2', pants: '#3b0d18', helmet: '#f2f2f2', gloves: '#3b0d18',
  },
  vultures: {
    city: 'DUSTY GULCH', name: 'VULTURES', short: 'DUS', speed: 4, shot: 4, hits: 2, goalie: 2,
    jersey: '#f0bf2c', trim: '#6b3a1e', pants: '#4a2a18', helmet: '#4a2a18', gloves: '#6b3a1e', plate: '#a8760f',
  },
} satisfies Record<string, Kit>;

export type TeamId = keyof typeof TEAMS;
export const TEAM_IDS = Object.keys(TEAMS) as TeamId[];
export const kitOf = (id: TeamId): Kit => TEAMS[id];
export const plate = (kit: Kit): string => kit.plate ?? kit.jersey;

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
    jersey: '#f85008', trim: '#ffffff', pants: '#101c40', helmet: '#f85008', gloves: '#101c40',
  },
  volts: {
    city: 'NEON BAY', name: 'VOLTS', short: 'NEO', speed: 5, shot: 3, hits: 1, goalie: 3,
    jersey: '#8b3fd9', trim: '#c8ff3d', pants: '#2a1748', helmet: '#c8ff3d', gloves: '#2a1748',
  },
  hammers: {
    city: 'IRONVALE', name: 'HAMMERS', short: 'IRN', speed: 2, shot: 3, hits: 5, goalie: 2,
    jersey: '#1840d0', trim: '#ffd020', pants: '#101838', helmet: '#1840d0', gloves: '#ffd020',
  },
  axes: {
    city: 'PINECREST', name: 'AXES', short: 'PIN', speed: 2, shot: 5, hits: 3, goalie: 2,
    jersey: '#088838', trim: '#ffffff', pants: '#202018', helmet: '#ffffff', gloves: '#202018',
  },
  pike: {
    city: 'COLDWATER', name: 'PIKE', short: 'COL', speed: 3, shot: 2, hits: 2, goalie: 5,
    jersey: '#ffffff', trim: '#10a0b0', pants: '#084858', helmet: '#ffffff', gloves: '#12a5b5', plate: '#128797',
  },
  express: {
    city: 'JUNCTION CITY', name: 'EXPRESS', short: 'JCT', speed: 4, shot: 2, hits: 4, goalie: 2,
    jersey: '#30343c', trim: '#f83030', pants: '#101014', helmet: '#d9dee3', gloves: '#d93636', plate: '#5f6672',
  },
  rams: {
    city: 'SUMMIT', name: 'RAMS', short: 'SUM', speed: 3, shot: 4, hits: 4, goalie: 1,
    jersey: '#d80818', trim: '#ffffff', pants: '#a00010', helmet: '#d80818', gloves: '#ffffff',
  },
  vultures: {
    city: 'DUSTY GULCH', name: 'VULTURES', short: 'DUS', speed: 4, shot: 4, hits: 2, goalie: 2,
    jersey: '#f8c010', trim: '#582810', pants: '#301808', helmet: '#f8c010', gloves: '#301808', plate: '#a8760f',
  },
} satisfies Record<string, Kit>;

export type TeamId = keyof typeof TEAMS;
export const TEAM_IDS = Object.keys(TEAMS) as TeamId[];
export const kitOf = (id: TeamId): Kit => TEAMS[id];
export const plate = (kit: Kit): string => kit.plate ?? kit.jersey;

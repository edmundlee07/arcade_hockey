/** Team colours. Strengths and the other six teams arrive with team select. */
export interface Kit {
  name: string;
  short: string;
  jersey: string;
  trim: string;
  pants: string;
  helmet: string;
  gloves: string;
}

export const TEAMS = {
  foghorns: {
    name: 'FOGHORNS', short: 'SAL',
    jersey: '#f2641c', trim: '#ffffff', pants: '#23324f', helmet: '#23324f', gloves: '#23324f',
  },
  hammers: {
    name: 'HAMMERS', short: 'IRN',
    jersey: '#2f55c8', trim: '#ffd23f', pants: '#1c2440', helmet: '#ffd23f', gloves: '#1c2440',
  },
} satisfies Record<string, Kit>;

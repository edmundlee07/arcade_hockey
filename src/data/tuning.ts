/**
 * Every number that changes how the game feels lives here.
 *
 * Distances are rink units (1 unit = 1 game pixel), speeds are units per
 * second and times are seconds.
 */
export const STEP = 1 / 60;

export const RINK = {
  width: 360,
  height: 720,
  /** Thickness of the boards. */
  boards: 10,
  cornerRadius: 78,
  /** Distance from the end of the rink to each goal line. */
  goalLine: 76,
};

export const NET = {
  halfWidth: 23,
  depth: 17,
  postRadius: 2,
};

export const SKATER = {
  radius: 8,
  /** Push from the skates. Top speed is accel / drag. */
  accel: 520,
  drag: 3.1,
  /** Drag when no direction is held: lower, so skaters glide to a stop. */
  glideDrag: 1.7,
  /** Extra push when reversing, so turning back never feels stuck. */
  brakeBoost: 1.5,
  /** Speed multipliers. */
  withPuck: 0.92,
  charging: 0.72,
  /** How quickly the body turns to face the held direction (radians/s). */
  turnRate: 13,
  burstSpeed: 1.55,
  burstTime: 0.32,
  burstCooldown: 0.55,
  boardBounce: 0.25,
};

export const STICK = {
  /** Where the puck sits in front of a skater carrying it. */
  reach: 13,
  /** How far from the stick a loose puck is picked up. */
  pickup: 12,
  /** Extra reach just after pressing button 1 without the puck. */
  pokeBonus: 9,
  pokeTime: 0.2,
  /** After shooting or passing, how long before you can touch it again. */
  releaseLock: 0.22,
  /** Pucks faster than this bounce off the skater instead of being caught. */
  maxCatchSpeed: 470,
};

export const PUCK = {
  radius: 2.5,
  /** Ice friction. */
  drag: 0.42,
  boardBounce: 0.74,
  postBounce: 0.8,
  netBounce: 0.12,
  gravity: 260,
};

export const SHOT = {
  quickSpeed: 410,
  slapSpeed: 640,
  /** Time holding the button to reach full power. */
  chargeTime: 0.6,
  /** Holding for less than this counts as a tap. */
  tapTime: 0.1,
  passSpeed: 250,
  /** How much of the skater's own movement carries into the puck. */
  carry: 0.25,
  /** Shots within this angle of the net are steered onto it (radians). */
  assistAngle: 2.1,
  /** Aim error in radians: quick shot, full slap shot. */
  quickSpread: 0.055,
  slapSpread: 0.08,
};

export const GOALIE = {
  /** Half the width of the body and pads. */
  halfWidth: 7.5,
  radius: 5,
  /** How far out from the goal line the goalie stands. */
  out: 9,
  /** How far sideways the goalie can go. */
  range: 17,
  /** Normal shuffle speed, and the lunge once a shot has been read. */
  speed: 62,
  lunge: 150,
  /** How old the goalie's view of the play is. This is what a deke beats. */
  reaction: 0.1,
  /** Extra hesitation on each shot, picked at random up to this long. */
  hesitation: 0.16,
  /** How far off the goalie's guess at the shot can be. */
  misread: 13,
  /** Never perfectly placed: drifts this far either side of the ideal spot. */
  sway: 5,
  /** Slower saves are held. Faster ones come back out as rebounds. */
  catchSpeed: 330,
  holdTime: 0.55,
  clearSpeed: 230,
  reboundBounce: 0.42,
};

/** Pause between a goal and the next drop of the puck. */
export const GOAL_PAUSE = 2.1;

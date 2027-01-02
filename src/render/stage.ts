import { numberOf, shirtOf } from '../data/teams';
import type { Kit } from '../data/teams';
import { bulk, RINK } from '../data/tuning';
import { CENTER_Y } from '../sim/rink';
import { benchY } from '../sim/world';
import {
  blankMeshes, buildArena, CHEER_SHIFT, CORNER, ICE_ROWS, paintBoards, paintCrowd, paintHome, paintIce, paintPennants, paintRibbon, paintStuff, RIBBON_WIDE, seatsAt,
} from './arena';
import type { ArenaMeshes } from './arena';
import { buildMachine, holes } from './surprises';
import { PLACE_IDS, PLACES } from '../data/places';
import type { Place } from '../data/places';
import { ONLOOKERS } from './onlookers';
import { paintScreen } from './bigscreen';
import type { Tally } from './bigscreen';
import { buildClassic, classicSeatsAt, dustIce, paintClassic, PITS, TOWERS } from './classic';
import { LIGHTING, makeScenery } from './outdoors';
import { paperFs, Papers, paperVs, RIBBON } from './paper';
import type { Outdoors } from './outdoors';
import { CHIMNEY, FIRE, STOVE } from './pond';
import { BULBS, HANG, WORK_LAMPS, YARD_SMOKE } from './yard';
import type { Camera } from './camera';
import { refereeShirt, shirtFor, shirting, smaller } from './fabric';
import { CLOTH_TOP, FACE_TOP, Figures, M, markOn, maskOf, MATERIALS, palettesOf, SEAT } from './figure';
import { BEND, follows, held } from './limbs';
import type { Arms } from './limbs';
import type { Carried } from './mold';
import type { Frame, Shape } from './figure';
import { gearFor, gearing } from './goalie';
import { atOnce } from './slowly';
import { HEAD, heading, headOf, headPaint, headPainting, HELMET, helmetMesh, helmetPaint, helmetPainting, PAINT } from './head';
import type { Grid, Skin, Surface, Wears } from './head';
import type { Spot } from './mold';
import { ATLAS, ATLAS_TALL, BARE_GOALIES, CELL, CLOTH, FACE, lookOf, Mood, paintOutfits, paintRelief, REFEREE, REFEREE_ROW, rowOf, STAFF_ROW, staffLook } from './outfit';
import { MASK, MASK_CELLS, maskMesh, maskPaint, maskPainting } from './mask';
import { GEAR, PER, SHIRT } from './weave';
import type { Body } from './weave';

/**
 * The rink and players, drawn by the graphics card with no 3D library.
 *
 * Everything is drawn very small, with hard edges and few colours, and see-
 * through things are checkered instead of blended, as 16-bit consoles did. A
 * last pass shades the edges of players and scales it up with square pixels.
 */

const NEAR = 20;
const FAR = 3200;
const INK = 'vec3(0.05, 0.05, 0.11)';
const N = NEAR.toFixed(1);
const F = FAR.toFixed(1);

/** Shared by everything placed in the world. */
const PLACE = `
uniform vec3 uAt, uRight, uUp, uAhead;
uniform vec2 uSpread;
vec3 see(vec3 p) {
  p -= uAt;
  return vec3(dot(p, uRight), dot(p, uUp), dot(p, uAhead));
}
vec4 show(vec3 v) {
  return vec4(v.xy / uSpread, (v.z * (${F} + ${N}) - 2.0 * ${F} * ${N}) / (${F} - ${N}), v.z);
}`;

/** How far away the picture is at a dot. */
const DEEP = `
uniform highp sampler2D uDepth;
float deep(ivec2 p) {
  float d = texelFetch(uDepth, p, 0).r;
  return 2.0 * ${F} * ${N} / ((${F} + ${N}) - (d * 2.0 - 1.0) * (${F} - ${N}));
}`;

/** A small repeating pattern that stays still on the ice. */
const PATTERN = `
uniform vec2 uGrid;
float pattern() {
  ivec2 p = ivec2(int(gl_FragCoord.x) + int(uGrid.x), int(uGrid.y) - int(gl_FragCoord.y) + 4096) & 1;
  return (p.x == p.y ? (p.x == 0 ? 0.0 : 1.0) : (p.x == 0 ? 3.0 : 2.0)) / 4.0 + 0.125;
}`;

const MESH_VS = `#version 300 es
layout(location=0) in vec3 aAt;
layout(location=1) in vec2 aUv;
layout(location=2) in vec4 aColor;
uniform float uHop, uTime, uWave;
/** Where something that moves is, and which way it faces: 1 long, or bigger. */
uniform vec4 uMove;
uniform vec2 uShift;
/** Where a puck has gone into the netting, and which way it is pushing. */
uniform vec3 uHit, uPush;
out vec3 vAt;
out vec2 vUv;
out vec4 vColor;
${PLACE}
void main() {
  vec3 p = aAt;
  if (aColor.a < -0.5) {
    // Fans along the sides turn to face the camera. The high one sees them leaning back.
    int n = int(-aColor.a - 0.5);
    float wide = (n & 1) == 0 ? -6.5 : 6.5;
    p.xy += uRight.xy * wide;
    if (n > 1) p += vec3(normalize(uAhead.xy) * mix(3.0, 19.0, smoothstep(0.5, 0.8, -uAhead.z)), mix(27.0, 21.0, smoothstep(0.5, 0.8, -uAhead.z)));
  }
  // Fans bob up and down in little groups.
  p.z += floor(uHop * abs(sin(uTime * 8.0 + floor(aAt.x * 0.05) * 1.7 + floor(aAt.y * 0.05) * 2.3)));
  // Cloth ripples in the draught.
  p.y += uWave * sin(uTime * 2.6 + aAt.x * 0.075 + aAt.z * 0.05);
  // Netting gives where the puck is, and swings back.
  vec3 from = p - uHit;
  p += uPush * exp(-dot(from, from) / 130.0);
  float grown = length(uMove.zw);
  p = vec3(uMove.xy + vec2(p.x * uMove.z - p.y * uMove.w, p.x * uMove.w + p.y * uMove.z), p.z * grown);
  vAt = aAt;
  vUv = aUv + uShift;
  vColor = aColor;
  gl_Position = show(see(p));
}`;

/** What a mesh is, for the shader below. */
const Kind = { Solid: 0, Picture: 1, Ice: 2, Screen: 3, Boards: 4, Lights: 5, Net: 6 } as const;

const meshFs = () => `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2D uImage, uWear;
uniform sampler2DArray uStuff;
uniform int uKind, uPlace;
uniform bool uFancy;
uniform vec2 uPuck;
uniform vec3 uAt;
uniform vec4 uLamp;
/** Panes of glass that are gone: where, and how wide the hole is. */
uniform vec3 uBroken[4];
in vec3 vAt;
in vec2 vUv;
in vec4 vColor;
out vec4 color;
${PATTERN}
/** Slanted streaks of light that slide along as the camera moves. */
float glint(float wide) {
  float along = fract((vAt.x + vAt.y + vAt.z * 1.6 - (uAt.x + uAt.y) * 0.55) / 170.0);
  return step(along, wide) + step(abs(along - wide - 0.05), 0.012);
}
void main() {
  float dither = pattern();
  if (uKind == ${Kind.Screen}) {
    for (int i = 0; i < 4; i++) {
      // A few teeth are left standing along the bottom, and hanging from the top.
      vec2 off = vAt.xy - uBroken[i].xy;
      float along = length(off);
      float jag = abs(fract((off.x + off.y) * 0.13) - 0.5) * 2.0;
      if (along < uBroken[i].z - jag * 3.0 && vAt.z > 27.0 + jag * 6.0) discard;
      // What is left of the pane has a bright broken edge, so the hole shows from high up.
      if (along < uBroken[i].z + 1.5 && (vAt.z < 30.0 + jag * 6.0 || along > uBroken[i].z - jag * 3.0 - 1.5)) {
        color = vec4(0.93, 0.98, 1.0, 0.0);
        return;
      }
    }
    // Glass and netting thin out around the puck, so it can always be found.
    bool clear = distance(gl_FragCoord.xy, uPuck) < 15.0;
    float shine = uFancy && uPlace <= ${AT.classic} && !clear && abs(vAt.x - ${(RINK.width / 2).toFixed(1)}) + abs(vAt.y - ${CENTER_Y.toFixed(1)}) * 0.6 > 300.0 ? glint(0.09) : 0.0;
    if (dither > (clear ? 0.2 : shine > 0.5 ? 0.7 : 0.5)) discard;
    color = vec4(shine > 0.5 ? mix(vColor.rgb, vec3(0.94, 0.97, 1.0), 0.6) : vColor.rgb, 0.0);
    return;
  }
  if (uKind == ${Kind.Net}) {
    bool clear = distance(gl_FragCoord.xy, uPuck) < 12.0;
    vec2 q = vColor.a > 1.5 ? vUv / 2.5 : vec2(vUv.x + vUv.y, vUv.x - vUv.y) / 2.9;
    // How much of a mesh one dot covers. Up close there are strands and knots, each at least a dot wide.
    vec2 wide = fwidth(q);
    vec2 off = 0.5 - abs(fract(q) - 0.5);
    vec2 strand = max(vec2(0.055), wide * 0.5);
    float light = 1.0;
    if (max(wide.x, wide.y) > 0.38) {
      if (dither > (clear ? 0.2 : 0.5)) discard;
    } else {
      bool knot = max(off.x, off.y) < 0.15 && max(wide.x, wide.y) < 0.12;
      if (off.x > strand.x && off.y > strand.y && !knot) discard;
      if (clear && dither > 0.5) discard;
      light = knot ? 1.0 : 0.93;
    }
    color = vec4(vColor.rgb * light, 0.0);
    return;
  }
  vec4 c = vec4(1.0);
  if (uKind != ${Kind.Solid}) c = texture(uImage, vUv);
  else if (vColor.a > 1.5) c = texture(uStuff, vec3(vUv, floor(vColor.a - 1.5)));
  if (c.a < 0.5) discard;
  c.rgb *= vColor.rgb;
  if (uKind == ${Kind.Lights}) {
    // Rows of separate lamps, once they are big enough to see.
    vec2 lamp = fract(vUv * vec2(${RIBBON_WIDE}.0, 32.0));
    float size = 1.0 / max(1e-4, fwidth(vUv.x) * ${RIBBON_WIDE}.0);
    if (size > 2.5 && (lamp.x < 0.24 || lamp.y < 0.24)) c.rgb *= 0.55;
    color = vec4(c.rgb * 1.1, 0.0);
    return;
  }
  if (uFancy) {
    if (uKind == ${Kind.Ice}) {
      // Fresh cuts from tonight's skating.
      c.rgb = mix(c.rgb, vec3(0.97, 0.99, 1.0), min(1.0, texture(uWear, vUv).r * 1.3) * 0.85);
      vec3 look = normalize(vAt - uAt);
      vec2 up = look.xy / max(0.2, -look.z);
      if (uPlace == ${AT.arena}) {
        // The rows of roof lights, mirrored in the ice.
        vec2 roof = vAt.xy + up * 560.0;
        vec2 cell = abs(fract(roof / vec2(172.0, 236.0)) - 0.5) * vec2(172.0, 236.0);
        float glare = (1.0 - smoothstep(16.0, 44.0, cell.x)) * (1.0 - smoothstep(44.0, 92.0, cell.y));
        glare *= smoothstep(0.25, 0.6, -look.z);
        if (glare * 1.1 > dither) c.rgb = mix(c.rgb, vec3(0.95, 0.98, 1.0), 0.24);
      } else if (uPlace == ${AT.classic}) {
        // The banks of lights on their towers, each a bright smear reaching towards the camera.
        const vec3 towers[4] = vec3[4](${TOWERS.slice(0, 4).map(([x, y, z]) => `vec3(${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`).join(', ')});
        for (int i = 0; i < 4; i++) {
          vec2 off = vAt.xy + up * towers[i].z - towers[i].xy;
          vec2 along = normalize(vAt.xy - uAt.xy);
          float glare = 1.0 - length(vec2(dot(off, along) * 0.32, dot(off, vec2(-along.y, along.x)))) / 95.0;
          if (glare * 1.2 > dither) c.rgb = mix(c.rgb, vec3(1.0, 0.99, 0.95), 0.4);
        }
      } else if (uPlace == ${AT.pond}) {
        // Low winter sun, lying across the ice in long streaks.
        vec2 sky = vAt.xy + up * 300.0;
        float band = abs(fract((sky.x * 0.9 + sky.y * 0.5) / 330.0) - 0.5) * 330.0;
        if ((1.0 - smoothstep(10.0, 62.0, band)) * 0.8 > dither) c.rgb = mix(c.rgb, vec3(1.0, 0.92, 0.76), 0.3);
      } else {
        // The bulbs strung across, each a smudge of its own colour.
        vec2 sky = vAt.xy + up * ${HANG}.0;
        float row = (sky.y - 150.0) / 180.0, along = (sky.x + 34.0) / 24.9;
        vec2 off = vec2((fract(along) - 0.5) * 24.9, (fract(row + 0.5) - 0.5) * 180.0);
        float glow = 1.0 - length(off * vec2(1.0, 0.45)) / 9.0;
        if (row > -0.5 && row < 3.5 && glow > dither) {
          int hue = int(mod(floor(along), 5.0));
          vec3 tint = hue == 0 ? vec3(1.0, 0.82, 0.44) : hue == 1 ? vec3(1.0, 0.44, 0.38) : hue == 2 ? vec3(0.44, 0.88, 0.56) : hue == 3 ? vec3(0.44, 0.66, 1.0) : vec3(1.0, 0.69, 0.31);
          c.rgb = mix(c.rgb, tint, 0.5);
        }
      }
    } else if (uKind == ${Kind.Boards} && uPlace <= ${AT.classic} && fract(vUv.y * 2.0) > 0.16 && fract(vUv.y * 2.0) < 0.62 && glint(0.08) > dither) {
      c.rgb = mix(c.rgb, vec3(1.0), 0.5);
    }
    // The goal lamp turns everything near it red.
    vec3 off = vAt - uLamp.xyz;
    float glow = uLamp.w / (1.0 + dot(off, off) / 14000.0);
    glow = floor(glow * 5.0 + dither) / 5.0;
    c.rgb = mix(c.rgb, c.rgb * vec3(1.0, 0.42, 0.45) + vec3(0.2, 0.0, 0.01), min(glow, 0.8));
  }
  color = vec4(c.rgb, 0.0);
}`;

/** Skate cuts, added to a picture the size of the ice. */
const WEAR_VS = `#version 300 es
layout(location=0) in vec3 aCut;
out float vDeep;
void main() {
  vDeep = aCut.z;
  gl_Position = vec4(aCut.xy / vec2(${RINK.width}.0, ${RINK.height}.0) * 2.0 - 1.0, 0.0, 1.0);
}`;
const WEAR_FS = `#version 300 es
precision mediump float;
in float vDeep;
out vec4 color;
void main() { color = vec4(vDeep, 0.0, 0.0, 1.0); }`;
/** Most corners of new cuts kept between two pictures. */
const CUTS = 512;

/** Heads and helmets on their one picture. Everybody has four faces, and staff come after both teams. */
const HEADS_WIDE = 8;
const HEADS_TALL = 11;
const SHELLS = 48;
/** The referee's four faces, and then a helmet. */
const REF_CELLS = 56;
/** Their sweater comes after both teams'. */
const REF_LAYER = 8;
/** Masks have more on them, and take three squares each way. */
const MASKS = 64;

/** What a pass over the players is for. */
const Pass = { Solid: 0, Shadow: 1, Mirror: 2 } as const;
/** Lights hang above and to the left of every camera. */
const LIGHT = [-0.42, 0.62, 0.66] as const;

/** Each ball is a flat square facing the camera, shaded to look round. */
const BALL_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aBall;
layout(location=2) in float aMat;
uniform vec3 uSpot;
uniform vec2 uTurn, uLean, uDots;
uniform float uSnap, uSize, uTall, uHand;
uniform int uPass;
uniform vec3 uColors[${MATERIALS}];
out vec2 vAt;
out vec2 vDeep;
flat out vec3 vColor;
flat out vec4 vBall;
flat out int vMat;
/** Dots of the picture to each unit of the figure. */
flat out float vFine;
${PLACE}${BEND}
/** Moves whole players to the nearest dot, so their pixels don't flicker as they skate. */
vec4 snap(vec4 p) {
  vec4 spot = show(see(uSpot));
  vec2 at = (spot.xy / spot.w * 0.5 + 0.5) * uDots;
  p.xy += (floor(at + 0.5) - at) / uDots * 2.0 * p.w * uSnap;
  return p;
}
void main() {
  // Left-handed players are built the other way round. Their clothes are painted on afterwards.
  int all = int(aMat);
  vec3 none = vec3(0.0, 0.0, 1.0);
  vec4 ball = vec4(bend(aBall.xyz, all >> 5, none), aBall.w) * vec4(1.0, uHand, 1.0, 1.0);
  vec3 b = ball.xyz * uSize;
  float r = ball.w * uSize;
  vec3 p = uSpot + vec3(b.x * uTurn.x - b.y * uTurn.y, b.x * uTurn.y + b.y * uTurn.x, b.z * uTall);
  p.xy += uLean * b.z;
  vAt = aCorner;
  vMat = all & 31;
  vColor = uColors[vMat];
  vBall = ball;
  if (uPass == ${Pass.Shadow}) {
    // Laid flat on the ice, away from the lights.
    p = vec3(p.xy + b.z * vec2(0.36, -0.1) + aCorner * r * vec2(1.0, 0.8), 0.3);
    gl_Position = snap(show(see(p)));
    vDeep = vec2(1.0, 0.0);
    return;
  }
  if (uPass == ${Pass.Mirror}) {
    // Upside down under the ice, but only where there is ice to see it in.
    p.z = -p.z;
    vec2 seen = uAt.xy + (p.xy - uAt.xy) * uAt.z / (uAt.z - p.z);
    vec2 over = max(abs(seen - vec2(${(RINK.width / 2).toFixed(1)}, ${CENTER_Y.toFixed(1)})) - vec2(${(RINK.width / 2 - 16).toFixed(1)}, ${(RINK.height / 2 - 16).toFixed(1)}), 0.0);
    if (over.x + over.y > 0.0) r = 0.0;
  }
  vec3 v = see(p);
  vDeep = vec2(v.z, r);
  vFine = uDots.y * uSize / (2.0 * uSpread.y * v.z);
  gl_Position = snap(show(vec3(v.xy + aCorner * r, v.z)));
}`;

const BALL_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uOutfit;
uniform int uPass;
uniform bool uFancy, uClose;
uniform float uTall, uSeat;
/** The light where they are: white, or the blue of the night. */
uniform vec3 uTone;
/** Turns directions from the camera's into the figure's own. */
uniform mat3 uBack;
/** Where the chest and head are, and their size, and which way is up for them. */
uniform vec4 uChest, uHead;
uniform vec2 uChestUp, uHeadUp;
/** How far the shoulders are turned, as cosine and sine. */
uniform vec2 uTwist;
/** Which squares of the big picture hold the sweater and the face, in dots. */
uniform vec4 uCells;
in vec2 vAt;
in vec2 vDeep;
flat in vec3 vColor;
flat in vec4 vBall;
flat in int vMat;
flat in float vFine;
out vec4 color;
${PATTERN}
/** Right, up and ahead, measured from the middle of the chest or head. */
vec3 within(vec3 q, vec4 at, vec2 up) {
  q -= at.xyz;
  return vec3(q.y, q.x * up.x + q.z * up.y, q.x * up.y - q.z * up.x) / at.w;
}
vec3 without(vec3 b, vec2 up) { return vec3(b.y * up.x + b.z * up.y, b.x, b.y * up.y - b.z * up.x); }
vec3 look(vec2 from, vec2 at, float size, float units) {
  // Smaller copies of the picture are used from further away.
  float lod = uClose ? clamp(floor(log2(size / units / vFine) + 0.6), 0.0, 2.0) : 0.0;
  return textureLod(uOutfit, (from + clamp(at, 0.04, 0.96) * size) / vec2(${ATLAS}.0, ${ATLAS_TALL}.0), lod).rgb;
}
void main() {
  float d = dot(vAt, vAt);
  if (d > 1.0) discard;
  float dither = pattern();
  if (uPass == ${Pass.Shadow}) {
    // Checkered blue, like every shadow in the 16-bit games.
    if (dither > 0.5) discard;
    color = vec4(0.41, 0.59, 0.88, 0.0);
    gl_FragDepth = gl_FragCoord.z;
    return;
  }
  float h = sqrt(1.0 - d);
  float z = vDeep.x - h * vDeep.y;
  gl_FragDepth = ((${F} + ${N}) / (${F} - ${N}) - 2.0 * ${F} * ${N} / ((${F} - ${N}) * z)) * 0.5 + 0.5;
  if (uPass == ${Pass.Mirror}) {
    // Fainter the higher up it is.
    if (dither > 0.44 - vBall.z * 0.009) discard;
    color = vec4(mix(vColor * 0.8, vec3(0.72, 0.8, 0.95), 0.45), 0.0);
    return;
  }
  vec3 n = uBack * vec3(vAt, h);
  vec3 c = vColor;
  bool skin = vMat == ${M.Skin} || vMat == ${M.Face};
  if (vMat == ${M.Sweater} || vMat == ${M.Face}) {
    // Where this dot is on the figure, and so on its picture.
    vec3 q = vBall.xyz + vec3(n.xy, n.z / uTall) * vBall.w;
    float who = 0.0;
    if (uSeat > 0.0) {
      float seat = clamp(floor(q.y / uSeat + 0.5), -3.0, 3.0);
      q.y -= seat * uSeat;
      who = mod(seat + 6.0, 3.0) * ${CELL}.0;
    }
    if (vMat == ${M.Face}) {
      vec3 b = within(q, uHead, uHeadUp);
      c = look(uCells.zw + vec2(who, 0.0), vec2(0.5 - b.x / ${FACE}.0, (${FACE_TOP.toFixed(1)} - b.y) / ${FACE}.0), ${CELL / 2}.0, ${FACE}.0);
    } else {
      vec2 off = q.xy - uChest.xy;
      q.xy = uChest.xy + vec2(off.x * uTwist.x - off.y * uTwist.y, off.x * uTwist.y + off.y * uTwist.x);
      vec3 b = within(q, uChest, uChestUp);
      float side = b.z < 0.0 ? 1.0 : -1.0;
      c = look(uCells.xy + vec2(who + (b.z < 0.0 ? ${CELL * 4}.0 : 0.0), 0.0), vec2(0.5 + side * b.x / ${CLOTH}.0, (${CLOTH_TOP.toFixed(1)} - b.y) / ${CLOTH}.0), ${CELL}.0, ${CLOTH}.0);
      // Cloth hangs smoothly over the balls inside it.
      vec3 hang = normalize(without(vec3(b.x / 64.0, 0.02, b.z / 17.0), uChestUp));
      hang.xy = vec2(hang.x * uTwist.x + hang.y * uTwist.y, hang.y * uTwist.x - hang.x * uTwist.y);
      n = normalize(mix(n, hang, 0.75));
    }
  } else if (vMat == ${M.Helmet} && uSeat == 0.0 && distance(vBall.xyz, uHead.xyz) < 6.0 * uHead.w) {
    // One smooth shell, not a bunch of balls.
    n = normalize(vBall.xyz + vec3(n.xy, n.z / uTall) * vBall.w - uHead.xyz - without(vec3(0.0, 0.8, -0.7), uHeadUp) * uHead.w);
  }
  if (vMat == ${M.Face} && uSeat == 0.0) {
    // Rounded as one head, so the jaw and cheeks don't crease where balls meet.
    vec3 whole = normalize(vBall.xyz + vec3(n.xy, n.z / uTall) * vBall.w - uHead.xyz + without(vec3(0.0, 0.0, 0.6), uHeadUp) * uHead.w);
    n = normalize(mix(n, whole, 0.65));
  }
  // Three flat tones of strong colour, lit from the upper left. Close up, they
  // meet in a checkered edge.
  if (vMat == ${M.Pad}) n = normalize(n + vec3(2.0, 0.0, 0.0));
  float lit = dot(n, uBack * vec3(${LIGHT.join(', ')}));
  float soft = uClose && uFancy ? (dither - 0.5) * 0.13 : 0.0;
  // Crests stay clear of the darkest shadow, and white pads are never very dark.
  if (vMat == ${M.Sweater}) lit = max(lit, 0.16);
  // Faces are kept light: only the far side and under the jaw is in shade.
  if (lit + soft < (skin ? 0.3 : 0.42)) {
    bool deep = lit + soft < 0.08;
    // Shadows on skin are warm. The rest are cool, from the light off the ice.
    c *= vMat == ${M.Pad} || vMat == ${M.White} ? (deep ? vec3(0.7, 0.71, 0.82) : vec3(0.86, 0.87, 0.93)) : skin ? (deep ? vec3(0.68, 0.5, 0.48) : vec3(0.87, 0.75, 0.71)) : (deep ? vec3(0.47, 0.47, 0.6) : vec3(0.74, 0.74, 0.82));
    // The far row of roof lights catches the tops of shoulders and helmets.
    if (uClose && uFancy && h < 0.42 && n.z > 0.5) c = mix(c, vec3(0.75, 0.85, 1.0), 0.35);
  }
  if (vMat == ${M.Silver} || vMat == ${M.Gold}) {
    // Polished metal is turned on a lathe, so it shines in upright bands.
    if (vMat == ${M.Silver} && abs(n.z) < 0.85) n = normalize(vec3(normalize(vBall.xy + n.xy * vBall.w), n.z * 0.5));
    float m = dot(n, uBack * vec3(${LIGHT.join(', ')})) + soft;
    c = vColor * (m > 0.5 ? vec3(1.0) : m > 0.28 ? vec3(0.72, 0.76, 0.86) : m > 0.05 ? vec3(0.45, 0.5, 0.64) : m > -0.2 ? vec3(0.66, 0.7, 0.82) : vec3(0.4, 0.44, 0.56));
    if (m > 0.86) c = mix(c, vec3(1.0), 0.8);
  }
  if (vMat == ${M.Helmet} || vMat == ${M.Skate} || vMat == ${M.Steel} || (vMat == ${M.Face} && uCells.z >= 192.0 && uCells.z < 256.0 && uCells.w < ${STAFF_ROW * CELL}.0)) {
    // Polished things shine.
    float shine = dot(n, uBack * normalize(vec3(${LIGHT[0]}, ${LIGHT[1]}, ${LIGHT[2]} + 1.0)));
    if (shine > 0.985) c = mix(c, vec3(1.0), 0.65);
    else if (shine + soft * 0.3 > 0.93) c = mix(c, vec3(0.85, 0.92, 1.0), 0.16);
  }
  color = vec4(c * uTone, 1.0);
}`;

/** Heads and helmets are meshes, painted from pictures of their own (see head.ts). */
const HEAD_VS = `#version 300 es
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aFace;
layout(location=2) in vec2 aUv;
uniform vec3 uSpot;
uniform vec2 uTurn, uLean;
uniform float uSize;
/** Where the middle of the head is, and its size, and which way is up for it. */
uniform vec4 uHead;
uniform vec2 uHeadUp;
out vec3 vAt, vFace;
out vec2 vUv;
${PLACE}
vec3 pose(vec3 b) { return vec3(b.x * uHeadUp.y + b.z * uHeadUp.x, b.y, b.z * uHeadUp.y - b.x * uHeadUp.x); }
void main() {
  vAt = aAt;
  vFace = pose(aFace);
  vUv = aUv;
  vec3 b = (uHead.xyz + pose(aAt) * uHead.w) * uSize;
  gl_Position = show(see(uSpot + vec3(b.x * uTurn.x - b.y * uTurn.y + uLean.x * b.z, b.x * uTurn.y + b.y * uTurn.x + uLean.y * b.z, b.z)));
}`;

const HEAD_FS = `#version 300 es
precision highp float;
uniform sampler2D uPaint;
/** Which square of the picture is theirs. */
uniform vec2 uCell;
/** How many squares wide and tall their part of it is. */
uniform float uCells;
uniform mat3 uBack;
uniform vec3 uTone;
/** Whether this is skin or a shiny helmet, and whether there is a helmet over it. */
uniform bool uShell, uUnder;
in vec3 vAt, vFace;
in vec2 vUv;
out vec4 color;
${PATTERN}
void main() {
  vec2 one = vec2(${PAINT.wide}.0, ${PAINT.tall}.0);
  vec4 paint = texture(uPaint, (uCell + (vUv * (one * uCells - 1.0) + 0.5) / one) / vec2(${HEADS_WIDE}.0, ${HEADS_TALL}.0), -0.9);
  // Masks have an opening for the face.
  if (uShell && paint.a < 0.5) discard;
  vec3 c = paint.rgb;
  vec3 n = normalize(vFace);
  vec3 light = uBack * vec3(${LIGHT.join(', ')});
  float lit = dot(n, light) + (pattern() - 0.5) * 0.1;
  if (uShell) {
    if (lit < 0.4) c *= lit < 0.06 ? vec3(0.47, 0.47, 0.6) : vec3(0.74, 0.74, 0.82);
    float shine = dot(n, uBack * normalize(vec3(${LIGHT[0]}, ${LIGHT[1]}, ${LIGHT[2]} + 1.0)));
    if (shine > 0.99) c = mix(c, vec3(1.0), 0.65);
    else if (shine > 0.95) c = mix(c, vec3(0.85, 0.92, 1.0), 0.18);
  } else {
    // Under the rim of a helmet it is always in shade.
    if (uUnder && vAt.z > 0.8 - abs(vAt.y) * 0.1) lit = min(lit, 0.2);
    // Four flat tones, warm in the shade.
    c *= lit < 0.02 ? vec3(0.62, 0.45, 0.43) : lit < 0.27 ? vec3(0.84, 0.72, 0.68) : lit > 0.88 ? vec3(1.07, 1.06, 1.04) : vec3(1.0);
  }
  color = vec4(c * uTone, 1.0);
}`;

/** Most body meshes kept at once, at under half a megabyte each. */
const BODIES = 174;

/** Bodies, clothes and equipment up close are meshes too, wrapped in the pictures of fabric.ts. */
const BODY_VS = `#version 300 es
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aFace;
layout(location=2) in vec2 aUv;
layout(location=3) in float aMat;
layout(location=4) in float aSeat;
layout(location=5) in float aMid;
layout(location=6) in float aFollows;
uniform vec3 uSpot;
uniform vec2 uTurn, uLean;
uniform float uSize, uHand;
/** Whether these are people side by side, and whose sweater the first one wears. */
uniform bool uRow;
uniform float uWho;
out vec3 vFace;
out vec3 vUv;
flat out int vMat;
${PLACE}${BEND}
void main() {
  vMat = int(aMat);
  vec3 face = aFace;
  vec3 spot = bend(aAt, int(aFollows), face);
  vFace = face * vec3(1.0, uHand, 1.0);
  // Left-handed players are mirrored, but what is written on them is not.
  float u = uHand > 0.0 ? aUv.x : vMat == ${M.Sweater} ? 1.0 - aUv.x : aMid > 0.0 ? aMid * 2.0 - aUv.x : aUv.x;
  vUv = vec3(u, aUv.y, uWho + (uRow ? aSeat : 0.0));
  vec3 b = spot * vec3(1.0, uHand, 1.0) * uSize;
  gl_Position = show(see(uSpot + vec3(b.x * uTurn.x - b.y * uTurn.y + uLean.x * b.z, b.x * uTurn.y + b.y * uTurn.x + uLean.y * b.z, b.z)));
}`;

const BODY_FS = `#version 300 es
precision highp float;
precision highp int;
precision mediump sampler2DArray;
uniform sampler2DArray uGear;
uniform sampler2DArray uShirts;
uniform vec3 uColors[${MATERIALS}];
uniform mat3 uBack;
uniform vec3 uTone;
in vec3 vFace;
in vec3 vUv;
flat in int vMat;
out vec4 color;
uniform float uSide;
${PATTERN}
void main() {
  vec3 shirt = texture(uShirts, vUv, -0.9).rgb;
  // Each dot of the gear picture may name another colour, and how light it is.
  vec2 gear = floor(texture(uGear, vec3(vUv.xy, uSide), -0.8).rg * 255.0 + 0.5);
  int m = gear.x > 0.5 && vMat != ${M.Sweater} ? int(gear.x) : vMat;
  vec3 c = m == ${M.Sweater} ? shirt : min(uColors[m] * gear.y / 128.0, 1.0);
  vec3 n = normalize(vFace);
  float lit = dot(n, uBack * vec3(${LIGHT.join(', ')})) + (pattern() - 0.5) * 0.12;
  if (m == ${M.Skin}) {
    c *= lit < 0.02 ? vec3(0.62, 0.45, 0.43) : lit < 0.27 ? vec3(0.84, 0.72, 0.68) : lit > 0.88 ? vec3(1.07, 1.06, 1.04) : vec3(1.0);
  } else if (lit < 0.38) {
    bool deep = lit < 0.06;
    // White pads are never very dark. The rest is cool, from the light off the ice.
    c *= m == ${M.Pad} || m == ${M.White} ? (deep ? vec3(0.7, 0.71, 0.82) : vec3(0.86, 0.87, 0.93)) : deep ? vec3(0.5, 0.5, 0.63) : vec3(0.76, 0.76, 0.84);
  } else if (lit > 0.86) c = mix(c, vec3(1.0), 0.13);
  if (m == ${M.Skate} || m == ${M.Steel}) {
    float shine = dot(n, uBack * normalize(vec3(${LIGHT[0]}, ${LIGHT[1]}, ${LIGHT[2]} + 1.0)));
    if (shine > 0.985) c = mix(c, vec3(1.0), 0.6);
    else if (shine > 0.93) c = mix(c, vec3(0.85, 0.92, 1.0), 0.16);
  }
  color = vec4(c * uTone, 1.0);
}`;

/** Loose dots, and flat stars, discs and tiles on the ice. */
const QUAD_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec3 aAt;
layout(location=2) in vec4 aShape;
layout(location=3) in vec4 aColor;
out vec2 vAt;
out vec4 vColor;
flat out vec2 vKind;
${PLACE}
void main() {
  vAt = aCorner;
  vColor = aColor;
  vKind = vec2(aShape.w, aShape.x);
  vec3 v;
  if (aShape.w < 0.5 || (aShape.w > 3.5 && aShape.w < 4.5)) {
    v = see(aAt);
    // Loose bits that drift right up to the camera don't fill the picture.
    v.xy += aCorner * (aShape.w < 0.5 ? min(aShape.xy, vec2(max(v.z, 0.0) * uSpread.y * 0.05)) : aShape.xy);
  }
  else {
    vec2 c = aCorner * aShape.xy;
    float s = sin(aShape.z), k = cos(aShape.z);
    v = see(aAt + vec3(c.x * k - c.y * s, c.x * s + c.y * k, 0.0));
  }
  gl_Position = show(v);
}`;

const QUAD_FS = `#version 300 es
precision highp float;
in vec2 vAt;
in vec4 vColor;
flat in vec2 vKind;
out vec4 color;
${PATTERN}
void main() {
  float d = length(vAt);
  float a = vColor.a;
  vec3 c = vColor.rgb;
  // 0 square dot, 1 star, 2 disc, 3 tile, 4 glow, 5 ring, 6 pool of light.
  if (vKind.x > 0.5 && vKind.x < 1.5) {
    // Distance in from the edge of a five-pointed star, in rink units.
    const float k = 0.62831853;
    float t = abs(mod(atan(vAt.x, -vAt.y) + k, 2.0 * k) - k);
    vec2 p = d * vec2(cos(t), sin(t));
    vec2 q = 0.5 * vec2(cos(k), sin(k));
    vec2 e = normalize(q - vec2(1.0, 0.0));
    float in_ = dot(p - vec2(1.0, 0.0), vec2(-e.y, e.x)) * vKind.y;
    // Only its outline, the same thickness all round.
    if (in_ < 0.0 || in_ > 1.7 * fwidth(in_)) discard;
  }
  if (vKind.x > 1.5 && vKind.x < 2.5 && d > 1.0) discard;
  if (vKind.x > 3.5 && vKind.x < 4.5) a *= max(0.0, 1.0 - d) * 1.3;
  if (vKind.x > 4.5 && vKind.x < 5.5 && (d > 1.0 || d < 0.78)) discard;
  if (vKind.x > 5.5) a *= smoothstep(1.0, 0.55, d);
  if (a <= pattern()) discard;
  color = vec4(c, 0.0);
}`;

const FINAL_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
void main() { gl_Position = vec4(aCorner, 0.0, 1.0); }`;

const FINAL_FS = `#version 300 es
precision highp float;
uniform sampler2D uImage;
uniform vec2 uDots;
uniform vec3 uAt, uRight, uUp, uAhead;
uniform vec2 uSpread;
// How far the lights are down, and where each spotlight points, how wide it is and how bright.
uniform float uDark;
uniform vec4 uSpots[4];
out vec4 color;
${DEEP}
void main() {
  ivec2 last = ivec2(uDots) - 1;
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 me = texelFetch(uImage, p, 0);
  vec3 c = me.rgb;
  if (me.a > 0.5) {
    float d = deep(p);
    // Shaded where another part passes in front, and down the side away from
    // the light, which keeps pale sweaters clear of the ice.
    float dark = 0.0;
    for (int i = 0; i < 4; i++) {
      ivec2 q = clamp(p + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), ivec2(0), last);
      float gap = d - deep(q);
      if (texelFetch(uImage, q, 0).a > 0.5) { if (gap > 4.2) dark = max(dark, 0.5); }
      else if (gap < 0.0 && (i == 0 || i == 3)) dark = max(dark, 0.4);
    }
    c = mix(c, ${INK}, dark);
  }
  if (uDark > 0.0) {
    vec2 at = (gl_FragCoord.xy / uDots * 2.0 - 1.0) * uSpread;
    vec3 ray = uAhead + uRight * at.x + uUp * at.y;
    float d = deep(p);
    vec3 here = uAt + ray * d;
    float lit = 0.0, haze = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 s = uSpots[i];
      if (s.w <= 0.0) continue;
      // Each comes down from the rafters, a little to one side.
      vec3 up = normalize(vec3(float(i - 1) * 0.09 - 0.045, 0.06, 1.0));
      vec3 off = here - vec3(s.xy, 0.0);
      lit += s.w * (1.0 - smoothstep(s.z * 0.8, s.z, length(off - up * dot(off, up))));
      // The nearest this line of sight gets to the middle of the beam, before whatever is there.
      vec3 a = uAt - vec3(s.xy, 0.0);
      vec3 flatRay = ray - up * dot(ray, up);
      vec3 flatA = a - up * dot(a, up);
      float t = clamp(-dot(flatA, flatRay) / max(dot(flatRay, flatRay), 1e-4), 0.0, d);
      float gap = length(flatA + flatRay * t) / s.z;
      float high = dot(a + ray * t, up);
      haze += s.w * max(0.0, 1.0 - gap * gap) * smoothstep(-4.0, 24.0, high) * 0.17;
    }
    // Screens and telephones in the stands stay as bright as they were.
    float glow = here.z > 45.0 ? smoothstep(0.86, 1.0, max(c.r, max(c.g, c.b))) * 0.6 : 0.0;
    vec3 night = c * mix(vec3(0.13, 0.15, 0.27), vec3(1.0), glow);
    c = mix(c, mix(night, c * vec3(1.0, 0.97, 0.86), min(lit, 1.0)) + haze * vec3(1.0, 0.95, 0.8), uDark);
  }
  // A little richer than life, like a cartridge label.
  c = clamp(mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.16), 0.0, 1.0);
  // The consoles had 32 steps of each colour.
  color = vec4(floor(c * 31.0 + 0.5) / 31.0, 1.0);
}`;

/** Small flat shapes, gathered afresh each frame. */
export class Quads {
  static readonly SIZE = 11;
  static readonly MAX = 1500;
  readonly data = new Float32Array(Quads.SIZE * Quads.MAX);
  count = 0;

  private put(x: number, y: number, z: number, w: number, h: number, turn: number, kind: number, c: readonly number[], alpha: number): void {
    if (this.count >= Quads.MAX) return;
    this.data.set([x, y, z, w, h, turn, kind, c[0]!, c[1]!, c[2]!, alpha], this.count++ * Quads.SIZE);
  }

  dot(x: number, y: number, z: number, size: number, c: readonly number[], alpha: number): void {
    this.put(x, y, z, size, size, 0, 0, c, alpha);
  }

  star(x: number, y: number, size: number, c: readonly number[]): void {
    this.put(x, y, 0.5, size, size * 0.62, 0, 1, c, 1);
  }

  disc(x: number, y: number, size: number, c: readonly number[], alpha: number, z = 0.4): void {
    this.put(x, y, z, size, size, 0, 2, c, alpha);
  }

  tile(x: number, y: number, w: number, h: number, turn: number, c: readonly number[], alpha: number, z = 0.6): void {
    this.put(x, y, z, w, h, turn, 3, c, alpha);
  }

  ring(x: number, y: number, size: number, c: readonly number[], alpha: number): void {
    this.put(x, y, 0.5, size, size, 0, 5, c, alpha);
  }

  pool(x: number, y: number, size: number, c: readonly number[], alpha: number): void {
    this.put(x, y, 0.3, size, size, 0, 6, c, alpha);
  }

  glow(x: number, y: number, z: number, size: number, c: readonly number[], alpha: number): void {
    this.put(x, y, z, size, size, 0, 4, c, alpha);
  }
}

/** One player, or anything else made of balls. */
interface Figure {
  shape: Shape;
  /** Which team, or 2 for coaches and officials, or 3 for people outside. */
  kit: 0 | 1 | 2 | 3;
  /** Which player: centre, left wing, right wing or goalie. */
  who: number;
  /** The look on their face, from `Mood`. */
  mood: number;
  x: number;
  y: number;
  z: number;
  angle: number;
  /** 1 shoots right-handed, -1 left-handed. */
  hand: number;
  leanX: number;
  leanY: number;
  size: number;
  /** How far the head is turned and tipped forward, on top of the pose. Only seen up close. */
  gaze: number;
  nod: number;
  /** Arms that move by themselves, for a shape that has them. */
  arms: Arms | null;
  /** Benches and the like cast no shadow on the ice. */
  onIce: boolean;
  /** Whether this camera can see any of it. */
  seen: boolean;
}

const TURN = Math.PI / 8;
const EMBERS = [[1, 0.95, 0.62], [1, 0.72, 0.2], [0.95, 0.45, 0.12], [0.75, 0.22, 0.1]] as const;
const LAMPLIGHT = [1, 0.86, 0.56] as const;
const FLOOD = [1, 1, 0.94] as const;
const DRIFT = [0.56, 0.67, 0.9] as const;
const FLAKE = [1, 1, 1] as const;

interface Program { id: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
interface Shapes { vao: WebGLVertexArrayObject; count: number }
/** One of the places outside, on the graphics card. */
interface Set3D { meshes: Record<keyof ArenaMeshes, Shapes>; ice: WebGLTexture; boards: WebGLTexture; signs: WebGLTexture }

/** What a place is painted for: two teams, and the season if it matters. */
const lookFor = (kits: readonly [Kit, Kit], season: string): string => `${kits[0].name} ${kits[1].name} ${season}`;

/** A body mesh on the graphics card, and where its heads go. */
interface Dressed extends Shapes { heads: readonly Spot[]; buffers: readonly WebGLBuffer[] }

/** A gear picture, and the smaller copies of it. */
const shrunk = new WeakMap<Uint8Array, readonly Uint8Array[]>();
function* shrinking(dots: Uint8Array): Generator<void, readonly Uint8Array[]> {
  const made = shrunk.get(dots);
  if (made) return made;
  const sizes = [dots];
  for (let w: number = GEAR.wide; sizes.length < 4; w /= 2) {
    yield;
    sizes.push(smaller(sizes.at(-1)!, w));
  }
  shrunk.set(dots, sizes);
  return sizes;
}

/** Paints everything one team needs for a close-up, a piece at a time. */
function* dressUp(kit: Kit): Generator<void, void> {
  yield* shrinking(yield* gearing(kit));
  yield;
  for (const who of [0, 1, 2, 3]) {
    yield* shirting(kit, who);
    yield;
    if (who === 3) break;
    // Other moods can follow once they are on.
    yield* heading(lookOf(kit, who), Mood.Calm, 'helmet');
    yield;
    yield* headPainting(lookOf(kit, who), Mood.Calm);
    yield;
    yield* helmetPainting(kit.helmet, markOn(kit), numberOf(kit, who));
    yield;
  }
  yield* maskPainting(...maskOf(kit));
}

const STILL = [0, 0, 0];
const HERE = [0, 0, 1, 0];
const OUTDOORS: readonly Outdoors[] = ['pond', 'classic', 'backyard'];
/** Places by number, for the shaders. */
const AT = Object.fromEntries(PLACE_IDS.map((id, i) => [id, i])) as Record<Place, number>;

/** The square with somebody's face on it, in the picture of all of them. */
const cellOf = (kit: 0 | 1 | 2 | 3, who: number, mood: number): number =>
  kit === 2 && who === REFEREE.who ? REF_CELLS + mood : ((kit > 1 ? 8 : kit * 4) + (who % 4)) * 4 + mood;

export class Stage {
  /** Turned off if the device can't keep up: shaped shadows, reflections, skate marks and coloured light. */
  fancy = true;
  /** Whether the ice shows people upside down in close-ups. The first thing to go. */
  mirror = true;
  /** Keeps cloth and lights still, for people who prefer less movement. */
  calm = false;
  readonly figures = new Figures();
  /** Marks on the ice, drawn under the players, and loose bits drawn over them. */
  readonly marks = new Quads();
  readonly bits = new Quads();
  /** Confetti and the like, drawn over everything at full sharpness. */
  readonly papers = new Papers();
  /** Which benches are banging their sticks on the boards. */
  readonly taps: [boolean, boolean] = [false, false];
  /** How far the lights are turned down, from 0 to 1, and four spotlights: x, y, width and brightness. */
  dark = 0;
  readonly spots = new Float32Array(16);
  /** The machine cleaning the ice, if it is out. */
  machine: { x: number; y: number; facing: number } | null = null;
  private machines!: readonly [Shapes, Shapes];
  /** Set while the dog isn't where it usually is. */
  dogOut = false;
  /** How thick the snow is in a squall, which way it blows, and how far it has got. */
  readonly gust = { thick: 0, way: 1, blown: 0 };
  private readonly broken = new Float32Array(12);
  private readonly list: Figure[] = [];
  private used = 0;
  private gl!: WebGL2RenderingContext;
  private meshes!: Record<keyof ArenaMeshes, Shapes>;
  private programs!: Record<'mesh' | 'ball' | 'quad' | 'final' | 'wear' | 'head' | 'body' | 'paper', Program>;
  private pictures!: Record<'heads' | 'ice' | 'boards' | 'fans' | 'stuff' | 'wear' | 'outfits' | 'ribbon' | 'screen' | 'pennants' | 'gear' | 'shirts', WebGLTexture>;
  private balls!: WebGLVertexArrayObject;
  private ballData!: WebGLBuffer;
  private quadVao!: WebGLVertexArrayObject;
  private quadData!: WebGLBuffer;
  private cornerVao!: WebGLVertexArrayObject;
  private paperVao!: WebGLVertexArrayObject;
  private paperData!: WebGLBuffer;
  /** The ice before the home team's badge goes on. Slow to paint, so it is kept. */
  private bareIce?: HTMLCanvasElement;
  private wearTarget!: WebGLFramebuffer;
  private wearVao!: WebGLVertexArrayObject;
  private wearData!: WebGLBuffer;
  /** New cuts in the ice: x, y and depth for each end. */
  private readonly cuts = new Float32Array(CUTS * 3);
  private cutCount = 0;
  /** Where the puck is pushing on a net, and how far and which way. */
  readonly bulge: { at: [number, number, number]; push: [number, number, number] } = { at: [0, 0, 0], push: [0, 0, 0] };
  /** The lit goal lamp: where, and how bright. */
  readonly lamp: [number, number, number, number] = [0, 0, 0, 0];
  private target!: WebGLFramebuffer;
  private image!: WebGLTexture;
  /** The same picture with its shading, ready to be stretched over the screen. */
  private shown!: WebGLFramebuffer;
  private shownImage!: WebGLTexture;
  private depth!: WebGLTexture;
  private width = 0;
  private height = 0;
  private palettes: readonly (readonly Float32Array[])[] = [];
  private kits!: readonly [Kit, Kit];
  /** What the arena is painted in, and whether that has to be done again. */
  private colours: readonly [Kit, Kit] | null = null;
  private lost = false;
  private season = '';
  /** What the arena was last painted for, or nothing if that isn't finished. */
  private painted = '';
  /** Whose fans are in the seats and whose names are in lights, here and at the stadium. */
  private seated = '';
  /** What the stadium was last painted for. */
  private hosted = '';
  /** What the big screens say. */
  tally: Tally = { score: [0, 0], period: '1ST', clock: '0:45', goal: false };
  private told = '';
  private screen: HTMLCanvasElement | null = null;
  private readonly outside: Partial<Record<Outdoors, Set3D>> = {};
  /** The place being drawn. It only changes once the new one is ready. */
  private place: Place = 'arena';
  private alive = false;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return;
    this.gl = gl;
    this.build();
    // Phones may take the graphics card away while the page is in the background.
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.alive = false;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.build();
      this.lost = true;
      this.ahead = null;
      for (const p of OUTDOORS) delete this.outside[p];
      this.seated = this.hosted = this.told = '';
      this.dress(this.kits, this.colours!, this.season, this.wanted);
      this.finish();
      this.fit(this.width, this.height);
    });
  }

  /** False while start-up work is still spread over the frames. */
  get settled(): boolean {
    return !this.works || (!this.chores && !this.ahead && this.figures.tidy);
  }

  /** Whether the place for the next match is still being built. */
  get building(): boolean {
    return this.works && this.alive && !!this.chores;
  }

  /** The place being shown. */
  get where(): Place {
    return this.place;
  }

  /** Whether this place has a tractor rather than a proper machine. */
  get outdoors(): boolean {
    return this.place === 'pond' || this.place === 'backyard';
  }

  /** Takes panes of glass out. */
  smash(panes: readonly { x: number; y: number }[]): void {
    holes(panes, this.broken);
  }

  /** False if this browser can't draw in 3D. */
  get works(): boolean {
    return this.gl !== undefined;
  }

  private build(): void {
    const { gl } = this;
    this.programs = {
      mesh: this.program(MESH_VS, meshFs()), ball: this.program(BALL_VS, BALL_FS),
      quad: this.program(QUAD_VS, QUAD_FS), final: this.program(FINAL_VS, FINAL_FS),
      wear: this.program(WEAR_VS, WEAR_FS), head: this.program(HEAD_VS, HEAD_FS), body: this.program(BODY_VS, BODY_FS),
      paper: this.program(paperVs(PLACE), paperFs(PLACE, DEEP)),
    };
    this.meshes = this.load(buildArena());
    const { ice, boards } = this.load({ ...blankMeshes(), ice: buildMachine(false), boards: buildMachine(true) });
    this.machines = [ice, boards];


    const corners = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const cornerArray = () => {
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      return vao;
    };
    this.cornerVao = cornerArray();
    this.balls = cornerArray();
    this.ballData = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ballData);
    gl.bufferData(gl.ARRAY_BUFFER, this.figures.data, gl.STATIC_DRAW);
    for (const i of [1, 2]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    this.quadVao = cornerArray();
    this.quadData = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadData);
    gl.bufferData(gl.ARRAY_BUFFER, this.bits.data.byteLength, gl.DYNAMIC_DRAW);
    [[3, 0], [4, 3], [4, 7]].forEach(([n, from], i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, n!, gl.FLOAT, false, Quads.SIZE * 4, from! * 4);
      gl.vertexAttribDivisor(i + 1, 1);
    });

    this.paperVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.paperVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, RIBBON, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.paperData = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.paperData);
    gl.bufferData(gl.ARRAY_BUFFER, this.papers.data.byteLength, gl.DYNAMIC_DRAW);
    [[3, 0], [3, 3], [4, 6], [4, 10]].forEach(([n, from], i) => {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, n!, gl.FLOAT, false, Papers.SIZE * 4, from! * 4);
      gl.vertexAttribDivisor(i + 1, 1);
    });

    this.pictures = { ice: gl.createTexture()!, boards: gl.createTexture()!, ribbon: gl.createTexture()!, screen: gl.createTexture()!, pennants: gl.createTexture()!, fans: gl.createTexture()!, stuff: this.stuff(), wear: gl.createTexture()!, outfits: gl.createTexture()!, heads: gl.createTexture()!, gear: gl.createTexture()!, shirts: gl.createTexture()! };
    gl.bindTexture(gl.TEXTURE_2D, this.pictures.heads);
    gl.texStorage2D(gl.TEXTURE_2D, 3, gl.RGBA8, HEADS_WIDE * PAINT.wide, HEADS_TALL * PAINT.tall);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.hangClothes();
    this.sculptures.clear();
    this.cells.length = 0;
    this.corners.clear();
    this.buildWear();
    this.target = gl.createFramebuffer()!;
    this.image = gl.createTexture()!;
    this.shown = gl.createFramebuffer()!;
    this.shownImage = gl.createTexture()!;
    this.depth = gl.createTexture()!;
    this.alive = true;
  }

  /** Sends the shapes of a place to the graphics card. */
  private load(all: ArenaMeshes): Record<keyof ArenaMeshes, Shapes> {
    return atOnce(this.loading(all));
  }

  private *loading(all: ArenaMeshes): Generator<void, Record<keyof ArenaMeshes, Shapes>> {
    const { gl } = this;
    const made = {} as Record<keyof ArenaMeshes, Shapes>;
    for (const [name, mesh] of Object.entries(all)) {
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.data), gl.STATIC_DRAW);
      [[3, 0], [2, 3], [4, 5]].forEach(([n, from], i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n!, gl.FLOAT, false, CORNER * 4, from! * 4);
      });
      made[name as keyof ArenaMeshes] = { vao, count: mesh.data.length / CORNER };
      yield;
    }
    return made;
  }

  private program(vs: string, fs: string): Program {
    const { gl } = this;
    const id = gl.createProgram()!;
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(id, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
      }
    }
    gl.linkProgram(id);
    const places = new Map<string, WebGLUniformLocation | null>();
    return {
      id,
      at: (name) => {
        if (!places.has(name)) places.set(name, gl.getUniformLocation(id, name));
        return places.get(name)!;
      },
    };
  }

  /** Concrete, wood and the rest, stacked in one texture. */
  private stuff(): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture()!;
    const layers = paintStuff();
    const size = layers[0]!.width;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, size, size, layers.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    layers.forEach((canvas, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, canvas));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return texture;
  }

  /** A blank picture of the ice, for skates to cut into. */
  private buildWear(): void {
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.pictures.wear);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, RINK.width, ICE_ROWS, 0, gl.RED, gl.UNSIGNED_BYTE, null);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    this.wearTarget = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.wearTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pictures.wear, 0);
    this.wearVao = gl.createVertexArray()!;
    this.wearData = gl.createBuffer()!;
    gl.bindVertexArray(this.wearVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wearData);
    gl.bufferData(gl.ARRAY_BUFFER, this.cuts.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    this.resurface();
  }

  /** Clean ice again. */
  resurface(): void {
    this.cutCount = 0;
    if (!this.works) return;
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.wearTarget);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** A skate blade slid from one place to another. */
  cut(x0: number, y0: number, x1: number, y1: number, depth: number): void {
    if (!this.fancy || this.cutCount + 2 > CUTS) return;
    this.cuts.set([x0, y0, depth, x1, y1, depth], this.cutCount * 3);
    this.cutCount += 2;
  }

  private drawCuts(): void {
    const { gl } = this;
    if (!this.cutCount) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.wearTarget);
    gl.viewport(0, 0, RINK.width, ICE_ROWS);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.programs.wear.id);
    gl.bindVertexArray(this.wearVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.wearData);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.cuts, 0, this.cutCount * 3);
    gl.drawArrays(gl.LINES, 0, this.cutCount);
    gl.disable(gl.BLEND);
    this.cutCount = 0;
  }

  /** `smooth` pictures don't flicker as the camera slides over them. */
  private picture(canvas: HTMLCanvasElement, into?: WebGLTexture, smooth = false): WebGLTexture {
    const { gl } = this;
    const texture = into ?? gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
    // The top edge must not bleed into the bottom one.
    if (smooth) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  /** Repainting that still has to be done, a little each frame. */
  private chores: Generator<void, void> | null = null;

  /** Where the next match is, whether or not it is ready to be seen. */
  private wanted: Place = 'arena';

  /**
   * Puts sweaters on the players at once, and gets the place ready over the next
   * few frames: the arena in both teams' usual colours, or somewhere outside.
   * `season` is set for a Cup Final, and puts it on the ice.
   */
  dress(kits: readonly [Kit, Kit], colours: readonly [Kit, Kit], season = '', place: Place = 'arena'): void {
    const first = !this.kits;
    if (season) this.honour();
    this.kits = kits;
    this.wanted = place;
    if (!this.works) return;
    this.palettes = palettesOf(kits);
    this.outfits = paintOutfits(kits);
    this.relieved = -1;
    this.waiting.length = 0;
    const faces = (mood: number) => { for (const kit of [0, 1] as const) for (const who of [0, 1, 2]) {
      this.waiting.push(this.meeting(kit, who, mood, lookOf(kits[kit], who)));
    } };
    for (const kit of kits) this.expect(kit);
    const poses = (shapes: readonly Shape[]) => { for (const shape of shapes) if (shape.body && !this.bodies.has(shape)) this.waiting.push(this.posing(shape)); };
    poses(this.figures.opening);
    this.needed = this.waiting.length;
    faces(0);
    // The referee is in the picture as the puck drops.
    this.waiting.push(this.meeting(2, REFEREE.who, Mood.Calm, REFEREE.look));
    poses(this.figures.usual);
    for (const mood of [1, 2, 3]) faces(mood);
    // Nobody can shake hands before their arms are ready.
    if (this.figures.glory) {
      poses(this.figures.glory.greeters);
      // Their helmets are off, goalies and all.
      for (const kit of [0, 1] as const) for (const who of [0, 1, 2, 3]) this.waiting.push(this.meeting(kit, who, Mood.Calm, lookOf(kits[kit], who), 'hair'));
    }
    this.picture(this.outfits, this.pictures.outfits);
    const look = lookFor(colours, season);
    this.colours = colours;
    this.season = season;
    if (place !== 'arena') {
      this.ahead = null;
      this.chores = this.has(place) ? null : this.goOutside(place);
      if (!this.chores) this.move(place);
      return;
    }
    // New sweaters on the same teams leave the arena as it is.
    if (!this.lost && look === this.painted && look === this.seated) {
      this.chores = null;
      return this.move('arena');
    }
    this.lost = false;
    this.painted = '';
    this.chores = this.decorate(colours, look);
    if (first) this.finish();
  }

  /** Gets somebody's face ready, a little at a time. */
  private *meeting(kit: 0 | 1 | 2, who: number, mood: number, look: Skin, wears: Wears = 'helmet'): Generator<void, void> {
    yield* heading(look, mood, wears);
    yield;
    yield* headPainting(look, mood);
    yield;
    this.headFor(kit, who, mood, wears);
  }
  private *posing(shape: Shape): Generator<void, void> {
    if (this.bodies.has(shape)) return;
    const woven = yield* shape.body!();
    yield;
    this.bodyFor(shape, woven);
  }

  /** Makes the cup and its winners. */
  private honour(): void {
    if (!this.figures.honour() || !this.works) return;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.ballData);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, this.figures.data, this.gl.STATIC_DRAW);
  }

  /** Does a little of the work for the next few shots, or for everywhere that might be shown `later`. False if it is all done. */
  prepare(later = false): boolean {
    if (!this.works || !this.alive || this.chores || !this.figures.tidy) return false;
    if (this.dressOne()) return true;
    if (!later) return false;
    if (this.fancy && this.waiting.length) {
      this.getReady();
      return true;
    }
    if (!this.ahead) {
      const place = OUTDOORS.find((p) => !this.has(p));
      if (!place) {
        if (this.has('cup')) return false;
        this.honour();
        return true;
      }
      this.ahead = this.makeOutside(place);
    }
    if (this.ahead.next().done) this.ahead = null;
    return true;
  }

  /** Works out what a team that is about to be shown will wear, and their faces. All of it is kept where it is made. */
  expect(kit: Kit): void {
    const name = [kit.name, kit.jersey].join();
    const done = this.known.get(name);
    if (done !== undefined) {
      // The last ones asked for stay at the end of the list.
      this.known.delete(name);
      this.known.set(name, done);
      return;
    }
    // No more than are kept where they are made.
    if (this.known.size > 6) for (const [old, done] of this.known) if (done) {
      this.known.delete(old);
      break;
    }
    this.known.set(name, false);
    this.expected.push({ name, work: dressUp(kit) });
  }
  /** Does a little of what somebody will wear. False if everybody has everything. */
  private dressOne(): boolean {
    const next = this.expected[0];
    if (!next) return false;
    if (next.work.next().done) {
      this.expected.shift();
      this.known.set(next.name, true);
    }
    return true;
  }
  /** Puts the two teams that are about to play in front of any others. False while either has something missing. */
  hurry(): boolean {
    if (!this.works || !this.alive || !this.fancy) return true;
    for (const kit of this.kits) this.expect(kit);
    if (this.kits.every((kit) => this.dressed(kit))) return true;
    const mine = ({ name }: { name: string }): number => +this.kits.some((kit) => name === [kit.name, kit.jersey].join());
    this.expected.sort((a, b) => mine(b) - mine(a));
    return false;
  }
  /** Whether nothing has to be painted before a team can be shown. */
  dressed(kit: Kit): boolean {
    return !this.works || !this.fancy || this.known.get([kit.name, kit.jersey].join()) === true;
  }
  /** Teams that have been expected, and whether everything they wear is ready. */
  private readonly known = new Map<string, boolean>();
  private readonly expected: { name: string; work: Generator<void, void> }[] = [];
  private ahead: Generator<void, void> | null = null;

  /** Whether something can be shown straight away. */
  has(what: Place | 'cup'): boolean {
    return what === 'cup' ? !!this.figures.glory : what === 'arena' || (!!this.outside[what] && (what !== 'classic' || [this.hosted, this.seated].every((l) => l === lookFor(this.colours!, this.season))));
  }

  /** Shows somewhere that is ready, with clean ice. */
  private move(place: Place): void {
    if (place !== this.place) this.resurface();
    this.place = place;
  }

  private *goOutside(place: Outdoors): Generator<void, void> {
    yield* this.makeOutside(place);
    this.move(place);
  }

  /** Everything on the seats and round the front of the decks, unless it is already right. */
  private *fill(kits: readonly [Kit, Kit], season: string): Generator<void, void> {
    const look = lookFor(kits, season);
    if (look === this.seated) return;
    this.seated = '';
    this.picture(paintRibbon(kits, season), this.pictures.ribbon);
    yield;
    this.picture(yield* paintCrowd(kits), this.pictures.fans);
    this.seated = look;
  }

  /** The stadium is painted again for each pair of teams. */
  private *makeClassic(): Generator<void, void> {
    const [kits, season] = [this.colours!, this.season];
    const old = this.outside.classic;
    this.hosted = '';
    const ice = paintHome((this.bareIce ??= paintIce()), kits[0], season, true);
    yield;
    yield* dustIce(ice);
    yield;
    const boards = this.picture(paintBoards(kits, true), old?.boards, true);
    yield;
    const signs = this.picture(paintClassic(kits, season), old?.signs, true);
    yield;
    const meshes = old?.meshes ?? (yield* this.loading(yield* buildClassic()));
    this.outside.classic = { meshes, ice: this.picture(ice, old?.ice, true), boards, signs };
    yield* this.fill(kits, season);
    this.hosted = lookFor(kits, season);
  }

  private *makeOutside(place: Outdoors): Generator<void, void> {
    if (place === 'classic') return yield* this.makeClassic();
    const made = yield* makeScenery(place);
    yield;
    const meshes = yield* this.loading(made.meshes);
    const pictures = [];
    for (const canvas of [made.ice, made.boards, made.signs]) {
      pictures.push(this.picture(canvas, undefined, true));
      yield;
    }
    const [ice, boards, signs] = pictures;
    this.outside[place] = { meshes, ice: ice!, boards: boards!, signs: signs! };
  }

  /** Does whatever work is left on the place, all in one go. */
  finish(): void {
    while (this.chores && !this.chores.next().done);
    this.chores = null;
  }

  private *decorate(kits: readonly [Kit, Kit], look: string): Generator<void, void> {
    // Someone flicking through the teams shouldn't have to wait for each crowd.
    for (let i = 0; i < 8 && this.place === 'arena'; i++) yield;
    this.move('arena');
    this.picture(paintHome((this.bareIce ??= paintIce()), kits[0], this.season), this.pictures.ice, true);
    yield;
    this.picture(paintBoards(kits), this.pictures.boards, true);
    yield;
    this.picture(paintPennants(kits[0]), this.pictures.pennants, true);
    yield;
    yield* this.fill(kits, this.season);
    this.painted = look;
  }

  /** Makes room for the largest picture needed, in dots. */
  fit(width: number, height: number): void {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    if (!this.works) return;
    const { gl } = this;
    const plain = (texture: WebGLTexture, inside: number, format: number, type: number) => {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, inside, this.width, this.height, 0, format, type, null);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    };
    plain(this.image, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    plain(this.shownImage, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shown);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.shownImage, 0);
    plain(this.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.image, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0);
  }

  /** `joy` is how excited everybody is, from 0 to 1. */
  begin(time = 0, joy = 0): void {
    this.used = 0;
    this.marks.count = this.bits.count = this.papers.count = 0;
    this.machine = null;
    this.dark = 0;
    this.spots.fill(0);
    if (this.place !== 'arena') this.gather(this.place, time, joy);
    for (const team of [0, 1] as const) {
      const y = benchY(team);
      this.add(this.figures.benches[this.taps[team] ? 1 + (this.calm ? 0 : Math.floor(time * 7.5 + team * 0.5) % 2) : 0]!, team, 0, -32, y, 0, 0, { onIce: false });
      if (!PLACES[this.place].full) continue;
      // A coach behind each bench, and somebody to open the penalty box door.
      this.add(this.figures.standing, 2, team, -40, y + 8, 2, 0, { onIce: false });
      this.add(this.figures.seated, 2, 2 + team, RINK.width + 33, CENTER_Y + (team ? -7 : 7), 0, Math.PI, { onIce: false });
      this.add(this.figures.standing, 2, 3 - team, RINK.width + 26, CENTER_Y + (team ? -62 : 62), 0, Math.PI, { onIce: false });
    }
  }

  private outfits!: HTMLCanvasElement;
  private relieved: 0 | 1 | -1 = -1;
  /** The side with an extra skater instead of its goalie, or -1. They need a sweater. */
  relieve(side: 0 | 1 | -1): void {
    if (side === this.relieved || !this.works) return;
    if (this.relieved >= 0) paintRelief(this.outfits, this.kits[this.relieved as 0 | 1], this.relieved as 0 | 1, false);
    if (side >= 0) paintRelief(this.outfits, this.kits[side as 0 | 1], side as 0 | 1, true);
    this.relieved = side;
    this.picture(this.outfits, this.pictures.outfits);
  }

  /** Everybody who came to watch outside, and whatever is in the air. */
  private gather(place: Outdoors, time: number, joy: number): void {
    const { folk } = this.figures;
    ONLOOKERS[place].forEach((p, i) => {
      if (p.way === 'dog' && this.dogOut) return;
      const up = joy > 0.15 && (p.way === 'dog' || (i * 7) % 5 < 4);
      const shape = p.way === 'dog' ? (up ? folk.leap : folk.dog) : up && p.way === 'stand' ? folk.cheer : folk[p.way];
      const hop = up && !this.calm ? Math.abs(Math.sin(time * (7 + (i % 3)) + i * 1.7)) * 5 * Math.min(1, joy * 2) : 0;
      this.add(shape, 3, p.who, p.x, p.y, p.z + hop, p.angle, { size: p.size, mood: up ? Mood.Shout : Mood.Calm, onIce: false });
    });
    const { bits } = this;
    const still = this.calm;
    /** Smoke leaning with the wind, a puff at a time. */
    const smoke = ([x, y, z]: readonly [number, number, number], size: number, color: readonly number[]) => {
      for (let i = 0; i < 10; i++) {
        const t = still ? i / 10 : (time * 0.09 + i / 10) % 1;
        bits.glow(x + t * t * 46 * size + Math.sin(i * 2.3 + t * 5) * 4 * size, y, z + t * 62 * size, (3 + t * 11) * size, color, 0.85 * (1 - t));
      }
    };
    if (place === 'pond') {
      const [x, y] = FIRE;
      for (let i = 0; i < 9; i++) {
        const t = still ? i / 9 : (time * (0.9 + (i % 3) * 0.2) + i * 0.31) % 1;
        const wide = (1 - t) * 6;
        bits.dot(x + Math.sin(i * 2.4 + t * 3) * wide * 0.8, y + 3 + Math.cos(i * 1.7) * wide * 0.5, 5 + t * 19, 3.4 * (1 - t) + 0.8, EMBERS[Math.min(3, Math.floor(t * 4))]!, 1);
      }
      bits.glow(x, y + 4, 11, 30, EMBERS[1]!, still ? 0.5 : 0.5 + Math.sin(time * 9) * 0.06);
      smoke(CHIMNEY, 1.5, [0.96, 0.9, 0.88]);
      smoke(STOVE, 0.7, [0.9, 0.88, 0.9]);
    } else if (place === 'classic') {
      for (const [x, y, z] of PITS) for (let i = 0; i < 6; i++) {
        const t = still ? i / 6 : (time * (1 + (i % 3) * 0.2) + i * 0.31) % 1;
        bits.dot(x + Math.sin(i * 2.4 + t * 3) * (1 - t) * 4, y + Math.cos(i * 1.7) * 2, z - 3 + t * 15, 2.6 * (1 - t) + 0.7, EMBERS[Math.min(3, Math.floor(t * 4))]!, 1);
      }
      // Halos, when they are far enough off.
      for (const [x, y, z] of TOWERS.slice(0, 4)) bits.glow(x, y, z, 74, FLOOD, 0.42);
    } else {
      for (const b of BULBS) bits.glow(b.x, b.y, b.z - 2, 9, b.color, 0.75);
      for (const [x, y, z] of WORK_LAMPS) bits.glow(x, y, z, 24, LAMPLIGHT, 0.8);
      smoke(YARD_SMOKE, 1.6, [0.5, 0.52, 0.76]);
    }
    // Snow, always the same flakes, falling past wherever the camera is.
    const many = still ? 0 : { pond: 150, classic: 230, backyard: 90 }[place] / (this.fancy ? 1 : 2);
    for (let i = 0; i < many; i++) {
      const [a, b, c] = [(i * 0.61803) % 1, (i * 0.754877) % 1, (i * 0.56984) % 1];
      const z = 150 - ((c * 150 + time * (17 + (i % 5) * 5)) % 150);
      const x = ((a * 720 + time * (7 + (i % 3) * 4) + Math.sin(time * 0.9 + i) * 7) % 720) - 120;
      bits.dot(x, b * 1100 - 90, z, 0.75 + (i % 3) * 0.3, FLAKE, 1);
    }
    const { thick, way, blown } = this.gust;
    // A squall comes in sideways, in streaks. It changes how the puck slides, so it always shows.
    for (let i = 0; i < thick * (this.fancy ? 330 : 150); i++) {
      const [a, b, c] = [(i * 0.61803) % 1, (i * 0.754877) % 1, (i * 0.56984) % 1];
      const fast = 1 + (i % 4) * 0.22;
      const x = (((a * 760 + way * blown * fast) % 760) + 760) % 760 - 140;
      const z = 110 - ((c * 110 + blown * 0.3 * fast) % 110);
      // Only as far up and down the ice as anybody can see.
      const far = this.puckAt[1] + ((((b * 760 - this.puckAt[1]) % 760) + 760) % 760) - 440;
      for (let k = 0; k < 3; k++) bits.dot(x - way * k * 4.5, far, z + k * 1.4, 1.7 - k * 0.4, FLAKE, 1);
      // Drifts racing along the ice, which is as white as they are.
      if (i % 3 === 0) this.marks.tile(x, far, 11 + (i % 5) * 3, 0.9, way * 0.08, DRIFT, 1);
    }
  }

  add(
    shape: Shape, kit: 0 | 1 | 2 | 3, who: number, x: number, y: number, z: number, angle: number,
    { leanX = 0, leanY = 0, size = 1, mood = Mood.Calm, onIce = true, hand = 1, gaze = 0, nod = 0, arms = null }: Partial<Pick<Figure, 'leanX' | 'leanY' | 'size' | 'mood' | 'onIce' | 'hand' | 'gaze' | 'nod' | 'arms'>> = {},
  ): void {
    const f = (this.list[this.used++] ??= {} as Figure);
    Object.assign(f, { shape, kit, who, x, y, z, angle, leanX, leanY, size, mood, onIce, hand, gaze, nod, arms });
    if (!this.fancy && onIce) this.marks.disc(x + 3, y - 1, 10 * size, [0.36, 0.5, 0.86], 0.5);
  }

  /** Where the puck is on the ice. */
  readonly puckAt: [number, number] = [0, 0];
  /** The same, in dots across the picture. */
  private readonly puck: [number, number] = [0, 0];

  private rest = 0;
  /** Whatever has to be done before long, a little each frame. `playing` leaves out everything else. */
  eased = false;
  get wanting(): boolean {
    return !!this.chores || (this.fancy && this.waiting.length > 0);
  }

  /** How many milliseconds of each frame can go on getting ready. That is most of it on the loading screen, and otherwise one step at a time. */
  spend = 0;

  work(playing: boolean): void {
    if (!this.works || !this.alive) return;
    const now = performance.now();
    if (this.spend) {
      while (performance.now() - now < this.spend && (this.workOne() || (!this.hurry() && this.dressOne()) || this.getReady()));
    } else if (!this.workOne() && now >= this.rest && (this.hurry() ? !playing && this.getReady() : this.dressOne())) {
      // Slow phones get longer to recover, and more so while somebody is playing.
      const done = performance.now();
      this.rest = done + (done - now) * (playing ? 12 : 5);
    }
  }

  /** Does a little of the place. False if it is finished. */
  private workOne(): boolean {
    const { gl } = this;
    if (this.chores) {
      if (this.chores.next().done) this.chores = null;
      return true;
    }
    if (!this.figures.tidyOne()) return false;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ballData);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.figures.data);
    return true;
  }

  /** Draws everything added since `begin` into part of the canvas (x, y from the bottom left). */
  render(cam: Camera, time: number, cheer: number, box: readonly [number, number, number, number]): void {
    if (!this.works || !this.alive) return;
    const { gl } = this;
    if (!this.eased) this.work(cam.playing);
    // From here on, wherever that work has taken us.
    const outside = this.place === 'arena' ? null : this.outside[this.place]!;
    const meshes = outside?.meshes ?? this.meshes;
    const pictures = outside ? { ...this.pictures, ice: outside.ice, boards: outside.boards } : this.pictures;
    this.drawCuts();
    this.pickOut(cam);
    if (!cam.playing && this.fancy) this.makeDo();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.viewport(0, 0, cam.width, cam.height);
    gl.clearColor(...LIGHTING[this.place].far, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    cam.project(this.puckAt[0], this.puckAt[1], 1, this.puck);
    this.puck[0] = ((this.puck[0] + 1) / 2) * cam.width;
    this.puck[1] = ((this.puck[1] + 1) / 2) * cam.height;

    // Nothing is blended. Alpha marks which dots belong to players.
    this.drawMesh(cam, meshes.solid, Kind.Solid);
    this.drawMesh(cam, meshes.boards, Kind.Boards, { image: pictures.boards });
    const classic = this.place === 'classic';
    const fans = { image: pictures.fans, hop: cheer * 5, time, shift: cheer > 0.3 && Math.floor(time * 6) % 2 === 0 ? CHEER_SHIFT : 0 };
    this.drawMesh(cam, meshes.fans, Kind.Picture, fans);
    const wave = this.calm ? 0 : 1.6;
    this.drawMesh(cam, meshes.flags, Kind.Picture, outside ? { image: outside.signs } : { image: pictures.fans, hop: cheer * 3, time, wave });
    this.drawMesh(cam, meshes.ribbon, Kind.Lights, { image: pictures.ribbon, shift: cheer > 0.3 ? 0.5 : 0, slide: this.calm ? 0 : (time * 0.018) % 1 });
    // The high playing camera is up among the rafters, so it leaves them out.
    if (!cam.playing) {
      this.drawMesh(cam, meshes.roof, Kind.Solid);
      this.drawMesh(cam, meshes.pennants, Kind.Picture, { image: outside ? outside.signs : pictures.pennants, time, wave: wave * 1.5 });
      if (meshes.board.count) {
        this.tell();
        this.drawMesh(cam, meshes.board, Kind.Picture, { image: pictures.screen });
      }
    }
    // Leave out the seats at the near end if the camera has come down among them.
    if (cam.playing ? !classic : cam.at[2] > (classic ? classicSeatsAt : seatsAt)(cam.at[1] - RINK.height) + 30) {
      this.drawMesh(cam, meshes.nearSteps, Kind.Solid);
      this.drawMesh(cam, meshes.nearFans, Kind.Picture, fans);
    }
    this.drawMesh(cam, meshes.ice, Kind.Ice, { image: pictures.ice });
    if (this.fancy && this.mirror && !cam.playing) {
      // Reflections show only where the ice is in front of them.
      gl.depthFunc(gl.GREATER);
      gl.depthMask(false);
      this.drawBalls(cam, Pass.Mirror);
      gl.depthFunc(gl.LESS);
      gl.depthMask(true);
    }
    if (this.fancy) this.drawBalls(cam, Pass.Shadow);
    this.drawQuads(cam, this.marks);
    if (this.machine) {
      const { x, y, facing } = this.machine;
      this.drawMesh(cam, this.machines[this.outdoors ? 1 : 0], Kind.Solid, { move: [x, y, Math.cos(facing) * bulk, Math.sin(facing) * bulk] });
    }
    this.drawBalls(cam, Pass.Solid);
    this.drawBodies(cam);
    this.drawHeads(cam);
    this.drawMesh(cam, meshes.nets, Kind.Net);
    this.drawMesh(cam, meshes.screens, Kind.Screen);
    this.drawQuads(cam, this.bits);

    // Shaded edges, dot by dot, and then up to full size.
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shown);
    const { final } = this.programs;
    gl.useProgram(final.id);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.depth);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.image);
    gl.uniform1i(final.at('uImage'), 0);
    gl.uniform1i(final.at('uDepth'), 1);
    gl.uniform2f(final.at('uDots'), cam.width, cam.height);
    gl.uniform1f(final.at('uDark'), this.dark);
    if (this.dark > 0) {
      gl.uniform3fv(final.at('uAt'), cam.at);
      gl.uniform3fv(final.at('uRight'), cam.right);
      gl.uniform3fv(final.at('uUp'), cam.up);
      gl.uniform3fv(final.at('uAhead'), cam.ahead);
      gl.uniform2f(final.at('uSpread'), cam.spreadX, cam.spreadY);
      gl.uniform4fv(final.at('uSpots'), this.spots);
    }
    gl.bindVertexArray(this.cornerVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const [left, low, wide, tall] = box;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.shown);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, cam.width, cam.height, left, low, left + wide, low + tall, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.drawPapers(cam, box);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Paper goes over the finished picture, behind whatever is nearer. The depth of the picture is still in place. */
  private drawPapers(cam: Camera, box: readonly [number, number, number, number]): void {
    const { gl, papers } = this;
    if (!papers.count) return;
    const p = this.programs.paper;
    gl.viewport(...box);
    this.use(p, cam);
    gl.uniform1i(p.at('uDepth'), 1);
    gl.uniform4f(p.at('uView'), ...box);
    gl.uniform2f(p.at('uDots'), cam.width, cam.height);
    gl.uniform3fv(p.at('uTone'), LIGHTING[this.place].tone);
    gl.uniform1f(p.at('uCut'), cam.playing ? 2.2 : 1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.paperVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.paperData);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, papers.data, 0, papers.count * Papers.SIZE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, RIBBON.length / 2, papers.count);
    gl.disable(gl.BLEND);
  }

  /** Changes the big screens, but only when there is something new to say. */
  private tell(): void {
    const { score, period, clock, goal } = this.tally;
    const now = [this.kits[0].name, this.kits[1].name, this.kits[0].jersey, this.kits[1].jersey, ...score, period, clock, goal].join(' ');
    if (now === this.told) return;
    this.told = now;
    this.screen = paintScreen(this.screen, this.kits, this.tally);
    this.picture(this.screen, this.pictures.screen);
  }

  /** Finds who is in front of the camera, with room for their shadows. A bench is as long as seven people. */
  private pickOut({ at, right, up, ahead, spreadX, spreadY }: Camera): void {
    const [sideways, upright] = [Math.hypot(1, spreadX), Math.hypot(1, spreadY)];
    for (let i = 0; i < this.used; i++) {
      const f = this.list[i]!;
      const room = this.figures.benches.includes(f.shape) ? 80 : 58 * Math.max(1, f.size);
      const [x, y, z] = [f.x - at[0]!, f.y - at[1]!, f.z + 18 - at[2]!];
      const deep = x * ahead[0]! + y * ahead[1]! + z * ahead[2]!;
      const across = Math.abs(x * right[0]! + y * right[1]! + z * right[2]!);
      const high = Math.abs(x * up[0]! + y * up[1]! + z * up[2]!);
      f.seen = deep > -room && across < deep * spreadX + room * sideways && high < deep * spreadY + room * upright;
    }
  }

  /**
   * A new pose or a new look on a face takes a slow phone several frames to make.
   * So only one is made at a time, and until then people stay as they last were.
   */
  private makeDo(): void {
    for (let i = 0; i < this.used; i++) {
      const f = this.list[i]!;
      if (!f.seen || !f.shape.body) continue;
      const who = this.figures.benches.includes(f.shape) ? -1 - f.kit : f.kit * 16 + f.who;
      const was = this.lately.get(who);
      const now = performance.now();
      if (was && !this.bodies.has(f.shape) && this.bodies.has(was)) {
        if (now < this.rest) f.shape = was;
        else {
          this.bodyFor(f.shape);
          this.rest = now + (performance.now() - now) * 3;
        }
      }
      this.lately.set(who, f.shape);
      if (who >= 0 && f.mood !== Mood.Calm && !this.faced(f.kit, f.who, f.mood) && this.faced(f.kit, f.who, Mood.Calm)) {
        // Those that are on the way come in smaller pieces.
        if (now < this.rest || this.waiting.length) f.mood = Mood.Calm;
        else {
          this.gl.bindTexture(this.gl.TEXTURE_2D, this.pictures.heads);
          this.headFor(f.kit, f.who, f.mood, 'helmet');
          this.rest = now + (performance.now() - now) * 3;
        }
      }
    }
    this.gl.bindVertexArray(null);
  }
  private readonly lately = new Map<number, Shape>();

  private use(p: Program, cam: Camera): void {
    const { gl } = this;
    gl.useProgram(p.id);
    gl.uniform3fv(p.at('uAt'), cam.at);
    gl.uniform3fv(p.at('uRight'), cam.right);
    gl.uniform3fv(p.at('uUp'), cam.up);
    gl.uniform3fv(p.at('uAhead'), cam.ahead);
    gl.uniform2f(p.at('uSpread'), cam.spreadX, cam.spreadY);
    gl.uniform2f(p.at('uGrid'), cam.grid[0], cam.grid[1]);
  }

  private drawMesh(cam: Camera, shapes: Shapes, kind: number, o: { image?: WebGLTexture; hop?: number; time?: number; shift?: number; slide?: number; wave?: number; move?: readonly number[] } = {}): void {
    if (!shapes.count) return;
    const { gl } = this;
    const p = this.programs.mesh;
    this.use(p, cam);
    gl.uniform1i(p.at('uKind'), kind);
    gl.uniform1i(p.at('uPlace'), PLACE_IDS.indexOf(this.place));
    gl.uniform1i(p.at('uFancy'), this.fancy ? 1 : 0);
    gl.uniform4fv(p.at('uLamp'), this.lamp);
    gl.uniform1f(p.at('uHop'), o.hop ?? 0);
    gl.uniform1f(p.at('uTime'), o.time ?? 0);
    gl.uniform2f(p.at('uPuck'), this.puck[0], this.puck[1]);
    gl.uniform1f(p.at('uWave'), o.wave ?? 0);
    gl.uniform2f(p.at('uShift'), o.slide ?? 0, o.shift ?? 0);
    gl.uniform4fv(p.at('uMove'), o.move ?? HERE);
    if (kind === Kind.Screen) gl.uniform3fv(p.at('uBroken'), this.broken);
    gl.uniform3fv(p.at('uHit'), this.bulge.at);
    gl.uniform3fv(p.at('uPush'), kind === Kind.Net ? this.bulge.push : STILL);
    // Each kind of sampler needs its own place, used or not.
    gl.uniform1i(p.at('uImage'), 0);
    gl.uniform1i(p.at('uWear'), 1);
    gl.uniform1i(p.at('uStuff'), 2);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pictures.stuff);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.pictures.wear);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, o.image ?? null);
    gl.bindVertexArray(shapes.vao);
    gl.drawArrays(gl.TRIANGLES, 0, shapes.count);
  }

  /** Head meshes on the graphics card, what is painted in each square of their picture, and the grids they share. */
  private readonly sculptures = new Map<Surface, Shapes>();
  private readonly cells: string[] = [];
  private readonly corners = new Map<Grid, readonly [uv: WebGLBuffer, corners: WebGLBuffer]>();

  private sculpture(surface: Surface, grid: Grid): Shapes {
    let made = this.sculptures.get(surface);
    if (made) return made;
    const { gl } = this;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const fill = (kind: number, data: Float32Array | Uint16Array): WebGLBuffer => {
      const buffer = gl.createBuffer()!;
      gl.bindBuffer(kind, buffer);
      gl.bufferData(kind, data, gl.STATIC_DRAW);
      return buffer;
    };
    fill(gl.ARRAY_BUFFER, surface);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    let shared = this.corners.get(grid);
    if (!shared) this.corners.set(grid, (shared = [fill(gl.ARRAY_BUFFER, grid.uv), fill(gl.ELEMENT_ARRAY_BUFFER, grid.corners)]));
    gl.bindBuffer(gl.ARRAY_BUFFER, shared[0]);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, shared[1]);
    for (const i of [0, 1, 2]) gl.enableVertexAttribArray(i);
    this.sculptures.set(surface, (made = { vao, count: grid.corners.length }));
    return made;
  }

  /** Makes sure a square of the picture shows this. */
  private paintCell(cell: number, name: string, paint: () => Uint8ClampedArray, squares = 1): void {
    if (this.cells[cell] === name) return;
    this.cells[cell] = name;
    const { gl } = this;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (cell % HEADS_WIDE) * PAINT.wide, Math.floor(cell / HEADS_WIDE) * PAINT.tall, PAINT.wide * squares, PAINT.tall * squares, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(paint().buffer));
    this.smudged = true;
  }
  /** Set when the small copies of the pictures of heads are out of date. Making them is slow, so it is done once for all. */
  private smudged = false;

  /** The mesh and picture of somebody's head, made the first time it is needed. */
  private headFor(kit: 0 | 1 | 2 | 3, who: number, mood: number, wears: Wears): readonly [Shapes, number] {
    const staff = kit > 1;
    const official = kit === 2 && who === REFEREE.who;
    const skin: Skin = official ? REFEREE.look : staff ? staffLook(who % 4) : lookOf(this.kits[kit as 0 | 1], who);
    const cell = cellOf(kit, who, mood);
    this.paintCell(cell, staff ? 'staff' : this.kits[kit as 0 | 1].name, () => headPaint(skin, mood));
    return [this.sculpture(headOf(skin, mood, wears), HEAD), cell];
  }
  /** Whether somebody's face has been painted in a mood. */
  private faced(kit: 0 | 1 | 2 | 3, who: number, mood: number): boolean {
    return this.cells[cellOf(kit, who, mood)] === (kit > 1 ? 'staff' : this.kits[kit as 0 | 1].name);
  }

  /** Gets faces and poses ready a little at a time, so that nothing stops when they are first seen. False if they all are. */
  private readonly waiting: Generator<void, void>[] = [];
  /** How many of the first ones are poses that are seen as soon as a match starts. */
  private needed = 0;
  get posed(): boolean {
    return !this.works || !this.alive || !this.fancy || !this.needed;
  }
  private getReady(): boolean {
    if (!this.fancy || !this.waiting.length) return false;
    const { gl } = this;
    gl.bindTexture(gl.TEXTURE_2D, this.pictures.heads);
    if (this.waiting[0]!.next().done) {
      this.waiting.shift();
      if (this.needed) this.needed--;
    }
    gl.bindVertexArray(null);
    return true;
  }

  /** Meshes of bodies on the graphics card, and what is painted on each layer of the sweaters. */
  private readonly bodies = new Map<Shape, Dressed>();
  private readonly sewn: string[] = [];

  /** Room for eight sweaters and the referee's, and the gear that everybody shares. */
  private hangClothes(): void {
    const { gl } = this;
    this.bodies.clear();
    this.sewn.length = 0;
    this.striped = false;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pictures.shirts);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 3, gl.RGBA8, SHIRT.wide, SHIRT.tall, REF_LAYER + 1);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.strapped.length = 0;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pictures.gear);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4, gl.RG8, GEAR.wide, GEAR.tall, 2);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  /** Whose equipment is on each layer of the gear picture. */
  private readonly strapped: string[] = [];
  private strapOn(side: 0 | 1): void {
    const kit = this.kits[side];
    const name = [kit.name, kit.jersey].join();
    if (this.strapped[side] === name) return;
    this.strapped[side] = name;
    const { gl } = this;
    atOnce(shrinking(gearFor(kit))).forEach((dots, level) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, side, GEAR.wide >> level, GEAR.tall >> level, 1, gl.RG, gl.UNSIGNED_BYTE, dots));
  }

  /** The mesh of a pose, made the first time somebody sees it up close. Corners are packed small, as there are many. */
  private bodyFor(shape: Shape, woven?: Body): Dressed {
    let made = this.bodies.get(shape);
    if (made) {
      // The last ones used stay at the end of the list.
      this.bodies.delete(shape);
      this.bodies.set(shape, made);
      return made;
    }
    const { gl } = this;
    for (const [old, { vao, buffers }] of this.bodies) {
      if (this.bodies.size < BODIES) break;
      gl.deleteVertexArray(vao);
      for (const b of buffers) gl.deleteBuffer(b);
      this.bodies.delete(old);
    }
    const { data, corners, heads, loose } = woven ?? atOnce(shape.body!());
    const count = data.length / PER;
    const bytes = new ArrayBuffer(count * 24);
    const [far, near, small, wide] = [new Float32Array(bytes), new Int8Array(bytes), new Uint8Array(bytes), new Uint16Array(bytes)];
    for (let i = 0; i < count; i++) {
      const k = i * PER;
      for (let j = 0; j < 3; j++) {
        far[i * 6 + j] = data[k + j]!;
        near[i * 24 + 12 + j] = Math.round(data[k + 3 + j]! * 127);
      }
      small[i * 24 + 15] = data[k + 8]!;
      wide[i * 12 + 8] = Math.round(data[k + 6]! * 65535);
      wide[i * 12 + 9] = Math.round(data[k + 7]! * 65535);
      // Twice the middle of a picture can be more than 1.
      wide[i * 12 + 10] = Math.round((data[k + 10]! / 2) * 65535);
      small[i * 24 + 22] = data[k + 9]!;
    }
    for (const [from, to, arm, stiff] of loose) for (let i = from; i < to; i++) small[i * 24 + 23] = stiff ? held(arm) : follows(arm, shape.arms[arm]!, [data[i * PER]!, data[i * PER + 1]!, data[i * PER + 2]!]);
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const buffers = [gl.createBuffer()!, gl.createBuffer()!];
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]!);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]!);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    ([[3, gl.FLOAT, false, 0], [3, gl.BYTE, true, 12], [2, gl.UNSIGNED_SHORT, true, 16], [1, gl.UNSIGNED_BYTE, false, 15], [1, gl.UNSIGNED_BYTE, false, 22], [1, gl.UNSIGNED_SHORT, true, 20], [1, gl.UNSIGNED_BYTE, false, 23]] as const).forEach(([n, type, whole, from], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, type, whole, 24, from);
    });
    this.bodies.set(shape, (made = { vao, count: corners.length, heads, buffers }));
    return made;
  }

  /** Makes sure that a player's sweater is ready to wear. */
  private sewFor(side: 0 | 1, who: number): void {
    const kit = this.kits[side];
    const [a, b, c] = kit.players;
    const wearer = who === 3 && this.relieved === side ? { ...kit, players: [a, b, c, kit.spare] as const } : kit;
    const layer = side * 4 + who;
    const name = [kit.name, kit.jersey, wearer.players[who]].join();
    if (this.sewn[layer] === name) return;
    this.sewn[layer] = name;
    const { gl } = this;
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, SHIRT.wide, SHIRT.tall, 1, gl.RGBA, gl.UNSIGNED_BYTE, shirtFor(wearer, who));
    this.creased = true;
  }
  /** The same for sweaters. */
  private creased = false;
  /** Whether the referee's is there. */
  private striped = false;

  private drawBodies(cam: Camera): void {
    if (cam.playing || !this.fancy) return;
    const { gl } = this;
    const p = this.programs.body;
    this.use(p, cam);
    gl.uniform1i(p.at('uGear'), 0);
    gl.uniform1i(p.at('uShirts'), 1);
    gl.uniform3fv(p.at('uTone'), LIGHTING[this.place].tone);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pictures.gear);
    for (const side of [0, 1] as const) if (this.list.some((f, i) => i < this.used && f.seen && f.shape.body && f.kit === side)) this.strapOn(side);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.pictures.shirts);
    for (let i = 0; i < this.used; i++) {
      const f = this.list[i]!;
      if (f.seen && f.shape.body && f.kit < 2) for (const who of this.figures.benches.includes(f.shape) ? [0, 1, 2] : [f.who]) this.sewFor(f.kit as 0 | 1, who);
    }
    if (!this.striped && this.list.some((f, i) => i < this.used && f.seen && f.kit === 2 && f.who === REFEREE.who)) {
      this.striped = this.creased = true;
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, REF_LAYER, SHIRT.wide, SHIRT.tall, 1, gl.RGBA, gl.UNSIGNED_BYTE, refereeShirt());
    }
    if (this.creased) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    this.creased = false;
    for (let i = 0; i < this.used; i++) {
      const f = this.list[i]!;
      if (!f.seen || !f.shape.body) continue;
      const { vao, count } = this.bodyFor(f.shape);
      const row = this.figures.benches.includes(f.shape);
      const [cos, sin] = [Math.cos(f.angle), Math.sin(f.angle)];
      gl.uniform3fv(p.at('uColors'), this.palettes[f.kit]![f.who]!);
      gl.uniform3f(p.at('uSpot'), f.x, f.y, f.z);
      gl.uniform2f(p.at('uTurn'), cos, sin);
      gl.uniform2f(p.at('uLean'), f.leanX, f.leanY);
      gl.uniform1f(p.at('uSize'), f.size);
      gl.uniform1f(p.at('uHand'), f.hand);
      gl.uniform1f(p.at('uSide'), f.kit % 2);
      gl.uniform1i(p.at('uRow'), row ? 1 : 0);
      gl.uniform1f(p.at('uWho'), f.kit === 2 && f.who === REFEREE.who ? REF_LAYER : (f.kit % 2) * 4 + (row ? 0 : f.who % 4));
      this.bendArms(p, f);
      this.facing(cam, cos, sin);
      gl.uniformMatrix3fv(p.at('uBack'), false, this.back);
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
    gl.bindVertexArray(null);
  }

  /** Paints somebody's face, and whatever is on their head, unless that has been done. */
  private wearOn(side: 0 | 1 | 2 | 3, who: number, mood: number, wears: Wears): void {
    this.headFor(side, who, mood, wears);
    if (side === 2 && who === REFEREE.who) return this.paintCell(REF_CELLS + 4, 'referee', () => helmetPaint(REFEREE.colours.stripe, '#ffffff', REFEREE.number));
    if ((wears !== 'helmet' && wears !== 'mask') || side > 1) return;
    const kit = this.kits[side as 0 | 1];
    if (wears === 'mask') {
      const colours = maskOf(kit);
      return this.paintCell(MASKS + side * MASK_CELLS, `mask${colours.join()}`, () => maskPaint(...colours), MASK_CELLS);
    }
    const number = who === 3 && this.relieved === side ? shirtOf(kit, 6) : numberOf(kit, who);
    this.paintCell(SHELLS + side * 4 + who, kit.helmet + markOn(kit) + number, () => helmetPaint(kit.helmet, markOn(kit), number));
  }

  private drawHeads(cam: Camera): void {
    // From high up, or on a slow device, a head is only three balls.
    if (cam.playing || !this.fancy) return;
    const { gl } = this;
    const p = this.programs.head;
    this.use(p, cam);
    gl.uniform1i(p.at('uPaint'), 0);
    gl.uniform3fv(p.at('uTone'), LIGHTING[this.place].tone);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.pictures.heads);
    for (let i = 0; i < this.used; i++) {
      const f = this.list[i]!;
      if (f.seen && f.shape.carried && f.kit < 2) this.wearOn(f.kit, f.who, f.mood, f.shape.carried.wears);
      if (f.seen) this.bodies.get(f.shape)?.heads.forEach(({ wears }, seat, { length }) => this.wearOn(f.kit, length > 1 ? seat % 3 : f.who, f.mood, wears));
    }
    if (this.smudged) gl.generateMipmap(gl.TEXTURE_2D);
    this.smudged = false;
    for (let i = 0; i < this.used; i++) {
      const f = this.list[i]!;
      const heads = f.seen ? this.bodies.get(f.shape)?.heads : null;
      if (!heads?.length) continue;
      const [cos, sin] = [Math.cos(f.angle + f.gaze), Math.sin(f.angle + f.gaze)];
      // It turns on the neck, not round the middle of the body.
      const [round, off, tip, dip] = [Math.cos(f.gaze), Math.sin(f.gaze), Math.cos(f.nod), Math.sin(f.nod)];
      gl.uniform3f(p.at('uSpot'), f.x, f.y, f.z);
      gl.uniform2f(p.at('uTurn'), cos, sin);
      gl.uniform2f(p.at('uLean'), f.leanX, f.leanY);
      gl.uniform1f(p.at('uSize'), f.size);
      this.facing(cam, cos, sin);
      gl.uniformMatrix3fv(p.at('uBack'), false, this.back);
      heads.forEach(({ at, wears }, seat) => {
        const who = heads.length > 1 ? seat % 3 : f.who;
        const [mesh, cell] = this.headFor(f.kit, who, f.mood, wears);
        const [ahead, right] = [at.at[0], at.at[1] * f.hand];
        gl.uniform4f(p.at('uHead'), ahead * round + right * off, right * round - ahead * off, at.at[2], at.size);
        gl.uniform2f(p.at('uHeadUp'), at.up[0] * tip + at.up[1] * dip, at.up[1] * tip - at.up[0] * dip);
        const draw = ({ vao, count }: Shapes, from: number, shell: boolean, squares = 1) => {
          gl.uniform1f(p.at('uCells'), squares);
          gl.uniform2f(p.at('uCell'), from % HEADS_WIDE, Math.floor(from / HEADS_WIDE));
          gl.uniform1i(p.at('uShell'), shell ? 1 : 0);
          gl.uniform1i(p.at('uUnder'), wears === 'helmet' || wears === 'mask' ? 1 : 0);
          gl.bindVertexArray(vao);
          gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
        };
        draw(mesh, cell, false);
        const official = f.kit === 2 && who === REFEREE.who;
        if ((wears !== 'helmet' && wears !== 'mask') || (f.kit > 1 && !official)) return;
        const shell = official ? REF_CELLS + 4 : SHELLS + f.kit * 4 + who;
        if (wears === 'mask') {
          const mine = MASKS + f.kit * MASK_CELLS;
          return draw(this.sculpture(maskMesh(), MASK), mine, true, MASK_CELLS);
        }
        draw(this.sculpture(helmetMesh(), HELMET), shell, true);
      });
      if (f.shape.carried && f.arms && f.kit < 2) this.drawCarried(p, cam, f, f.shape.carried, f.arms);
    }
    gl.bindVertexArray(null);
  }

  /** A helmet or a mask that is in somebody's left hand. */
  private drawCarried(p: Program, cam: Camera, f: Figure, { at, up, size, turn, wears }: Carried, { fore, joints }: Arms): void {
    const { gl } = this;
    // It goes wherever the forearm does.
    const [x, y, z] = [0, 1, 2].map((k) => at[k]! - joints[3 + k]!) as [number, number, number];
    const [ahead, right, high] = [0, 1, 2].map((k) => fore[k]! * x + fore[3 + k]! * y + fore[6 + k]! * z + joints[6 + k]!) as [number, number, number];
    const [cos, sin, c, s] = [Math.cos(f.angle + turn), Math.sin(f.angle + turn), Math.cos(turn), Math.sin(turn)];
    gl.uniform2f(p.at('uTurn'), cos, sin);
    this.facing(cam, cos, sin);
    gl.uniformMatrix3fv(p.at('uBack'), false, this.back);
    gl.uniform4f(p.at('uHead'), ahead * c + right * s, right * c - ahead * s, high, size);
    gl.uniform2f(p.at('uHeadUp'), up[0], up[1]);
    const mask = wears === 'mask';
    const { vao, count } = mask ? this.sculpture(maskMesh(), MASK) : this.sculpture(helmetMesh(), HELMET);
    const cell = mask ? MASKS + f.kit * MASK_CELLS : SHELLS + f.kit * 4 + f.who;
    gl.uniform1f(p.at('uCells'), mask ? MASK_CELLS : 1);
    gl.uniform2f(p.at('uCell'), cell % HEADS_WIDE, Math.floor(cell / HEADS_WIDE));
    gl.uniform1i(p.at('uShell'), 1);
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  }

  /** Most people's arms are part of their pose, and never look at these. */
  private bendArms(p: Program, { arms }: Figure): void {
    if (!arms) return;
    this.gl.uniformMatrix3fv(p.at('uUpper'), false, arms.upper);
    this.gl.uniformMatrix3fv(p.at('uFore'), false, arms.fore);
    this.gl.uniform3fv(p.at('uJoint'), arms.joints);
  }

  /** Turns directions from the camera's into those of a figure facing this way. */
  private facing(cam: Camera, cos: number, sin: number): void {
    [cam.right, cam.up, cam.ahead].forEach((v, k) => {
      const way = k === 2 ? -1 : 1;
      this.back[k * 3] = (v[0] * cos + v[1] * sin) * way;
      this.back[k * 3 + 1] = (v[1] * cos - v[0] * sin) * way;
      this.back[k * 3 + 2] = v[2] * way;
    });
  }

  private readonly back = new Float32Array(9);

  private drawBalls(cam: Camera, pass: number): void {
    const { gl } = this;
    const p = this.programs.ball;
    // In the playing view, players move by whole dots and turn in sixteen steps.
    const flat = cam.playing;
    this.use(p, cam);
    gl.uniform1i(p.at('uPass'), pass);
    gl.uniform1i(p.at('uFancy'), this.fancy ? 1 : 0);
    gl.uniform1i(p.at('uClose'), flat ? 0 : 1);
    gl.uniform2f(p.at('uDots'), cam.width, cam.height);
    gl.uniform1f(p.at('uSnap'), flat ? 1 : 0);
    // From high up, players are drawn a little taller, as sprites were, so you
    // see their legs and faces and not just helmets.
    gl.uniform1f(p.at('uTall'), flat ? 1.5 : 1);
    gl.uniform3fv(p.at('uTone'), LIGHTING[this.place].tone);
    gl.uniform1i(p.at('uOutfit'), 0);
    gl.bindTexture(gl.TEXTURE_2D, this.pictures.outfits);
    gl.bindVertexArray(this.balls);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ballData);
    const place = (name: string, f: Frame, hand: number) => {
      gl.uniform4f(p.at(`u${name}`), f.at[0], f.at[1] * hand, f.at[2], f.size);
      gl.uniform2f(p.at(`u${name}Up`), ...f.up);
    };
    for (let i = 0; i < this.used; i++) {
      const f = this.list[i]!;
      if (!f.seen || (!f.onIce && pass !== Pass.Solid)) continue;
      const { shape } = f;
      // Balls will do from far away, for shadows, and on slow devices.
      if (shape.body && !flat && this.fancy && pass === Pass.Solid) continue;
      const angle = flat ? Math.round(f.angle / TURN) * TURN : f.angle;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      gl.uniform3fv(p.at('uColors'), this.palettes[f.kit]![f.who]!);
      gl.uniform3f(p.at('uSpot'), f.x, f.y, f.z);
      gl.uniform2f(p.at('uTurn'), cos, sin);
      gl.uniform2f(p.at('uLean'), flat ? 0 : f.leanX, flat ? 0 : f.leanY);
      gl.uniform1f(p.at('uSize'), f.size);
      gl.uniform1f(p.at('uHand'), f.hand);
      this.bendArms(p, f);
      if (pass === Pass.Solid) {
        this.facing(cam, cos, sin);
        gl.uniformMatrix3fv(p.at('uBack'), false, this.back);
        place('Chest', shape.chest, f.hand);
        const twist = shape.chest.turn * f.hand;
        gl.uniform2f(p.at('uTwist'), Math.cos(twist), Math.sin(twist));
        place('Head', shape.head, f.hand);
        gl.uniform1f(p.at('uSeat'), this.figures.benches.includes(f.shape) ? SEAT : 0);
        const far = flat ? 1 : 0;
        const official = f.kit === 2 && f.who === REFEREE.who;
        const unmasked = shape.carried?.wears === 'mask' && f.kit < 2;
        const [sweater, row] = official ? [REFEREE_ROW, STAFF_ROW] : f.kit === 2 || f.kit === 3 ? [STAFF_ROW + 1, STAFF_ROW] : [rowOf(f.kit) + far, rowOf(f.kit) + 2];
        const face = unmasked ? STAFF_ROW : row;
        const col = unmasked ? BARE_GOALIES + f.kit : f.kit === 3 ? f.who % 4 : f.who + (f.kit === 2 ? 0 : far * 4);
        gl.uniform4f(p.at('uCells'), (official ? 0 : f.who) * CELL, sweater * CELL, (col + (f.mood % 2) / 2) * CELL, (face + (f.mood >> 1) / 2) * CELL);
      }
      const from = shape.first * 20;
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 20, from);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, from + 16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, shape.count);
    }
  }

  private drawQuads(cam: Camera, quads: Quads): void {
    const { gl } = this;
    if (!quads.count) return;
    this.use(this.programs.quad, cam);
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadData);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, quads.data, 0, quads.count * Quads.SIZE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, quads.count);
  }
}

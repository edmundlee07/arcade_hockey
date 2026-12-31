/**
 * Paper: confetti, curled streamers, and the sparks of fireworks. It is the one
 * thing drawn at the full sharpness of the screen, over the finished picture,
 * so that every piece has a shape that bends, tumbles and catches the light.
 * Its colours still go in the steps of a console.
 */

export const Stock = { Strip: 0, Streamer: 1, Spark: 2, Flash: 3 } as const;

/** Places along a piece, end to end. */
const JOINTS = 10;
/** The strip of triangles that every piece is bent out of: how far along, and which edge. */
export const RIBBON = new Float32Array(Array.from({ length: (JOINTS + 1) * 2 }, (_, i) => [((i >> 1) / JOINTS) * 2 - 1, i % 2 ? 1 : -1]).flat());

/** Everything in the air this frame, gathered afresh like `Quads`. */
export class Papers {
  static readonly SIZE = 14;
  static readonly MAX = 520;
  readonly data = new Float32Array(Papers.SIZE * Papers.MAX);
  count = 0;

  /** `long` and `wide` are half its size, and `curl` is how bent a strip is, or how far round a streamer has got. */
  put(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, long: number, wide: number, curl: number, stock: number, c: readonly number[], alpha = 1): void {
    if (this.count >= Papers.MAX) return;
    const i = this.count++ * Papers.SIZE;
    const { data } = this;
    data[i] = x;
    data[i + 1] = y;
    data[i + 2] = z;
    data[i + 3] = yaw;
    data[i + 4] = pitch;
    data[i + 5] = roll;
    data[i + 6] = long;
    data[i + 7] = wide;
    data[i + 8] = curl;
    data[i + 9] = stock;
    data[i + 10] = c[0]!;
    data[i + 11] = c[1]!;
    data[i + 12] = c[2]!;
    data[i + 13] = alpha;
  }
}

/** `place` finds things for the camera: see stage.ts. */
export const paperVs = (place: string): string => `#version 300 es
layout(location=0) in vec2 aSpot;
layout(location=1) in vec3 aAt;
layout(location=2) in vec3 aTurn;
layout(location=3) in vec4 aShape;
layout(location=4) in vec4 aColor;
out vec3 vNormal;
out vec3 vSee;
out vec2 vSpot;
uniform float uCut;
flat out vec4 vColor;
flat out float vStock;
${place}
vec3 turned(vec3 p) {
  vec3 s = sin(aTurn), c = cos(aTurn);
  p.yz = vec2(p.y * c.z - p.z * s.z, p.y * s.z + p.z * c.z);
  p.xz = vec2(p.x * c.y + p.z * s.y, p.z * c.y - p.x * s.y);
  p.xy = vec2(p.x * c.x - p.y * s.x, p.x * s.x + p.y * c.x);
  return p;
}
void main() {
  float t = aSpot.x, s = aSpot.y, depth = dot(aAt - uAt, uAhead);
  // Pieces that drift right up to the camera don't fill the picture.
  // From high up it is cut bigger, or nobody would see its shape.
  float k = aShape.w > 1.5 ? 1.0 : min(uCut, max(depth, 0.0) * uSpread.y * 0.09 / max(aShape.x, aShape.y));
  float along = aShape.x * k, wide = aShape.y * k, curl = aShape.z;
  vec3 p, n;
  if (aShape.w > 2.5) {
    p = (uRight * t + uUp * s) * along;
    n = -uAhead;
  } else if (aShape.w > 1.5) {
    // A spark is a streak that always shows its width.
    vec3 way = turned(vec3(1.0, 0.0, 0.0));
    vec3 side = cross(way, normalize(aAt - uAt));
    p = way * t * along + side / max(length(side), 0.2) * s * wide * (0.15 + 0.85 * (t * 0.5 + 0.5));
    n = -uAhead;
  } else if (aShape.w > 0.5) {
    // A streamer winds round, wider at the loose end.
    float a = t * 7.0 + curl;
    float r = wide * (1.5 + 0.8 * t);
    p = turned(vec3(t * along + s * wide * 0.62, cos(a) * r, sin(a) * r));
    n = turned(vec3(0.0, cos(a), sin(a)));
  } else {
    p = turned(vec3(t * along, s * wide, curl * (t * t - 0.4) * along));
    n = turned(normalize(vec3(-2.0 * curl * t, 0.0, 1.0)));
  }
  vNormal = n;
  vSee = see(aAt + p);
  vSpot = aSpot;
  vColor = aColor;
  vStock = aShape.w;
  gl_Position = show(vSee);
}`;

/** `deep` reads how far away the picture already is at a dot. */
export const paperFs = (place: string, deep: string): string => `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vSee;
in vec2 vSpot;
flat in vec4 vColor;
flat in float vStock;
uniform vec4 uView;
uniform vec2 uDots;
uniform vec3 uTone;
out vec4 color;
${place}
${deep}
void main() {
  ivec2 p = clamp(ivec2((gl_FragCoord.xy - uView.xy) / uView.zw * uDots), ivec2(0), ivec2(uDots) - 1);
  if (vSee.z > deep(p) + 0.6) discard;
  // Smooth along the edges, however small it is.
  vec2 edge = (1.0 - abs(vSpot)) / max(fwidth(vSpot), vec2(1e-4));
  float a = vColor.a * clamp(edge.y + 0.5, 0.0, 1.0) * clamp(edge.x + 0.5, 0.0, 1.0);
  vec3 c = vColor.rgb;
  if (vStock > 2.5) {
    // Brightest in the middle, with four points.
    float d = length(vSpot);
    vec2 q = abs(vSpot);
    a = vColor.a * clamp(pow(max(0.0, 1.0 - d * 1.7), 2.0) * 1.6 + max(0.0, 1.0 - max(q.x, q.y)) * smoothstep(0.05, 0.0, min(q.x, q.y)), 0.0, 1.0);
  } else if (vStock > 1.5) {
    // White hot at the front, and burning away behind.
    float t = vSpot.x * 0.5 + 0.5;
    c = mix(c, vec3(1.0, 0.98, 0.9), smoothstep(0.72, 1.0, t) * (1.0 - abs(vSpot.y) * 0.5));
    a *= t * t;
  } else {
    vec3 n = normalize(vNormal);
    vec3 eye = normalize(uRight * vSee.x + uUp * vSee.y + uAhead * vSee.z);
    bool back = dot(n, eye) > 0.0;
    if (back) n = -n;
    vec3 sun = normalize(vec3(-0.35, 0.3, 0.88));
    float light = dot(n, sun);
    // The side with no print on it is paler.
    if (back) c = mix(c, vec3(0.96, 0.96, 1.0), 0.18);
    c *= 0.84 + 0.26 * max(light, 0.0) + 0.16 * min(light, 0.0);
    // A flash as it turns through the light.
    c = mix(c, vec3(1.0), 0.75 * smoothstep(0.93, 0.995, dot(reflect(eye, n), sun)));
    // Cut edges catch a thin line of it.
    if (edge.y > 0.5 && edge.y < 1.5 && fwidth(vSpot.y) < 0.35) c *= back ? 0.82 : 1.12;
    c *= uTone;
  }
  c = clamp(c, 0.0, 1.0);
  color = vec4(floor(c * 31.0 + 0.5) / 31.0, a);
}`;

import type { Kit } from '../data/teams';
import { CENTER_Y } from '../sim/rink';
import { RINK } from '../data/tuning';
import { buildArena, CORNER, paintBoards, paintCrowd, paintIce, paintMesh, seatsAt } from './arena';
import type { ArenaMeshes } from './arena';
import type { Camera } from './camera';
import { Figures, MATERIALS, paletteOf } from './figure';
import type { Shape } from './figure';

/**
 * The 3D picture, drawn by the graphics card with no 3D library.
 *
 * It is drawn small, then a last pass adds dark outlines and scales it up with
 * hard pixels. That is what keeps the 16-bit look at any camera angle.
 */

const NEAR = 20;
const FAR = 3200;
const INK = 'vec3(0.055, 0.078, 0.149)';

/** Shared by everything placed in the world. `uFlip` mirrors it under the ice. */
const PLACE = `
uniform vec3 uAt, uRight, uUp, uAhead;
uniform vec2 uSpread;
uniform float uFlip;
vec3 see(vec3 p) {
  p.z *= uFlip;
  p -= uAt;
  return vec3(dot(p, uRight), dot(p, uUp), dot(p, uAhead));
}
vec4 show(vec3 v) {
  const float n = ${NEAR.toFixed(1)}, f = ${FAR.toFixed(1)};
  return vec4(v.xy / uSpread, (v.z * (f + n) - 2.0 * f * n) / (f - n), v.z);
}`;

const MESH_VS = `#version 300 es
layout(location=0) in vec3 aAt;
layout(location=1) in vec2 aUv;
layout(location=2) in vec4 aColor;
uniform float uHop, uTime;
uniform vec2 uShift;
out vec2 vUv;
out vec4 vColor;
${PLACE}
void main() {
  vec3 p = aAt;
  // Fans bob up and down in little groups.
  p.z += uHop * abs(sin(uTime * 8.0 + floor(aAt.x * 0.05) * 1.7 + floor(aAt.y * 0.05) * 2.3));
  vUv = aUv + uShift;
  vColor = aColor;
  gl_Position = show(see(p));
}`;

const MESH_FS = `#version 300 es
precision mediump float;
uniform sampler2D uImage;
uniform float uCut, uPlain;
in vec2 vUv;
in vec4 vColor;
out vec4 color;
void main() {
  vec4 c = uPlain > 0.5 ? vec4(1.0) : texture(uImage, vUv);
  if (c.a < uCut) discard;
  color = vec4(c.rgb * vColor.rgb, c.a * vColor.a);
}`;

/** Each ball is a flat square facing the camera, shaded to look round. */
const BALL_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 aBall;
layout(location=2) in float aMat;
uniform vec3 uSpot;
uniform vec2 uTurn, uLean;
uniform float uShadow, uSize;
uniform vec3 uColors[${MATERIALS}];
out vec2 vAt;
out vec3 vColor;
out vec2 vDeep;
${PLACE}
void main() {
  vec3 b = aBall.xyz * uSize;
  float r = aBall.w * uSize;
  vec3 p = uSpot + vec3(b.x * uTurn.x - b.y * uTurn.y, b.x * uTurn.y + b.y * uTurn.x, b.z);
  p.xy += uLean * b.z;
  vAt = aCorner;
  vColor = uColors[int(aMat)];
  if (uShadow > 0.5) {
    // Laid flat on the ice, away from the lights.
    p = vec3(p.xy + p.z * vec2(0.42, -0.3) + aCorner * r, 0.25);
    gl_Position = show(see(p));
    vDeep = vec2(1.0, 0.0);
    return;
  }
  vec3 v = see(p);
  vDeep = vec2(v.z, r);
  gl_Position = show(vec3(v.xy + aCorner * r, v.z));
}`;

const BALL_FS = `#version 300 es
precision highp float;
uniform float uShadow;
in vec2 vAt;
in vec3 vColor;
in vec2 vDeep;
out vec4 color;
void main() {
  float d = dot(vAt, vAt);
  if (d > 1.0) discard;
  if (uShadow > 0.5) {
    color = vec4(0.62, 0.75, 0.84, 0.0);
    gl_FragDepth = gl_FragCoord.z;
    return;
  }
  float h = sqrt(1.0 - d);
  const float n = ${NEAR.toFixed(1)}, f = ${FAR.toFixed(1)};
  float z = vDeep.x - h * vDeep.y;
  gl_FragDepth = ((f + n) / (f - n) - 2.0 * f * n / ((f - n) * z)) * 0.5 + 0.5;
  // Three flat tones, lit from the upper left.
  float lit = dot(vec3(vAt, h), vec3(-0.42, 0.62, 0.66));
  vec3 c = lit > 0.72 ? mix(vColor, vec3(1.0), 0.28) : lit > 0.18 ? vColor : mix(vColor, ${INK}, 0.38);
  color = vec4(c, 1.0);
}`;

/** Loose dots, and flat rings, discs and tiles on the ice. */
const QUAD_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
layout(location=1) in vec3 aAt;
layout(location=2) in vec4 aShape;
layout(location=3) in vec4 aColor;
out vec2 vAt;
out vec4 vColor;
flat out float vKind;
${PLACE}
void main() {
  vAt = aCorner;
  vColor = aColor;
  vKind = aShape.w;
  vec3 v;
  if (aShape.w < 0.5 || aShape.w > 3.5) v = see(aAt) + vec3(aCorner * aShape.xy, 0.0);
  else {
    vec2 c = aCorner * aShape.xy;
    float s = sin(aShape.z), k = cos(aShape.z);
    v = see(aAt + vec3(c.x * k - c.y * s, c.x * s + c.y * k, 0.0));
  }
  gl_Position = show(v);
}`;

const QUAD_FS = `#version 300 es
precision mediump float;
in vec2 vAt;
in vec4 vColor;
flat in float vKind;
out vec4 color;
void main() {
  float d = length(vAt);
  float a = vColor.a;
  // 0 square dot, 1 ring, 2 disc, 3 tile, 4 glow.
  if (vKind > 0.5 && vKind < 2.5 && d > 1.0) discard;
  if (vKind > 0.5 && vKind < 1.5 && d < 0.78) discard;
  if (vKind > 3.5) a *= max(0.0, 1.0 - d) * max(0.0, 1.0 - d);
  color = vec4(vColor.rgb, a);
}`;

const FINAL_VS = `#version 300 es
layout(location=0) in vec2 aCorner;
void main() { gl_Position = vec4(aCorner, 0.0, 1.0); }`;

const FINAL_FS = `#version 300 es
precision highp float;
uniform sampler2D uImage;
uniform highp sampler2D uDepth;
uniform vec4 uView;
out vec4 color;
float deep(ivec2 p) {
  const float n = ${NEAR.toFixed(1)}, f = ${FAR.toFixed(1)};
  return 2.0 * f * n / ((f + n) - (texelFetch(uDepth, p, 0).r * 2.0 - 1.0) * (f - n));
}
void main() {
  ivec2 size = textureSize(uImage, 0);
  ivec2 p = clamp(ivec2((gl_FragCoord.xy - uView.xy) / uView.zw * vec2(size)), ivec2(0), size - 1);
  vec4 me = texelFetch(uImage, p, 0);
  float d = deep(p);
  bool body = me.a > 0.5;
  vec3 c = me.rgb;
  for (int i = 0; i < 4; i++) {
    ivec2 q = clamp(p + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), ivec2(0), size - 1);
    vec4 other = texelFetch(uImage, q, 0);
    if (other.a < 0.5) continue;
    // Round the outside of a player, and where one part passes in front of another.
    float gap = d - deep(q);
    if (body ? gap > 4.2 : gap > -3.0) {
      c = mix(body ? me.rgb : other.rgb, ${INK}, 0.8);
      break;
    }
  }
  // Slightly darker towards the edges of the screen.
  vec2 e = (gl_FragCoord.xy - uView.xy) / uView.zw - 0.5;
  c *= 1.0 - dot(e, e) * 0.35;
  color = vec4(c, 1.0);
}`;

/** Small flat shapes, gathered afresh each frame. */
export class Quads {
  static readonly SIZE = 11;
  static readonly MAX = 420;
  readonly data = new Float32Array(Quads.SIZE * Quads.MAX);
  count = 0;

  private put(x: number, y: number, z: number, w: number, h: number, turn: number, kind: number, c: readonly number[], alpha: number): void {
    if (this.count >= Quads.MAX) return;
    this.data.set([x, y, z, w, h, turn, kind, c[0]!, c[1]!, c[2]!, alpha], this.count++ * Quads.SIZE);
  }

  dot(x: number, y: number, z: number, size: number, c: readonly number[], alpha: number): void {
    this.put(x, y, z, size, size, 0, 0, c, alpha);
  }

  ring(x: number, y: number, size: number, c: readonly number[], alpha: number): void {
    this.put(x, y, 0.5, size, size, 0, 1, c, alpha);
  }

  disc(x: number, y: number, size: number, c: readonly number[], alpha: number): void {
    this.put(x, y, 0.4, size, size, 0, 2, c, alpha);
  }

  tile(x: number, y: number, w: number, h: number, turn: number, c: readonly number[], alpha: number): void {
    this.put(x, y, 0.6, w, h, turn, 3, c, alpha);
  }

  glow(x: number, y: number, z: number, size: number, c: readonly number[], alpha: number): void {
    this.put(x, y, z, size, size, 0, 4, c, alpha);
  }
}

/** One player, or anything else made of balls. */
export interface Figure {
  shape: Shape;
  kit: 0 | 1;
  x: number;
  y: number;
  z: number;
  angle: number;
  leanX: number;
  leanY: number;
  size: number;
  /** Benches and the like cast no shadow on the ice. */
  onIce: boolean;
}

interface Program { id: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }
interface Shapes { vao: WebGLVertexArrayObject; count: number }

export class Stage {
  /** Turned off if the device can't keep up: reflections and shaped shadows. */
  fancy = true;
  readonly figures = new Figures();
  /** Marks on the ice, drawn under the players, and loose bits drawn over them. */
  readonly marks = new Quads();
  readonly bits = new Quads();
  private readonly list: Figure[] = [];
  private used = 0;
  private gl!: WebGL2RenderingContext;
  private meshes!: Record<keyof ArenaMeshes, Shapes>;
  private programs!: Record<'mesh' | 'ball' | 'quad' | 'final', Program>;
  private pictures!: Record<'ice' | 'boards' | 'fans' | 'mesh', WebGLTexture>;
  private balls!: WebGLVertexArrayObject;
  private ballData!: WebGLBuffer;
  private quadVao!: WebGLVertexArrayObject;
  private quadData!: WebGLBuffer;
  private cornerVao!: WebGLVertexArrayObject;
  private target!: WebGLFramebuffer;
  private image!: WebGLTexture;
  private depth!: WebGLTexture;
  private width = 0;
  private height = 0;
  private palettes: readonly Float32Array[] = [];
  private kits!: readonly [Kit, Kit];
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
      this.dress(this.kits);
      this.fit(this.width, this.height);
    });
  }

  /** False if this browser can't draw in 3D. */
  get works(): boolean {
    return this.gl !== undefined;
  }

  private build(): void {
    const { gl } = this;
    this.programs = {
      mesh: this.program(MESH_VS, MESH_FS), ball: this.program(BALL_VS, BALL_FS),
      quad: this.program(QUAD_VS, QUAD_FS), final: this.program(FINAL_VS, FINAL_FS),
    };
    const arena = buildArena();
    this.meshes = Object.fromEntries(Object.entries(arena).map(([name, mesh]) => {
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.data), gl.STATIC_DRAW);
      [[3, 0], [2, 3], [4, 5]].forEach(([n, from], i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, n!, gl.FLOAT, false, CORNER * 4, from! * 4);
      });
      return [name, { vao, count: mesh.data.length / CORNER }];
    })) as Record<keyof ArenaMeshes, Shapes>;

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

    this.pictures = { ice: this.picture(paintIce(), false), mesh: this.picture(paintMesh(), false), boards: gl.createTexture()!, fans: gl.createTexture()! };
    this.target = gl.createFramebuffer()!;
    this.image = gl.createTexture()!;
    this.depth = gl.createTexture()!;
    this.alive = true;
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

  private picture(canvas: HTMLCanvasElement, hard: boolean, into?: WebGLTexture): WebGLTexture {
    const { gl } = this;
    const texture = into ?? gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, hard ? gl.NEAREST_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, hard ? gl.NEAREST : gl.LINEAR);
    const smooth = gl.getExtension('EXT_texture_filter_anisotropic');
    if (smooth) gl.texParameteri(gl.TEXTURE_2D, smooth.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return texture;
  }

  /** Puts both teams' colours on the players, boards and fans. */
  dress(kits: readonly [Kit, Kit]): void {
    this.kits = kits;
    if (!this.works) return;
    this.palettes = kits.map(paletteOf);
    this.picture(paintBoards(kits), false, this.pictures.boards);
    this.picture(paintCrowd(kits), true, this.pictures.fans);
  }

  /** Sets how many pixels the 3D picture is made of. */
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
    plain(this.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.image, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0);
  }

  begin(): void {
    this.used = 0;
    this.marks.count = this.bits.count = 0;
  }

  add(shape: Shape, kit: 0 | 1, x: number, y: number, z: number, angle: number, leanX = 0, leanY = 0, size = 1, onIce = true): void {
    const f = (this.list[this.used++] ??= {} as Figure);
    f.shape = shape;
    f.kit = kit;
    f.x = x;
    f.y = y;
    f.z = z;
    f.angle = angle;
    f.leanX = leanX;
    f.leanY = leanY;
    f.size = size;
    f.onIce = onIce;
  }

  /** Draws everything added since `begin` into part of the canvas (x, y from the bottom left). */
  render(cam: Camera, time: number, cheer: number, box: readonly [number, number, number, number]): void {
    if (!this.works || !this.alive) return;
    const { gl, meshes, pictures } = this;
    for (const team of [0, 1] as const) {
      this.add(this.figures.bench, team, -22, CENTER_Y + (team === 0 ? 67 : -67), 0, 0, 0, 0, 1, false);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(0.03, 0.09, 0.11, 0);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // Mirrored copies first. The ice then covers them, not quite solidly.
    this.drawMesh(cam, meshes.under, {});
    if (this.fancy) {
      this.drawMesh(cam, meshes.boards, { image: pictures.boards, flip: -1 });
      this.drawBalls(cam, -1, false);
    }
    gl.enable(gl.BLEND);
    // Colour is mixed as usual. Alpha marks players, and scenery wipes it.
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ZERO);
    this.drawMesh(cam, meshes.solid, {});
    this.drawMesh(cam, meshes.boards, { image: pictures.boards });
    const fans = { image: pictures.fans, cut: 0.5, hop: cheer * 5, time, shift: cheer > 0.3 && Math.floor(time * 6) % 2 === 0 ? 0.25 : 0 };
    this.drawMesh(cam, meshes.fans, fans);
    // Leave out the seats at the near end if the camera has come down among them.
    if (cam.at[2] > seatsAt(cam.at[1] - RINK.height) + 30) {
      this.drawMesh(cam, meshes.nearSteps, {});
      this.drawMesh(cam, meshes.nearFans, fans);
    }
    gl.blendColor(0, 0, 0, this.fancy ? 0.87 : 1);
    gl.blendFuncSeparate(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA, gl.ZERO, gl.ZERO);
    this.drawMesh(cam, meshes.ice, { image: pictures.ice });

    // Shadows take the darker of two colours, so overlaps don't pile up.
    gl.depthMask(false);
    if (this.fancy) {
      gl.blendEquation(gl.MIN);
      this.drawBalls(cam, 1, true);
      gl.blendEquation(gl.FUNC_ADD);
    } else {
      for (let i = 0; i < this.used; i++) {
        const f = this.list[i]!;
        if (f.onIce) this.marks.disc(f.x + 3, f.y - 2, 10 * f.size, [0.08, 0.24, 0.33], 0.28);
      }
    }
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    this.drawQuads(cam, this.marks);
    gl.depthMask(true);

    gl.disable(gl.BLEND);
    this.drawBalls(cam, 1, false);

    gl.enable(gl.BLEND);
    gl.depthMask(false);
    this.drawMesh(cam, meshes.mesh, { image: pictures.mesh });
    this.drawMesh(cam, meshes.nearBoards, { image: pictures.boards });
    this.drawMesh(cam, meshes.glass, {});
    this.drawQuads(cam, this.bits);

    // Outlines, and up to full size.
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(...box);
    const { final } = this.programs;
    gl.useProgram(final.id);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.depth);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.image);
    gl.uniform1i(final.at('uImage'), 0);
    gl.uniform1i(final.at('uDepth'), 1);
    gl.uniform4f(final.at('uView'), ...box);
    gl.bindVertexArray(this.cornerVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE0);
  }

  private use(p: Program, cam: Camera, flip: number): void {
    const { gl } = this;
    gl.useProgram(p.id);
    gl.uniform3fv(p.at('uAt'), cam.at);
    gl.uniform3fv(p.at('uRight'), cam.right);
    gl.uniform3fv(p.at('uUp'), cam.up);
    gl.uniform3fv(p.at('uAhead'), cam.ahead);
    gl.uniform2f(p.at('uSpread'), cam.spreadX, cam.spreadY);
    gl.uniform1f(p.at('uFlip'), flip);
  }

  private drawMesh(cam: Camera, shapes: Shapes, o: { image?: WebGLTexture; flip?: number; cut?: number; hop?: number; time?: number; shift?: number }): void {
    const { gl } = this;
    const p = this.programs.mesh;
    this.use(p, cam, o.flip ?? 1);
    gl.uniform1f(p.at('uPlain'), o.image ? 0 : 1);
    gl.uniform1f(p.at('uCut'), o.cut ?? 0);
    gl.uniform1f(p.at('uHop'), o.hop ?? 0);
    gl.uniform1f(p.at('uTime'), o.time ?? 0);
    gl.uniform2f(p.at('uShift'), 0, o.shift ?? 0);
    gl.uniform1i(p.at('uImage'), 0);
    gl.bindTexture(gl.TEXTURE_2D, o.image ?? null);
    gl.bindVertexArray(shapes.vao);
    gl.drawArrays(gl.TRIANGLES, 0, shapes.count);
  }

  private drawBalls(cam: Camera, flip: number, shadow: boolean): void {
    const { gl } = this;
    const p = this.programs.ball;
    this.use(p, cam, flip);
    gl.uniform1f(p.at('uShadow'), shadow ? 1 : 0);
    gl.bindVertexArray(this.balls);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ballData);
    let kit = -1;
    for (let i = 0; i < this.used; i++) {
      const f = this.list[i]!;
      if (!f.onIce && (shadow || flip < 0)) continue;
      if (f.kit !== kit) gl.uniform3fv(p.at('uColors'), this.palettes[(kit = f.kit)]!);
      gl.uniform3f(p.at('uSpot'), f.x, f.y, f.z);
      gl.uniform2f(p.at('uTurn'), Math.cos(f.angle), Math.sin(f.angle));
      gl.uniform2f(p.at('uLean'), f.leanX, f.leanY);
      gl.uniform1f(p.at('uSize'), f.size);
      const from = f.shape.first * 20;
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 20, from);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 20, from + 16);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, f.shape.count);
    }
  }

  private drawQuads(cam: Camera, quads: Quads): void {
    const { gl } = this;
    if (!quads.count) return;
    this.use(this.programs.quad, cam, 1);
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadData);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, quads.data, 0, quads.count * Quads.SIZE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, quads.count);
  }
}

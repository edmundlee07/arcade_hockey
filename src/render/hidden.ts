import { M } from './body';

/** Directions to look out from a ball, evenly spread. */
const LOOKS = 60;
const LOOK = new Float32Array(LOOKS * 3);
for (let i = 0; i < LOOKS; i++) {
  const z = 1 - (2 * (i + 0.5)) / LOOKS;
  const r = Math.sqrt(1 - z * z);
  LOOK.set([r * Math.cos(i * 2.399963), r * Math.sin(i * 2.399963), z], i * 3);
}

/**
 * Leaves out the balls nobody can ever see, because others cover them on every
 * side: a hand inside its glove, or hips inside a sweater. That is about a
 * third of a skater, and less to draw in every frame. Balls are five numbers
 * each: a position, a radius and a material.
 */
export function withoutHidden(balls: ArrayLike<number>): number[] {
  const n = balls.length / 5;
  // From the skates up, so that each ball need only look at those near its height.
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => balls[a * 5 + 2]! - balls[b * 5 + 2]!);
  const xs = new Float32Array(n);
  const ys = new Float32Array(n);
  const zs = new Float32Array(n);
  const rs = new Float32Array(n);
  const ms = new Uint8Array(n);
  let widest = 0;
  for (let i = 0; i < n; i++) {
    const at = order[i]! * 5;
    xs[i] = balls[at]!;
    ys[i] = balls[at + 1]!;
    zs[i] = balls[at + 2]!;
    rs[i] = balls[at + 3]!;
    ms[i] = balls[at + 4]!;
    widest = Math.max(widest, rs[i]!);
  }
  const gone = new Uint8Array(n);
  const near = new Int32Array(n);
  const out: number[] = [];
  let lowest = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i]!;
    const y = ys[i]!;
    const z = zs[i]!;
    const r = rs[i]!;
    let count = 0;
    while (zs[lowest]! < z - widest * 2) lowest++;
    for (let j = lowest; j < n; j++) {
      const dz = zs[j]! - z;
      const far = rs[j]! + r;
      if (dz >= widest + r) break;
      const dx = xs[j]! - x;
      const dy = ys[j]! - y;
      if (dx * dx + dy * dy + dz * dz < far * far && j !== i && !gone[j] && ms[j] !== M.Visor) near[count++] = j;
    }
    let seen = false;
    for (let k = 0; k < LOOKS * 3 && !seen; k += 3) {
      const px = x + LOOK[k]! * r;
      const py = y + LOOK[k + 1]! * r;
      const pz = z + LOOK[k + 2]! * r;
      seen = true;
      for (let c = 0; c < count; c++) {
        const j = near[c]!;
        const dx = xs[j]! - px;
        const dy = ys[j]! - py;
        const dz = zs[j]! - pz;
        // Stripes stand only just proud, so another colour has to cover them well.
        const reach = rs[j]! - (ms[j] === ms[i] ? 0.02 : 0.2);
        if (dx * dx + dy * dy + dz * dz >= reach * reach) continue;
        seen = false;
        // Most likely covers the next one too, so try it first.
        near[c] = near[0]!;
        near[0] = j;
        break;
      }
    }
    if (!seen && ms[i] !== M.Visor) gone[i] = 1;
    else for (let v = order[i]! * 5, k = 0; k < 5; k++) out.push(balls[v + k]!);
  }
  return out;
}

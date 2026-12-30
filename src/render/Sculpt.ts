import * as THREE from 'three';

/**
 * A small sculpting kit for creatures made in code: lofted tubes that follow a curve and swell and
 * taper along it, and lumpy blobs. Every vertex gets a colour from a top-to-belly gradient plus a
 * little noise, so one flat-shaded material gives fur, bark or scales their light and dark sides.
 */
export type V3 = [number, number, number];

export interface Paint {
  /** colour on the upper side */
  top: number;
  /** colour on the underside (defaults to top) */
  bottom?: number;
  /** random brightness variation per vertex, 0..1 */
  jitter?: number;
  /** colour toward the end of a tube (t = 1); blends from top/bottom */
  tip?: number;
  /** how far along the tube the tip colour starts, 0..1 */
  tipFrom?: number;
}

const _c = new THREE.Color(), _a = new THREE.Color(), _b = new THREE.Color(), _t = new THREE.Color();
let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function paint(p: Paint, up: number, t: number, out: number[]) {
  _a.setHex(p.top); _b.setHex(p.bottom ?? p.top);
  _c.copy(_b).lerp(_a, THREE.MathUtils.clamp(up * 0.5 + 0.5, 0, 1));
  if (p.tip !== undefined) {
    const from = p.tipFrom ?? 0.6;
    if (t > from) { _t.setHex(p.tip); _c.lerp(_t, THREE.MathUtils.smoothstep(t, from, 1)); }
  }
  const j = (p.jitter ?? 0.06) * (rnd() - 0.5) * 2;
  out.push(THREE.MathUtils.clamp(_c.r * (1 + j), 0, 1), THREE.MathUtils.clamp(_c.g * (1 + j), 0, 1), THREE.MathUtils.clamp(_c.b * (1 + j), 0, 1));
}

function sample(arr: number[], t: number) {
  if (arr.length === 1) return arr[0];
  const f = t * (arr.length - 1), i = Math.min(arr.length - 2, Math.floor(f));
  return THREE.MathUtils.lerp(arr[i], arr[i + 1], f - i);
}

export interface TubeOpts {
  sides?: number;
  /** segments along the curve */
  segs?: number;
  /** cross-section stretch: [side-to-side, up-down] */
  squash?: [number, number];
  /** lumpiness, as a fraction of the radius */
  lumps?: number;
  cap?: boolean;
  /** rotate the cross-section (radians), for twisted horns and bark */
  twist?: number;
}

/** A tube along a smooth curve through `pts`, with radius sampled from `radii` along its length. */
export function tube(pts: V3[], radii: number[], p: Paint, o: TubeOpts = {}): THREE.BufferGeometry {
  const sides = o.sides ?? 7, segs = o.segs ?? Math.max(4, pts.length * 3);
  const [sx, sy] = o.squash ?? [1, 1];
  const curve = new THREE.CatmullRomCurve3(pts.map((v) => new THREE.Vector3(...v)), false, 'centripetal');
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), P = new THREE.Vector3();
  const upRef = new THREE.Vector3(0, 1, 0);
  let prevS: THREE.Vector3 | null = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    curve.getPointAt(t, P); curve.getTangentAt(t, T);
    // a side vector that does not flip: keep it close to the last one
    const ref = Math.abs(T.dot(upRef)) > 0.92 ? new THREE.Vector3(0, 0, 1) : upRef;
    S.crossVectors(T, ref).normalize();
    if (prevS && S.dot(prevS) < 0) S.negate();
    prevS = S.clone();
    N.crossVectors(S, T).normalize();
    const r = sample(radii, t);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + (o.twist ?? 0) * t;
      const lump = 1 + (o.lumps ?? 0) * (rnd() - 0.5) * 2;
      const cx = Math.cos(a) * r * sx * lump, cy = Math.sin(a) * r * sy * lump;
      const dx = S.x * cx + N.x * cy, dy = S.y * cx + N.y * cy, dz = S.z * cx + N.z * cy;
      pos.push(P.x + dx, P.y + dy, P.z + dz);
      // which way this vertex faces: up for lying tubes, backward for standing ones
      const len = Math.hypot(dx, dy, dz) || 1, ty = Math.abs(T.y);
      paint(p, (dy / len) * (1 - ty) - (dz / len) * ty, t, col);
    }
  }
  for (let i = 0; i < segs; i++) for (let k = 0; k < sides; k++) {
    const a = i * sides + k, b = i * sides + ((k + 1) % sides), c = a + sides, d = b + sides;
    idx.push(a, c, b, b, c, d);
  }
  if (o.cap !== false) {
    for (const end of [0, segs]) {
      const ci = pos.length / 3;
      const q = curve.getPointAt(end / segs);
      pos.push(q.x, q.y, q.z); paint(p, 0, end / segs, col);
      for (let k = 0; k < sides; k++) {
        const a = end * sides + k, b = end * sides + ((k + 1) % sides);
        if (end === 0) idx.push(ci, a, b); else idx.push(ci, b, a);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A lumpy ellipsoid. */
export function blob(r: V3, p: Paint, lumps = 0.12, detail = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const col: number[] = [];
  // the same displacement for vertices that share a position, so the surface stays closed
  const disp = new Map<string, number>();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let d = disp.get(key);
    if (d === undefined) { d = 1 + (rnd() - 0.5) * 2 * lumps; disp.set(key, d); }
    pos.setXYZ(i, x * r[0] * d, y * r[1] * d, z * r[2] * d);
    paint(p, y, 0, col);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** A cone pointing along +Y, painted. */
export function spike(r: number, h: number, p: Paint, sides = 5): THREE.BufferGeometry {
  return tube([[0, 0, 0], [0, h * 0.5, 0], [0, h, 0]], [r, r * 0.55, 0.002], p, { sides, segs: 3 });
}

/** Re-seed the kit so a creature looks the same every time it is built. */
export function reseed(s: number) { seed = Math.max(1, Math.floor(s) % 2147483646); }

/** The material every sculpted part shares within one creature. */
export function sculptMat() {
  return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
}

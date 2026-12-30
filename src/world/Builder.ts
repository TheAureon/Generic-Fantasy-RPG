import * as THREE from 'three';
import { mergeParts } from './Vegetation';
import type { Collision } from './Collision';
import { staticGeometry, type ModelName } from '../render/Assets';

export function prismGeo(len: number, width: number, height: number): THREE.BufferGeometry {
  const hx = len / 2, hw = width / 2;
  const A = [-hx, 0, -hw], B = [-hx, 0, hw], C = [-hx, height, 0];
  const D = [hx, 0, -hw], E = [hx, 0, hw], F = [hx, height, 0];
  // wound counter-clockwise seen from outside, so the faces point outwards
  const tris = [
    A, B, C, D, F, E, // ends
    B, F, C, B, E, F, // front slope
    A, F, D, A, C, F, // back slope
    A, E, B, A, D, E, // bottom
  ];
  const pos = new Float32Array(tris.flat());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

interface Frame { x: number; y: number; z: number; rot: number }

interface Part {
  geo: THREE.BufferGeometry;
  color: number;
  pos: [number, number, number];
  rot: [number, number, number];
  scale?: [number, number, number];
  surf?: number;
}

/** Surface kinds understood by the structure shader. */
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _up = new THREE.Vector3(0, 1, 0);
export const SURF = { plain: 0, stone: 1, wood: 2, roof: 3, plaster: 4 } as const;
const _hsl = { h: 0, s: 0, l: 0 };
const _c = new THREE.Color();
/** Guess what a block is made of from its colour: grey is stone, brown is wood, pale is plaster. */
export function surfFor(color: number): number {
  if (color < 0) return SURF.plain;
  _c.setHex(color).getHSL(_hsl);
  if (_hsl.l > 0.66 && _hsl.s < 0.55) return SURF.plaster;
  if (_hsl.s < 0.15 && _hsl.l > 0.17) return SURF.stone;
  if (_hsl.h > 0.025 && _hsl.h < 0.14 && _hsl.s > 0.16 && _hsl.l < 0.56 && _hsl.l > 0.08) return SURF.wood;
  return SURF.plain;
}

/** Window panes: dark glass by day, lamplight by night (Game drives the colour). */
export const WINDOW_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xffffff });
const WINDOW_COLORS = new Set([0xffd890]);

const STRUCT_GLSL = /* glsl */ `
varying vec3 vWPos;
varying float vSurf;
float sh21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float svn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sh21(i), sh21(i + vec2(1.0, 0.0)), f.x), mix(sh21(i + vec2(0.0, 1.0)), sh21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float surfDetail() {
  vec3 N = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
  vec3 a = abs(N);
  vec2 uv; float vert = 1.0;
  if (a.y > 0.75) { uv = vWPos.xz; vert = 0.0; }
  else if (a.x > a.z) uv = vWPos.zy; else uv = vWPos.xy;
  float k = floor(vSurf + 0.5);
  float m = 0.95 + 0.07 * svn(uv * 2.7) + 0.04 * svn(uv * 9.0);
  if (k == 1.0) {
    // dressed stone in running bond
    vec2 b = uv / vec2(0.95, 0.46);
    b.x += step(1.0, mod(floor(b.y), 2.0)) * 0.5;
    vec2 f = fract(b), id = floor(b);
    float edge = min(min(f.x, 1.0 - f.x) * 0.95, min(f.y, 1.0 - f.y) * 0.46);
    float mortar = smoothstep(0.012, 0.04, edge);
    float bevel = smoothstep(0.04, 0.09, edge);
    m *= mix(0.6, 1.0, mortar) * mix(0.93, 1.0, bevel) * (0.86 + 0.24 * sh21(id)) * (0.92 + 0.12 * svn(uv * 5.0));
  } else if (k == 2.0) {
    // boards with gaps and grain
    float across = vert > 0.5 ? uv.y : uv.x;
    float along = vert > 0.5 ? uv.x : uv.y;
    float b = across / 0.26;
    float id = floor(b), f = fract(b);
    float gap = smoothstep(0.0, 0.07, f) * smoothstep(1.0, 0.93, f);
    float seg = floor(along / 2.2 + sh21(vec2(id, 3.0)) * 3.0);
    float grain = svn(vec2(along * 0.9 + id * 7.0, across * 16.0));
    m *= mix(0.66, 1.0, gap) * (0.86 + 0.22 * sh21(vec2(id, seg))) * (0.9 + 0.14 * grain);
  } else if (k == 3.0) {
    // shingle / thatch courses running across the slope
    float r = vWPos.y / 0.3;
    float id = floor(r), f = fract(r);
    float h = (vWPos.x + vWPos.z) / 0.5 + id * 0.5;
    float course = smoothstep(0.0, 0.2, f);
    float split = smoothstep(0.0, 0.07, fract(h)) * smoothstep(1.0, 0.93, fract(h));
    m *= mix(0.66, 1.0, course) * mix(0.86, 1.0, split) * (0.86 + 0.24 * sh21(vec2(id, floor(h)))) * (0.9 + 0.14 * svn(vec2(h * 0.3, r * 2.0)));
  } else if (k == 4.0) {
    // limewash: soft blotches and a little dirt toward the bottom of each storey
    m = 0.9 + 0.09 * svn(uv * 1.2) + 0.05 * svn(uv * 6.0);
    m *= mix(0.88, 1.0, smoothstep(0.0, 0.9, fract(vWPos.y / 3.0 + 0.92)));
  }
  return m;
}
`;

let structMat: THREE.MeshLambertMaterial | null = null;
/** Shared material for merged structures: flat-shaded vertex colour plus procedural surface detail. */
export function structureMaterial(): THREE.MeshLambertMaterial {
  if (structMat) return structMat;
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float surf;\nvarying vec3 vWPos;\nvarying float vSurf;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vSurf = surf;',
    );
    sh.fragmentShader = STRUCT_GLSL + sh.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n  diffuseColor.rgb *= surfDetail();',
    );
  };
  m.customProgramCacheKey = () => 'structure_v1';
  structMat = m;
  return m;
}

/**
 * Collects primitive parts in local "frames" (building origins) and merges
 * them into a couple of big meshes. Also registers collision.
 */
export class Builder {
  private parts: Part[] = [];
  private glow: Part[] = [];
  private windows: Part[] = [];
  private frame: Frame = { x: 0, y: 0, z: 0, rot: 0 };
  private stack: Frame[] = [];
  /** footprints that block vegetation */
  footprints: { x: number; z: number; r: number }[] = [];

  constructor(public col: Collision) {}

  push(x: number, y: number, z: number, rot = 0) {
    this.stack.push(this.frame);
    const w = this.toWorld(x, y, z);
    this.frame = { x: w.x, y: w.y, z: w.z, rot: this.frame.rot + rot };
  }
  pop() {
    this.frame = this.stack.pop()!;
  }

  toWorld(lx: number, ly: number, lz: number): THREE.Vector3 {
    const f = this.frame;
    const c = Math.cos(f.rot), s = Math.sin(f.rot);
    return new THREE.Vector3(f.x + lx * c + lz * s, f.y + ly, f.z - lx * s + lz * c);
  }
  get rot() { return this.frame.rot; }

  add(geo: THREE.BufferGeometry, color: number, lx: number, ly: number, lz: number, rx = 0, ry = 0, rz = 0, glow = false, scale?: [number, number, number], surf = 0) {
    const w = this.toWorld(lx, ly, lz);
    const list = glow ? (WINDOW_COLORS.has(color) ? this.windows : this.glow) : this.parts;
    let rot: [number, number, number] = [rx, ry + this.frame.rot, rz];
    if ((rx || rz) && this.frame.rot) {
      // tilts are given in the local frame: turn the whole local rotation by the frame's heading
      _q.setFromAxisAngle(_up, this.frame.rot).multiply(_q2.setFromEuler(_e.set(rx, ry, rz)));
      _e.setFromQuaternion(_q);
      rot = [_e.x, _e.y, _e.z];
    }
    list.push({ geo, color, pos: [w.x, w.y, w.z], rot, scale, surf });
  }

  /** Box; collide: false | 'solid' | 'walk' */
  box(lx: number, ly: number, lz: number, w: number, h: number, d: number, color: number, collide: false | 'solid' | 'walk' = false, ry = 0, glow = false) {
    this.add(new THREE.BoxGeometry(w, h, d), color, lx, ly, lz, 0, ry, 0, glow, undefined, surfFor(color));
    if (collide) {
      const c = this.toWorld(lx, ly, lz);
      this.col.addBox(c.x, c.z, w, d, this.frame.rot + ry, c.y - h / 2, c.y + h / 2, collide === 'walk');
    }
  }

  cyl(lx: number, ly: number, lz: number, rt: number, rb: number, h: number, color: number, seg = 7, collide = false, glow = false) {
    this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, lx, ly, lz, 0, 0, 0, glow, undefined, surfFor(color));
    if (collide) {
      const c = this.toWorld(lx, ly, lz);
      this.col.addCircle(c.x, c.z, Math.max(rt, rb), c.y - h / 2, c.y + h / 2);
    }
  }

  cone(lx: number, ly: number, lz: number, r: number, h: number, color: number, seg = 6) {
    this.add(new THREE.ConeGeometry(r, h, seg), color, lx, ly, lz, 0, 0, 0, false, undefined, SURF.roof);
  }

  rock(lx: number, ly: number, lz: number, s: number, color = 0x7a7a7a, collide = true) {
    this.add(new THREE.IcosahedronGeometry(1, 0), color, lx, ly, lz, s, s * 2, 0, false, [s * 1.3, s, s * 1.1]);
    if (collide) {
      const c = this.toWorld(lx, ly, lz);
      this.col.addCircle(c.x, c.z, s * 1.2, c.y - s, c.y + s);
    }
  }

  roof(lx: number, ly: number, lz: number, len: number, width: number, h: number, color: number) {
    this.add(prismGeo(len, width, h), color, lx, ly, lz, 0, 0, 0, false, undefined, SURF.roof);
  }

  /** Merge a library model (keeps its own colours). Returns false if unavailable. */
  model(name: ModelName, lx: number, ly: number, lz: number, height: number, ry = 0, collide: false | 'solid' | 'walk' | 'circle' = false, colors?: Record<string, number>): boolean {
    const geo = staticGeometry(name, height, colors);
    if (!geo) return false;
    this.add(geo, -1, lx, ly, lz, 0, ry, 0);
    if (collide) {
      const c = this.toWorld(lx, ly, lz);
      const bb = geo.boundingBox!;
      const w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z;
      if (collide === 'circle') this.col.addCircle(c.x, c.z, Math.max(w, d) * 0.4, c.y - 1, c.y + height);
      else this.col.addBox(c.x, c.z, w * 0.9, d * 0.9, this.frame.rot + ry, c.y - 1, c.y + height, collide === 'walk');
    }
    return true;
  }

  footprint(lx: number, lz: number, r: number) {
    const w = this.toWorld(lx, 0, lz);
    this.footprints.push({ x: w.x, z: w.z, r });
  }

  build(): THREE.Group {
    const g = new THREE.Group();
    // merge in batches to keep frustum culling useful
    const batches = new Map<string, Part[]>();
    for (const p of this.parts) {
      const k = `${Math.floor(p.pos[0] / 120)},${Math.floor(p.pos[2] / 120)},${Math.floor(p.pos[1] / 150)}`;
      let arr = batches.get(k);
      if (!arr) { arr = []; batches.set(k, arr); }
      arr.push(p);
    }
    const m = structureMaterial();
    for (const arr of batches.values()) {
      const geo = mergeParts(arr);
      const mesh = new THREE.Mesh(geo, m);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    if (this.glow.length) {
      const geo = mergeParts(this.glow);
      const gm = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
      gm.name = 'glow';
      g.add(gm);
    }
    if (this.windows.length) {
      const wm = new THREE.Mesh(mergeParts(this.windows), WINDOW_MAT);
      wm.name = 'windows';
      g.add(wm);
    }
    this.parts = [];
    this.glow = [];
    this.windows = [];
    return g;
  }
}

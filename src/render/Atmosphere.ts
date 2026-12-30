import * as THREE from 'three';
import { roundTexture } from '../world/Sky';

/**
 * Aerial perspective for every built-in material: distance fog that thickens
 * smoothly (not a hard linear ramp), thins as you look up so far peaks keep
 * their shape, and glows warm towards the sun at dawn and dusk.
 *
 * The extra uniforms are plain objects shared by reference: three.js copies
 * non-vector uniform values by reference when it clones a material's uniforms,
 * so one update here reaches every compiled shader. Shaders that do not know
 * them read zeros, which is plain fog.
 */
export const ATMOS = {
  sunDir: { x: 0, y: 1, z: 0 },
  scatter: { r: 0, g: 0, b: 0 },
  /** x: how much fog thins when looking up (0..1), y: strength of the glow towards the sun */
  params: { x: 0, y: 0, z: 0 },
};

let installed = false;
export function installAtmosphere() {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  C.fog_pars_vertex = `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogRay;
#endif`;
  C.fog_vertex = `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif`;
  C.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogRay;
  uniform vec3 atmosSunDir;
  uniform vec3 atmosScatter;
  uniform vec3 atmosParams;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
  C.fog_fragment = `
#ifdef USE_FOG
  float fogDist = length( vFogRay );
  vec3 fogDir = vFogRay / max( fogDist, 0.0001 );
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogX = clamp( ( fogDist - fogNear ) / max( fogFar - fogNear, 1.0 ), 0.0, 1.0 );
    float fogFactor = ( 1.0 - exp( - fogX * fogX * 3.2 ) ) / ( 1.0 - exp( - 3.2 ) );
  #endif
  fogFactor *= mix( 1.0, exp( - max( fogDir.y, 0.0 ) * 5.0 ), atmosParams.x );
  float fogSun = pow( max( dot( fogDir, atmosSunDir ), 0.0 ), 5.0 ) * atmosParams.y;
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + atmosScatter * fogSun, fogFactor );
#endif`;
  const L = THREE.ShaderLib as unknown as Record<string, { uniforms: Record<string, THREE.IUniform> }>;
  for (const k of Object.keys(L)) {
    const u = L[k].uniforms;
    if (!u || !('fogColor' in u)) continue;
    u.atmosSunDir = { value: ATMOS.sunDir };
    u.atmosScatter = { value: ATMOS.scatter };
    u.atmosParams = { value: ATMOS.params };
  }
}

/**
 * Motes in the air round the camera: pollen drifting in sunlit meadows,
 * dust hanging in torchlit halls, and nothing much at night.
 */
export class Motes {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private seed: Float32Array;
  private mat: THREE.PointsMaterial;
  private readonly N = 420;
  private readonly R = 22;

  constructor(scene: THREE.Scene) {
    this.pos = new Float32Array(this.N * 3);
    this.seed = new Float32Array(this.N);
    for (let i = 0; i < this.N; i++) {
      this.pos[i * 3] = (Math.random() * 2 - 1) * this.R;
      this.pos[i * 3 + 1] = Math.random() * 8;
      this.pos[i * 3 + 2] = (Math.random() * 2 - 1) * this.R;
      this.seed[i] = Math.random() * 100;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.mat = new THREE.PointsMaterial({ size: 0.09, map: roundTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xfff2c8, opacity: 0.5, fog: true });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(dt: number, t: number, center: THREE.Vector3, daylight: number, indoor: boolean, weather: number, sunCol: THREE.Color) {
    const strength = indoor ? 0.55 : Math.max(0, daylight - 0.3) * (1 - weather) * 0.6;
    this.points.visible = strength > 0.02;
    if (!this.points.visible) return;
    this.mat.opacity = strength;
    if (indoor) this.mat.color.setRGB(1, 0.8, 0.55); else this.mat.color.copy(sunCol).lerp(new THREE.Color(1, 1, 0.9), 0.5);
    const R = this.R, p = this.pos;
    for (let i = 0; i < this.N; i++) {
      const s = this.seed[i];
      p[i * 3] += (Math.sin(t * 0.3 + s) * 0.25 + 0.12) * dt;
      p[i * 3 + 1] += Math.sin(t * 0.5 + s * 1.7) * 0.12 * dt;
      p[i * 3 + 2] += Math.cos(t * 0.27 + s * 0.6) * 0.25 * dt;
      // wrap round the camera so the cloud travels with you
      for (const a of [0, 2]) {
        const c = a ? center.z : center.x;
        const d = p[i * 3 + a] - c + R;
        p[i * 3 + a] = c - R + (((d % (2 * R)) + 2 * R) % (2 * R));
      }
      const dy = p[i * 3 + 1] - center.y + 2;
      p[i * 3 + 1] = center.y - 2 + (((dy % 9) + 9) % 9);
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}

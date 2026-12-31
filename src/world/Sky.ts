import * as THREE from 'three';
import { clamp, lerp, smoothstep, RNG } from '../core/math';
import { mat, sphereGeo } from '../render/Materials';
import { WATER_LEVEL } from '../data/world';
import { windStrength } from '../render/Wind';

const C = (h: number) => new THREE.Color(h);

// key colours through the day: [hour, zenith, horizon, fog]
const KEYS: [number, THREE.Color, THREE.Color, THREE.Color][] = [
  [0, C(0x060a18), C(0x121c34), C(0x0c1224)],
  [4.4, C(0x0a1230), C(0x1c2646), C(0x161e34)],
  [5.5, C(0x3a4a70), C(0xc8907c), C(0x8a7a84)],
  [6.6, C(0x5470a0), C(0xe0b494), C(0xb4a49c)],
  [8.2, C(0x4e72a6), C(0xb4c4d2), C(0xa6b6c6)],
  [12, C(0x456ca6), C(0xaec2d4), C(0xa2b4c8)],
  [16.5, C(0x4e70a2), C(0xbcc6d0), C(0xaeb8c4)],
  [18.4, C(0x52628e), C(0xe8b080), C(0xc0a088)],
  [19.4, C(0x34385e), C(0xd07450), C(0x8a5a58)],
  [20.4, C(0x141a38), C(0x3a2c4c), C(0x221e36)],
  [21.4, C(0x080c1c), C(0x161e36), C(0x0e1428)],
  [24, C(0x060a18), C(0x121c34), C(0x0c1224)],
];
/** sunrise and sunset: a long summer day */
const RISE = 5.5, SET = 19.5;

export class Sky {
  readonly group = new THREE.Group();
  readonly sun = new THREE.DirectionalLight(0xffffff, 2);
  readonly hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a5a30, 0.9);
  readonly ambient = new THREE.AmbientLight(0x404860, 0.25);
  private dome: THREE.Mesh;
  private domeMat: THREE.ShaderMaterial;
  private sunMesh: THREE.Mesh;
  private moonMesh: THREE.Mesh;
  private stars: THREE.Points;
  private clouds = new THREE.Group();
  zenith = new THREE.Color();
  horizon = new THREE.Color();
  fogColor = new THREE.Color();
  daylight = 1; // 0 night .. 1 day
  /** 0 at midday and night, up to 1 when the sun is low and gold */
  warmth = 0;
  sunDir = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 0.9, 0.7) },
        sunVis: { value: 1 }, glowCol: { value: new THREE.Color(1, 0.6, 0.3) },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; } `,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 glowCol; uniform float sunVis; varying vec3 vP;
        void main(){
          vec3 d = normalize(vP);
          float h = smoothstep(0.0, 0.6, d.y);
          vec3 col = mix(bottom, top, pow(h, 0.8));
          float s = max(dot(d, sunDir), 0.0);
          // warm horizon glow around the sun at dawn / dusk
          float horizon = 1.0 - smoothstep(0.0, 0.35, abs(d.y));
          col += glowCol * pow(s, 4.0) * horizon * 0.55 * sunVis;
          col += sunCol * (pow(s, 12.0) * 0.25 + pow(s, 180.0) * 0.8) * sunVis;
          col += sunCol * smoothstep(0.9992, 0.9996, s) * 6.0 * sunVis;
          // below the horizon fade to the fog colour
          col = mix(col, bottom, smoothstep(0.0, -0.1, d.y));
          gl_FragColor = vec4(col, 1.0);
        } `,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), this.domeMat);
    // drawn last of the solid things, at the far plane, so sky hidden by land is not shaded
    this.dome.renderOrder = 10;
    this.dome.frustumCulled = false;
    this.group.add(this.dome);

    this.sunMesh = new THREE.Mesh(sphereGeo(30, 1), new THREE.MeshBasicMaterial({ color: 0xfff0c0, fog: false }));
    this.moonMesh = new THREE.Mesh(sphereGeo(20, 1), new THREE.MeshBasicMaterial({ color: 0xd8e0f0, fog: false }));
    this.group.add(this.sunMesh, this.moonMesh);

    const rng = new RNG(99);
    const sp: number[] = [];
    for (let i = 0; i < 1500; i++) {
      const u = rng.next() * 2 - 1, th = rng.next() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      if (u < 0.05) continue;
      sp.push(Math.cos(th) * r * 850, u * 850, Math.sin(th) * r * 850);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    this.group.add(this.stars);

    // clouds
    const cm = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0x606070 });
    for (let i = 0; i < 64; i++) {
      const cl = new THREE.Group();
      const n = rng.int(3, 6);
      for (let k = 0; k < n; k++) {
        const b = new THREE.Mesh(sphereGeo(rng.range(14, 26), 0), cm);
        b.position.set(k * 16 - n * 8, rng.range(-3, 5), rng.range(-8, 8));
        b.scale.y = 0.45;
        cl.add(b);
      }
      cl.position.set(rng.range(-800, 800), rng.range(200, 260), rng.range(-800, 800));
      cl.userData.speed = rng.range(1.5, 4);
      this.clouds.add(cl);
    }
    scene.add(this.clouds);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 500;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target, this.hemi, this.ambient, this.group);
  }

  /** fade the sky toward the fog colour: fog banks, blizzards and heavy rain close it in */
  veil(col: THREE.Color, k: number) {
    const u = this.domeMat.uniforms;
    u.top.value.lerp(col, k * 0.8);
    u.bottom.value.lerp(col, k);
    u.sunVis.value *= 1 - k;
    (this.stars.material as THREE.PointsMaterial).opacity *= 1 - k;
  }

  setShadowQuality(size: number) {
    if (this.sun.shadow.mapSize.x === size) return;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
  }

  /** how much cloud covers the sky, 0..1 */
  cover = 0;

  update(hours: number, center: THREE.Vector3, dt: number, weather: number, indoor: boolean, cosy = false) {
    this.cover = weather;
    // interpolate colours
    let i = 0;
    while (i < KEYS.length - 2 && hours >= KEYS[i + 1][0]) i++;
    const a = KEYS[i], b = KEYS[i + 1];
    const t = clamp((hours - a[0]) / (b[0] - a[0]), 0, 1);
    this.zenith.copy(a[1]).lerp(b[1], t);
    this.horizon.copy(a[2]).lerp(b[2], t);
    this.fogColor.copy(a[3]).lerp(b[3], t);
    // overcast desaturates
    const grey = new THREE.Color(0x8890a0).multiplyScalar(0.4 + 0.6 * this.daylight);
    this.zenith.lerp(grey, weather * 0.7);
    this.horizon.lerp(grey, weather * 0.6);
    this.fogColor.lerp(grey, weather * 0.6);
    this.domeMat.uniforms.top.value.copy(this.zenith);
    this.domeMat.uniforms.bottom.value.copy(this.horizon);

    const dayLen = SET - RISE;
    const ang = hours >= RISE && hours < SET ? Math.PI * (hours - RISE) / dayLen : Math.PI + Math.PI * (((hours - SET) % 24 + 24) % 24) / (24 - dayLen);
    this.sunDir.set(Math.cos(ang), Math.sin(ang), 0.35).normalize();
    const sunUp = this.sunDir.y;
    this.daylight = smoothstep(-0.12, 0.25, sunUp);
    this.dome.position.copy(center);
    this.stars.position.copy(center);
    this.stars.rotation.z = ang * 0.2;
    (this.stars.material as THREE.PointsMaterial).opacity = smoothstep(0.35, 0.02, this.daylight) * (1 - weather);
    this.sunMesh.position.copy(center).addScaledVector(this.sunDir, 800);
    this.moonMesh.position.copy(center).addScaledVector(this.sunDir, -800);
    this.sunMesh.visible = false;
    const u = this.domeMat.uniforms;
    u.sunDir.value.copy(this.sunDir);
    u.sunVis.value = (1 - weather * 0.85) * smoothstep(-0.12, 0.02, sunUp);
    const dusk = smoothstep(0.45, 0.0, Math.abs(sunUp));
    u.sunCol.value.setRGB(1, lerp(0.92, 0.6, dusk), lerp(0.75, 0.35, dusk));
    u.glowCol.value.setRGB(1, lerp(0.75, 0.45, dusk), lerp(0.5, 0.25, dusk)).multiplyScalar(0.4 + dusk);
    this.moonMesh.visible = sunUp < 0.1 && weather < 0.8;

    // light from sun by day, moon by night
    const lightDir = sunUp > -0.05 ? this.sunDir : _tmp.copy(this.sunDir).negate();
    this.sun.position.copy(center).addScaledVector(lightDir, 200);
    this.sun.target.position.copy(center);
    const dayI = lerp(0.35, 2.0, this.daylight) * (1 - weather * 0.72);
    this.sun.intensity = indoor ? 0 : dayI;
    const warm = smoothstep(0.5, 0.04, Math.abs(sunUp));
    this.sun.color.setRGB(1, lerp(0.97, 0.66, warm), lerp(0.92, 0.4, warm));
    this.warmth = warm * this.daylight;
    if (this.daylight < 0.3) this.sun.color.lerp(_moonC, 1 - this.daylight / 0.3);
    this.hemi.intensity = indoor ? 0.45 : lerp(0.55, 0.95, this.daylight) * (1 - weather * 0.25);
    this.hemi.color.copy(this.zenith).lerp(_white, 0.55).lerp(this.horizon, this.warmth * 0.35);
    this.hemi.groundColor.setRGB(0.42, 0.38, 0.28).multiplyScalar(0.4 + this.daylight * 0.6);
    if (indoor && cosy) { this.hemi.color.setRGB(0.62, 0.52, 0.42); this.hemi.groundColor.setRGB(0.3, 0.22, 0.14); this.ambient.color.setRGB(0.6, 0.5, 0.4); }
    else if (indoor) { this.hemi.color.setRGB(0.35, 0.4, 0.55); this.hemi.groundColor.setRGB(0.25, 0.18, 0.12); this.ambient.color.setRGB(0.4, 0.45, 0.6); }
    else this.ambient.color.setHex(0x3a4a78);
    this.ambient.intensity = indoor ? 0.3 : lerp(0.6, 0.12, this.daylight);
    this.group.visible = !indoor;
    this.clouds.visible = !indoor;

    // a front brings more cloud: the extra banks only show as the sky closes over
    const shown = 22 + Math.round(42 * weather);
    this.clouds.children.forEach((cl, i) => { cl.visible = i < shown; });
    for (const cl of this.clouds.children) {
      cl.position.x += cl.userData.speed * dt;
      if (cl.position.x > center.x + 900) cl.position.x -= 1800;
      if (cl.position.x < center.x - 900) cl.position.x += 1800;
    }
    const cm = (this.clouds.children[0]?.children[0] as THREE.Mesh | undefined)?.material as THREE.MeshLambertMaterial | undefined;
    if (cm) {
      cm.color.setRGB(1, 1, 1).lerp(_cloudGrey, weather * 0.8);
      // self-lit so undersides stay soft; tinted by the horizon (pink at dusk, dark at night)
      cm.emissive.copy(this.horizon).multiplyScalar(0.55 + this.daylight * 0.25);
    }
  }
}

const _tmp = new THREE.Vector3();
const _moonC = new THREE.Color(0x8098d0);
const _white = new THREE.Color(0xffffff);
const _cloudGrey = new THREE.Color(0x606878);

export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'storm' | 'fog';
const KINDS: Record<WeatherKind, { precip: number; cloud: number; fog: number; wind: number; w: number }> = {
  clear: { precip: 0, cloud: 0.05, fog: 0, wind: 0.25, w: 0.38 },
  cloudy: { precip: 0, cloud: 0.65, fog: 0.05, wind: 0.45, w: 0.22 },
  rain: { precip: 0.6, cloud: 0.85, fog: 0.2, wind: 0.5, w: 0.18 },
  storm: { precip: 1, cloud: 1, fog: 0.3, wind: 1, w: 0.1 },
  fog: { precip: 0, cloud: 0.35, fog: 1, wind: 0.08, w: 0.12 },
};

/**
 * Weather fronts: clear skies, cloud, rain, thunderstorms and fog banks; in the
 * north the same fronts bring snow and blizzards. Draws rain (slanted by the
 * wind) with splashes on the ground, snow, and lightning bolts.
 */
export class Weather {
  kind: WeatherKind = 'clear';
  /** precipitation 0..1 (kept as `intensity` for older callers) */
  intensity = 0;
  cloud = 0;
  fog = 0;
  wind = 0.25;
  snow = false;
  /** where the wind blows to, on the ground plane */
  windDir = new THREE.Vector2(1, 0.3).normalize();
  private timer = 0;
  private rain: THREE.LineSegments;
  private flakes: THREE.Points;
  private splash: THREE.Points;
  private rainPos: Float32Array;
  private flakePos: Float32Array;
  private splashPos: Float32Array;
  private splashLife: Float32Array;
  private readonly R = 40;
  private readonly NR = 4000;
  private readonly NS = 260;
  private rng = new RNG(5);
  private bolt: THREE.Mesh | null = null;
  private boltLife = 0;
  private boltMat = new THREE.MeshBasicMaterial({ color: 0xe8eeff, fog: false, transparent: true, depthWrite: false });
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const n = this.NR;
    this.rainPos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = this.rng.range(-this.R, this.R), y = this.rng.range(-20, 30), z = this.rng.range(-this.R, this.R);
      this.rainPos.set([x, y, z, x, y - 0.9, z], i * 6);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xa8bcd0, transparent: true, opacity: 0.5 }));
    this.rain.frustumCulled = false;
    const m = 4000;
    this.flakePos = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) this.flakePos.set([this.rng.range(-this.R, this.R), this.rng.range(-20, 30), this.rng.range(-this.R, this.R)], i * 3);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(this.flakePos, 3));
    this.flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, map: roundTexture(), alphaTest: 0.05, transparent: true, opacity: 0.9, depthWrite: false }));
    this.flakes.frustumCulled = false;
    this.splashPos = new Float32Array(this.NS * 3);
    this.splashLife = new Float32Array(this.NS).map(() => this.rng.next());
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.splashPos, 3));
    this.splash = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xd8e4f0, size: 0.14, map: roundTexture(), transparent: true, opacity: 0.6, depthWrite: false }));
    this.splash.frustumCulled = false;
    scene.add(this.rain, this.flakes, this.splash);
  }

  /** what the player would call it */
  get label(): string {
    if (this.snow) return this.kind === 'storm' ? 'Blizzard' : this.kind === 'rain' ? 'Snow' : this.kind === 'fog' ? 'Freezing fog' : this.kind === 'cloudy' ? 'Overcast' : 'Clear';
    return { clear: 'Clear', cloudy: 'Overcast', rain: 'Rain', storm: 'Thunderstorm', fog: 'Fog' }[this.kind];
  }
  get target() { return KINDS[this.kind].precip; }

  /** switch weather now; `snap` skips the slow blend */
  set(kind: WeatherKind, snap = false, hours = 3) {
    this.kind = kind;
    this.timer = hours * 3600;
    if (snap) { const k = KINDS[kind]; this.intensity = k.precip; this.cloud = k.cloud; this.fog = k.fog; this.wind = k.wind; }
  }

  serialize() {
    return { kind: this.kind, timer: this.timer, intensity: this.intensity, cloud: this.cloud, fog: this.fog, wind: this.wind };
  }
  load(d?: { kind: WeatherKind; timer: number; intensity: number; cloud: number; fog: number; wind: number }) {
    if (!d || !(d.kind in KINDS)) return;
    this.kind = d.kind; this.timer = d.timer;
    this.intensity = d.intensity; this.cloud = d.cloud; this.fog = d.fog; this.wind = d.wind;
  }

  private pick(hours: number) {
    const weights = (Object.keys(KINDS) as WeatherKind[]).map((k) => KINDS[k].w * (k === 'fog' ? (hours > 3 && hours < 9 ? 3 : 0.4) : 1) * (k === this.kind ? 0.6 : 1));
    let r = this.rng.next() * weights.reduce((a, b) => a + b, 0);
    let k = 0;
    while (r > weights[k]) { r -= weights[k]; k++; }
    this.set((Object.keys(KINDS) as WeatherKind[])[k], false, this.rng.range(1.5, 5));
  }

  /** a lightning bolt `dist` (0 near .. 1 far) away, somewhere round the camera */
  strike(dist: number, center: THREE.Vector3, groundAt: (x: number, z: number) => number, facing?: number) {
    if (this.bolt) { this.scene.remove(this.bolt); this.bolt.geometry.dispose(); }
    // half the bolts fall somewhere ahead of you, where you can see them
    const a = facing !== undefined && this.rng.chance(0.6) ? facing + this.rng.range(-0.6, 0.6) : this.rng.range(0, Math.PI * 2), r = 120 + dist * 380;
    const gx = center.x + Math.cos(a) * r, gz = center.z + Math.sin(a) * r, gy = groundAt(gx, gz);
    const parts: THREE.BufferGeometry[] = [];
    const seg = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w: number) => {
      const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
      const g = new THREE.BoxGeometry(w, len, w);
      const m = new THREE.Matrix4().lookAt(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1), new THREE.Vector3(0, 0, 1));
      g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      g.applyMatrix4(m);
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      parts.push(g);
    };
    const walk = (x: number, y: number, z: number, yEnd: number, w: number, depth: number) => {
      while (y > yEnd) {
        const nx = x + this.rng.range(-9, 9), nz = z + this.rng.range(-9, 9), ny = y - this.rng.range(10, 22);
        seg(x, y, z, nx, Math.max(ny, yEnd), nz, w);
        if (depth < 2 && this.rng.chance(0.18)) walk(nx, ny, nz, ny - this.rng.range(25, 60), w * 0.55, depth + 1);
        x = nx; y = ny; z = nz;
      }
    };
    walk(gx + this.rng.range(-20, 20), gy + 230, gz + this.rng.range(-20, 20), gy, 1.6, 0);
    const geo = mergeGeos(parts);
    parts.forEach((p) => p.dispose());
    this.bolt = new THREE.Mesh(geo, this.boltMat);
    this.bolt.frustumCulled = false;
    this.scene.add(this.bolt);
    this.boltLife = 0.35;
  }

  update(dt: number, gameDt: number, center: THREE.Vector3, snowBiome: number, indoor: boolean, hours = 12, groundAt?: (x: number, z: number) => number) {
    this.timer -= gameDt;
    if (this.timer <= 0) this.pick(hours);
    const k = KINDS[this.kind], blend = Math.min(1, dt * 0.15);
    this.intensity += (k.precip - this.intensity) * blend;
    this.cloud += (k.cloud - this.cloud) * blend;
    this.fog += (k.fog - this.fog) * blend;
    this.wind += (k.wind - this.wind) * blend;
    const t = performance.now() * 0.001;
    this.windDir.set(Math.cos(t * 0.02) + 0.6, Math.sin(t * 0.017) * 0.6 + 0.3).normalize();
    windStrength.value = 0.5 + this.wind * 2.2;
    this.snow = snowBiome > 0.45;
    const vis = indoor ? 0 : this.intensity;
    this.rain.visible = !this.snow && vis > 0.02;
    this.flakes.visible = this.snow && vis > 0.02;
    this.splash.visible = this.rain.visible && !!groundAt;
    (this.rain.material as THREE.LineBasicMaterial).opacity = 0.35 + 0.25 * vis;
    (this.flakes.material as THREE.PointsMaterial).opacity = 0.9 * Math.min(1, vis * 1.5);
    (this.splash.material as THREE.PointsMaterial).opacity = 0.7 * vis;
    const R = this.R;
    const wx = this.windDir.x * this.wind, wz = this.windDir.y * this.wind;
    if (this.rain.visible) {
      this.rain.position.set(center.x, center.y, center.z);
      this.rain.geometry.setDrawRange(0, Math.floor(this.NR * Math.min(1, vis * 1.1)) * 2);
      const p = this.rainPos;
      const fall = 26 + this.wind * 6, drift = 9;
      const len = 0.9 + this.wind * 0.4;
      for (let i = 0; i < p.length; i += 6) {
        p[i] += wx * drift * dt; p[i + 2] += wz * drift * dt; p[i + 1] -= fall * dt;
        if (p[i + 1] < -20) p[i + 1] += 50;
        if (p[i] > R) p[i] -= 2 * R; else if (p[i] < -R) p[i] += 2 * R;
        if (p[i + 2] > R) p[i + 2] -= 2 * R; else if (p[i + 2] < -R) p[i + 2] += 2 * R;
        // the streak trails back up along its slant
        p[i + 3] = p[i] - wx * len * 0.35; p[i + 4] = p[i + 1] - len; p[i + 5] = p[i + 2] - wz * len * 0.35;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    if (this.splash.visible && groundAt) {
      const sp = this.splashPos, life = this.splashLife;
      for (let i = 0; i < this.NS; i++) {
        life[i] -= dt * 3.5;
        if (life[i] <= 0) {
          life[i] += 1;
          const x = center.x + this.rng.range(-16, 16), z = center.z + this.rng.range(-16, 16);
          sp[i * 3] = x; sp[i * 3 + 2] = z; sp[i * 3 + 1] = groundAt(x, z) + 0.05;
        }
        sp[i * 3 + 1] += dt * 0.6;
      }
      this.splash.geometry.attributes.position.needsUpdate = true;
    }
    if (this.flakes.visible) {
      this.flakes.position.set(center.x, center.y, center.z);
      const blizzard = this.kind === 'storm';
      (this.flakes.material as THREE.PointsMaterial).size = blizzard ? 0.16 : 0.12;
      this.flakes.geometry.setDrawRange(0, Math.floor(4000 * Math.min(1, 0.35 + vis * 0.65)));
      const p = this.flakePos;
      const fall = blizzard ? 4.5 : 2.2, drift = blizzard ? 14 : 2.5;
      for (let i = 0; i < p.length; i += 3) {
        p[i + 1] -= fall * dt;
        p[i] += (Math.sin(t + i) * 0.6 + wx * drift) * dt;
        p[i + 2] += (Math.cos(t * 0.7 + i) * 0.4 + wz * drift) * dt;
        if (p[i + 1] < -20) p[i + 1] += 50;
        if (p[i] > R) p[i] -= 2 * R; else if (p[i] < -R) p[i] += 2 * R;
        if (p[i + 2] > R) p[i + 2] -= 2 * R; else if (p[i + 2] < -R) p[i + 2] += 2 * R;
      }
      this.flakes.geometry.attributes.position.needsUpdate = true;
    }
    if (this.bolt) {
      this.boltLife -= dt;
      this.boltMat.opacity = this.boltLife > 0 ? (Math.sin(this.boltLife * 90) > -0.3 ? 1 : 0.2) : 0;
      if (this.boltLife <= 0) { this.scene.remove(this.bolt); this.bolt.geometry.dispose(); this.bolt = null; }
    }
  }
}

function mergeGeos(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let n = 0;
  for (const g of list) n += (g.index ? g.index.count : g.attributes.position.count);
  const pos = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    const src = g.index ? g.toNonIndexed() : g;
    pos.set(src.attributes.position.array as Float32Array, o);
    o += src.attributes.position.array.length;
    if (src !== g) src.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return out;
}

let _round: THREE.Texture | null = null;
export function roundTexture(): THREE.Texture {
  if (_round) return _round;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.45, 'rgba(255,255,255,0.8)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  _round = new THREE.CanvasTexture(c);
  return _round;
}

/** tiles along each side of the water sheet */
const TILES = 10;

/** Animated low-poly water with depth colour, shoreline foam and sparkles. */
export class Water {
  /** the sheet of water, cut into tiles so that tiles out of view or wholly under the land are not drawn */
  mesh = new THREE.Group();
  private tiles: THREE.Mesh[] = [];
  private uniforms = {
    uTime: { value: 0 },
    uHeight: { value: null as THREE.Texture | null },
    uWorld: { value: 800 },
    uDeep: { value: new THREE.Color(0x163a48) },
    uShallow: { value: new THREE.Color(0x4e8a86) },
    uDay: { value: 1 },
    uZenith: { value: new THREE.Color(0x456ca6) },
    uHorizon: { value: new THREE.Color(0xaec2d4) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
    uSunVis: { value: 1 },
    uRain: { value: 0 },
    uWind: { value: 0.3 },
  };
  constructor(scene: THREE.Scene, private size: number, heightTex: THREE.Texture, worldHalf: number, private anyBelow: (x0: number, z0: number, x1: number, z1: number, y: number) => boolean) {
    this.uniforms.uHeight.value = heightTex;
    this.uniforms.uWorld.value = worldHalf;
    const m = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 1, shininess: 60, specular: 0x404850 });
    const WAVES = `
      float wv(vec2 p, float t, float k) {
        return (sin(p.x*0.22 + t*1.1)*0.11 + cos(p.y*0.27 + t*0.85)*0.11 + sin((p.x+p.y)*0.6 + t*2.2)*0.035) * k;
      }
      vec2 wvGrad(vec2 p, float t, float k) {
        float c3 = cos((p.x+p.y)*0.6 + t*2.2)*0.035*0.6;
        return vec2(cos(p.x*0.22 + t*1.1)*0.11*0.22 + c3, -sin(p.y*0.27 + t*0.85)*0.11*0.27 + c3) * k;
      }
      float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = 'uniform float uTime;\nuniform float uWind;\nvarying vec3 vWP;\n' + WAVES + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wp = modelMatrix * vec4(transformed, 1.0);
         transformed.y += wv(wp.xz, uTime, 0.6 + uWind);
         vWP = wp.xyz;`,
      );
      sh.fragmentShader = `uniform float uTime;\nuniform sampler2D uHeight;\nuniform float uWorld;\nuniform vec3 uDeep;\nuniform vec3 uShallow;\nuniform float uDay;
        uniform vec3 uZenith;\nuniform vec3 uHorizon;\nuniform vec3 uSunDir;\nuniform vec3 uSunCol;\nuniform float uSunVis;\nuniform float uRain;\nuniform float uWind;\nvarying vec3 vWP;\n` + WAVES + sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec2 huv = (vWP.xz + uWorld) / (2.0 * uWorld);
         float ground = texture2D(uHeight, huv).r;
         float depth = max(0.0, vWP.y - ground);
         float dk = smoothstep(0.0, 6.0, depth);
         diffuseColor.rgb = mix(uShallow, uDeep, dk);
         // sunlight dancing on the bed in the shallows
         float cst = sin(vWP.x*1.7 + sin(vWP.z*1.3 + uTime)*1.5 + uTime*0.9) * sin(vWP.z*1.9 + sin(vWP.x*1.1 - uTime*0.8)*1.5);
         diffuseColor.rgb += vec3(0.1, 0.13, 0.1) * smoothstep(0.55, 1.0, cst) * (1.0 - smoothstep(0.3, 2.5, depth)) * uDay;
         // foam: a soft broken line where the water meets the shore
         float n = sin(vWP.x*1.3 + uTime*0.7) * sin(vWP.z*1.1 - uTime*0.5) * 0.5 + 0.5;
         float lap = 0.5 + 0.5 * sin(uTime * 1.4 + vWP.x * 0.15 + vWP.z * 0.11);
         float foam = (1.0 - smoothstep(0.0, 0.22 + lap * 0.25, depth)) * (0.55 + 0.45 * n);
         foam += (1.0 - smoothstep(0.0, 0.08, abs(depth - 0.45 - lap * 0.35))) * 0.35 * n;
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.96), clamp(foam, 0.0, 1.0) * 0.8);
         diffuseColor.a = mix(0.45, 0.94, smoothstep(0.0, 3.0, depth)) + foam * 0.4;`,
      ).replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
         // wave normal, small ripples blown by the wind, and rings where rain drops land
         vec2 g = wvGrad(vWP.xz, uTime, 0.6 + uWind);
         g += vec2(cos(vWP.x*2.3 + vWP.z*0.7 + uTime*3.1), cos(vWP.z*2.9 - vWP.x*0.5 + uTime*2.7)) * (0.03 + uWind * 0.05);
         g += vec2(cos(vWP.x*5.1 - vWP.z*3.3 + uTime*4.3), cos(vWP.z*4.7 + vWP.x*2.9 - uTime*3.9)) * (0.015 + uWind * 0.03);
         if (uRain > 0.01) {
           for (int k = 0; k < 2; k++) {
             vec2 q = vWP.xz * 0.9 + float(k) * 7.3;
             vec2 cell = floor(q);
             vec2 f = fract(q) - 0.5 - (vec2(hsh(cell), hsh(cell + 3.1)) - 0.5) * 0.5;
             float ph = fract(uTime * 1.2 + hsh(cell + 9.7));
             float d = length(f);
             float ring = sin((d - ph * 0.45) * 45.0) * (1.0 - smoothstep(0.0, 0.06, abs(d - ph * 0.45))) * (1.0 - ph);
             g += f / max(d, 0.001) * ring * 0.35 * uRain;
           }
         }
         vec3 nW = normalize(vec3(-g.x, 1.0, -g.y));
         normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);`,
      ).replace(
        '#include <opaque_fragment>',
        `{
           vec3 nW2 = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
           vec3 V = normalize(cameraPosition - vWP);
           float fres = 0.04 + 0.96 * pow(1.0 - max(dot(nW2, V), 0.0), 5.0);
           fres = clamp(fres * 1.6, 0.0, 0.9);
           vec3 R = reflect(-V, nW2);
           vec3 sky = mix(uHorizon, uZenith, smoothstep(0.0, 0.55, R.y));
           float s = max(dot(R, uSunDir), 0.0);
           vec3 glint = uSunCol * (pow(s, 600.0) * 8.0 + pow(s, 60.0) * 0.3 + pow(s, 8.0) * 0.04) * uSunVis;
           outgoingLight = mix(outgoingLight, sky, fres) + glint;
           diffuseColor.a = mix(diffuseColor.a, 1.0, fres * 0.8);
         }
         #include <opaque_fragment>`,
      );
    };
    m.customProgramCacheKey = () => 'water_v2';
    const T = TILES, seg = 220 / T, step = size / 220;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let b = 0; b <= seg; b++) for (let a = 0; a <= seg; a++) {
        // neighbours work out their shared edge from the same numbers, so no gaps can open between tiles
        pos.push((i * seg + a) * step - size / 2, 0, (j * seg + b) * step - size / 2);
        nor.push(0, 1, 0); uv.push(0, 0);
        if (a < seg && b < seg) { const k = b * (seg + 1) + a; idx.push(k, k + seg + 1, k + 1, k + seg + 1, k + seg + 2, k + 1); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      geo.boundingSphere!.radius += 1; // waves
      const tile = new THREE.Mesh(geo, m);
      tile.receiveShadow = true;
      tile.renderOrder = 1;
      this.tiles.push(tile);
      this.mesh.add(tile);
    }
    scene.add(this.mesh);
  }
  private placed = false;
  update(t: number, center: THREE.Vector3, day = 1, sky?: Sky, rain = 0, wind = 0.3) {
    const u = this.uniforms;
    u.uTime.value = t;
    u.uDay.value = day;
    u.uRain.value = rain;
    u.uWind.value = wind;
    if (sky) {
      u.uZenith.value.copy(sky.zenith);
      u.uHorizon.value.copy(sky.horizon);
      u.uSunDir.value.copy(sky.sunDir);
      u.uSunCol.value.copy(sky.sun.color);
      u.uSunVis.value = sky.daylight * (1 - sky.cover * 0.9);
      // water darkens with the light: deep teal by day, ink by night
      const k = 0.2 + 0.8 * day;
      u.uDeep.value.setHex(0x163a48).multiplyScalar(k);
      u.uShallow.value.setHex(0x4e8a86).multiplyScalar(k);
    }
    const x = Math.round(center.x / 8) * 8, z = Math.round(center.z / 8) * 8;
    if (this.placed && x === this.mesh.position.x && z === this.mesh.position.z) return;
    this.placed = true;
    this.mesh.position.x = x;
    this.mesh.position.z = z;
    const w = this.size / TILES;
    this.tiles.forEach((tile, k) => {
      const x0 = x - this.size / 2 + (k % TILES) * w, z0 = z - this.size / 2 + Math.floor(k / TILES) * w;
      // the highest wave is about 0.45 m
      tile.visible = this.anyBelow(x0, z0, x0 + w, z0 + w, WATER_LEVEL + 0.8);
    });
  }
}

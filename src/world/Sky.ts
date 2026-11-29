import * as THREE from 'three';
import { clamp, lerp, smoothstep, RNG } from '../core/math';
import { mat, sphereGeo } from '../render/Materials';

const C = (h: number) => new THREE.Color(h);

// key colours through the day: [hour, zenith, horizon, fog]
const KEYS: [number, THREE.Color, THREE.Color, THREE.Color][] = [
  [0, C(0x050814), C(0x101a30), C(0x0a1020)],
  [4.5, C(0x081028), C(0x1a2440), C(0x141c30)],
  [6, C(0x3a5a90), C(0xf0a070), C(0xb08880)],
  [7.5, C(0x4a80d0), C(0xb8d4f0), C(0xa8c4e0)],
  [12, C(0x3a78d8), C(0xb0d0f0), C(0xb4cce4)],
  [17, C(0x4a80d0), C(0xc8d8f0), C(0xb0c8e0)],
  [19, C(0x40508a), C(0xf08850), C(0xb07870)],
  [20.5, C(0x101830), C(0x302848), C(0x1a1a30)],
  [24, C(0x050814), C(0x101a30), C(0x0a1020)],
];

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
  sunDir = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
        void main(){ float h = smoothstep(0.02, 0.55, vP.y); gl_FragColor = vec4(mix(bottom, top, h),1.0);} `,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), this.domeMat);
    this.dome.renderOrder = -10;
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
    const cm = mat(0xffffff);
    for (let i = 0; i < 26; i++) {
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
    sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 500;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target, this.hemi, this.ambient, this.group);
  }

  update(hours: number, center: THREE.Vector3, dt: number, weather: number, indoor: boolean) {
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

    const ang = ((hours - 6) / 24) * Math.PI * 2;
    this.sunDir.set(Math.cos(ang), Math.sin(ang), 0.35).normalize();
    const sunUp = this.sunDir.y;
    this.daylight = smoothstep(-0.12, 0.25, sunUp);
    this.dome.position.copy(center);
    this.stars.position.copy(center);
    this.stars.rotation.z = ang * 0.2;
    (this.stars.material as THREE.PointsMaterial).opacity = (1 - this.daylight) * (1 - weather);
    this.sunMesh.position.copy(center).addScaledVector(this.sunDir, 800);
    this.moonMesh.position.copy(center).addScaledVector(this.sunDir, -800);
    this.sunMesh.visible = sunUp > -0.1 && weather < 0.8;
    this.moonMesh.visible = sunUp < 0.1 && weather < 0.8;

    // light from sun by day, moon by night
    const lightDir = sunUp > -0.05 ? this.sunDir : _tmp.copy(this.sunDir).negate();
    this.sun.position.copy(center).addScaledVector(lightDir, 200);
    this.sun.target.position.copy(center);
    const dayI = lerp(0.25, 2.4, this.daylight) * (1 - weather * 0.55);
    this.sun.intensity = indoor ? 0 : dayI;
    const warm = smoothstep(0.35, 0.0, Math.abs(sunUp));
    this.sun.color.setRGB(1, lerp(1, 0.72, warm), lerp(0.95, 0.5, warm));
    if (this.daylight < 0.3) this.sun.color.lerp(_moonC, 1 - this.daylight / 0.3);
    this.hemi.intensity = indoor ? 0.15 : lerp(0.3, 1.0, this.daylight) * (1 - weather * 0.3);
    this.hemi.color.copy(this.zenith).lerp(_white, 0.5);
    this.ambient.intensity = indoor ? 0.35 : lerp(0.35, 0.2, this.daylight);
    this.group.visible = !indoor;
    this.clouds.visible = !indoor;

    for (const cl of this.clouds.children) {
      cl.position.x += cl.userData.speed * dt;
      if (cl.position.x > center.x + 900) cl.position.x -= 1800;
      if (cl.position.x < center.x - 900) cl.position.x += 1800;
    }
    const cm = (this.clouds.children[0]?.children[0] as THREE.Mesh | undefined)?.material as THREE.MeshLambertMaterial | undefined;
    if (cm) cm.color.setRGB(1, 1, 1).lerp(_cloudGrey, weather * 0.8);
  }
}

const _tmp = new THREE.Vector3();
const _moonC = new THREE.Color(0x8098d0);
const _white = new THREE.Color(0xffffff);
const _cloudGrey = new THREE.Color(0x606878);

/** Rain / snow particles around the camera. */
export class Weather {
  intensity = 0; // 0..1 current
  target = 0;
  snow = false;
  private timer = 0;
  private rain: THREE.LineSegments;
  private flakes: THREE.Points;
  private rainPos: Float32Array;
  private flakePos: Float32Array;
  private readonly R = 40;
  private rng = new RNG(5);

  constructor(scene: THREE.Scene) {
    const n = 2500;
    this.rainPos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = this.rng.range(-this.R, this.R), y = this.rng.range(-20, 30), z = this.rng.range(-this.R, this.R);
      this.rainPos.set([x, y, z, x + 0.05, y - 0.9, z], i * 6);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xa0b8d0, transparent: true, opacity: 0.5 }));
    this.rain.frustumCulled = false;
    const m = 3000;
    this.flakePos = new Float32Array(m * 3);
    for (let i = 0; i < m; i++) this.flakePos.set([this.rng.range(-this.R, this.R), this.rng.range(-20, 30), this.rng.range(-this.R, this.R)], i * 3);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.BufferAttribute(this.flakePos, 3));
    this.flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.9 }));
    this.flakes.frustumCulled = false;
    scene.add(this.rain, this.flakes);
  }

  update(dt: number, gameDt: number, center: THREE.Vector3, snowBiome: number, indoor: boolean) {
    this.timer -= gameDt;
    if (this.timer <= 0) {
      this.timer = this.rng.range(1.5, 5) * 3600; // game-seconds
      this.target = this.rng.chance(0.35) ? this.rng.range(0.4, 1) : 0;
    }
    this.intensity += (this.target - this.intensity) * Math.min(1, dt * 0.15);
    this.snow = snowBiome > 0.45;
    const vis = indoor ? 0 : this.intensity;
    this.rain.visible = !this.snow && vis > 0.02;
    this.flakes.visible = this.snow && vis > 0.02;
    (this.rain.material as THREE.LineBasicMaterial).opacity = 0.45 * vis;
    (this.flakes.material as THREE.PointsMaterial).opacity = 0.9 * vis;
    const R = this.R;
    if (this.rain.visible) {
      this.rain.position.set(center.x, center.y, center.z);
      const p = this.rainPos;
      for (let i = 0; i < p.length; i += 6) {
        p[i + 1] -= 28 * dt; p[i + 4] -= 28 * dt;
        if (p[i + 4] < -20) { p[i + 1] += 50; p[i + 4] += 50; }
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    if (this.flakes.visible) {
      this.flakes.position.set(center.x, center.y, center.z);
      const p = this.flakePos;
      const t = performance.now() * 0.001;
      for (let i = 0; i < p.length; i += 3) {
        p[i + 1] -= 2.2 * dt;
        p[i] += Math.sin(t + i) * 0.6 * dt;
        if (p[i + 1] < -20) p[i + 1] += 50;
        if (p[i] > R) p[i] -= 2 * R; else if (p[i] < -R) p[i] += 2 * R;
      }
      this.flakes.geometry.attributes.position.needsUpdate = true;
    }
  }
}

/** Animated low-poly water plane. */
export class Water {
  mesh: THREE.Mesh;
  private uniforms = { uTime: { value: 0 } };
  constructor(scene: THREE.Scene, size: number) {
    const geo = new THREE.PlaneGeometry(size, size, 200, 200);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.MeshPhongMaterial({ color: 0x3a7ab8, transparent: true, opacity: 0.78, flatShading: true, shininess: 80, specular: 0x6688aa });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.uniforms.uTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wp = modelMatrix * vec4(transformed, 1.0);
         transformed.y += sin(wp.x*0.25 + uTime*1.2)*0.12 + cos(wp.z*0.3 + uTime*0.9)*0.12;`,
      );
    };
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.receiveShadow = true;
    this.mesh.position.y = 0;
    scene.add(this.mesh);
  }
  update(t: number, center: THREE.Vector3) {
    this.uniforms.uTime.value = t;
    // snap water to the player so it covers the visible area without a huge mesh
    this.mesh.position.x = Math.round(center.x / 8) * 8;
    this.mesh.position.z = Math.round(center.z / 8) * 8;
  }
}

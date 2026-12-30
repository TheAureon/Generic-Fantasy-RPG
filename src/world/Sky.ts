import * as THREE from 'three';
import { clamp, lerp, smoothstep, RNG } from '../core/math';
import { mat, sphereGeo } from '../render/Materials';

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
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);} `,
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
    const cm = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, emissive: 0x606070 });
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
    sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 500;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target, this.hemi, this.ambient, this.group);
  }

  setShadowQuality(size: number) {
    if (this.sun.shadow.mapSize.x === size) return;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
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
    const dayI = lerp(0.35, 2.0, this.daylight) * (1 - weather * 0.5);
    this.sun.intensity = indoor ? 0 : dayI;
    const warm = smoothstep(0.5, 0.04, Math.abs(sunUp));
    this.sun.color.setRGB(1, lerp(0.97, 0.66, warm), lerp(0.92, 0.4, warm));
    this.warmth = warm * this.daylight;
    if (this.daylight < 0.3) this.sun.color.lerp(_moonC, 1 - this.daylight / 0.3);
    this.hemi.intensity = indoor ? 0.45 : lerp(0.55, 0.95, this.daylight) * (1 - weather * 0.25);
    this.hemi.color.copy(this.zenith).lerp(_white, 0.55).lerp(this.horizon, this.warmth * 0.35);
    this.hemi.groundColor.setRGB(0.42, 0.38, 0.28).multiplyScalar(0.4 + this.daylight * 0.6);
    if (indoor) { this.hemi.color.setRGB(0.35, 0.4, 0.55); this.hemi.groundColor.setRGB(0.25, 0.18, 0.12); this.ambient.color.setRGB(0.4, 0.45, 0.6); }
    else this.ambient.color.setHex(0x3a4a78);
    this.ambient.intensity = indoor ? 0.3 : lerp(0.6, 0.12, this.daylight);
    this.group.visible = !indoor;
    this.clouds.visible = !indoor;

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
    this.flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, map: roundTexture(), alphaTest: 0.05, transparent: true, opacity: 0.9, depthWrite: false }));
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

let _round: THREE.Texture | null = null;
/** Soft round sprite for point particles. */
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

/** Animated low-poly water with depth colour, shoreline foam and sparkles. */
export class Water {
  mesh: THREE.Mesh;
  private uniforms = {
    uTime: { value: 0 },
    uHeight: { value: null as THREE.Texture | null },
    uWorld: { value: 800 },
    uDeep: { value: new THREE.Color(0x1e3c50) },
    uShallow: { value: new THREE.Color(0x587e84) },
    uDay: { value: 1 },
  };
  constructor(scene: THREE.Scene, size: number, heightTex: THREE.Texture, worldHalf: number) {
    this.uniforms.uHeight.value = heightTex;
    this.uniforms.uWorld.value = worldHalf;
    const geo = new THREE.PlaneGeometry(size, size, 220, 220);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.MeshPhongMaterial({ color: 0xffffff, transparent: true, opacity: 1, flatShading: true, shininess: 120, specular: 0xbfd8ff });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uniforms);
      sh.vertexShader = 'uniform float uTime;\nvarying vec3 vWP;\n' + sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wp = modelMatrix * vec4(transformed, 1.0);
         float w = sin(wp.x*0.22 + uTime*1.1)*0.11 + cos(wp.z*0.27 + uTime*0.85)*0.11 + sin((wp.x+wp.z)*0.6 + uTime*2.2)*0.035;
         transformed.y += w;
         vWP = wp.xyz;`,
      );
      sh.fragmentShader = 'uniform float uTime;\nuniform sampler2D uHeight;\nuniform float uWorld;\nuniform vec3 uDeep;\nuniform vec3 uShallow;\nuniform float uDay;\nvarying vec3 vWP;\n' + sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec2 huv = (vWP.xz + uWorld) / (2.0 * uWorld);
         float ground = texture2D(uHeight, huv).r;
         float depth = max(0.0, vWP.y - ground);
         float dk = smoothstep(0.0, 5.0, depth);
         diffuseColor.rgb = mix(uShallow, uDeep, dk);
         // animated foam band along the shore
         float band = 1.0 - smoothstep(0.0, 0.9, depth);
         float ripple = 0.5 + 0.5 * sin(depth * 9.0 - uTime * 2.5 + vWP.x * 0.3);
         float foam = band * (0.55 + 0.45 * ripple);
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.98, 1.0), foam * 0.85);
         diffuseColor.a = mix(0.55, 0.92, dk) + foam * 0.3;`,
      ).replace(
        '#include <opaque_fragment>',
        `// sparkles from the sun
         float sp = sin(vWP.x * 3.1 + uTime * 3.0) * sin(vWP.z * 2.7 - uTime * 2.3);
         outgoingLight += vec3(1.0, 0.95, 0.85) * smoothstep(0.985, 1.0, sp) * 0.9 * uDay;
         #include <opaque_fragment>`,
      );
    };
    this.mesh = new THREE.Mesh(geo, m);
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }
  update(t: number, center: THREE.Vector3, day = 1) {
    this.uniforms.uTime.value = t;
    this.uniforms.uDay.value = day;
    this.mesh.position.x = Math.round(center.x / 8) * 8;
    this.mesh.position.z = Math.round(center.z / 8) * 8;
  }
}

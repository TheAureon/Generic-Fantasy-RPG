import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { endCullView } from './Perf';

export type Quality = 'low' | 'medium' | 'high';

/** Colour grading: saturation, contrast, warm/cool split toning, vignette. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    saturation: { value: 0.9 },
    contrast: { value: 1.04 },
    vignette: { value: 0.26 },
    tint: { value: new THREE.Color(1.0, 0.98, 0.93) },
    shadowTint: { value: new THREE.Color(0.96, 0.98, 1.02) },
    damage: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float saturation; uniform float contrast; uniform float vignette;
    uniform vec3 tint; uniform vec3 shadowTint; uniform float damage; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      // temperate palette: pull vivid greens toward olive, tame strong blues
      float gex = max(0.0, c.g - max(c.r, c.b));
      c.r += gex * 0.2; c.g -= gex * 0.06;
      float bex = max(0.0, c.b - max(c.r, c.g));
      c.b -= bex * 0.18; c.g += bex * 0.05;
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      // split toning: cool shadows, warm highlights
      c.rgb *= mix(shadowTint, tint, smoothstep(0.0, 0.7, l));
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d * vec2(1.1, 1.0)));
      c.rgb *= mix(1.0 - vignette, 1.0, v);
      c.rgb = mix(c.rgb, vec3(c.r * 1.2, c.g * 0.4, c.b * 0.4), damage * (1.0 - v));
      gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
    }`,
};

/**
 * Bloom, tone mapping + sRGB output and the colour grade in one full-screen pass.
 * As separate passes, each one wrote and re-read an extra screen-sized HDR image; at
 * Retina resolution that is a lot of memory traffic for a laptop GPU. The maths is
 * the same, in the same order.
 */
function finalMaterial(renderer: THREE.WebGLRenderer): THREE.RawShaderMaterial {
  const defines: Record<string, string> = {};
  if (THREE.ColorManagement.getTransfer(renderer.outputColorSpace) === THREE.SRGBTransfer) defines.SRGB_TRANSFER = '';
  if (renderer.toneMapping === THREE.ACESFilmicToneMapping) defines.ACES_FILMIC_TONE_MAPPING = '';
  const uniforms = THREE.UniformsUtils.clone(GradeShader.uniforms) as Record<string, THREE.IUniform>;
  uniforms.toneMappingExposure = { value: renderer.toneMappingExposure };
  uniforms.tBloom = { value: null };
  const read = `vec4 c = texture2D(tDiffuse, vUv);
      vec4 glow = texture2D(tBloom, vUv);
      c.rgb += glow.rgb * glow.a;
      #ifdef ACES_FILMIC_TONE_MAPPING
        c.rgb = ACESFilmicToneMapping(c.rgb);
      #endif
      #ifdef SRGB_TRANSFER
        c = sRGBTransferOETF(c);
      #endif`;
  return new THREE.RawShaderMaterial({
    name: 'FinalShader',
    defines,
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `precision highp float;
      uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix;
      attribute vec3 position; attribute vec2 uv; varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `precision highp float;
      #include <tonemapping_pars_fragment>
      #include <colorspace_pars_fragment>
      uniform sampler2D tBloom;
      ${GradeShader.fragmentShader.replace('vec4 c = texture2D(tDiffuse, vUv);', read)}`,
  });
}

const BLUR_X = new THREE.Vector2(1, 0), BLUR_Y = new THREE.Vector2(0, 1);

/** Three's bloom, stopping before its last step: `result` is added in the final pass instead. */
class Bloom extends UnrealBloomPass {
  get result(): THREE.Texture { return this.renderTargetsHorizontal[0].texture; }

  compute(renderer: THREE.WebGLRenderer, source: THREE.Texture, quad: FullScreenQuad) {
    const draw = (m: THREE.Material, to: THREE.WebGLRenderTarget) => { quad.material = m; renderer.setRenderTarget(to); renderer.clear(); quad.render(renderer); };
    const hp = this.highPassUniforms as Record<string, THREE.IUniform>;
    hp.tDiffuse.value = source;
    hp.luminosityThreshold.value = this.threshold;
    draw(this.materialHighPassFilter, this.renderTargetBright);
    let input = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i], u = m.uniforms;
      u.colorTexture.value = input.texture;
      u.direction.value = BLUR_X;
      draw(m, this.renderTargetsHorizontal[i]);
      u.colorTexture.value = this.renderTargetsHorizontal[i].texture;
      u.direction.value = BLUR_Y;
      draw(m, this.renderTargetsVertical[i]);
      input = this.renderTargetsVertical[i];
    }
    const cu = this.compositeMaterial.uniforms;
    cu.bloomStrength.value = this.strength;
    cu.bloomRadius.value = this.radius;
    cu.bloomTintColors.value = this.bloomTintColors;
    draw(this.compositeMaterial, this.renderTargetsHorizontal[0]);
  }
}

/**
 * The picture is drawn once into a single smooth-edged (4x multisampled) HDR image.
 * The effects read that image and one final pass writes the screen. Nothing else is
 * multisampled: the old chain kept a second full-size multisampled image and
 * smoothed the whole screen again after every effect.
 */
export class PostFX {
  private target: THREE.WebGLRenderTarget;
  private bloom: Bloom;
  private ao: GTAOPass | null = null;
  private quad = new FullScreenQuad();
  private final: THREE.RawShaderMaterial;
  /** Low when the canvas was not created with smooth edges: a straight copy to the screen */
  private copy = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }',
  });
  private size = new THREE.Vector2();
  /** the grade's uniforms */
  get uniforms() { return this.final.uniforms; }

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, private viewScene: THREE.Scene, public quality: Quality) {
    renderer.getDrawingBufferSize(this.size);
    this.target = this.makeTarget(quality);
    this.bloom = new Bloom(new THREE.Vector2(this.size.x, this.size.y), 0.4, 0.5, 0.9);
    this.bloom.setSize(this.size.x, this.size.y);
    this.final = finalMaterial(renderer);
    this.setQuality(quality);
  }

  private makeTarget(q: Quality) {
    const w = this.size.x, h = this.size.y;
    if (q === 'low') {
      // Low has no effects. Treat the image as the screen itself, so materials write
      // finished screen colours exactly as they do when drawing straight to the canvas.
      const t = new THREE.WebGLRenderTarget(w, h, { samples: 4, resolveDepthBuffer: false });
      (t as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
      this.renderer.initRenderTarget(t); // storage first, as plain bytes...
      t.texture.colorSpace = THREE.SRGBColorSpace; // ...then name what the bytes hold
      return t;
    }
    return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, resolveDepthBuffer: false });
  }

  private replaceTarget(q: Quality) {
    this.target.dispose();
    this.target = this.makeTarget(q);
  }

  setQuality(q: Quality) {
    if (q !== this.quality && (q === 'low' || this.quality === 'low')) this.replaceTarget(q);
    this.quality = q;
    const high = q === 'high';
    if (high === !!this.ao) return;
    if (high) {
      const ao = this.ao = new GTAOPass(this.scene, this.camera, this.size.x, this.size.y);
      // it draws the world again while pixel culling is on; its own full-screen passes
      // sit at the origin and must never be culled
      (ao as unknown as { _fsQuad: { _mesh: THREE.Mesh } })._fsQuad._mesh.frustumCulled = false;
      ao.output = GTAOPass.OUTPUT.Off;
      ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1.0, samples: 12 });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      ao.setSize(this.size.x, this.size.y);
    } else {
      this.ao!.dispose();
      this.ao = null;
    }
  }

  setSize(w: number, h: number, pr: number) {
    this.size.set(Math.floor(w * pr), Math.floor(h * pr));
    if (this.quality === 'low') { if (this.target.width !== this.size.x || this.target.height !== this.size.y) this.replaceTarget('low'); }
    else this.target.setSize(this.size.x, this.size.y);
    this.bloom.setSize(this.size.x, this.size.y);
    this.ao?.setSize(this.size.x, this.size.y);
  }

  /** bloom strength varies with time of day (night glows more) */
  setBloom(strength: number) {
    this.bloom.strength = strength;
  }

  render(showView: boolean) {
    const r = this.renderer, t = this.target;
    r.setRenderTarget(t);
    r.clear();
    r.render(this.scene, this.camera);
    this.ao?.render(r, t, t, 0, false);
    endCullView(); // the full-screen passes below sit at the origin, which may be far from the player
    if (this.ao) {
      const b = this.ao.blendMaterial;
      b.uniforms.intensity.value = 0.85;
      b.uniforms.tDiffuse.value = this.ao.gtaoMap;
      this.draw(b, t);
    }
    if (showView) {
      r.setRenderTarget(t);
      r.clearDepth();
      r.render(this.viewScene, this.camera);
    }
    if (this.quality === 'low') {
      this.copy.uniforms.tDiffuse.value = t.texture;
      this.draw(this.copy, null);
      return;
    }
    this.bloom.compute(r, t.texture, this.quad);
    const u = this.final.uniforms;
    u.tDiffuse.value = t.texture;
    u.tBloom.value = this.bloom.result;
    u.toneMappingExposure.value = r.toneMappingExposure;
    this.draw(this.final, null);
  }

  private draw(m: THREE.Material, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }
}

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';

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
 * Tone mapping + sRGB output (what OutputPass does) and the colour grade in one
 * full-screen pass. They used to be two passes, so every frame wrote and re-read
 * an extra screen-sized HDR image; at Retina resolution that is a lot of memory
 * traffic for a laptop GPU. The maths is the same, in the same order.
 */
function finalMaterial(renderer: THREE.WebGLRenderer): THREE.RawShaderMaterial {
  const defines: Record<string, string> = {};
  if (THREE.ColorManagement.getTransfer(renderer.outputColorSpace) === THREE.SRGBTransfer) defines.SRGB_TRANSFER = '';
  if (renderer.toneMapping === THREE.ACESFilmicToneMapping) defines.ACES_FILMIC_TONE_MAPPING = '';
  const uniforms = THREE.UniformsUtils.clone(GradeShader.uniforms) as Record<string, THREE.IUniform>;
  uniforms.toneMappingExposure = { value: renderer.toneMappingExposure };
  const grade = GradeShader.fragmentShader;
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
      ${grade
        .replace('vec4 c = texture2D(tDiffuse, vUv);', `vec4 c = texture2D(tDiffuse, vUv);
      #ifdef ACES_FILMIC_TONE_MAPPING
        c.rgb = ACESFilmicToneMapping(c.rgb);
      #endif
      #ifdef SRGB_TRANSFER
        c = sRGBTransferOETF(c);
      #endif`)}`,
  });
}

export class PostFX {
  composer: EffectComposer;
  private main: RenderPass;
  private view: RenderPass;
  private bloom: UnrealBloomPass;
  private ao: GTAOPass;
  grade: ShaderPass;
  quality: Quality;

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, viewScene: THREE.Scene, quality: Quality) {
    this.quality = quality;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.main = new RenderPass(scene, camera);
    this.ao = new GTAOPass(scene, camera, size.x, size.y);
    this.ao.output = GTAOPass.OUTPUT.Default;
    this.ao.blendIntensity = 0.85;
    this.ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1.0, samples: 12 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    this.view = new RenderPass(viewScene, camera);
    this.view.clear = false;
    this.view.clearDepth = true;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.4, 0.5, 0.9);
    this.grade = new ShaderPass(finalMaterial(renderer));
    this.composer.addPass(this.main);
    this.composer.addPass(this.ao);
    this.composer.addPass(this.view);
    this.composer.addPass(this.bloom);
    this.composer.addPass(this.grade);
    this.setQuality(quality);
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.ao.enabled = q === 'high';
    this.bloom.enabled = q !== 'low';
  }

  setSize(w: number, h: number, pr: number) {
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
  }

  /** bloom strength varies with time of day (night glows more) */
  setBloom(strength: number) {
    this.bloom.strength = strength;
  }

  render(showView: boolean) {
    this.view.enabled = showView;
    this.grade.uniforms.toneMappingExposure.value = this.renderer.toneMappingExposure;
    this.composer.render();
  }
}

import type * as THREE from 'three';

/** Shared time uniform for all wind-animated materials. */
export const windTime = { value: 0 };
export const windStrength = { value: 1 };

export function setWorldTime(t: number) {
  windTime.value = t;
}

/**
 * Patch a material so instanced vegetation sways in the wind.
 * `amount` = metres of displacement per metre of height above `base`.
 */
export function addWind(mat: THREE.Material, amount: number, base: number, detail = true) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWindTime = windTime;
    sh.uniforms.uWindStrength = windStrength;
    sh.vertexShader = 'uniform float uWindTime;\nuniform float uWindStrength;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 ip = vec3(0.0);
        #endif
        float h = max(0.0, position.y - ${base.toFixed(2)});
        float ph = ip.x * 0.21 + ip.z * 0.17;
        float gust = 0.6 + 0.4 * sin(uWindTime * 0.35 + ip.x * 0.01);
        float sway = (sin(uWindTime * 1.7 + ph) * 0.7 + sin(uWindTime * 3.1 + ph * 1.7) * 0.3) * gust * uWindStrength;
        transformed.x += sway * h * ${amount.toFixed(3)};
        transformed.z += sway * h * ${(amount * 0.6).toFixed(3)} * cos(ph);
        vFolLocal = position;
        vFolSeed = ip.x * 0.37 + ip.z * 0.53;
      }`,
    );
    sh.vertexShader = 'varying vec3 vFolLocal;\nvarying float vFolSeed;\n' + sh.vertexShader;
    if (detail) {
      sh.fragmentShader = FOLIAGE_GLSL + sh.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n  diffuseColor.rgb *= foliageDetail(diffuseColor.rgb);',
      );
    }
  };
  mat.customProgramCacheKey = () => `wind_${amount}_${base}_${detail ? 1 : 0}`;
}

/** Leaf clusters on canopies and bark streaks on trunks, in each plant's own space so every tree differs. */
const FOLIAGE_GLSL = /* glsl */ `
varying vec3 vFolLocal;
varying float vFolSeed;
float fh31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fvn(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fh31(i), fh31(i + vec3(1, 0, 0)), f.x), mix(fh31(i + vec3(0, 1, 0)), fh31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fh31(i + vec3(0, 0, 1)), fh31(i + vec3(1, 0, 1)), f.x), mix(fh31(i + vec3(0, 1, 1)), fh31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 foliageDetail(vec3 c) {
  vec3 p = vFolLocal + vec3(vFolSeed);
  float green = smoothstep(0.0, 0.06, c.g - c.r);
  float bark = smoothstep(0.02, 0.08, c.r - c.g) * (1.0 - green);
  // clumps: dark hollows between lighter leaf masses, brighter toward the crown
  float clump = fvn(p * 2.4) * 0.6 + fvn(p * 6.5) * 0.4;
  vec3 leaf = vec3(0.78 + 0.36 * clump) * mix(vec3(1.0), vec3(1.05, 1.08, 0.86), smoothstep(0.62, 0.9, clump));
  leaf *= 0.92 + 0.1 * smoothstep(0.0, 4.0, vFolLocal.y);
  // bark detail only where there is bark (its weight is zero on leaves)
  float streak = bark <= 0.0 ? 0.0 : fvn(vec3(vFolLocal.x * 14.0, vFolLocal.y * 1.6, vFolLocal.z * 14.0) + vFolSeed);
  vec3 trunk = vec3(0.8 + 0.3 * streak);
  return mix(mix(vec3(0.96 + 0.08 * clump), leaf, green), trunk, bark);
}
`;

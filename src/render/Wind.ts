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
export function addWind(mat: THREE.Material, amount: number, base: number) {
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
      }`,
    );
  };
  mat.customProgramCacheKey = () => `wind_${amount}_${base}`;
}

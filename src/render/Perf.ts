import * as THREE from 'three';

/**
 * Work the renderer can skip without changing the picture.
 *
 *  - lights: a pixel no longer does the lighting maths for lamps that cannot reach
 *    it, nor looks up the sun's shadow on faces turned away from the sun (both
 *    always came out as "adds nothing").
 *  - culling: things that would cover less than one pixel of the screen are skipped,
 *    so a villager's belt buckle is not drawn from two hundred metres away.
 *  - matrices: positions are only worked out for things that are switched on.
 */

function swap(src: string, from: string, to: string): string {
  // a three.js upgrade that rewords a shader should fail loudly, not silently lose the saving
  if (!src.includes(from)) throw new Error(`Perf: shader text not found: ${from.slice(0, 60)}`);
  return src.replace(from, to);
}

let installed = false;
/** Patch the shared light shaders. Call before any material is compiled. */
export function installLightSkips() {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  C.lights_pars_begin = swap(C.lights_pars_begin, 'vec3 lVector = pointLight.position - geometryPosition;', `vec3 lVector = pointLight.position - geometryPosition;
		if ( pointLight.color == vec3( 0.0 ) || ( pointLight.distance > 0.0 && dot( lVector, lVector ) >= pointLight.distance * pointLight.distance ) ) {
			light.color = vec3( 0.0 );
			light.direction = vec3( 0.0, 1.0, 0.0 );
			light.visible = false;
			return;
		}`);
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  let f = C.lights_fragment_begin;
  // the first RE_Direct is the point-light loop
  f = swap(f, call, `if ( directLight.visible ) { ${call} }`);
  f = swap(f,
    'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]',
    'directLight.color *= ( receiveShadow && directLight.color != vec3( 0.0 ) && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow( directionalShadowMap[ i ]');
  C.lights_fragment_begin = f;
}

// ------------------------------------------------------------------ culling
const eye = new THREE.Vector3();
/** screen pixels covered by one metre at one metre away (0 = culling off, e.g. for the item icon renderer) */
let pxPerMetre = 0;
const sphere = new THREE.Sphere();

/** Tell the culling where the player's camera is; `height` is in real screen pixels. */
export function setCullView(camera: THREE.PerspectiveCamera, height: number) {
  eye.setFromMatrixPosition(camera.matrixWorld);
  pxPerMetre = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) * camera.zoom;
}

export function endCullView() { pxPerMetre = 0; }

let cullInstalled = false;
/** Skip meshes whose whole bounding sphere is under a pixel wide (for the view and its shadows). */
export function installPixelCull() {
  if (cullInstalled) return;
  cullInstalled = true;
  THREE.Frustum.prototype.intersectsObject = function (object: THREE.Object3D): boolean {
    const o = object as THREE.Mesh & { boundingSphere?: THREE.Sphere | null; computeBoundingSphere?: () => void };
    if (o.boundingSphere !== undefined) {
      if (o.boundingSphere === null) o.computeBoundingSphere!();
      sphere.copy(o.boundingSphere!);
    } else {
      if (o.geometry.boundingSphere === null) o.geometry.computeBoundingSphere();
      sphere.copy(o.geometry.boundingSphere!);
    }
    sphere.applyMatrix4(o.matrixWorld);
    if (pxPerMetre > 0) {
      const d = 2 * sphere.radius * pxPerMetre;
      if (sphere.center.distanceToSquared(eye) > d * d) return false;
    }
    return this.intersectsSphere(sphere);
  };
}

// ------------------------------------------------------------------ matrices
const plain = THREE.Object3D.prototype.updateMatrixWorld;

/**
 * Same result as `scene.updateMatrixWorld()` for everything that can be seen, but
 * hidden branches (other lands' dungeons, creatures far away) are left alone. A
 * hidden branch is marked, so it is brought up to date the moment it is shown.
 */
export function updateVisibleMatrices(o: THREE.Object3D, force = false) {
  if (!o.visible) {
    if (force) o.matrixWorldNeedsUpdate = true;
    return;
  }
  if (o.updateMatrixWorld !== plain) { o.updateMatrixWorld(force); return; }
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    else o.matrixWorld.copy(o.matrix);
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const c = o.children;
  for (let i = 0; i < c.length; i++) updateVisibleMatrices(c[i], force);
}

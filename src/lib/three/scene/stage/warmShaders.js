// The scene's shaders built before the first frame, side by side (the user, 2026-12-16: "how come
// loading is 24 cant be more instant?"). three builds a shader the first time it draws with it, and
// each one stopped the page in turn: about 16 s of a 24 s load. renderer.compileAsync starts them all
// at once (KHR_parallel_shader_compile) and waits without stopping the page. Each is built as it will
// be drawn: into a render target (a shader for the screen is another one: tone mapped), with every
// layer, and also as the ink draws them (its override materials, each on its own layer: with the lights of
// that layer, as three makes another shader without shadows) and the shadows (each caster's own depth
// material, without the haze). One built any other way is thrown away, and the right one built again
// at the first draw. The post passes are left: they make their materials as they first draw.

import * as THREE from 'three';

// What three gives a material's shadow of the material itself as it draws it (WebGLShadowMap
// getDepthMaterial), as far as it is part of the shader.
const SHADOW_SIDE = {
  [THREE.FrontSide]: THREE.BackSide,
  [THREE.BackSide]: THREE.FrontSide,
  [THREE.DoubleSide]: THREE.DoubleSide,
};

export const drawn = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material;

/**
 * The ways `meshes` are drawn by a camera like `eye`: as themselves, with each of `overrides`
 * ([{ material, layer }]) in place of the materials on its layer, and with each shadow caster's own depth
 * material. `lit`: the scene whose lights and fog they are drawn in. Returns a list of run(draw): each calls
 * draw(objects) with the materials, `eye`'s layers and the fog as in that way, and puts them back after it.
 */
export function waysDrawn(meshes, eye, { overrides = [], lit }) {
  const ways = [];
  const way = (pick, { layer = null, shadow = false } = {}) => {
    const some = meshes.map((o) => [o, o.material, pick(o)]).filter(([, , material]) => material);
    if (!some.length) return;
    ways.push((draw) => {
      if (layer === null) eye.layers.enableAll();
      else eye.layers.set(layer);
      const fog = lit.fog;
      if (shadow) lit.fog = null; // none falls on a shadow
      for (const [o, , material] of some) o.material = material;
      draw(some.map(([o]) => o));
      for (const [o, own] of some) o.material = own;
      lit.fog = fog;
    });
  };
  way((o) => o.material);
  way((o) => o.material.userData?.edge); // the bougainvillea's second pass (its materials.js)
  for (const { material, layer } of overrides)
    way(
      (o) =>
        o.layers.isEnabled(layer) && !Array.isArray(o.material) && o.material.allowOverride !== false ? material : null,
      { layer },
    );
  way(
    (o) => {
      const twin = o.castShadow ? o.customDepthMaterial : null;
      if (!twin) return null;
      const { side, shadowSide, map, alphaMap, alphaTest, alphaToCoverage } = o.material;
      twin.side = shadowSide ?? SHADOW_SIDE[side];
      Object.assign(twin, { map, alphaMap, alphaTest: alphaToCoverage ? 0.5 : alphaTest });
      return twin;
    },
    { shadow: true },
  );
  return ways;
}

/**
 * Starts building the shaders of everything in `scene` in all the ways `camera` draws it (waysDrawn), into
 * `target`. `lit`: the scene whose lights and fog it is drawn in, when `scene` is only a part of it.
 * Returns a Promise that resolves once all are built.
 */
export function warmShaders(renderer, scene, camera, { target = null, overrides = [], lit = scene } = {}) {
  const eye = camera.clone();
  const meshes = [];
  scene.traverse((o) => drawn(o) && meshes.push(o));
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  const waits = [];
  // three only asks what it builds for to walk its objects, and reads their materials at once
  for (const run of waysDrawn(meshes, eye, { overrides, lit }))
    run((objects) =>
      waits.push(
        renderer.compileAsync({ traverse: (visit) => objects.forEach(visit), traverseVisible() {} }, eye, lit),
      ),
    );
  renderer.setRenderTarget(was);
  return Promise.all(waits);
}

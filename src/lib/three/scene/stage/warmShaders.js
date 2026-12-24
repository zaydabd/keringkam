// The scene's shaders built before the first frame, side by side (the user, 2026-12-16: "how come
// loading is 24 cant be more instant?"). three builds a shader the first time it draws with it, and
// each one stopped the page in turn: about 16 s of a 24 s load. renderer.compileAsync starts them all
// at once (KHR_parallel_shader_compile) and waits without stopping the page. Each is built as it will
// be drawn: into a render target (a shader for the screen is another one: tone mapped), with every
// layer, and also as the ink draws them (its override materials) and the shadows (each caster's own
// depth material). The post passes are left: they make their materials as they first draw.

/**
 * Starts building the shaders `scene` is drawn with by `camera` (all its layers) into `target`, as
 * itself, with each of `overrides` in place of every material, and with each shadow caster's own
 * depth material. `lit`: the scene whose lights and fog it is drawn in, when `scene` is only a part of
 * it. Returns a Promise that resolves once all are built.
 */
export function warmShaders(renderer, scene, camera, { target = null, overrides = [], lit = null } = {}) {
  const everything = camera.clone();
  everything.layers.enableAll();
  const meshes = [];
  scene.traverse((o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material && meshes.push(o));
  const was = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  const waits = [renderer.compileAsync(scene, everything, lit)];
  // the same scene with other materials: swapped for the call (compile reads them at once), then back
  const withMaterial = (pick) => {
    const kept = meshes.map((o) => o.material);
    let any = false;
    for (const o of meshes) {
      const m = pick(o);
      if (m) {
        o.material = m;
        any = true;
      }
    }
    if (any) waits.push(renderer.compileAsync(scene, everything, lit));
    meshes.forEach((o, i) => (o.material = kept[i]));
  };
  for (const override of overrides)
    withMaterial((o) => (Array.isArray(o.material) || o.material.allowOverride === false ? null : override));
  withMaterial((o) => (o.castShadow ? (o.customDepthMaterial ?? null) : null));
  renderer.setRenderTarget(was);
  return Promise.all(waits);
}

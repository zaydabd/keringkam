// Inspection metrics for scripts (scene/index.js): window.__interiorMetrics, from the first ready
// frame when the page was opened for inspection (`inspecting`: a ?debug view; ?cam, ?off, ?seed, ?theme, ?look or
// ?shot). After 15 warm-up frames it averages 30: cpuMs is the time spent in the frame function
// (not the GPU's own work), frameMs the time between frames. Inspection scripts wait on .frames
// and .done.

/**
 * The metrics of `renderer`'s frames. Returns { values (the metrics object: exposure, fabrics,
 * pixelRatio and the like are set on it by the scene), frame({ cpuMs, frameMs, camera, clouds,
 * targets }) }. The frame callback is available only in inspection mode.
 */
export function createMetrics({ renderer, params, inspecting }) {
  const values = { frames: 0, cpuMs: 0, frameMs: 0 };
  const inspectingFrame = inspecting || ['cam', 'off', 'seed', 'theme', 'look', 'shot'].some((k) => params.has(k));
  function frame({ cpuMs, frameMs, camera, clouds, targets }) {
    window.__interiorMetrics = values;
    values.frames++;
    values.eye = camera.position.toArray().map((v) => +v.toFixed(3));
    if (clouds) values.clouds = clouds();
    if (values.frames > 15 && values.frames <= 45) {
      values.cpuMs += cpuMs / 30;
      values.frameMs += frameMs / 30;
    }
    if (values.frames === 46) {
      values.triangles = renderer.info.render.triangles;
      values.calls = renderer.info.render.calls;
      values.textures = renderer.info.memory.textures;
      values.geometries = renderer.info.memory.geometries;
      values.targets = targets();
      values.done = true;
      console.info('metrics', JSON.stringify(values));
    }
  }
  return { values, frame: inspectingFrame ? frame : null };
}

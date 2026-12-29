// The fabric photos and the texture store that loads them (the house's fabrics, the stage's
// fabric views).

import { fabrics, createKTX2Loader } from './textures.js';

export { fabrics };

/**
 * Loads and caches fabric textures. Each fabric has a 512px 'preview' and a 2048px 'full'.
 * Textures are shared between meshes; free the ones you no longer need with keep().
 */
export function createTextureStore(renderer) {
  const loader = createKTX2Loader(renderer);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const cache = new Map();
  let disposed = false;

  function get(i, kind) {
    const key = `${i}:${kind}`;
    let entry = cache.get(key);
    if (!entry) {
      entry = {};
      const fabric = fabrics[i];
      entry.promise = loader
        .loadAsync(kind === 'full' ? fabric.fullUrl : fabric.previewUrl)
        .then((texture) => {
          if (disposed || cache.get(key) !== entry) {
            texture.dispose();
            return null;
          }
          texture.anisotropy = anisotropy;
          entry.texture = texture;
          return texture;
        })
        .catch((err) => {
          console.error(fabric.name, err);
          if (cache.get(key) === entry) cache.delete(key); // the next get() tries again
          return null;
        });
      cache.set(key, entry);
    }
    return entry.promise;
  }

  return {
    get,

    /** Disposes every cached texture for which keepFn(index, kind) is false. */
    keep(keepFn) {
      for (const [key, entry] of cache) {
        const [i, kind] = key.split(':');
        if (keepFn(Number(i), kind)) continue;
        entry.texture?.dispose();
        cache.delete(key);
      }
    },

    dispose() {
      disposed = true;
      for (const entry of cache.values()) entry.texture?.dispose();
      cache.clear();
      loader.dispose();
    },
  };
}

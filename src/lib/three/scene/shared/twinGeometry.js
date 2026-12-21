// A twin geometry shares its source's vertex data (the same BufferAttributes) and has an index of
// its own (style/mirrorTrim.js, style/inkTrim.js). three.js frees the graphics card's copy of every
// attribute a disposed geometry holds, the shared ones too: the source then uploads them again from
// the page's copy, which the baked plants no longer keep (vegetation/stylised.js CPU_KEEP). So the
// shared attributes are taken off the twin before it is disposed: only what it owns is freed.

/** Disposes `geometry`, a twin of `source`, leaving the attributes and index it shares with `source`. */
export function disposeTwinGeometry(geometry, source) {
  if (!geometry) return;
  if (source) {
    for (const [name, attr] of Object.entries(geometry.attributes))
      if (source.attributes[name] === attr) geometry.deleteAttribute(name);
    if (geometry.index && geometry.index === source.index) geometry.setIndex(null);
  }
  geometry.dispose();
}

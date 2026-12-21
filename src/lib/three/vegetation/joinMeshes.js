// The plants' meshes joined into fewer (the user, 2026-12-16: "lets join meshes together .. for
// trees and busehes lets try keep it below 100"): every tree shape baked its own meshes with its
// own materials (each tree made its own, the same in all but the object), so one square of ground
// held a mesh per shape and part. Here the meshes whose materials are the same in every value (the
// shaders, the uniforms, the textures' pixels), on the same layers, with the same shadows and the
// same vertex layout, in the same square, become one mesh with one of those materials: one draw
// call where there were many. The look does not change: the same triangles, the same material.
// With `palette`, meshes whose materials differ only in their uniforms' values (the trees' colours
// and bark) join too: one material, each one's values a row of a palette texture (paletteMaterial;
// the user, 2026-12-16: "everything above the 11 draw should have less than 4").

import * as THREE from 'three';

const HASH_STEP = 3; // a texture's pixels hashed every 3rd value: enough to tell the plants' masks apart (measured: no two differ only between)
const MAX_PALETTE_ROWS = 256; // materials in one palette: its rows (the palette's height, far under any GPU's texture limit)

const textureKeys = new WeakMap();
/** A texture by what it shows: its pixels (sampled), size and how it is read. */
function textureKey(t) {
  if (textureKeys.has(t)) return textureKeys.get(t);
  const img = t.image;
  let k = `${t.constructor.name}:${img?.width}x${img?.height}x${img?.depth ?? 1}`;
  const d = img?.data;
  if (d) {
    let h = 0;
    for (let i = 0; i < d.length; i += HASH_STEP) h = (Math.imul(h, 31) + d[i]) | 0;
    k += `:${d.length}:${h}`;
  } else k += `:${t.uuid}`; // a picture: the same only if the same texture
  k += `:${t.repeat.x},${t.repeat.y},${t.offset.x},${t.offset.y},${t.wrapS},${t.wrapT},${t.magFilter},${t.minFilter},${t.colorSpace},${t.flipY}`;
  textureKeys.set(t, k);
  return k;
}
const valueKey = (v) => {
  if (v == null || typeof v !== 'object') return typeof v === 'number' ? +v.toPrecision(7) : v;
  if (v.isTexture) return textureKey(v);
  if (v.isMaterial) return materialKey(v); // the bougainvillea's edge pass (userData.edge)
  if (v.isColor) return [v.r, v.g, v.b].map(valueKey);
  if (v.toArray) return v.toArray().map(valueKey);
  if (Array.isArray(v) || ArrayBuffer.isView(v)) return Array.from(v, valueKey);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, valueKey(x)]));
};
const SKIP = new Set(['uuid', 'id', 'name', 'version', 'uniforms', 'userData', 'type', 'isMaterial']);
/** A material's own fields (not its uniforms) by value. */
function ownKey(m) {
  const own = {};
  for (const [k, v] of Object.entries(m)) {
    if (SKIP.has(k) || k.startsWith('_') || typeof v === 'function') continue;
    own[k] = valueKey(v);
  }
  return own;
}
const materialKeys = new WeakMap();
/** A material by every value it draws with (null: one that cannot be compared, kept apart). */
export function materialKey(m) {
  if (!m || Array.isArray(m)) return null;
  if (materialKeys.has(m)) return materialKeys.get(m);
  const uniforms = m.uniforms
    ? Object.fromEntries(Object.entries(m.uniforms).map(([k, u]) => [k, valueKey(u.value)]))
    : null;
  const k = JSON.stringify([
    m.type,
    ownKey(m),
    uniforms,
    valueKey(m.userData),
    m.onBeforeCompile?.toString(),
    m.customProgramCacheKey?.toString(),
  ]);
  materialKeys.set(m, k);
  return k;
}

const shapeKeys = new WeakMap();
/** A uniform's kind ('f', 'c', 'v2'.., a DataTexture by its size and format), or null for one a palette cannot hold. */
const uniformKind = (v) =>
  typeof v === 'number'
    ? 'f'
    : v?.isColor
      ? 'c'
      : v?.isVector2
        ? 'v2'
        : v?.isVector3
          ? 'v3'
          : v?.isVector4
            ? 'v4'
            : v?.isDataTexture && !v.isDataArrayTexture && v.image?.data
              ? `t:${v.image.width}x${v.image.height}:${v.format}:${v.type}:${v.image.data.constructor.name}`
              : null;
/**
 * A ShaderMaterial by all but its uniforms' values (their kinds stay): materials with the same shape
 * key can share one program, their values in a palette (paletteMaterial). null for a material that
 * cannot (one with its own draw hook, or an edge pass of its own).
 */
export function shapeKey(m) {
  if (!m?.isShaderMaterial || m.onBeforeRender !== THREE.Material.prototype.onBeforeRender) return null;
  if (shapeKeys.has(m)) return shapeKeys.get(m);
  let k = null;
  if (!Object.values(m.userData).some((v) => v?.isMaterial)) {
    const kinds = Object.fromEntries(
      Object.entries(m.uniforms).map(([name, u]) => [name, uniformKind(u.value) ?? valueKey(u.value)]),
    );
    k = JSON.stringify([
      'palette',
      ownKey(m),
      kinds,
      valueKey(m.userData),
      m.onBeforeCompile?.toString(),
      m.customProgramCacheKey?.toString(),
    ]);
  }
  shapeKeys.set(m, k);
  return k;
}

const VEC = { f: 'x', v2: 'xy', v3: 'xyz', c: 'xyz', v4: 'xyzw' };
/**
 * One ShaderMaterial for `materials` (the same shapeKey): the uniforms whose values differ come from
 * a palette texture, a row per material (its index: the `palId` attribute, per vertex or per
 * instance), a DataTexture uniform that differs from a texture array, a layer per material. The
 * uniforms that do not differ stay the first material's own (the same objects: a value the scene
 * changes, the sun, still reaches it).
 */
function paletteMaterial(materials) {
  const [head] = materials;
  const differ = [],
    textures = [];
  for (const [name, u] of Object.entries(head.uniforms)) {
    const kind = uniformKind(u.value);
    if (
      !kind ||
      materials.every((m) => JSON.stringify(valueKey(m.uniforms[name].value)) === JSON.stringify(valueKey(u.value)))
    )
      continue;
    (kind.startsWith('t:') ? textures : differ).push([name, kind]);
  }
  const rows = materials.length;
  // Packed into texels (a value never across two), so few; each shader reads the texels it uses, once
  // (read per vertex and handed on as flat varyings it cost more: the leaves have millions of corners).
  const slots = new Map();
  let texels = 0,
    free = 0;
  for (const [name, kind] of differ) {
    const n = VEC[kind].length;
    if (free < n) (texels++, (free = 4));
    slots.set(name, [kind, texels - 1, 4 - free]);
    free -= n;
  }
  const width = Math.max(1, texels);
  const data = new Float32Array(width * rows * 4);
  materials.forEach((m, row) =>
    differ.forEach(([name]) => {
      const v = m.uniforms[name].value,
        [, t, c] = slots.get(name);
      const arr = typeof v === 'number' ? [v] : v.isColor ? [v.r, v.g, v.b] : v.toArray();
      data.set(arr, (row * width + t) * 4 + c);
    }),
  );
  const palette = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType);
  palette.needsUpdate = true;
  const uniforms = { ...head.uniforms, palette: { value: palette } };
  for (const [name] of differ) delete uniforms[name];
  for (const [name] of textures) {
    const first = head.uniforms[name].value,
      { width, height } = first.image;
    const per = first.image.data.length;
    const layers = new first.image.data.constructor(per * rows);
    materials.forEach((m, i) => layers.set(m.uniforms[name].value.image.data, i * per));
    const array = new THREE.DataArrayTexture(layers, width, height, rows);
    for (const k of [
      'format',
      'type',
      'magFilter',
      'minFilter',
      'wrapS',
      'wrapT',
      'anisotropy',
      'colorSpace',
      'generateMipmaps',
      'flipY',
      'unpackAlignment',
    ])
      array[k] = first[k];
    array.needsUpdate = true;
    delete uniforms[name];
    uniforms[`${name}Layers`] = { value: array };
  }
  const texNames = new Set(textures.map(([n]) => n));
  const rewrite = (src, vertex) => {
    const declared = [];
    // `uniform T a, b;`: the palette's become globals of the shader, set at the top of main().
    src = src.replace(/uniform\s+(\w+)\s+([^;]+);/g, (all, type, list) => {
      const parts = list.split(',').map((x) => x.trim());
      const pal = parts.filter((n) => slots.has(n)),
        tex = parts.filter((n) => texNames.has(n)),
        keep = parts.filter((n) => !slots.has(n) && !texNames.has(n));
      declared.push(...pal);
      let out = keep.length ? `uniform ${type} ${keep.join(', ')};` : '';
      if (pal.length) out += ` ${type} ${pal.join(', ')};`;
      for (const n of tex) out += ` uniform highp sampler2DArray ${n}Layers;`;
      return out;
    });
    for (const n of texNames) {
      src = src
        .replace(new RegExp(`texture2D\\(\\s*${n}\\s*,`, 'g'), `palTexture(${n}Layers,`)
        .replace(new RegExp(`textureSize\\(\\s*${n}\\s*,`, 'g'), `palSize(${n}Layers,`);
    }
    const used = new Set(declared.map((n) => slots.get(n)[1]));
    const head = `uniform highp sampler2D palette;\n${vertex ? 'attribute float palId;\n' : ''}flat varying int vPal;\n${texNames.size ? 'vec4 palTexture(highp sampler2DArray t, vec2 uv) { return texture(t, vec3(uv, float(vPal))); }\nivec2 palSize(highp sampler2DArray t, int l) { return textureSize(t, l).xy; }\n' : ''}`;
    const fetch =
      [...used].map((t) => `  vec4 palV${t} = texelFetch(palette, ivec2(${t}, vPal), 0);`).join('\n') + '\n';
    const sets =
      fetch +
      declared
        .map((n) => {
          const [k, t, c] = slots.get(n);
          return `  ${n} = palV${t}.${'xyzw'.slice(c, c + VEC[k].length)};`;
        })
        .join('\n');
    const at = src.indexOf('void main()');
    const open = src.indexOf('{', at) + 1;
    return head + src.slice(0, open) + `\n${vertex ? '  vPal = int(palId + 0.5);\n' : ''}${sets}\n` + src.slice(open);
  };
  const m = head.clone();
  m.uniforms = uniforms;
  m.vertexShader = rewrite(head.vertexShader, true);
  m.fragmentShader = rewrite(head.fragmentShader, false);
  m.defaultAttributeValues = { ...head.defaultAttributeValues, palId: [0] };
  m.onBeforeCompile = head.onBeforeCompile;
  m.customProgramCacheKey = head.customProgramCacheKey;
  m.userData = { ...head.userData };
  m.name = `${head.name || head.type} (palette of ${rows})`;
  const dispose = m.dispose.bind(m);
  m.dispose = () => (dispose(), palette.dispose(), textures.forEach(([n]) => uniforms[`${n}Layers`].value.dispose()));
  return m;
}

const attributeKey = (g) =>
  Object.entries(g.attributes)
    .map(
      ([n, a]) =>
        `${n}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}:${!!a.isInstancedBufferAttribute}:${!!a.isFloat16BufferAttribute}`,
    )
    .sort()
    .join(',') + `|${!!g.index}|${Object.keys(g.morphAttributes).length}`;

/** The vertices and index a mesh draws (its draw range: a prefix of its copies), or null for none. */
function drawnPart(g) {
  if (g.isInstancedBufferGeometry) {
    const n = Math.min(
      g.instanceCount,
      g.attributes[Object.keys(g.attributes).find((k) => g.attributes[k].isInstancedBufferAttribute)]?.count ?? 0,
    );
    return n > 0 ? { instances: n } : null;
  }
  const index = g.index?.array;
  const total = index ? index.length : g.attributes.position.count;
  const start = g.drawRange.start,
    count = Math.min(total - start, g.drawRange.count);
  if (count <= 0) return null;
  let vertices = g.attributes.position.count;
  if (index && start === 0) {
    let max = -1;
    for (let i = 0; i < count; i++) if (index[i] > max) max = index[i];
    vertices = max + 1;
  }
  return { start, count, vertices };
}

/** One geometry of `list` ([geometry, its drawnPart, palette row or null]), all with the same layout. */
function joinGeometries(list) {
  const [first] = list;
  const g0 = first[0];
  if (g0.isInstancedBufferGeometry) {
    // The leaf cards (leafInstances.js): the card is shared, the leaves follow one another.
    const out = new THREE.InstancedBufferGeometry();
    let n = 0;
    for (const [, p] of list) n += p.instances;
    for (const [name, a] of Object.entries(g0.attributes)) {
      if (!a.isInstancedBufferAttribute) {
        out.setAttribute(name, a);
        continue;
      }
      const arr = new a.array.constructor(n * a.itemSize);
      let o = 0;
      for (const [g, p] of list) {
        arr.set(g.attributes[name].array.subarray(0, p.instances * a.itemSize), o);
        o += p.instances * a.itemSize;
      }
      const joined = new THREE.InstancedBufferAttribute(arr, a.itemSize, a.normalized);
      if (a.isFloat16BufferAttribute) joined.isFloat16BufferAttribute = true;
      out.setAttribute(name, joined);
    }
    if (list[0][2] != null) {
      const ids = new Float32Array(n); // not bytes: ANGLE on Direct3D converts a 1-byte attribute on every draw
      let o = 0;
      for (const [, p, id] of list) ids.fill(id, o, (o += p.instances));
      out.setAttribute('palId', new THREE.InstancedBufferAttribute(ids, 1));
    }
    out.setIndex(g0.index);
    out.instanceCount = n;
    return out;
  }
  const out = new THREE.BufferGeometry();
  let vertices = 0,
    indices = 0;
  for (const [, p] of list) {
    vertices += p.vertices;
    indices += p.count;
  }
  for (const [name, a] of Object.entries(g0.attributes)) {
    const arr = new a.array.constructor(vertices * a.itemSize);
    let o = 0;
    for (const [g, p] of list) {
      arr.set(g.attributes[name].array.subarray(0, p.vertices * a.itemSize), o);
      o += p.vertices * a.itemSize;
    }
    const joined = new THREE.BufferAttribute(arr, a.itemSize, a.normalized);
    if (a.isFloat16BufferAttribute) joined.isFloat16BufferAttribute = true;
    out.setAttribute(name, joined);
  }
  if (list[0][2] != null) {
    const ids = new Float32Array(vertices);
    let o = 0;
    for (const [, p, id] of list) ids.fill(id, o, (o += p.vertices));
    out.setAttribute('palId', new THREE.BufferAttribute(ids, 1));
  }
  if (g0.index) {
    const index = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
    let o = 0,
      base = 0;
    for (const [g, p] of list) {
      const src = g.index.array;
      for (let i = 0; i < p.count; i++) index[o + i] = src[p.start + i] + base;
      o += p.count;
      base += p.vertices;
    }
    out.setIndex(new THREE.BufferAttribute(index, 1));
  }
  return out;
}

/**
 * Joins the meshes directly under `root` that can be one: the same material values (materialKey),
 * layers, shadows, culling, vertex layout, and the same `cellOf(mesh)` (a square of ground: the
 * camera still skips the squares out of view). Meshes that draw nothing go. Only meshes with no
 * transform of their own (baked in place), no children and their page copy still there. `onJoined(geometry)`
 * for each new geometry. `palette` (true, or a test of a mesh): the meshes whose materials differ only in
 * their uniforms' values join too, with one palette material (paletteMaterial). Returns { before, after, dropped, materials }.
 */
export function joinMeshes(root, { cellOf = () => '', onJoined = null, palette = false } = {}) {
  const groups = new Map();
  const meshes = root.children.filter(
    (o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.children.length === 0,
  );
  let before = 0,
    dropped = 0;
  const identity = new THREE.Matrix4();
  for (const mesh of meshes) {
    const g = mesh.geometry;
    if (!mesh.visible) continue;
    before++;
    const part = drawnPart(g);
    if (!part) {
      mesh.removeFromParent();
      g.dispose();
      dropped++;
      continue;
    }
    const mk = materialKey(mesh.material);
    const sk = palette && (palette === true || palette(mesh)) ? shapeKey(mesh.material) : null;
    if (
      !mk ||
      !g.attributes.position?.array ||
      !mesh.matrix.equals(identity) ||
      mesh.onBeforeRender !== THREE.Mesh.prototype.onBeforeRender
    )
      continue;
    const key = [
      sk ?? mk,
      // with a palette, the shadow's cut-out material may differ in its values too (a leaf's mask)
      (sk && mesh.customDepthMaterial ? shapeKey(mesh.customDepthMaterial) : materialKey(mesh.customDepthMaterial)) ??
        '',
      materialKey(mesh.customDistanceMaterial) ?? '',
      mesh.layers.mask,
      mesh.castShadow,
      mesh.receiveShadow,
      mesh.frustumCulled,
      mesh.renderOrder,
      attributeKey(g),
      // a palette: the card's own corners may differ, the leaves are drawn from the first's
      g.isInstancedBufferGeometry
        ? `${g.index?.array.join()}|${g.attributes.uv?.array.join()}|${g.attributes.corner?.array.join()}`
        : '',
      JSON.stringify(mesh.userData),
      cellOf(mesh),
    ].join('#');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push([mesh, part]);
  }
  const paletteMaterials = new Map(); // the palette materials made, by their materials' keys: the same list shares one
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const [head] = list[0];
    // Different materials of one shape: one palette material, each mesh's row its material's.
    const distinct = [...new Map(list.map(([m]) => [materialKey(m.material), m.material])).entries()];
    let material = head.material,
      depth = head.customDepthMaterial,
      rowOf = null;
    if (distinct.length > 1) {
      if (distinct.length > MAX_PALETTE_ROWS) continue;
      const ordered = distinct.sort((a, b) => (a[0] < b[0] ? -1 : 1));
      // The shadow's material by the same rows: one per material, or the group stays apart.
      const depthOf = new Map();
      for (const [m] of list) {
        const mk = materialKey(m.material),
          dk = materialKey(m.customDepthMaterial) ?? 'none';
        depthOf.set(mk, depthOf.has(mk) && depthOf.get(mk)[0] !== dk ? ['clash'] : [dk, m.customDepthMaterial]);
      }
      if ([...depthOf.values()].some(([dk]) => dk === 'clash')) continue;
      const depths = ordered.map(([mk]) => depthOf.get(mk));
      const k = ordered.map(([mk]) => mk).join('|');
      if (!paletteMaterials.has(k)) {
        paletteMaterials.set(k, paletteMaterial(ordered.map(([, m]) => m)));
        if (new Set(depths.map(([dk]) => dk)).size > 1)
          paletteMaterials.set(`${k}|depth`, paletteMaterial(depths.map(([, d]) => d)));
      }
      material = paletteMaterials.get(k);
      depth = paletteMaterials.get(`${k}|depth`) ?? head.customDepthMaterial;
      const rows = new Map(ordered.map(([mk], i) => [mk, i]));
      rowOf = (m) => rows.get(materialKey(m.material));
    }
    const geometry = joinGeometries(list.map(([m, p]) => [m.geometry, p, rowOf ? rowOf(m) : null]));
    const spheres = list.map(
      ([m]) => m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere),
    );
    const box = new THREE.Box3();
    for (const s of spheres)
      if (s.radius >= 0)
        box.union(new THREE.Box3().setFromCenterAndSize(s.center, new THREE.Vector3().setScalar(2 * s.radius)));
    const sphere = new THREE.Sphere();
    box.getCenter(sphere.center);
    for (const s of spheres)
      if (s.radius >= 0) sphere.radius = Math.max(sphere.radius, sphere.center.distanceTo(s.center) + s.radius);
    geometry.boundingSphere = sphere;
    onJoined?.(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `${head.name.replace(/^\S+ /, '')} (joined ${list.length}${rowOf ? `, ${distinct.length} materials` : ''})`;
    for (const k of ['castShadow', 'receiveShadow', 'frustumCulled', 'renderOrder', 'customDistanceMaterial'])
      mesh[k] = head[k];
    mesh.customDepthMaterial = depth;
    mesh.layers.mask = head.layers.mask;
    mesh.userData = { ...head.userData };
    root.add(mesh);
    for (const [m] of list) {
      m.removeFromParent();
      m.geometry.dispose();
    }
  }
  let after = 0;
  for (const o of root.children) if (o.isMesh && o.visible) after++;
  return { before, after, dropped, materials: [...paletteMaterials.values()] };
}

/**
 * Gives the meshes directly under `root` whose materials differ only in their colour (and draw
 * their vertex colours) one material: each colour multiplied into its mesh's vertex colours, the
 * shared material white, so joinMeshes can then join them (the user, 2026-12-16: "drwas beed to go
 * under 150 altogether"). The shader draws colour times vertex colour either way: the same picture.
 * A material no other differs from only in colour is left as it is. Returns a Map of each material
 * replaced to its shared white copy (the copies are the caller's to dispose).
 */
export function shareColours(root) {
  // two shader changes from one function can differ in what they close over (the floor's and the
  // table tops' gloss): told apart by the function itself, not its text
  const changes = new Map();
  const changeOf = (f) => (changes.has(f) ? changes.get(f) : (changes.set(f, changes.size), changes.size - 1));
  const byKey = new Map(); // a material's key with its colour white -> [its white copy, the meshes]
  for (const mesh of root.children) {
    const m = mesh.material;
    if (
      !mesh.isMesh ||
      mesh.isInstancedMesh ||
      Array.isArray(m) ||
      !m.vertexColors ||
      !m.color ||
      !mesh.geometry?.attributes.color
    )
      continue;
    const white = m.clone();
    white.color.set(0xffffff);
    // what copy() leaves out: its shader's own changes (the floor's gloss), so the key tells them apart
    white.onBeforeCompile = m.onBeforeCompile;
    white.customProgramCacheKey = m.customProgramCacheKey;
    const own = materialKey(white);
    if (!own) continue;
    const key = `${own}|${changeOf(m.onBeforeCompile)}`;
    if (!byKey.has(key)) byKey.set(key, [white, []]);
    else white.dispose();
    byKey.get(key)[1].push(mesh);
  }
  const swapped = new Map();
  for (const [white, meshes] of byKey.values()) {
    if (new Set(meshes.map((o) => o.material)).size < 2) {
      white.dispose();
      continue;
    }
    for (const mesh of meshes) {
      const c = mesh.material.color;
      const baked = mesh.geometry.attributes.color.clone();
      for (let i = 0; i < baked.count; i++)
        baked.setXYZ(i, baked.getX(i) * c.r, baked.getY(i) * c.g, baked.getZ(i) * c.b);
      mesh.geometry.setAttribute('color', baked);
      swapped.set(mesh.material, white);
      mesh.material = white;
    }
  }
  return swapped;
}

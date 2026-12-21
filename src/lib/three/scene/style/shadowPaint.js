// The painted shadows' maps, drawn on the graphics card (style/blend.js).
//
// The blend paints the shadows under things outside (trees, benches, hedges, soft bands at the
// kerbs) into two top-down maps that the ground reads by its own x, z. They are painted again
// whenever the sun moves (the time of day), and over a thousand shapes into 2048² texels took the
// processor up to a second at a low sun (long shadows, big boxes). Here each shape is one quad
// over its box, and its fragment shader works out the same darkness the shapes are defined by
// (blend.js ellipse, swept, band); the darkest shape wins (max blending), as shadows do not add up.
// A repaint is a draw of a thousand quads: about a millisecond.
//
// A shape's `paint` is { kind, a, b, c } (three vec4s; c.w says which kind):
//   ellipse  a: centre x, z, unit along x, z  b: along, across (m), dark, soft
//   swept    a: centre x, z, half sizes x, z  b: offsets o0 x, z, o1 x, z  c: dark, edge, steps
//   band     a: start x, z, unit along x, z   b: side x, z, length, width  c: dark

import * as THREE from 'three';

const KIND = { ellipse: 0, swept: 1, band: 2 };

const VERTEX = /* glsl */ `
attribute vec4 box;   // x0, z0, x1, z1: the shape's box (m)
attribute vec4 pa;
attribute vec4 pb;
attribute vec4 pc;
uniform vec4 rect;    // the map: x0, z0, 1/width, 1/depth (m)
varying vec2 vXZ;
varying vec4 vA;
varying vec4 vB;
varying vec4 vC;
void main() {
  vXZ = mix( box.xy, box.zw, position.xy + 0.5 );
  vA = pa; vB = pb; vC = pc;
  gl_Position = vec4( ( vXZ - rect.xy ) * rect.zw * 2.0 - 1.0, 0.0, 1.0 );
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vXZ;
varying vec4 vA;
varying vec4 vB;
varying vec4 vC;
float ellipseAt( vec2 p ) {
  vec2 d = p - vA.xy;
  float a = dot( d, vA.zw ) / vB.x, c = ( d.y * vA.z - d.x * vA.w ) / vB.y;
  return vB.z * ( 1.0 - smoothstep( 1.0 - vB.w, 1.0, length( vec2( a, c ) ) ) );
}
float sweptAt( vec2 p ) {
  float edge = max( vC.y, 1e-4 ), best = 0.0;
  for ( int i = 0; i <= 32; i++ ) {
    if ( float( i ) > vC.z ) break;
    vec2 at = vA.xy + mix( vB.xy, vB.zw, float( i ) / vC.z );
    vec2 q = abs( p - at ) - vA.zw;
    float d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ); // the box's signed distance
    best = max( best, 1.0 - smoothstep( -edge, edge, d ) );
    if ( best >= 1.0 ) break;
  }
  return vC.x * best;
}
float bandAt( vec2 p ) {
  vec2 d = p - vA.xy;
  float t = dot( d, vA.zw ), n = dot( d, vB.xy );
  if ( t < -0.02 || t > vB.z + 0.02 || n < 0.0 || n > vB.w ) return 0.0; // the ends overlap a little: no seams at the bends
  float k = 1.0 - n / vB.w;
  return vC.x * k * k;
}
void main() {
  float v = vC.w < 0.5 ? ellipseAt( vXZ ) : vC.w < 1.5 ? sweptAt( vXZ ) : bandAt( vXZ );
  gl_FragColor = vec4( v, 0.0, 0.0, 1.0 );
}`;

/** The packed numbers of an ellipse (see blend.js ellipse). */
export const ellipsePaint = (cx, cz, dx, dz, along, across, dark, soft) => ({
  a: [cx, cz, dx, dz],
  b: [along, across, dark, soft],
  c: [0, 0, 0, KIND.ellipse],
});
/** The packed numbers of a swept box (blend.js swept). */
export const sweptPaint = (cx, cz, hx, hz, o0, o1, dark, edge, steps) => ({
  a: [cx, cz, hx, hz],
  b: [o0[0], o0[1], o1[0], o1[1]],
  c: [dark, edge, steps, KIND.swept],
});
/** The packed numbers of a band (blend.js band). */
export const bandPaint = (a, u, side, len, width, dark) => ({
  a: [a[0], a[1], u[0], u[1]],
  b: [side[0], side[1], len, width],
  c: [dark, 0, 0, KIND.band],
});

/**
 * A painter of shadow maps on `renderer`. paint(shapes, texel, maxSize, target?) returns
 * { target, texture, rect: [x0, z0, 1/width, 1/depth], size, texel } or null (no shapes): pass the
 * last result's target back to paint into it again (it is resized). dispose() frees the painter's own.
 */
export function createShadowPainter(renderer) {
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { rect: { value: new THREE.Vector4() } },
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.PlaneGeometry(1, 1);
  const camera = new THREE.OrthographicCamera(); // WebGLRenderer needs a camera, while the shader places the quads.
  const clear = new THREE.Color();

  function paint(shapes, texel, maxSize, target = null) {
    if (!shapes.length) {
      target?.dispose();
      return null;
    }
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity;
    for (const s of shapes) {
      x0 = Math.min(x0, s.box[0]);
      z0 = Math.min(z0, s.box[1]);
      x1 = Math.max(x1, s.box[2]);
      z1 = Math.max(z1, s.box[3]);
    }
    x0 -= texel;
    z0 -= texel;
    x1 += texel;
    z1 += texel;
    const w = Math.max(2, Math.min(maxSize, Math.ceil((x1 - x0) / texel)));
    const h = Math.max(2, Math.min(maxSize, Math.ceil((z1 - z0) / texel)));
    const rect = new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));

    if (!target) {
      target = new THREE.WebGLRenderTarget(w, h, {
        format: THREE.RedFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: false,
        magFilter: THREE.LinearFilter,
        minFilter: THREE.LinearFilter,
      });
    } else target.setSize(w, h);

    const n = shapes.length;
    const attrs = {
      box: new Float32Array(n * 4),
      pa: new Float32Array(n * 4),
      pb: new Float32Array(n * 4),
      pc: new Float32Array(n * 4),
    };
    shapes.forEach((s, i) => {
      attrs.box.set(s.box, i * 4);
      attrs.pa.set(s.paint.a, i * 4);
      attrs.pb.set(s.paint.b, i * 4);
      attrs.pc.set(s.paint.c, i * 4);
    });
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.getAttribute('position'));
    for (const [name, array] of Object.entries(attrs))
      geometry.setAttribute(name, new THREE.InstancedBufferAttribute(array, 4));
    geometry.instanceCount = n;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    material.uniforms.rect.value.copy(rect);

    const was = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), autoClear: renderer.autoClear };
    renderer.getClearColor(clear);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.autoClear = false;
    renderer.render(mesh, camera);
    renderer.autoClear = was.autoClear;
    renderer.setClearColor(clear, was.alpha);
    renderer.setRenderTarget(was.target);
    geometry.dispose(); // its quad's position and index stay with `quad`

    return {
      target,
      texture: target.texture,
      rect,
      size: [w, h],
      texel: +Math.max((x1 - x0) / w, (z1 - z0) / h).toFixed(3),
    };
  }

  return {
    paint,
    dispose() {
      material.dispose();
      quad.dispose();
    },
  };
}

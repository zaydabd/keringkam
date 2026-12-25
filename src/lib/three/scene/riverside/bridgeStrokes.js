// The bridge's brush strokes, painted once into a picture (the user, 2026-12-26: "first fix the bridge").
// They are noise, about 900 hashes a pixel, and never change; worked out in the bridge's own shader they
// were most of what the bridge cost: about an eighth of a Medium frame on the window (PERFORMANCE.md).
//
// The picture holds three charts side by side, one for each way a surface can face (x, y, z), over the
// bridge's box. The noise is a solid one: each chart is a slice of it, through the tower where it can
// be. A slanted face mixes the charts by how much it faces each way, as the shader always did. Each
// texel keeps the strokes, the warm and cool dabs, the worn edges' noise and the broad drift.

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const DENSITY = [12, 24]; // texels a model unit, along a stroke and across it: about a pixel of the window view at 1080p
const LARGEST = 1024; // texels a side of a chart, at most
const MARGIN = 1; // model units round the bridge's box
// Which way each chart faces, and what runs along it and up it (0 x, 1 y, 2 z): the strokes lie along the first.
const CHARTS = [
  { along: 2, up: 1 },
  { along: 0, up: 2 },
  { along: 0, up: 1 },
];

/**
 * Where the charts go in the picture for a bridge in `box` (a THREE.Box3, model units): { width, height,
 * charts: [{ x, y, w, h }] in shares of the picture, spans: [[from, size] along, [from, size] up] }.
 */
export function layCharts(box) {
  const from = box.min.toArray().map((v) => v - MARGIN);
  const size = box.max.toArray().map((v, i) => v + MARGIN - from[i]);
  const texels = (length, density) => Math.min(LARGEST, Math.ceil(length * density));
  const sizes = CHARTS.map(({ along, up }) => [texels(size[along], DENSITY[0]), texels(size[up], DENSITY[1])]);
  const width = sizes.reduce((sum, [w]) => sum + w, 0);
  const height = Math.max(...sizes.map(([, h]) => h));
  let x = 0;
  const charts = CHARTS.map(({ along, up }, i) => {
    const [w, h] = sizes[i];
    const at = {
      x: x / width,
      w: w / width,
      h: h / height,
      along: [from[along], size[along]],
      up: [from[up], size[up]],
    };
    x += w;
    return at;
  });
  return { width, height, charts };
}

// The loops count to a uniform (FOUR), not to a fixed number: a driver may write fixed ones out in
// full, 864 hashes here, and Direct3D took 5 s over this one shader (2026-12-23).
const FOUR = 4;
const PAINT = /* glsl */ `
uniform int uFour;
uniform vec4 uAlong; // the chart: from, size along; from, size up (model units)
uniform vec3 uSlice; // where the chart cuts the noise
uniform int uChart;
uniform float uScale;
varying vec2 vUv;
float bH(vec3 p){p=fract(p*0.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float bN(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(bH(i),bH(i+vec3(1,0,0)),f.x),mix(bH(i+vec3(0,1,0)),bH(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(bH(i+vec3(0,0,1)),bH(i+vec3(1,0,1)),f.x),mix(bH(i+vec3(0,1,1)),bH(i+vec3(1,1,1)),f.x),f.y),f.z);}
float bF(vec3 p){float a=.5,s=0.;for(int i=0;i<uFour;i++){s+=a*bN(p);p*=2.03;a*=.5;}return s;}
// strokes smeared along the slope of a second noise ("slope blur", 80.lv Ghibli guide)
float bSlope(vec3 p){vec3 q=p;for(int i=0;i<uFour/2;i++){float e=.15,c=0.;vec3 g=vec3(0);
 for(int k=0;k<uFour;k++){vec3 to=vec3(k==1,k==2,k==3);float n=bF(q*.7+to*e);if(k==0)c=n;else g+=to*(n-c)/e;}
 q+=normalize(g+1e-4)*.25;}return bF(q);}
void main() {
  vec2 at = uAlong.xz + vUv * uAlong.yw;
  vec3 P = uChart == 0 ? vec3(uSlice.x, at.y, at.x) : uChart == 1 ? vec3(at.x, uSlice.y, at.y) : vec3(at.x, at.y, uSlice.z);
  vec3 q = uChart == 0 ? vec3(P.y*1.2, P.z*.35, P.x*.1) : uChart == 1 ? vec3(P.x*.35, P.z*1.2, P.y*.1) : vec3(P.x*.35, P.y*1.2, P.z*.1);
  gl_FragColor = vec4(bSlope(q*1.4), bF(P*vec3(.8, 2.4, .8) + 5.), bF(P*3.), bF(P*uScale*.013 + 11.));
}`;

/** For the bridge's fragment shader: strokesAt(P, an), `an` how much the surface faces x, y and z (sum 1). */
export const STROKES = /* glsl */ `
uniform sampler2D tStrokes;
uniform vec4 uStrokeAt[3]; // a chart's place: P times xy plus zw
vec4 strokesAt(vec3 P, vec3 an) {
  return texture2D(tStrokes, P.zy * uStrokeAt[0].xy + uStrokeAt[0].zw) * an.x
       + texture2D(tStrokes, P.xz * uStrokeAt[1].xy + uStrokeAt[1].zw) * an.y
       + texture2D(tStrokes, P.xy * uStrokeAt[2].xy + uStrokeAt[2].zw) * an.z;
}`;

/**
 * The strokes' picture. Returns { uniforms (for STROKES), place(box, slice), paint(renderer), dispose() }:
 * place() once the bridge's box (model units) is known, `slice` a point of the tower; paint() before a
 * frame draws, which paints it the first time after that.
 */
export function createBridgeStrokes(scale) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    anisotropy: 4,
  });
  target.texture.name = 'bridge: brush strokes';
  const at = CHARTS.map(() => new THREE.Vector4());
  let due = null;
  return {
    uniforms: { tStrokes: { value: target.texture }, uStrokeAt: { value: at } },
    place(box, slice) {
      due = { ...layCharts(box), slice };
      due.charts.forEach(({ x, w, h, along, up }, i) => {
        const [sx, sy] = [w / along[1], h / up[1]];
        at[i].set(sx, sy, x - along[0] * sx, -up[0] * sy);
      });
    },
    paint(renderer) {
      if (!due) return;
      const { width, height, charts, slice } = due;
      due = null;
      const material = new THREE.ShaderMaterial({
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: PAINT,
        uniforms: {
          uFour: { value: FOUR },
          uAlong: { value: new THREE.Vector4() },
          uSlice: { value: slice },
          uChart: { value: 0 },
          uScale: { value: scale },
        },
        blending: THREE.NoBlending, // the drift is in the alpha
        depthTest: false,
        depthWrite: false,
      });
      const quad = new FullScreenQuad(material);
      const was = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear };
      renderer.autoClear = false;
      target.setSize(width, height);
      // the smaller pictures are made after the last chart
      charts.forEach(({ x, w, h, along, up }, i) => {
        target.texture.generateMipmaps = i === charts.length - 1;
        target.viewport.set(Math.round(x * width), 0, Math.round(w * width), Math.round(h * height));
        material.uniforms.uAlong.value.set(...along, ...up);
        material.uniforms.uChart.value = i;
        renderer.setRenderTarget(target);
        quad.render(renderer);
      });
      renderer.setRenderTarget(was.target);
      renderer.autoClear = was.autoClear;
      quad.dispose();
      material.dispose();
    },
    dispose: () => target.dispose(),
  };
}

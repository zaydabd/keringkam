// Runs in the page before anything of it (record.mjs): finds which parts of the scene's meshes (geometry/parts.js) show in a
// picture. Every shader gets a few lines more, and can then write a pixel's part in place of its colour, so the answer has
// the page's own cut-outs, wind and depth. Triangles have no number of their own in a shader: a mesh with an index is
// drawn from a copy with every corner written out, where the corner's number says the triangle.
//
//   __partIds.hold()      the page's frames wait, and draw nothing from here on
//   __partIds.run(ms)     lets the page's clock run on: its frames, one after another, without waiting for real time
//   __partIds.track(list) the meshes to tell apart: [{ mesh, parts }]
//   __partIds.look({ width, height, edges, from }, each)   draws the page's camera's view, or that of the camera `from` as
//                         it stands, and calls each(part) for every pixel that shows one, numbered through the whole list. `edges`: soft rims drawn over a solid pass count too
//   __partIds.blended     the tracked meshes found to be see-through: they are not drawn, and not told
(() => {
  const FRAME = 50; // ms of the page's clock a frame, as run() counts it
  const gl2 = WebGL2RenderingContext.prototype;
  const own = {};
  for (const name of ['shaderSource', 'useProgram', 'bufferData', 'drawElements', 'drawArrays']) own[name] = gl2[name];
  own.drawElementsInstanced = gl2.drawElementsInstanced;
  own.drawArraysInstanced = gl2.drawArraysInstanced;

  let quiet = false; // nothing is drawn
  let looking = null; // look()'s options, while it draws
  let object = null; // what three is drawing
  let edge = false; // with a second material over its own
  let program = null;
  const first = new Map(); // tracked mesh -> its first part's number, from 1 (0: no part)
  const blended = new Set();

  // The shaders: main() renamed and called by another that can overwrite its colour.
  const MAIN = /\bvoid\s+main\s*\(/;
  gl2.shaderSource = function (shader, text) {
    if (text.startsWith('#version 300 es') && MAIN.test(text)) {
      if (this.getShaderParameter(shader, this.SHADER_TYPE) === this.VERTEX_SHADER)
        text = `${text.replace(MAIN, 'void partMain(')}
flat out highp int partOf; uniform highp int partCopies;
void main() { partMain(); partOf = partCopies == 1 ? gl_InstanceID : gl_VertexID / 3; }`;
      else if (text.includes('pc_fragColor'))
        text = `${text.replace(MAIN, 'void partMain(')}
flat in highp int partOf; uniform highp int partFirst; uniform highp int partOn;
void main() {
  partMain();
  if (partOn == 0) return;
  highp int id = partFirst == 0 ? 0 : partFirst + partOf;
  pc_fragColor = vec4(ivec4(id, id >> 8, id >> 16, 255) & 255) / 255.0;
}`;
    }
    own.shaderSource.call(this, shader, text);
  };
  gl2.useProgram = function (next) {
    program = next;
    own.useProgram.call(this, next);
  };
  const places = new WeakMap(); // program -> its uniforms' places
  const setPart = (gl, name, value) => {
    if (!places.has(program)) places.set(program, new Map());
    const known = places.get(program);
    if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
    gl.uniform1i(known.get(name), value);
  };

  // The numbers of every buffer: an index's and what it points to.
  const numbers = new WeakMap();
  gl2.bufferData = function (target, data, ...rest) {
    const binding = {
      [this.ARRAY_BUFFER]: 'ARRAY_BUFFER_BINDING',
      [this.ELEMENT_ARRAY_BUFFER]: 'ELEMENT_ARRAY_BUFFER_BINDING',
    };
    if (ArrayBuffer.isView(data) && binding[target]) numbers.set(this.getParameter(this[binding[target]]), data);
    own.bufferData.call(this, target, data, ...rest);
  };

  /** The bound attributes with every corner of the index written out: a vertex array for this program. */
  function writeOut(gl, index) {
    const attributes = [];
    for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES); i++) {
      const at = gl.getAttribLocation(program, gl.getActiveAttrib(program, i).name);
      const get = (what) => gl.getVertexAttrib(at, gl[`VERTEX_ATTRIB_ARRAY_${what}`]);
      if (at < 0 || !get('ENABLED')) continue;
      attributes.push({
        at,
        buffer: get('BUFFER_BINDING'),
        size: get('SIZE'),
        type: get('TYPE'),
        normalized: get('NORMALIZED'),
        divisor: get('DIVISOR'),
        whole: get('INTEGER'),
      });
    }
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    for (const { at, buffer, size, type, normalized, divisor, whole } of attributes) {
      gl.enableVertexAttribArray(at);
      gl.bindBuffer(gl.ARRAY_BUFFER, divisor ? buffer : gl.createBuffer());
      if (!divisor) {
        const from = numbers.get(buffer);
        const out = new from.constructor(index.length * size);
        for (let i = 0; i < index.length; i++)
          for (let k = 0; k < size; k++) out[i * size + k] = from[index[i] * size + k];
        own.bufferData.call(gl, gl.ARRAY_BUFFER, out, gl.STATIC_DRAW);
      }
      if (whole) gl.vertexAttribIPointer(at, size, type, 0, 0);
      else gl.vertexAttribPointer(at, size, type, normalized, 0, 0);
      if (divisor) gl.vertexAttribDivisor(at, divisor);
    }
    return array;
  }

  /** Whether the draw to come counts; its shader is then told what to write. */
  function begin(gl, copies) {
    if (edge ? !looking.edges : gl.isEnabled(gl.BLEND)) {
      if (!edge && first.has(object)) blended.add(object);
      return false;
    }
    if (edge) {
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }
    setPart(gl, 'partOn', 1);
    setPart(gl, 'partCopies', copies);
    setPart(gl, 'partFirst', first.get(object) ?? 0);
    return true;
  }
  function end(gl) {
    setPart(gl, 'partOn', 0);
    if (!edge) return;
    gl.enable(gl.BLEND);
    gl.depthMask(false);
  }
  const drawing = (name, copies, draw = own[name]) => {
    gl2[name] = function (...args) {
      if (quiet && !looking) return;
      if (!looking || !object) return void own[name].apply(this, args);
      if (!begin(this, copies)) return;
      draw.apply(this, args);
      end(this);
    };
  };
  const written = new WeakMap(); // index buffer -> program -> its vertex array
  drawing('drawArrays', 0);
  drawing('drawArraysInstanced', 1);
  drawing('drawElementsInstanced', 1);
  drawing('drawElements', 0, function (mode, count, type, offset) {
    if (!first.has(object)) return void own.drawElements.call(this, mode, count, type, offset);
    const buffer = this.getParameter(this.ELEMENT_ARRAY_BUFFER_BINDING);
    const index = numbers.get(buffer);
    const was = [this.getParameter(this.VERTEX_ARRAY_BINDING), this.getParameter(this.ARRAY_BUFFER_BINDING)];
    if (!written.has(buffer)) written.set(buffer, new Map());
    const ready = written.get(buffer);
    if (!ready.has(program)) ready.set(program, writeOut(this, index));
    this.bindVertexArray(ready.get(program));
    own.drawArrays.call(this, mode, offset / index.BYTES_PER_ELEMENT, count);
    this.bindVertexArray(was[0]);
    this.bindBuffer(this.ARRAY_BUFFER, was[1]);
  });

  // The page's frames.
  const nextFrame = window.requestAnimationFrame.bind(window);
  let held = false;
  let clock = 0;
  let waiting = [];
  window.requestAnimationFrame = (frame) =>
    nextFrame((now) => {
      if (held) return void waiting.push(frame);
      clock = now;
      frame(now);
    });
  const breathe = () => new Promise((resolve) => nextFrame(resolve));

  let target = null;
  let pixels = null;
  let wrapped = null; // the renderer whose draws tell what they draw
  window.__partIds = {
    blended,
    hold() {
      held = quiet = true;
    },
    async run(ms) {
      for (const until = clock + ms; clock < until;) {
        while (!waiting.length) await breathe();
        clock += FRAME;
        const frames = waiting;
        waiting = [];
        for (const frame of frames) frame(clock);
      }
    },
    track(list) {
      let next = 1;
      for (const { mesh, parts } of list) {
        first.set(mesh, next);
        next += parts;
      }
    },
    look({ width, height, edges = false, from = null }, each) {
      const { renderer, scene, composer, viewCull } = window.__interior;
      const camera = from ?? window.__interior.camera;
      if (wrapped !== renderer) {
        wrapped = renderer;
        const draw = renderer.renderBufferDirect;
        renderer.renderBufferDirect = function (cam, sc, geometry, material, o, group) {
          object = o;
          edge = material !== o.material && material === o.material?.userData?.edge;
          draw.call(this, cam, sc, geometry, material, o, group);
          object = null;
          edge = false;
        };
      }
      if (target?.width !== width || target.height !== height) {
        target?.dispose();
        target = new composer.readBuffer.constructor(width, height);
        pixels = new Uint8Array(width * height * 4);
      }
      const { background } = scene;
      const { autoUpdate } = renderer.shadowMap;
      const alpha = renderer.getClearAlpha();
      const colour = renderer.getClearColor(scene.fog.color.clone());
      if (!from) {
        camera.updateMatrixWorld();
        viewCull?.update(camera);
      }
      scene.background = null;
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      looking = { edges };
      renderer.clear();
      renderer.render(scene, camera);
      looking = null;
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
      renderer.setRenderTarget(null);
      renderer.setClearColor(colour, alpha);
      renderer.shadowMap.autoUpdate = autoUpdate;
      scene.background = background;
      const ids = new Uint32Array(pixels.buffer);
      for (let i = 0; i < ids.length; i++) if (ids[i] & 0xffffff) each((ids[i] & 0xffffff) - 1);
    },
  };
})();

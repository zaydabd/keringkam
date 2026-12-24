// The scene's shaders started before anything is built, side by side on the graphics card's own
// threads, while the page builds the room (measured 2026-12-23: a first visit 17 s to 10 s). Their
// text comes from a list made ahead (assets/readymade/shaders-<preset>.bin, `npm run ready-made`).
// three then makes its programs as always: one whose text is in the list gets the started one, any
// other is built as before. So an old list costs time, never the picture.

// The calls that take a program first: they get the started one in its place.
const TAKES_PROGRAM = [
  'useProgram',
  'getProgramParameter',
  'getProgramInfoLog',
  'getActiveUniform',
  'getActiveUniforms',
  'getUniformLocation',
  'getUniformIndices',
  'getUniform',
  'getActiveAttrib',
  'getAttribLocation',
  'getUniformBlockIndex',
  'getActiveUniformBlockName',
  'getActiveUniformBlockParameter',
  'uniformBlockBinding',
  'validateProgram',
  'deleteProgram',
  'isProgram',
];

// What the building of the scene asks the graphics card. Every question waits for the shaders started
// before it, on a driver that builds one at a time all of them (OpenGL, 4.8 s), so askFirst has them
// answered before; three keeps the answers.
const QUESTIONS = [
  'KHR_parallel_shader_compile',
  'OES_texture_float_linear',
  'WEBGL_compressed_texture_astc',
  'WEBGL_compressed_texture_etc1',
  'WEBGL_compressed_texture_etc',
  'WEBGL_compressed_texture_s3tc',
  'EXT_texture_compression_bptc',
  'WEBGL_compressed_texture_pvrtc',
  'WEBKIT_WEBGL_compressed_texture_pvrtc',
];
export function askFirst(renderer) {
  renderer.capabilities.getMaxAnisotropy();
  for (const name of QUESTIONS) renderer.extensions.has(name);
}

const SAMPLERS = [
  'SAMPLER_2D',
  'SAMPLER_3D',
  'SAMPLER_CUBE',
  'SAMPLER_2D_SHADOW',
  'SAMPLER_2D_ARRAY',
  'SAMPLER_2D_ARRAY_SHADOW',
  'SAMPLER_CUBE_SHADOW',
];

/**
 * Starts the programs of `list` ({ lines, texts, programs: [vertex, fragment, places, outputs] }: a text is
 * its lines by their number in `lines`, a program's shaders their number in `texts`, `outputs` how many
 * pictures it draws into at once) in `gl`, and hands them to three as it asks for the same ones.
 * drawAhead(), called now and then while the scene is built, draws the ones with several outputs once,
 * unseen: Direct3D takes a shader to have one until it is drawn, and then builds it again (the clouds': 1 s,
 * ANGLE). It does nothing until all are built, so it never waits.
 * Returns { stats: { started, used, missed }, drawAhead(), dropUnused() }.
 */
export function startShaders(gl, list) {
  const own = Object.fromEntries(
    [
      'createShader',
      'shaderSource',
      'compileShader',
      'attachShader',
      'bindAttribLocation',
      'linkProgram',
      ...TAKES_PROGRAM,
    ].map((name) => [name, gl[name].bind(gl)]),
  );
  const texts = list.texts.map((numbers) => numbers.map((n) => list.lines[n]).join('\n'));
  const stats = { started: 0, used: 0, missed: 0 };
  const waiting = new Map(); // key -> the started programs with it
  const numberOf = new Map(texts.map((text, n) => [text, n]));
  // a program's identity: its shaders' numbers in the list, then the places given to its attributes
  const keyOf = (vertex, fragment, places) => `${vertex} ${fragment} ${places}`;
  const start = ([vertex, fragment, places]) => {
    stats.started++;
    const program = gl.createProgram();
    for (const [type, n] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = own.createShader(type);
      own.shaderSource(shader, texts[n]);
      own.compileShader(shader);
      own.attachShader(program, shader);
      gl.deleteShader(shader); // goes with its program
    }
    for (const [place, name] of places) own.bindAttribLocation(program, place, name);
    own.linkProgram(program);
    const key = keyOf(vertex, fragment, places);
    waiting.set(key, [...(waiting.get(key) ?? []), program]);
    return program;
  };
  const outputsOf = new Map(list.programs.map((entry) => [start(entry), entry[3] ?? 1]));
  let building = [...outputsOf.keys()];
  let ahead = building.filter((program) => outputsOf.get(program) > 1);
  const DONE = gl.getExtension('KHR_parallel_shader_compile')?.COMPLETION_STATUS_KHR;

  const shaders = new WeakMap(); // three's shader -> its type and text
  const asked = new WeakMap(); // three's program -> its shaders and places
  const inPlace = new WeakMap(); // three's program -> the started one
  gl.createShader = (type) => {
    const shader = own.createShader(type);
    shaders.set(shader, { type, text: '' });
    return shader;
  };
  gl.shaderSource = (shader, text) => {
    shaders.get(shader).text = text;
    own.shaderSource(shader, text);
  };
  gl.compileShader = () => {}; // at the link, and only when the program was not started
  gl.attachShader = (program, shader) => {
    if (!asked.has(program)) asked.set(program, { attached: [], places: [] });
    asked.get(program).attached.push(shader);
    own.attachShader(program, shader);
  };
  gl.bindAttribLocation = (program, place, name) => {
    asked.get(program)?.places.push([place, name]);
    own.bindAttribLocation(program, place, name);
  };
  gl.linkProgram = (program) => {
    const { attached, places } = asked.get(program);
    asked.delete(program);
    const number = (type) => numberOf.get(shaders.get(attached.find((s) => shaders.get(s).type === type)).text);
    const started = waiting.get(keyOf(number(gl.VERTEX_SHADER), number(gl.FRAGMENT_SHADER), places))?.pop();
    if (started) {
      stats.used++;
      inPlace.set(program, started);
      return;
    }
    stats.missed++;
    for (const shader of attached) own.compileShader(shader);
    own.linkProgram(program);
  };
  for (const name of TAKES_PROGRAM)
    gl[name] = (program, ...rest) => own[name](inPlace.get(program) ?? program, ...rest);

  /** Draws each of `some` once into one-pixel pictures; what was bound is put back. */
  function drawOnce(some) {
    if (!some.length) return;
    const was = {
      program: gl.getParameter(gl.CURRENT_PROGRAM),
      frame: gl.getParameter(gl.FRAMEBUFFER_BINDING),
      texture: gl.getParameter(gl.TEXTURE_BINDING_2D),
      vertices: gl.getParameter(gl.VERTEX_ARRAY_BINDING),
    };
    // Textures of different kinds may not share a place: each its own. For all of them before the first
    // draw: a question after it would wait for it.
    for (const program of some) {
      own.useProgram(program);
      let place = 0;
      for (let i = own.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
        const { name, type, size } = own.getActiveUniform(program, i);
        if (!SAMPLERS.some((kind) => gl[kind] === type)) continue;
        const places = Array.from({ length: size }, () => place++);
        gl.uniform1iv(own.getUniformLocation(program, name), places);
      }
    }
    const frame = gl.createFramebuffer();
    const vertices = gl.createVertexArray();
    const pictures = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.bindVertexArray(vertices);
    const places = Array.from({ length: Math.max(...some.map((program) => outputsOf.get(program))) }, (_, k) => {
      pictures.push(gl.createTexture());
      gl.bindTexture(gl.TEXTURE_2D, pictures[k]);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 1, 1);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, gl.TEXTURE_2D, pictures[k], 0);
      return gl.COLOR_ATTACHMENT0 + k;
    });
    gl.bindTexture(gl.TEXTURE_2D, was.texture);
    for (const program of some) {
      own.useProgram(program);
      gl.drawBuffers(places.map((p, k) => (k < outputsOf.get(program) ? p : gl.NONE)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    own.useProgram(was.program);
    gl.bindVertexArray(was.vertices);
    gl.bindFramebuffer(gl.FRAMEBUFFER, was.frame);
    gl.deleteFramebuffer(frame);
    gl.deleteVertexArray(vertices);
    pictures.forEach((picture) => gl.deleteTexture(picture));
  }

  return {
    stats,
    drawAhead() {
      if (!DONE || !ahead.length) return;
      building = building.filter((p) => !own.getProgramParameter(p, DONE));
      if (building.length) return;
      drawOnce(ahead);
      ahead = [];
      stats.ahead = Math.round(performance.now()); // when
    },
    /** Frees the started programs nothing asked for. */
    dropUnused() {
      for (const programs of waiting.values()) programs.forEach((p) => own.deleteProgram(p));
      waiting.clear();
    },
  };
}

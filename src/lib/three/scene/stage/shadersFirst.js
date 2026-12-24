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

const A_FRAME = 2; // programs started a frame, once the first picture is shown

/**
 * Starts the programs of `list` ({ lines, texts, first, programs: [vertex, fragment, places] }: a text is
 * its lines by their number in `lines`, a program's shaders their number in `texts`) in `gl`, and hands
 * them to three as it asks for the same ones: the `first` ones, for the first picture, now, the rest in
 * startRest(nextFrame), a few a frame; restBuilt(nextFrame) resolves once those are built, where the
 * browser can say so.
 * Returns { stats: { started, used, missed }, startRest(nextFrame), restBuilt(nextFrame), dropUnused() }.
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
  const first = list.first ?? list.programs.length;
  list.programs.slice(0, first).forEach(start);
  const restStarted = [];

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

  return {
    stats,
    async startRest(nextFrame) {
      const rest = list.programs.slice(first);
      while (rest.length) {
        restStarted.push(...rest.splice(0, A_FRAME).map(start));
        await nextFrame();
      }
    },
    async restBuilt(nextFrame) {
      const done = gl.getExtension('KHR_parallel_shader_compile')?.COMPLETION_STATUS_KHR;
      while (
        done &&
        !gl.isContextLost() &&
        restStarted.some((p) => own.isProgram(p) && !own.getProgramParameter(p, done))
      )
        await nextFrame();
    },
    /** Frees the started programs nothing asked for. */
    dropUnused() {
      for (const programs of waiting.values()) programs.forEach((p) => own.deleteProgram(p));
      waiting.clear();
    },
  };
}

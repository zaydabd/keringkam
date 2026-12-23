// Whether a visit starts all its shaders first (scene/stage/shadersFirst.js) or lets three build them
// as it goes. Which is faster depends on the device: whether the browser keeps the shaders it has built,
// and whether its driver builds them side by side. No browser or system says so (Vulkan builds side by
// side without the extension that promises it, one OpenGL driver has the extension and does not), so
// each device times both: the first visit starts them first, the second does not, and later ones take
// the faster. New shaders or a new browser version start over.

const KEY = 'keringkam.shaders';

function timesOf(file, version) {
  try {
    const kept = JSON.parse(localStorage.getItem(`${KEY}.${file}`));
    return kept?.version === version ? kept : { version };
  } catch {
    return { version }; // storage blocked, or something else is in it
  }
}

/** The way for this visit, 'first' or 'plain'. `file`: the preset's list; `version`: what its times hold for. */
export function shaderWay(file, version) {
  const { first, plain } = timesOf(file, version);
  if (first === undefined) return 'first';
  return plain === undefined || plain <= first ? 'plain' : 'first';
}

/** Keeps how long (ms) a visit took by `way`: the shortest, so that one busy moment does not decide. */
export function keepShaderTime(file, version, way, ms) {
  const times = timesOf(file, version);
  times[way] = Math.round(Math.min(ms, times[way] ?? Infinity));
  try {
    localStorage.setItem(`${KEY}.${file}`, JSON.stringify(times));
  } catch {
    // storage blocked: every visit is a first one
  }
}

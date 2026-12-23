// Work done ahead of time and downloaded, not worked out on every visit (the user, 2026-12-23: "wow
// quite little in that case maximize download then"). The files are in src/assets/readymade/, made by
// `npm run ready-made`; loadReadyMade.js fetches them. Whatever uses one asks for it here and works it
// out itself when it is not there, so a missing or late file only costs time.

const files = new Map();

/** Puts a file's contents in place for takeReady. */
export const putReady = (name, contents) => void files.set(name, contents);

/** The contents of a ready-made file, given out once, or null when it is not there. */
export function takeReady(name) {
  const contents = files.get(name) ?? null;
  files.delete(name);
  return contents;
}

/** Leaves out whatever was not used. */
export const dropReady = () => files.clear();

/**
 * One file of plain values and Float32Arrays, nested in objects: a list of the arrays' lengths and the
 * rest as JSON, then the arrays' numbers. unpack reads it back.
 */
export function pack(value) {
  const arrays = [];
  const json = JSON.stringify(value, (_, v) => {
    if (!(v instanceof Float32Array)) return v;
    arrays.push(v);
    return { $array: arrays.length - 1, length: v.length };
  });
  // padded so that the numbers after it start on a multiple of four
  const head = new TextEncoder().encode(
    json.padEnd(json.length + ((4 - (new TextEncoder().encode(json).length % 4)) % 4)),
  );
  const bytes = new Uint8Array(4 + head.length + arrays.reduce((n, a) => n + a.byteLength, 0));
  new DataView(bytes.buffer).setUint32(0, head.length, true);
  bytes.set(head, 4);
  let at = 4 + head.length;
  for (const a of arrays) {
    bytes.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), at);
    at += a.byteLength;
  }
  return bytes;
}

export function unpack(buffer) {
  const headLength = new DataView(buffer).getUint32(0, true);
  let at = 4 + headLength;
  const starts = [];
  const value = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headLength)), (_, v) => {
    if (v?.$array === undefined) return v;
    starts[v.$array] = v.length;
    return v;
  });
  const arrays = starts.map((length) => {
    const array = new Float32Array(buffer, at, length);
    at += array.byteLength;
    return array;
  });
  const fill = (v) => {
    if (v === null || typeof v !== 'object') return v;
    if (v.$array !== undefined) return arrays[v.$array];
    for (const k of Object.keys(v)) v[k] = fill(v[k]);
    return v;
  };
  return fill(value);
}

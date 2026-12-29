// Finds which parts of the scene show, and from where, for src/lib/three/scene/stage/seenParts.js: draws the
// scene, and the river's mirror of it, from every shot and from the ways between them, over many moments of the
// wind, and marks each part that any pixel shows (partIds.js). A part is taken as seen when it showed once, so what makes the lists safe is many
// different moments, among them winds stronger than the page starts with. The last ones test the rest: how many pixels
// show a part not marked before.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setOptions } from '../measure/options.mjs';

const IN_MIRROR = 128; // the mark, beside seenParts.js SEEN, of a part that shows in the river's mirror
const IN_PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'partIds.js');

/**
 * What shows of `preset`'s scene, and the shots it was seen from: { seen, mirror }, in the view and in the river's mirror,
 * each { eyes, meshes: [{ name, parts, places, seen }] }.
 */
export async function recordSeen(chromium, url, preset) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist'] });
  // What shows is worked out for its own, wider picture, so the page itself can be small.
  const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
  page.on('pageerror', (error) => console.error(preset, error.message));
  await page.addInitScript({ path: IN_PAGE });
  await setOptions(page, `quality=${preset}&ready=off&debug=1&view=seat`);
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForSelector('#splash.done', { state: 'attached', timeout: 120000 });
  const { meshes, marks, eyes, report } = await page.evaluate(record, IN_MIRROR);
  await browser.close();
  console.log(preset, report);
  const all = Buffer.from(marks, 'base64');
  let at = 0;
  const lists = { seen: { eyes, meshes: [] }, mirror: { eyes, meshes: [] } };
  for (const { name, parts, places, inView, inMirror } of meshes) {
    const own = all.subarray(at, (at += parts));
    const add = (list, seen) => list.meshes.push({ name, parts, places: Int32Array.from(places), seen });
    if (inView)
      add(
        lists.seen,
        Uint8Array.from(own, (marks) => marks & ~IN_MIRROR),
      );
    if (inMirror)
      add(
        lists.mirror,
        Uint8Array.from(own, (marks) => (marks & IN_MIRROR ? 1 : 0)),
      );
  }
  return lists;
}

/** In the page. */
async function record(IN_MIRROR) {
  const { SEEN } = await import('/src/lib/three/scene/stage/seenParts.js');
  const { LEGS, betweenViews } = await import('/src/lib/three/scene/stage/shotMove.js');
  const { SHOTS } = await import('/src/lib/three/scene/stage/shots.js');
  const { PLAN } = await import('/src/lib/three/scene/world/plan.js');
  const ids = window.__partIds;
  const { camera, scene, seen, setShot, wind, landscape } = window.__interior;
  const { found } = seen;

  // A picture wide and tall enough for any screen's view from any shot (stage/camera.js fovOf: 80 degrees at most; a
  // window 4.5 times as wide as tall at the window shot's 54), as fine as Very High's 1080 rows.
  const SIZE = { width: 5760, height: 2100 };
  const MIRROR_SIZE = { width: SIZE.width / 2, height: SIZE.height / 2 }; // riverside/water.js draws it at half the size
  const FOV = 80;
  const REST = 40; // moments at each of the two shots a visitor rests in
  const LEG = 18; // on each leg of the way between those two
  const OTHER = 3; // on each other way, and at each fabric's view
  const TESTS = 6; // moments kept to test with, at each place
  const APART = 650; // ms of wind between two moments
  // Ordinary winds, by the Look panel's sliders as they start; then all of them at their strongest; and none.
  const { WIND_START, LEAN, CURTAINS, PICKUP_START, PUSH_EVERY, LULL } =
    await import('/src/lib/three/scene/settings/look.js');
  const breeze = {
    strength: WIND_START,
    lean: LEAN.start,
    curtains: CURTAINS.start,
    pickup: PICKUP_START,
    period: PUSH_EVERY.start,
    lull: LULL.start,
  };
  const gale = {
    strength: 1,
    lean: LEAN.max,
    curtains: CURTAINS.max,
    pickup: 1,
    period: PUSH_EVERY.min,
    lull: LULL.max,
  };
  const WINDS = [breeze, breeze, { ...breeze, strength: 1 }, gale, null];

  // What swings in front of the rest, or can be taken away (a fabric, into its own view): every other picture is without it.
  const LOOSE = /^(sheer|valance|fabric-|garland|leaf bits)/;
  const loose = [];

  ids.hold();
  // The mirror draws most things as copies with fewer triangles (style/mirrorTrim.js): what shows of one is marked on the mesh itself.
  const copies = landscape.mirrorCopies();
  ids.track([...found, ...copies.map(({ twin, parts }) => ({ mesh: twin, parts: parts.length }))]);
  const starts = [];
  let total = 0;
  for (const { parts } of found) {
    starts.push(total);
    total += parts;
  }
  const marks = new Uint8Array(total);
  const partOfCopy = copies.flatMap(({ mesh, parts }) => {
    const i = found.findIndex((f) => f.mesh === mesh);
    return parts.map((part) => (i < 0 ? -1 : starts[i] + part)); // -1: no list is made for it
  });
  const partAt = (n) => (n < total ? n : partOfCopy[n - total]);
  let moment = 0;
  /** The wind's next moment. */
  const blow = async () => {
    const next = WINDS[moment++ % WINDS.length];
    wind.set(!!next);
    if (next) wind.setControl({ sine: true, ...next });
    await ids.run(APART);
  };
  /**
   * Marks what shows from where the camera is, with the loose things and without. Each picture is shifted by a part of a
   * pixel, so that what falls between two rows in one shows in another.
   */
  const mark = (place, missed) => {
    const [fov, aspect] = [camera.fov, camera.aspect];
    Object.assign(camera, { fov: FOV, aspect: SIZE.width / SIZE.height });
    /** One picture of the view or of the mirror; `missing`: what of `missed` counts the pixels with no mark yet. */
    const take = ({ width, height }, { mirror = false, edges, bit, missing }) => {
      camera.setViewOffset(width, height, Math.random(), Math.random(), width, height);
      camera.updateMatrixWorld();
      const from = mirror ? landscape.mirrorCamera(camera) : null;
      ids.look({ width, height, edges, from }, (n) => {
        const part = partAt(n);
        if (part < 0) return;
        if (missed && !(marks[part] & bit)) missed[missing]++;
        marks[part] |= bit;
      });
    };
    for (const without of [false, true]) {
      if (missed && without) break;
      loose.length = 0;
      if (without) scene.traverseVisible((o) => LOOSE.test(o.name) && loose.push(o));
      for (const o of loose) o.visible = false;
      take(SIZE, { edges: !without, bit: place, missing: 'pixels' });
      for (const o of loose) o.visible = true;
    }
    take(MIRROR_SIZE, { mirror: true, edges: true, bit: IN_MIRROR, missing: 'mirrored' });
    camera.view = null;
    Object.assign(camera, { fov, aspect });
    camera.updateProjectionMatrix();
  };
  const tests = {};
  const test = async (name, bit, place) => {
    const missed = { pixels: 0, mirrored: 0 };
    for (let i = 0; i < TESTS; i++) {
      await blow();
      place?.();
      mark(bit, missed);
    }
    const share = (pixels, { width, height }) => ((pixels / TESTS / width / height) * 1e6).toFixed(0);
    tests[name] = `${share(missed.pixels, SIZE)} in a million, mirrored ${share(missed.mirrored, MIRROR_SIZE)}`;
  };

  // The shots.
  const poses = {};
  for (const shot of Object.keys(SHOTS)) {
    setShot(shot, true);
    await ids.run(3000); // a fabric's cloth flies to its pole
    poses[shot] = { position: camera.position.clone(), quaternion: camera.quaternion.clone() };
    const bit = SEEN[shot] ?? SEEN.elsewhere;
    for (let i = 0; i < (SEEN[shot] ? REST : OTHER); i++) {
      await blow();
      mark(bit);
    }
  }
  setShot('seat', true);
  await ids.run(3000);

  // The ways between them, from any shot to any other.
  const place = (from, to, along) => {
    camera.position.lerpVectors(poses[from].position, poses[to].position, along);
    camera.quaternion.slerpQuaternions(poses[from].quaternion, poses[to].quaternion, along);
  };
  const names = Object.keys(poses);
  const ways = names.flatMap((from, i) => names.slice(i + 1).map((to) => [from, to]));
  const others = ways.filter((way) => !betweenViews(...way));
  for (const way of others)
    for (let i = 0; i < OTHER; i++) {
      await blow();
      place(...way, (i + 0.5) / OTHER);
      mark(SEEN.elsewhere);
    }
  for (const [n, leg] of LEGS.entries())
    for (let i = 0; i < LEG; i++) {
      await blow();
      place('seat', 'window', (n + i / (LEG - 1)) / LEGS.length); // from end to end
      mark(SEEN[leg]);
    }

  // And what stands next to it.
  const { markNeighbours } = await import('/scripts/seen/neighbours.mjs');
  const { weld } = await import('/src/lib/three/geometry/packGeometry.js');
  const eyes = {
    seat: [poses.seat],
    window: [poses.window],
    ...Object.fromEntries(LEGS.map((leg) => [leg, [poses.seat, poses.window]])),
    elsewhere: Object.values(poses),
  };
  let added = 0;
  found.forEach(({ mesh, parts, corners }, i) => {
    if (!corners) return;
    const own = marks.subarray(starts[i], starts[i] + parts);
    const spots = weld([{ array: corners, count: parts * 3 }]).to;
    const before = own.reduce((n, bits) => n + (bits ? 1 : 0), 0);
    for (const view in SEEN)
      markNeighbours({
        marks: own,
        corners,
        spots,
        bit: SEEN[view],
        eyes: eyes[view].map(({ position }) => mesh.worldToLocal(position.clone()).toArray()),
        bothSides: mesh.material.side === 2, // THREE.DoubleSide
      });
    added += own.reduce((n, bits) => n + (bits ? 1 : 0), 0) - before;
  });

  for (const shot of ['seat', 'window'])
    await test(shot, SEEN[shot], () => {
      camera.position.copy(poses[shot].position);
      camera.quaternion.copy(poses[shot].quaternion);
    });
  for (const [n, leg] of LEGS.entries())
    await test(leg, SEEN[leg], () => place('seat', 'window', (n + Math.random()) / LEGS.length));
  await test('between others', SEEN.elsewhere, () =>
    place(...others[Math.floor(Math.random() * others.length)], Math.random()),
  );

  // Only what was drawn solid, and is there: the rest is drawn whole.
  for (const { mesh, twin } of copies) if (ids.blended.has(twin)) ids.blended.add(mesh);
  const there = (o) => !o || (o.visible && there(o.parent));
  const meshes = [];
  const kept = [];
  const count = { all: 0, mirror: 0, ...Object.fromEntries(Object.keys(SEEN).map((view) => [view, 0])) };
  found.forEach(({ mesh, name, parts, places, inView, inMirror }, i) => {
    if (ids.blended.has(mesh) || !there(mesh)) return;
    const own = marks.subarray(starts[i], starts[i] + parts);
    meshes.push({ name, parts, places: [...places], inView, inMirror });
    kept.push(own);
    count.all += parts;
    for (const bits of own) {
      for (const view in SEEN) if (bits & SEEN[view]) count[view]++;
      if (bits & IN_MIRROR) count.mirror++;
    }
  });
  const bytes = new Uint8Array(await new Blob(kept).arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return {
    meshes,
    marks: btoa(text),
    eyes: { seat: PLAN.camera.eye, window: SHOTS.window.eye },
    report: `parts ${JSON.stringify(count)}, ${added} as neighbours; pixels missed ${JSON.stringify(tests)}`,
  };
}

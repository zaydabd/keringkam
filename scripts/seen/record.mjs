// Finds which parts of the scene show, and from where, for src/lib/three/scene/stage/seenParts.js: draws the
// scene from every shot and from the ways between them, over many moments of the wind, and marks each part that
// any pixel shows (partIds.js). A part is taken as seen when it showed once, so what makes the lists safe is many
// different moments, among them winds stronger than the page starts with. The last ones test the rest: how many pixels
// show a part not marked before.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setOptions } from '../measure/options.mjs';

const IN_PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'partIds.js');

/** The seen parts of `preset`'s scene, and the shots they were seen from: { eyes, meshes: [{ name, parts, places, seen }] }. */
export async function recordSeen(chromium, url, preset) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist'] });
  // What shows is worked out for its own, wider picture, so the page itself can be small.
  const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
  page.on('pageerror', (error) => console.error(preset, error.message));
  await page.addInitScript({ path: IN_PAGE });
  await setOptions(page, `quality=${preset}&ready=off&debug=1&view=seat`);
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForSelector('#splash.done', { state: 'attached', timeout: 120000 });
  const { meshes, marks, eyes, report } = await page.evaluate(record);
  await browser.close();
  console.log(preset, report);
  const all = Buffer.from(marks, 'base64');
  let at = 0;
  return {
    eyes,
    meshes: meshes.map(({ name, parts, places }) => {
      at += parts;
      return { name, parts, places: Int32Array.from(places), seen: Uint8Array.from(all.subarray(at - parts, at)) };
    }),
  };
}

/** In the page. */
async function record() {
  const { SEEN } = await import('/src/lib/three/scene/stage/seenParts.js');
  const { SHOTS } = await import('/src/lib/three/scene/stage/shots.js');
  const { PLAN } = await import('/src/lib/three/scene/world/plan.js');
  const ids = window.__partIds;
  const { camera, scene, seen, setShot, wind } = window.__interior;
  const { found } = seen;

  // A picture wide and tall enough for any screen's view from any shot (stage/camera.js fovOf: 80 degrees at most; a
  // window 4.5 times as wide as tall at the window shot's 54), as fine as High's 1080 rows.
  const SIZE = { width: 5760, height: 2100 };
  const FOV = 80;
  const REST = 40; // moments at each of the two shots a visitor rests in
  const WAY = 24; // pictures on the way between those two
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
  ids.track(found);
  const starts = [];
  let total = 0;
  for (const { parts } of found) {
    starts.push(total);
    total += parts;
  }
  const marks = new Uint8Array(total);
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
  const mark = (bit, missed) => {
    const { width, height } = SIZE;
    const [fov, aspect] = [camera.fov, camera.aspect];
    Object.assign(camera, { fov: FOV, aspect: width / height });
    for (const without of [false, true]) {
      if (missed && without) break;
      loose.length = 0;
      if (without) scene.traverseVisible((o) => LOOSE.test(o.name) && loose.push(o));
      for (const o of loose) o.visible = false;
      camera.setViewOffset(width, height, Math.random(), Math.random(), width, height);
      ids.look({ ...SIZE, edges: !without }, (part) => {
        if (missed && !(marks[part] & bit)) missed.pixels++;
        marks[part] |= bit;
      });
      for (const o of loose) o.visible = true;
    }
    camera.view = null;
    Object.assign(camera, { fov, aspect });
    camera.updateProjectionMatrix();
  };
  const tests = {};
  const test = async (name, bit, place) => {
    const missed = { pixels: 0 };
    for (let i = 0; i < TESTS; i++) {
      await blow();
      place?.();
      mark(bit, missed);
    }
    tests[name] = `${((missed.pixels / TESTS / SIZE.width / SIZE.height) * 1e6).toFixed(0)} in a million`;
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
  for (const [from, to] of ways) {
    const pictures = SEEN[from] && SEEN[to] ? WAY : OTHER;
    for (let i = 0; i < pictures; i++) {
      await blow();
      place(from, to, (i + 0.5) / pictures);
      mark(SEEN.elsewhere);
    }
  }

  // And what stands next to it.
  const { markNeighbours } = await import('/scripts/seen/neighbours.mjs');
  const { weld } = await import('/src/lib/three/geometry/packGeometry.js');
  const eyes = { seat: [poses.seat], window: [poses.window], elsewhere: Object.values(poses) };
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
  await test('between seat and window', SEEN.elsewhere, () => place('seat', 'window', Math.random()));
  await test('between others', SEEN.elsewhere, () =>
    place(...ways[Math.floor(Math.random() * ways.length)], Math.random()),
  );

  // Only what was drawn solid, and is there: the rest is drawn whole.
  const there = (o) => !o || (o.visible && there(o.parent));
  const meshes = [];
  const kept = [];
  const count = { all: 0, seat: 0, window: 0, elsewhere: 0 };
  found.forEach(({ mesh, name, parts, places }, i) => {
    if (ids.blended.has(mesh) || !there(mesh)) return;
    const own = marks.subarray(starts[i], starts[i] + parts);
    meshes.push({ name, parts, places: [...places] });
    kept.push(own);
    count.all += parts;
    for (const bits of own) for (const view in SEEN) if (bits & SEEN[view]) count[view]++;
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

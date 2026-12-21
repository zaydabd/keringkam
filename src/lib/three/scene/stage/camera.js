// The camera's shots and moves (scene/index.js): where each shot (stage/shots.js) puts the camera,
// the pointer's sway, walking and dragging to look (stage/controls.js), and the eased move from
// one shot to the next.
//
// Inspection, as URL parameters:
//   cam = design (default) | near | far   the seat's eye, 1.4 m nearer or 0.9 m further back
//   eye = x,y,z  yaw = deg  pitch = deg  fov = deg   a free camera (yaw and pitch added to the
//         design view; positive yaw turns right, positive pitch looks up; fov vertical, e.g. 20
//         for a close-up). They apply to the seat, and to the ?stage view.
//   look = x,y   fixes the pointer's sway (-1..1)

import * as THREE from 'three';
import { PLAN } from '../world/plan.js';
import { V } from '../../../utils/three.js';
import { SHOTS, SHOT_MOVE_SECONDS } from './shots.js';
import { createControls } from './controls.js';

const WALK_MARGIN = 0.3; // m: how close walking gets to a wall

/**
 * The shots of `camera` on `canvas`. `stage`: the ?stage view (the window shot, free); `first`:
 * the shot to start in; `onShot(name)`: after a move to another shot starts. Returns { shot,
 * setShot(name, immediate?), moving(), step(dt, heightPx), pose(name, into, sway?), fovOf(name),
 * setWalk(on), fixedLook, dispose() }: step() once a frame moves the camera (not its matrices).
 */
export function createCameraRig({ canvas, camera, params, stage, first, onShot }) {
  const C = PLAN.camera;
  const num = (k) => (params.has(k) ? Number(params.get(k)) || 0 : null);
  const fixedLook = params.get('look')?.split(',').map(Number);
  const camOffset = { near: -1.4, far: 0.9 }[params.get('cam')] ?? 0; // camera bookmarks for validation
  const eyeParam = params.get('eye')?.split(',').map(Number);
  const yawParam = THREE.MathUtils.degToRad(num('yaw') ?? 0);
  const pitchParam = THREE.MathUtils.degToRad(num('pitch') ?? 0);
  const fovParam = num('fov');

  const controls = createControls(canvas, camera, { fixedLook });
  const { pointer, walk, turn } = controls;
  const look = new THREE.Vector2();
  const eye = V(...C.eye);
  eye.z += camOffset;
  const eyeGiven = eyeParam?.length === 3 && eyeParam.every(Number.isFinite);
  if (eyeGiven) eye.set(...eyeParam);
  if (fixedLook) pointer.set(fixedLook[0] || 0, fixedLook[1] || 0);

  let shot = first;
  const move = { t: 1, from: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: C.fov } };
  const target = new THREE.Vector3();
  const posed = new THREE.PerspectiveCamera();

  /** The lens of a shot for the current screen shape (vertical degrees). */
  function fovOf(name) {
    if (name === 'seat') {
      // Wide screens keep R1's vertical view; narrow ones keep its horizontal view instead.
      const hTan = Math.tan(THREE.MathUtils.degToRad(C.fov / 2)) * C.aspect;
      return (
        fovParam ||
        (camera.aspect >= C.aspect
          ? C.fov
          : Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(hTan / camera.aspect))))
      );
    }
    if (stage && fovParam) return fovParam;
    return camera.aspect >= 1 ? SHOTS[name].fov : Math.min(80, SHOTS[name].fov + 14); // a little wider on tall screens
  }

  // Where a shot puts the camera `into`, with the pointer's turn added inside that shot's limits
  // (`sway` false: without it, the shot's own framing, for ?debug=meter).
  function pose(name, into, sway = true) {
    const sh = SHOTS[name];
    const seat = name === 'seat';
    const free = seat || !!stage; // the inspection camera's parameters apply
    const at = seat || (stage && eyeGiven) ? eye : V(...sh.eye);
    // A shot aims either by its pitch (and faces -z) or at a point (`at`).
    const aim = sh.at
      ? [
          Math.atan2(sh.at[0] - at.x, at.z - sh.at[2]),
          Math.atan2(sh.at[1] - at.y, Math.hypot(sh.at[0] - at.x, sh.at[2] - at.z)),
        ]
      : [0, THREE.MathUtils.degToRad(seat ? C.pitch : sh.pitch)];
    const lx = sway ? look.x : 0;
    const ly = sway ? look.y : 0;
    const yaw = aim[0] + (free ? yawParam : 0) - lx * sh.look[0] + turn.x;
    const pitch = THREE.MathUtils.clamp(aim[1] + (free ? pitchParam : 0) - ly * sh.look[1] + turn.y, -1.4, 1.4);
    // Walking stays inside the room (PLAN.room, WALK_MARGIN from the walls), when the shot's eye is
    // inside it; the stage and an eye placed outside (?eye=) walk freely.
    const R = PLAN.room;
    if (!stage && at.x > R.x0 && at.x < R.x1 && at.z > R.z0 && at.z < R.z1) {
      walk.x = THREE.MathUtils.clamp(at.x + walk.x, R.x0 + WALK_MARGIN, R.x1 - WALK_MARGIN) - at.x;
      walk.z = THREE.MathUtils.clamp(at.z + walk.z, R.z0 + WALK_MARGIN, R.z1 - WALK_MARGIN) - at.z;
    }
    into.position.copy(at).add(walk);
    target.set(
      into.position.x + Math.sin(yaw) * Math.cos(pitch),
      into.position.y + Math.sin(pitch),
      into.position.z - Math.cos(yaw) * Math.cos(pitch),
    );
    into.lookAt(target);
  }

  /** Moves to another shot: one eased interpolation of position, direction and lens. */
  function setShot(name, immediate = false) {
    if (!SHOTS[name] || (name === shot && move.t >= 1)) return false;
    move.from.position.copy(camera.position);
    move.from.quaternion.copy(camera.quaternion);
    move.from.fov = camera.fov;
    shot = name;
    controls.reset(); // a view from the menu starts where that view stands, facing its way
    move.t = immediate ? 1 : 0;
    onShot?.(name);
    return true;
  }

  /** Once a frame: the pointer's sway, walking, and the move between shots. `heightPx`: the view's CSS height. */
  function step(dt, heightPx) {
    if (fixedLook) look.copy(pointer);
    else {
      look.lerp(pointer, 1 - Math.exp(-dt * 2)); // smooths the input, not the camera
      // The smoothing only ever approaches the pointer: the view kept turning by fractions of a
      // pixel for about 17 s after each move (and the AO was worked out again every frame). Within
      // a twentieth of a pixel it takes the last step, and the view holds still.
      const f = (heightPx || 1) / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); // CSS px a radian
      const [lx, ly] = SHOTS[shot].look;
      if (Math.abs(pointer.x - look.x) * lx * f < 0.05 && Math.abs(pointer.y - look.y) * ly * f < 0.05)
        look.copy(pointer);
    }
    controls.step(dt);
    pose(shot, posed);
    if (move.t < 1) {
      // A move between shots is one interpolation and nothing else: no second smoother on top.
      move.t = Math.min(1, move.t + dt / SHOT_MOVE_SECONDS);
      const e = 1 - (1 - move.t) ** 1.8;
      camera.position.lerpVectors(move.from.position, posed.position, e);
      camera.quaternion.slerpQuaternions(move.from.quaternion, posed.quaternion, e);
      camera.fov = THREE.MathUtils.lerp(move.from.fov, fovOf(shot), e);
      camera.updateProjectionMatrix();
    } else {
      camera.position.copy(posed.position);
      camera.quaternion.copy(posed.quaternion);
    }
  }

  return {
    get shot() {
      return shot;
    },
    setShot,
    moving: () => move.t < 1,
    step,
    pose,
    fovOf,
    fixedLook,
    /** Turns walking with WASD and the arrow keys on or off; off stops any held key. */
    setWalk: (on) => controls.setWalk(on),
    dispose: () => controls.dispose(),
  };
}

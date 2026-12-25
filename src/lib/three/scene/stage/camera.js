// The camera's shots and moves (scene/index.js): where each shot (stage/shots.js) puts the camera,
// and the eased move from one shot to the next. Nothing else moves it: no walking, no dragging, no
// turning with the pointer (the user, 2026-12-25: "a user cannot look around").
//
// Inspection, as URL parameters:
//   cam = design (default) | near | far   the seat's eye, 1.4 m nearer or 0.9 m further back
//   eye = x,y,z  yaw = deg  pitch = deg  fov = deg   a free camera (yaw and pitch added to the
//         design view; positive yaw turns right, positive pitch looks up; fov vertical, e.g. 20
//         for a close-up). They apply to the seat, and to the ?stage view.
//   look = x,y   the view turned by a share (-1..1) of the shot's `look`

import * as THREE from 'three';
import { PLAN } from '../world/plan.js';
import { V } from '../../../utils/three.js';
import { SHOTS } from './shots.js';
import { shotMove } from './shotMove.js';

/**
 * The shots of `camera`. `stage`: the ?stage view (the window shot, free); `first`:
 * the shot to start in; `onShot(name)`: after a move to another shot starts. Returns { shot,
 * setShot(name, immediate?), moving(), step(dt), pose(name, into, turned?), fovOf(name) }:
 * step() once a frame moves the camera (not its matrices).
 */
export function createCameraRig({ camera, params, stage, first, onShot }) {
  const C = PLAN.camera;
  const num = (k) => (params.has(k) ? Number(params.get(k)) || 0 : null);
  const camOffset = { near: -1.4, far: 0.9 }[params.get('cam')] ?? 0; // camera bookmarks for validation
  const eyeParam = params.get('eye')?.split(',').map(Number);
  const yawParam = THREE.MathUtils.degToRad(num('yaw') ?? 0);
  const pitchParam = THREE.MathUtils.degToRad(num('pitch') ?? 0);
  const fovParam = num('fov');

  const [lookX, lookY] = (params.get('look') ?? '').split(',').map((v) => Number(v) || 0);
  const eye = V(...C.eye);
  eye.z += camOffset;
  const eyeGiven = eyeParam?.length === 3 && eyeParam.every(Number.isFinite);
  if (eyeGiven) eye.set(...eyeParam);

  let shot = first;
  const move = {
    t: 1,
    way: shotMove(first, first),
    from: { position: new THREE.Vector3(), quaternion: new THREE.Quaternion(), fov: C.fov },
  };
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

  // Where a shot puts the camera `into`, turned by ?look= inside that shot's limits
  // (`turned` false: without it, the shot's own framing, for ?debug=meter).
  function pose(name, into, turned = true) {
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
    const lx = turned ? lookX : 0;
    const ly = turned ? (lookY ?? 0) : 0;
    const yaw = aim[0] + (free ? yawParam : 0) - lx * sh.look[0];
    const pitch = THREE.MathUtils.clamp(aim[1] + (free ? pitchParam : 0) - ly * sh.look[1], -1.4, 1.4);
    into.position.copy(at);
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
    move.way = shotMove(shot, name);
    shot = name;
    move.t = immediate ? 1 : 0;
    onShot?.(name);
    return true;
  }

  /** Once a frame: the move between shots. */
  function step(dt) {
    pose(shot, posed);
    if (move.t < 1) {
      // A move between shots is one interpolation and nothing else: no second smoother on top.
      move.t = Math.min(1, move.t + dt / move.way.seconds);
      const e = move.way.along(move.t);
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
  };
}

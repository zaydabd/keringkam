// The camera's shots and moves (scene/index.js): where each shot (stage/shots.js) puts the camera,
// and the eased move from one shot to the next. Nothing else moves it: no walking, no dragging, no
// turning with the pointer (the user, 2026-12-25: "a user cannot look around").
//
// A script may set a free camera for the seat (testOptions.js): eye = x,y,z  yaw = deg  pitch = deg  fov = deg
// (yaw and pitch added to the design view; positive yaw turns right, positive pitch looks up; fov vertical, e.g. 20
// for a close-up).

import * as THREE from 'three';
import { PLAN } from '../world/plan.js';
import { V } from '../../../utils/three.js';
import { SHOTS } from './shots.js';
import { betweenViews, legAt, shotMove } from './shotMove.js';

/**
 * The shots of `camera`. `first`: the shot to start in; `onShot(name)`: after a move to another shot starts. Returns { shot,
 * setShot(name, immediate?), moving(), place(), step(dt), pose(name, into), fovOf(name) }:
 * step() once a frame moves the camera (not its matrices).
 */
export function createCameraRig({ camera, params, first, onShot }) {
  const C = PLAN.camera;
  const num = (k) => (params.has(k) ? Number(params.get(k)) || 0 : null);
  const eyeParam = params.get('eye')?.split(',').map(Number);
  const yawParam = THREE.MathUtils.degToRad(num('yaw') ?? 0);
  const pitchParam = THREE.MathUtils.degToRad(num('pitch') ?? 0);
  const fovParam = num('fov');

  const eye = V(...C.eye);
  if (eyeParam?.length === 3 && eyeParam.every(Number.isFinite)) eye.set(...eyeParam);

  let shot = first;
  const move = {
    t: 1,
    way: shotMove(first, first),
    onWay: false, // on the straight way between the seat and the window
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
    return camera.aspect >= 1 ? SHOTS[name].fov : Math.min(80, SHOTS[name].fov + 14); // a little wider on tall screens
  }

  /** Where a shot puts the camera `into`. */
  function pose(name, into) {
    const sh = SHOTS[name];
    const seat = name === 'seat';
    const at = seat ? eye : V(...sh.eye);
    // A shot aims either by its pitch (and faces -z) or at a point (`at`).
    const aim = sh.at
      ? [
          Math.atan2(sh.at[0] - at.x, at.z - sh.at[2]),
          Math.atan2(sh.at[1] - at.y, Math.hypot(sh.at[0] - at.x, sh.at[2] - at.z)),
        ]
      : [0, THREE.MathUtils.degToRad(seat ? C.pitch : sh.pitch)];
    const yaw = aim[0] + (seat ? yawParam : 0);
    const pitch = THREE.MathUtils.clamp(aim[1] + (seat ? pitchParam : 0), -1.4, 1.4);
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
    move.onWay = betweenViews(shot, name) && (move.t >= 1 || move.onWay); // turned back half-way, it is still on it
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
    /** Where the camera is, as the seen parts name it (stage/seenParts.js SEEN): a shot, a leg of the way from the seat to the window, or 'elsewhere'. */
    place() {
      if (move.t >= 1) return shot;
      if (!move.onWay) return 'elsewhere';
      const [seat, window] = [eye, target.set(...SHOTS.window.eye)];
      return legAt(camera.position.distanceTo(seat) / window.distanceTo(seat));
    },
    step,
    pose,
    fovOf,
  };
}

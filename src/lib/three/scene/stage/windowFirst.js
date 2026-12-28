// The opening (the user, 2026-12-24: "loading screen loads ... the window view and loadings to get rid of
// stutters... then when we finish the loading screen we fade in the window view", "then wind bursts in then
// the camera changes to the original chair view"). Behind the loading screen everything is drawn once, from
// the seat and from the window. Then nothing is there but the loading screen's own paper; from the window, the
// frame, the curtains and the garden's bushes fade in ("the windows also fade in so it's nothing first"); the far bank fades in with its trees, then the river, then the sky with its clouds (the user, 2026-12-28: "window and
// frame with bushes first then far bank trees then ricer then sky"); a push of wind blows through and dies down, and only then the camera moves back to the seat ("lets the wind blow then die like the sine").
// A script that asks for a view or a measurement opens at the seat instead.

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// The views drawn behind the loading screen once everything is in: whatever a first draw costs is paid there.
// The last ones let the clouds and the corner shading settle at the window again.
const VIEWS = ['seat', 'seat', ...Array(8).fill('window')];
const BEFORE = 800; // ms the view stays empty, while the loading screen fades
const FADE = 1300; // ms each part takes to come in
const NEXT = 900; // ms from one part's start to the next's
const HURRY = 250; // ms the rest takes once a view is asked for
// ms the wind is watched from the window before the camera moves: its one push rises for 1.5 s and dies down over 3 s
// (wind/settings.js opening), and the curtains swing back to rest.
const GUST = 5500;
const SHORT_GUST = 1000; // ms of it for a visitor who pressed something: the push at its height
const LONGEST = 50; // ms a frame counts for at most, so a slow one does not skip a part of the fade
const ASKS_FOR_ALL = ['view', 'perf', 't', 'off', 'eye', 'yaw', 'pitch', 'fov'];

/** Whether the page (a script's options: testOptions.js) opens at the window. */
export const opensAtWindow = (params) =>
  !ASKS_FOR_ALL.some((k) => params.has(k)) && ['1', null].includes(params.get('debug'));

const ease = (k) => k * k * (3 - 2 * k);

/** The picture as it was, laid over the one just drawn: { keep(), empty(css colour), lay(share), dispose() }. */
function createHeldPicture(renderer) {
  const size = new THREE.Vector2();
  const clearColour = new THREE.Color();
  let texture = null;
  const quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { was: { value: null }, share: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D was; uniform float share; varying vec2 vUv;
        void main() { gl_FragColor = vec4(texture2D(was, vUv).rgb, share); }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  return {
    keep() {
      renderer.getDrawingBufferSize(size);
      if (texture?.image.width !== size.x || texture.image.height !== size.y) {
        texture?.dispose();
        texture = new THREE.FramebufferTexture(size.x, size.y);
        quad.material.uniforms.was.value = texture;
      }
      renderer.setRenderTarget(null);
      renderer.copyFramebufferToTexture(texture);
    },
    /** Keeps a picture of nothing but the colour. */
    empty(colour) {
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(clearColour);
      renderer.setRenderTarget(null);
      renderer.setClearColor(colour, 1);
      renderer.clear();
      renderer.setClearColor(clearColour, alpha);
      this.keep();
    },
    lay(share) {
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      quad.material.uniforms.share.value = share;
      quad.render(renderer);
      renderer.autoClear = autoClear;
    },
    dispose() {
      texture?.dispose();
      quad.material.dispose();
      quad.dispose();
    },
  };
}

/**
 * `parts()`: what fades in after the window, a list of lists of objects in order (the sky last), asked for once all are made;
 * `gather(share)`: the clouds at a share (0..1) of their own, as the last part comes in; `changed()`: a part came in; `gust()`: the push of wind starts; `move(name)`:
 * to that view.
 * Returns { view, still, hidden, running, prepare(), begin(), frame(ms), go(name), dispose() }. `view`: where to draw the next frame
 * from while loading, or null; prepare(): once a frame when everything is in, true when the view is empty, as
 * it opens; begin(): the loading screen goes; frame(): after each drawn frame; `still`: the wind waits;
 * `hidden`: parts are out of the picture, so the shadows and the camera wait too; go() keeps a view asked for meanwhile, and says whether it did.
 */
export function createOpening({ renderer, canvas, parts, gather, changed, gust, move }) {
  const held = createHeldPicture(renderer);
  let state = 'loading'; // then 'fading', 'wind', 'over'
  let drawn = 0; // of VIEWS
  let waiting = []; // the parts to come, each a list of its objects
  let length = 0; // ms the whole fade takes
  let at = 0; // ms into the state
  let fade = null; // { from, ms }: the held picture going
  let hurry = false;
  let want = 'seat';
  let asked = false; // by the visitor: at once, without the wind's moment

  const show = (ms) => {
    held.keep();
    for (const o of waiting.shift()) o.visible = true;
    changed();
    fade = { from: at, ms };
  };
  const rush = () => (hurry = true);
  canvas.addEventListener('pointerdown', rush); // pressing the picture hurries the opening
  window.addEventListener('keydown', rush);
  const listenNoMore = () => {
    canvas.removeEventListener('pointerdown', rush);
    window.removeEventListener('keydown', rush);
  };

  return {
    get view() {
      return state === 'loading' ? (VIEWS[drawn] ?? 'window') : null;
    },
    get still() {
      return state === 'fading' || (state === 'loading' && drawn >= VIEWS.length - 3);
    },
    get hidden() {
      return state === 'fading' || (state === 'loading' && drawn >= VIEWS.length);
    },
    get running() {
      return state !== 'over';
    },
    prepare() {
      drawn++;
      if (drawn < VIEWS.length) return false;
      if (drawn === VIEWS.length) {
        held.empty(getComputedStyle(canvas).getPropertyValue('--paper').trim()); // as the loading screen (app.css)
        held.lay(1); // its first draw, behind the loading screen
        // hidden only now: the shadows and the corner shading stay as they are with everything in
        const later = parts()
          .map((part) => part.filter((o) => o.visible))
          .filter((part) => part.length);
        waiting = [[], ...later]; // the window has nothing to show: it is there, under the empty picture
        for (const o of waiting.flat()) o.visible = false;
        length = BEFORE + NEXT * (waiting.length - 1) + FADE;
        gather(0);
        changed();
        return false;
      }
      return true;
    },
    begin() {
      state = 'fading';
    },
    frame(ms) {
      if (state === 'loading' && drawn >= VIEWS.length) held.lay(1);
      if (state === 'loading' || state === 'over') return;
      at += Math.min(ms, LONGEST);
      if (state === 'fading') {
        const k = fade ? Math.min(1, (at - fade.from) / fade.ms) : 0;
        if (k < 1) held.lay(1 - ease(k));
        if (hurry && waiting.length) {
          waiting = [waiting.flat()];
          show(HURRY);
          gather(1);
        } else if (waiting.length) {
          const shown = Math.round((length - BEFORE - FADE) / NEXT) + 1 - waiting.length;
          if (at >= BEFORE + NEXT * shown) show(FADE);
        } else if (k === 1) {
          gather(1);
          state = 'wind';
          at = 0;
          gust();
          return;
        }
        if (!hurry) gather(ease(Math.min(1, Math.max(0, (at - length + FADE) / FADE))));
      } else if (at >= (hurry ? SHORT_GUST : GUST) || asked) {
        state = 'over';
        listenNoMore();
        held.dispose();
        move(want);
      }
    },
    go(name) {
      if (state === 'over') return false;
      want = name;
      asked = hurry = true;
      return true;
    },
    dispose() {
      listenNoMore();
      held.dispose();
    },
  };
}

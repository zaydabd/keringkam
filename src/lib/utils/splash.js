// The loading screen (index.html #splash): its bar and words follow the real stages of the load.

const splash = document.getElementById('splash');
const fill = splash.querySelector('.veil-fill');
const words = splash.querySelector('.veil-step');
const FADE = 1200; // ms, index.html .veil

/**
 * Starts a stage: shows `text` and moves the bar towards `to` (0..1) over `seconds`, about as long as
 * the stage takes. It slows down on the way, and waits there if the stage takes longer.
 */
export function splashStep(text, to, seconds) {
  splash.classList.remove('done');
  if (!splash.isConnected) document.body.append(splash); // the room opened again, from the plant preview
  words.textContent = text;
  fill.style.transitionDuration = `${seconds}s`;
  fill.style.transform = `scaleX(${to})`;
}

/**
 * Resolves once what was just changed is on screen and `ms` have passed for the bar to move, or soon
 * after in a hidden tab, which draws nothing.
 */
export const painted = (ms = 0) =>
  new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, ms));
    setTimeout(resolve, ms + 200);
  });

/** Fills the bar and fades the loading screen out. */
export function finishSplash() {
  splashStep(words.textContent, 1, 0.3);
  splash.classList.add('done');
  setTimeout(() => splash.classList.contains('done') && splash.remove(), FADE);
}

/** Takes the loading screen away at once: a page without a room to load. */
export const dropSplash = () => splash.remove();

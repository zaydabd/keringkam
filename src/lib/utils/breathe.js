// Lets the page draw while the scene is built (scene/index.js createScene): long work awaits breathe()
// between its pieces, so the loading screen and the browser are never held up for all of it at once.

const WORK = 40; // ms of work between pauses, at least: a pause for every small piece would add up
let resumed = 0;

/**
 * Hands the page back to the browser for a moment, if it has been held for WORK ms or more. By a
 * message, not a timer: a hidden tab's timers wait a second each.
 */
export async function breathe() {
  if (performance.now() - resumed < WORK) return;
  await new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
  resumed = performance.now();
}

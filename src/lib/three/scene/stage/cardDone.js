/**
 * Whether the graphics card has done what it was asked so far: a function to call once a frame, true once it
 * has. The page hands its work over and goes on, so a frame that was drawn may still be waiting there.
 */
export function cardDone(gl) {
  let fence = null;
  return () => {
    fence ??= gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(fence);
    fence = null;
    return true;
  };
}

const ASK_EVERY = 15; // ms

/** Resolves once the graphics card has done what it was asked so far, or is lost; the page stays free meanwhile. */
export async function cardIdle(gl) {
  const done = cardDone(gl);
  while (!gl.isContextLost() && !done()) await new Promise((resolve) => setTimeout(resolve, ASK_EVERY));
}

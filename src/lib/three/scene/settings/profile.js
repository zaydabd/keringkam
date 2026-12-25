import { mergeLook, saveLook } from './look.js';
import { normalise, saveQuality } from './quality.js';

export const SETTINGS_FILE = { app: 'keringkam-settings', version: 1 };

/** Merges a settings file's optional sections with the current panel values. */
export function settingsFromFile(data, current) {
  if (data?.app !== SETTINGS_FILE.app) return null;
  const look = data.look && typeof data.look === 'object' ? mergeLook(current.look, data.look) : null;
  const quality =
    data.graphics && typeof data.graphics === 'object' ? normalise({ ...current.quality, ...data.graphics }) : null;
  return { look, quality, reloadMix: !!look && look.mix !== current.look.mix };
}

/** Saves the whole change before applying it live or reloading once. */
export function applySettings(
  { look, quality, reloadMix },
  { scene, liveDebug, reload = () => window.location.reload() },
) {
  if (look) saveLook(look);
  if (quality) saveQuality(quality);

  if (reloadMix || (quality && (!liveDebug || !scene || scene.setQuality(quality).reload))) reload();
  else if (look) scene?.setLook(look);
}

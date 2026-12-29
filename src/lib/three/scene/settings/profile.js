import { mergeLook, saveLook } from './look.js';
import { fromKept, keptForm, normalise, saveQuality } from './quality.js';

export const SETTINGS_FILE = { app: 'keringkam-settings', version: 1 };

/** The panels' settings as a file. */
export const settingsFile = ({ look, quality, showFps }) => ({
  ...SETTINGS_FILE,
  look,
  graphics: keptForm(quality),
  showFps,
});

/** Merges a settings file's optional sections with the current panel values. */
export function settingsFromFile(data, current) {
  if (data?.app !== SETTINGS_FILE.app) return null;
  const look = data.look && typeof data.look === 'object' ? mergeLook(current.look, data.look) : null;
  // A file that names its preset says it all; an older one is values only, and finds its preset by them.
  const file = data.graphics && typeof data.graphics === 'object' ? data.graphics : null;
  const quality = file && (file.preset ? fromKept(file) : normalise({ ...current.quality, preset: null, ...file }));
  return { look, quality, reloadMix: !!look && look.mix !== current.look.mix };
}

/** Saves the whole change, then shows it: the look at once, the graphics and the colour mix by loading the page again. */
export function applySettings({ look, quality, reloadMix }, { scene, reload = () => window.location.reload() }) {
  if (look) saveLook(look);
  if (quality) saveQuality(quality);

  if (reloadMix || quality) reload();
  else if (look) scene?.setLook(look);
}

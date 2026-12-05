import {TOUCH_DEFAULTS, normalizeTouchSettings} from './dfe-controls/layout.mjs';

// DownSight's precision defaults belong to its adapter, not every DFE game.
export const TOUCH_TUNING_VERSION = 2;
export const DOWNSIGHT_TOUCH_DEFAULTS = Object.freeze({
  ...TOUCH_DEFAULTS,
  touchSensitivity: .30,
  touchAdsSensitivity: .30,
  touchSensitivityVersion: TOUCH_TUNING_VERSION,
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const number = value => typeof value === 'number' || (typeof value === 'string' && value.trim())
  ? Number(value) : NaN;
const setting = (value, fallback, min, max) => Number.isFinite(number(value))
  ? clamp(number(value), min, max) : fallback;

export function normalizeDownsightTouchSettings(value = {}) {
  return {
    ...normalizeTouchSettings(value),
    touchSensitivity: setting(value.touchSensitivity, .30, .1, 2),
    touchAdsSensitivity: setting(value.touchAdsSensitivity, .30, .1, 1),
    touchSensitivityVersion: TOUCH_TUNING_VERSION,
  };
}

/** Migrate untouched legacy defaults once, preserving custom values and layout. */
export function restoreDownsightTouchSettings(saved = {}) {
  const value = {...saved};
  if (number(value.touchSensitivityVersion) !== TOUCH_TUNING_VERSION) {
    if (!Number.isFinite(number(value.touchSensitivity)) || number(value.touchSensitivity) === .85) {
      value.touchSensitivity = DOWNSIGHT_TOUCH_DEFAULTS.touchSensitivity;
    }
    // Older releases used the mouse ADS preference for touch too. Carry a
    // deliberate nondefault choice forward without coupling future changes.
    if (!Number.isFinite(number(value.touchAdsSensitivity))) {
      const legacyAim = number(value.adsSensitivity);
      value.touchAdsSensitivity = Number.isFinite(legacyAim) && legacyAim !== .42
        ? legacyAim : DOWNSIGHT_TOUCH_DEFAULTS.touchAdsSensitivity;
    }
  }
  return normalizeDownsightTouchSettings(value);
}

/** Same optical response for the aim stick and a deliberate Fire-and-drag. */
export function cameraLookSensitivity(settings, {
  touch = false, binoculars = false, binocularZoom = 8,
  aiming = false, freelook = false, scoped = false, zoom = 1,
} = {}) {
  const aimed = touch ? settings.touchAdsSensitivity : settings.adsSensitivity;
  const optical = binoculars ? aimed / Math.max(1, binocularZoom * .28)
    : aiming && !freelook ? aimed / (scoped ? Math.max(1, zoom * .25) : 1) : 1;
  return .00165 * (touch ? settings.touchSensitivity : settings.sensitivity) * optical;
}

export function pageZoomScale(viewport) {
  return Number.isFinite(viewport?.scale) && viewport.scale > 0 ? viewport.scale : 1;
}

export function isPageMagnified(viewport) {
  return pageZoomScale(viewport) > 1.05;
}

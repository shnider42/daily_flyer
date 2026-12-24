import { ICE_TOUCH, hockeyTouchSettings } from "../sports/hockey-viewport.js";
import { hockeyKeyDefaults, normalizeHockeyKeys, normalizeHockeyPad, padDefaults } from "../sports/hockey-bindings.js";
import { SPORTS_TOUCH_DEFAULTS, normalizeSportsSettings } from "../dfe-controls/layout.mjs";

export function defaultCameraSettings(touch = false, sport) {
  if (touch && sport === "hockey") return { mode: "dynamic", zoom: 1.7, focus: "play", minimap: true };
  return { mode: touch ? "follow" : "full", zoom: 1.45, focus: "play", minimap: true };
}
export function sanitizeCameraSettings(value, touch = false, sport) {
  const defaults = defaultCameraSettings(touch, sport);
  const saved = value && typeof value === "object" ? value : {};
  const zoom = Number(saved.zoom);
  return {
    mode: ["full", "fit", "follow"].includes(saved.mode) || (sport === "hockey" && saved.mode === "dynamic") ? saved.mode : defaults.mode,
    zoom: Number.isFinite(zoom) && zoom > 0 ? Math.max(1, Math.min(2.2, zoom)) : defaults.zoom,
    focus: ["play", "ball", "player"].includes(saved.focus) ? saved.focus : defaults.focus,
    minimap: typeof saved.minimap === "boolean" ? saved.minimap : defaults.minimap,
  };
}
export const DEFAULT_SETTINGS = {
  stick: 96,
  buttons: 62,
  sensitivity: 1,
  assist: 0.7,
  touchAssist: true,
  sound: true,
  crowd: 0.55,
  horn: 0.65,
  guidance: true,
  reduced: false,
  leftHanded: false,
  hockeyTouch: { ...ICE_TOUCH },
  hockeyTouchVersion: 1,
  hockeyKeys: { ...hockeyKeyDefaults },
  hockeyPad: { ...padDefaults },
  soccerTouch: { ...SPORTS_TOUCH_DEFAULTS },
  hockeyCameraVersion: 3,
  hockeyStyle: "hybrid",
  hockeyGraphics: "auto",
  camera: {
    hockey: defaultCameraSettings(),
    soccer: defaultCameraSettings(),
  },
  keys: {
    shoot: "Space",
    pass: "KeyJ",
    lob: "KeyL",
    through: "KeyI",
    sprint: "KeyK",
    switch: "KeyQ",
  },
};
export function readStore(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem("dfe.sports.v1." + key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
}
export function writeStore(key, value) {
  try {
    localStorage.setItem("dfe.sports.v1." + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function loadSettings() {
  const stored = readStore("settings", {});
  const s = stored && typeof stored === "object" ? stored : {};
  const touch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
  // Earlier builds wrote the default follow view to storage even when the
  // camera menu was never opened. Upgrade only that exact mobile preset once.
  const oldView = s.camera?.hockey;
  const upgradeView = touch && oldView?.focus === "play" && oldView.minimap === true &&
    ((!s.hockeyCameraVersion && oldView.mode === "follow" && oldView.zoom === 1.45) ||
     (s.hockeyCameraVersion === 2 && oldView.mode === "dynamic" && oldView.zoom === 2.05));
  const savedKeys = s.keys ?? {},
    keys = { ...DEFAULT_SETTINGS.keys, ...savedKeys },
    newActions = ["lob", "through"],
    occupied = new Set(
      Object.entries(keys)
        .filter(([name]) => !newActions.includes(name) || Object.hasOwn(savedKeys, name))
        .map(([, code]) => code),
    );
  // New actions must not steal a key that an earlier version let users remap.
  // Existing explicit bindings stay intact; only missing actions get a fallback.
  for (const name of newActions) {
    if (Object.hasOwn(savedKeys, name)) continue;
    keys[name] = [
      DEFAULT_SETTINGS.keys[name],
      "KeyU", "KeyO", "KeyH", "KeyN", "KeyM", "KeyV", "KeyC", "KeyB",
      "KeyR", "KeyF", "KeyG", "KeyT", "KeyY", "Digit1", "Digit2",
    ].find((code) => !occupied.has(code));
    occupied.add(keys[name]);
  }
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    hockeyTouchVersion: 1,
    hockeyCameraVersion: 3,
    hockeyStyle: s.hockeyStyle === "classic" ? "classic" : "hybrid",
    hockeyGraphics: ["low","auto","high"].includes(s.hockeyGraphics) ? s.hockeyGraphics : "auto",
    horn: Number.isFinite(Number(s.horn)) ? Math.max(0, Math.min(1,Number(s.horn))) : DEFAULT_SETTINGS.horn,
    crowd: Number.isFinite(Number(s.crowd)) ? Math.max(0, Math.min(1, Number(s.crowd))) : DEFAULT_SETTINGS.crowd,
    keys,
    // Adopt the shared controls without losing old sizes, sensitivity or sides.
    hockeyKeys: normalizeHockeyKeys(s.hockeyKeys, keys),
    hockeyPad: normalizeHockeyPad(s.hockeyPad),
    hockeyTouch: hockeyTouchSettings(s),
    soccerTouch: normalizeSportsSettings({
      moveSize: s.stick,
      buttonSize: s.buttons,
      sensitivity: s.sensitivity,
      leftHanded: s.leftHanded,
      ...(s.soccerTouch && typeof s.soccerTouch === "object" ? s.soccerTouch : {}),
    }),
    camera: {
      hockey: sanitizeCameraSettings(upgradeView ? null : oldView, touch, "hockey"),
      soccer: sanitizeCameraSettings(s.camera?.soccer, touch),
    },
  };
}

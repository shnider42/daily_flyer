// Local interface preferences stay separate from the match and its saved state.
export const UI_DEFAULTS = Object.freeze({
  controlOpacity: .28,
  hudOpacity: .82,
  joystickScale: 1,
  buttonScale: 1,
  edgeInset: 12,
  bottomLift: 8,
  deadZone: .12,
  compactHud: true,
});

const RANGES = Object.freeze({
  controlOpacity: [0, 1],
  hudOpacity: [0, 1],
  joystickScale: [.75, 1.35],
  buttonScale: [.85, 1.3],
  edgeInset: [0, 36],
  bottomLift: [0, 64],
  deadZone: [0, .3],
});
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const numeric = value => typeof value === 'number' ? value
  : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
const cssNumber = value => String(Number(value.toFixed(4)));

export function uiPreferences(raw = {}) {
  const input = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const prefs = { ...UI_DEFAULTS };
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    if (!Object.hasOwn(input, key)) continue;
    const value = numeric(input[key]);
    if (Number.isFinite(value)) prefs[key] = clamp(value, min, max);
  }
  if (Object.hasOwn(input, 'compactHud') && typeof input.compactHud === 'boolean') {
    prefs.compactHud = input.compactHud;
  }
  return prefs;
}

export function uiStyleProperties(raw) {
  const prefs = uiPreferences(raw);
  return {
    '--pg-control-alpha': cssNumber(prefs.controlOpacity),
    '--pg-control-active-alpha': cssNumber(Math.min(1, prefs.controlOpacity + .24)),
    '--pg-hud-alpha': cssNumber(prefs.hudOpacity),
    '--pg-stick-size': `${cssNumber(100 * prefs.joystickScale)}px`,
    '--pg-button-height': `${cssNumber(Math.max(44, 54 * prefs.buttonScale))}px`,
    '--pg-action-width': `${cssNumber(216 * prefs.buttonScale)}px`,
    '--pg-edge-inset': `${cssNumber(prefs.edgeInset)}px`,
    '--pg-bottom-lift': `${cssNumber(prefs.bottomLift)}px`,
  };
}

// Match the shared stick's direction and physical travel, with a configurable
// centre dead zone. The visual knob still follows the thumb inside that zone.
export function gridironStickInput(dx, dy, radius, deadZone = UI_DEFAULTS.deadZone) {
  if (![dx, dy, radius].every(Number.isFinite) || radius <= 0) {
    return { x: 0, y: 0, px: 0, py: 0 };
  }
  const length = Math.hypot(dx, dy);
  if (!length || !Number.isFinite(length)) return { x: 0, y: 0, px: 0, py: 0 };
  const value = numeric(deadZone);
  const dead = Number.isFinite(value) ? clamp(value, 0, .3) : UI_DEFAULTS.deadZone;
  const travel = Math.min(1, length / radius);
  const amount = Math.max(0, (travel - dead) / (1 - dead));
  return {
    x: (dx / length) * amount,
    y: (-dy / length) * amount,
    px: (dx / length) * travel * radius,
    py: (dy / length) * travel * radius,
  };
}

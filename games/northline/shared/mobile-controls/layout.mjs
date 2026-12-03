// DFE mobile controls v1. Sizes and geometry are CSS pixels, independent of DPR.
export const TOUCH_DEFAULTS = Object.freeze({
  opacity: .45, moveSize: 104, lookSize: 112, buttonSize: 56,
  rightInset: 16, rightLift: 28, moveDeadZone: .14, lookDeadZone: .12,
  touchSensitivity: .85,
});
export const TOUCH_LIMITS = Object.freeze({
  opacity: [.1, 1], moveSize: [84, 160], lookSize: [84, 168],
  buttonSize: [44, 80], rightInset: [0, 64], rightLift: [8, 120],
  moveDeadZone: [.04, .4], lookDeadZone: [.04, .4], touchSensitivity: [.2, 2],
});
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function normalizeTouchSettings(value = {}) {
  const result = {};
  for (const [key, fallback] of Object.entries(TOUCH_DEFAULTS)) {
    const number = Number(value[key]);
    result[key] = Number.isFinite(number) && value[key] !== null && value[key] !== ''
      ? clamp(number, ...TOUCH_LIMITS[key]) : fallback;
  }
  return result;
}

// A CHALK-style two-stick profile: a look stick, intentional Fire beside it,
// and one ordered utility row. Fit the group as a unit; never scale hit targets
// with CSS transforms. Saved preferences remain the requested sizes on rotation.
export function fitShooterLayout({width, height, safe = {}, settings = {}}) {
  const s = normalizeTouchSettings(settings);
  const w = Math.max(280, Number(width) || 390), h = Math.max(240, Number(height) || 844);
  const edge = {left: 0, right: 0, top: 0, bottom: 0, ...safe};
  for (const key of Object.keys(edge)) edge[key] = Math.max(0, Number(edge[key]) || 0);
  const available = Math.max(280, w - edge.left - edge.right);
  const gap = 8;
  const minWidth = Math.max(84 + gap + 52, 3 * 44 + 2 * gap);
  const inset = Math.min(s.rightInset, Math.max(0, available / 2 - minWidth));
  const room = available / 2 - inset;
  let button = Math.min(s.buttonSize, Math.max(44, (room - gap * 2) / 3));
  let fire = Math.max(52, Math.min(button + 8, 88));
  let look = Math.min(s.lookSize, Math.max(84, room - gap - fire));
  // Extremely short landscape displays still retain a 44px action target.
  const verticalRoom = Math.max(148, h - edge.top - edge.bottom - 78 - 8);
  look = Math.min(look, Math.max(84, verticalRoom - gap - button));
  const groupHeight = look + gap + button;
  const lift = Math.min(s.rightLift, Math.max(8, h - edge.top - edge.bottom - 78 - groupHeight));
  const right = w - edge.right - inset;
  const bottom = h - edge.bottom - lift;
  const rect = (left, top, size) => ({left, top, width: size, height: size});
  const lookRect = rect(right - look, bottom - look, look);
  const fireRect = rect(right - look - gap - fire, bottom - look / 2 - fire / 2, fire);
  const rowTop = bottom - look - gap - button;
  const rowLeft = right - button * 3 - gap * 2;
  const move = Math.min(s.moveSize, Math.max(84, available / 2 - 36), Math.max(84, h - edge.top - edge.bottom - 140));
  const moveLeft = edge.left + Math.min(22, Math.max(8, available / 2 - move - 8));
  const moveBottom = Math.min(56, Math.max(8, h - edge.top - edge.bottom - 78 - move));
  const controls = {
    move: rect(moveLeft, h - edge.bottom - moveBottom - move, move),
    look: lookRect, fire: fireRect,
    tools: rect(rowLeft, rowTop, button),
    cycle: rect(rowLeft + button + gap, rowTop, button),
    aim: rect(rowLeft + (button + gap) * 2, rowTop, button),
  };
  return {controls, rightTop: rowTop, leftTop: controls.move.top, applied: {rightInset: inset, rightLift: lift}, fitted: look < s.lookSize || button < s.buttonSize || move < s.moveSize || inset < s.rightInset || lift < s.rightLift};
}

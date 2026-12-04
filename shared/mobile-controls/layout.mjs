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

// Sports use a fixed face-button diamond, with their existing action names.
// These preferences are separate from shooter and legacy game preferences.
export const SPORTS_TOUCH_DEFAULTS = Object.freeze({
  opacity: .45, moveSize: 96, buttonSize: 62, inset: 16, lift: 20,
  moveDeadZone: .12, sensitivity: 1, leftHanded: false,
});
export const SPORTS_TOUCH_LIMITS = Object.freeze({
  opacity: [.1, 1], moveSize: [72, 160], buttonSize: [44, 80],
  inset: [0, 64], lift: [8, 120], moveDeadZone: [.04, .4],
  sensitivity: [.6, 1.6],
});

export function normalizeSportsSettings(value = {}) {
  const saved = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const result = {};
  for (const [key, fallback] of Object.entries(SPORTS_TOUCH_DEFAULTS)) {
    if (key === 'leftHanded') {
      result[key] = typeof saved[key] === 'boolean' ? saved[key] : fallback;
      continue;
    }
    const candidate = saved[key];
    const numeric = typeof candidate === 'number'
      || (typeof candidate === 'string' && candidate.trim() !== '');
    const number = numeric ? Number(candidate) : NaN;
    result[key] = Number.isFinite(number)
      ? clamp(number, ...SPORTS_TOUCH_LIMITS[key]) : fallback;
  }
  return result;
}

/**
 * Fit complete sports control groups inside the safe viewport. Returned rects
 * are CSS pixels, not transforms: every action retains a 44px rendered target.
 * `groups.move` encloses the stick and its utilities; `groups.actions` encloses
 * the diamond. Handedness swaps those groups without mirroring face positions.
 * Reserve 64px above controls for the scoreboard, in addition to safe.top.
 */
export function fitSportsLayout({width, height, safe = {}, settings = {}}) {
  const s = normalizeSportsSettings(settings);
  const dimension = (value, fallback) => Number.isFinite(Number(value)) && Number(value) > 0
    ? Number(value) : fallback;
  const w = dimension(width, 390), h = dimension(height, 844);
  const edge = {};
  for (const key of ['left', 'right', 'top', 'bottom']) {
    const value = Number(safe?.[key]);
    edge[key] = Number.isFinite(value) ? Math.max(0, value) : 0;
  }
  const faceGap = 6, groupGap = 12, utilityGap = 8, moveGap = 10;
  const minimumMove = 72, minimumButton = 44, utilityHeight = 44;
  const minimumDiamond = minimumButton * 3 + faceGap * 2;
  const availableWidth = w - edge.left - edge.right;
  const availableHeight = h - edge.top - edge.bottom - 64;
  const verticalRoom = availableHeight - 8;
  const preferredDiamond = s.buttonSize * 3 + faceGap * 2;

  // Portrait keeps the utilities over the movement thumb; short/wide screens
  // use one row so the stick does not climb into the scoreboard.
  const utilitiesInRow = availableWidth - s.inset * 2
      >= Math.max(s.moveSize, 168) + preferredDiamond + groupGap
    || verticalRoom < s.moveSize + utilityHeight * 2 + utilityGap + moveGap;
  const utilityBlockHeight = utilitiesInRow ? utilityHeight : utilityHeight * 2 + utilityGap;
  const minimumMoveGroupWidth = utilitiesInRow ? minimumButton * 2 + utilityGap : minimumMove;
  const minimumWidth = minimumMoveGroupWidth + minimumDiamond + groupGap;

  // Insets yield before the minimum target size. Preferred sizes remain in
  // storage, so rotating back to a larger viewport restores them.
  const inset = Math.min(s.inset, Math.max(0, (availableWidth - minimumWidth) / 2));
  const innerWidth = availableWidth - inset * 2;
  const buttonSize = Math.max(minimumButton, Math.floor(Math.min(
    s.buttonSize,
    (verticalRoom - faceGap * 2) / 3,
    (innerWidth - groupGap - minimumMoveGroupWidth - faceGap * 2) / 3,
  )));
  const diamondSize = buttonSize * 3 + faceGap * 2;
  const moveRoom = innerWidth - groupGap - diamondSize;
  const moveSize = Math.max(minimumMove, Math.floor(Math.min(
    s.moveSize, moveRoom, verticalRoom - utilityBlockHeight - moveGap,
  )));
  const moveGroupWidth = utilitiesInRow
    ? Math.max(minimumMoveGroupWidth, Math.min(moveRoom, Math.max(moveSize, 168)))
    : Math.max(moveSize, Math.min(80, moveRoom));
  const utilityWidth = utilitiesInRow
    ? Math.max(minimumButton, Math.min(80, (moveGroupWidth - utilityGap) / 2))
    : Math.max(minimumButton, Math.min(80, moveGroupWidth));
  const moveGroupHeight = moveSize + moveGap + utilityBlockHeight;
  const groupHeight = Math.max(diamondSize, moveGroupHeight);
  const lift = Math.min(s.lift, Math.max(8, availableHeight - groupHeight));
  const bottom = h - edge.bottom - lift;
  const moveLeft = s.leftHanded ? w - edge.right - inset - moveGroupWidth : edge.left + inset;
  const actionsLeft = s.leftHanded ? edge.left + inset : w - edge.right - inset - diamondSize;
  const actionsTop = bottom - diamondSize;
  const utilitiesTop = bottom - moveGroupHeight;
  const utilitiesWidth = utilitiesInRow ? utilityWidth * 2 + utilityGap : utilityWidth;
  const utilitiesLeft = moveLeft + (moveGroupWidth - utilitiesWidth) / 2;
  const rect = (left, top, width, height = width) => ({left, top, width, height});
  const step = buttonSize + faceGap;
  const controls = {
    move: rect(moveLeft + (moveGroupWidth - moveSize) / 2, bottom - moveSize, moveSize),
    pass: rect(actionsLeft + step, actionsTop + step * 2, buttonSize),
    shoot: rect(actionsLeft + step * 2, actionsTop + step, buttonSize),
    lob: rect(actionsLeft, actionsTop + step, buttonSize),
    through: rect(actionsLeft + step, actionsTop, buttonSize),
    contain: rect(utilitiesLeft, utilitiesTop, utilityWidth, utilityHeight),
    sprint: rect(
      utilitiesInRow ? utilitiesLeft + utilityWidth + utilityGap : utilitiesLeft,
      utilitiesInRow ? utilitiesTop : utilitiesTop + utilityHeight + utilityGap,
      utilityWidth, utilityHeight,
    ),
  };
  return {
    controls,
    groups: {
      move: rect(moveLeft, bottom - moveGroupHeight, moveGroupWidth, moveGroupHeight),
      actions: rect(actionsLeft, actionsTop, diamondSize),
      utilities: rect(utilitiesLeft, utilitiesTop, utilitiesWidth, utilityBlockHeight),
    },
    applied: {moveSize, buttonSize, inset, lift},
    utilitiesInRow,
    fitted: moveSize < s.moveSize || buttonSize < s.buttonSize || inset < s.inset || lift < s.lift,
    // Extremely small windows cannot contain seven minimum-sized targets and
    // a scoreboard. Expose that limit rather than pretending they fit.
    fitsViewport: innerWidth >= minimumWidth && availableHeight >= groupHeight + 8,
  };
}

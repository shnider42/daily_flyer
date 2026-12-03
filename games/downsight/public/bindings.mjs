const reserved = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab','Escape']);
const available = ['KeyH','KeyZ','KeyU','KeyK','KeyL','KeyM','KeyY','KeyT','KeyP','KeyN','KeyB','KeyV','KeyC','KeyF','KeyR','KeyE','KeyQ','KeyX','KeyI','KeyJ','KeyO','KeyG','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6','Digit7','Digit8','Digit9','Digit0','BracketLeft','BracketRight'];
const valid = code => typeof code === 'string' && /^[A-Za-z][A-Za-z0-9]{1,30}$/.test(code) && !reserved.has(code);

/** Add new actions without taking a key the player already assigned. */
export function restoreBindings(defaults, saved = {}) {
  const result = {}, used = new Set();
  for (const action of Object.keys(defaults)) {
    const code = saved?.[action];
    if (valid(code) && !used.has(code)) { result[action] = code; used.add(code); }
  }
  for (const action of Object.keys(defaults)) {
    if (result[action]) continue;
    const code = [defaults[action], ...available].find(candidate => valid(candidate) && !used.has(candidate));
    if (!code) throw new Error('No available control binding');
    result[action] = code; used.add(code);
  }
  return result;
}

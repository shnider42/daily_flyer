import { TouchController } from './dfe-controls/input.mjs';
import { fitSportsLayout, normalizeSportsSettings } from './dfe-controls/layout.mjs';

export const DEFAULT_BINDINGS = Object.freeze({
  up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD',
  jab: 'KeyJ', cross: 'KeyK', hook: 'KeyL', body: 'KeyI',
  block: 'Space', slip: 'ShiftLeft', pause: 'Escape', recover: 'Enter',
});
export const DEFAULT_BINDINGS_P2 = Object.freeze({
  up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
  jab: 'Numpad1', cross: 'Numpad2', hook: 'Numpad3', body: 'Numpad5',
  block: 'Numpad0', slip: 'NumpadDecimal', pause: 'Pause', recover: 'NumpadEnter',
});
export const FACE_ACTIONS = Object.freeze({ A: 'jab', B: 'cross', X: 'body', Y: 'hook' });
const PULSES = ['jab', 'cross', 'hook', 'body', 'slip'];
const blank = () => ({ x: 0, y: 0, jab: false, cross: false, hook: false, body: false, block: false, slip: false, recover: false });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function normalizeBindings(saved, defaults = DEFAULT_BINDINGS) {
  const source = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  return Object.fromEntries(Object.entries(defaults).map(([action, fallback]) => {
    const value = source[action];
    return [action, typeof value === 'string' && /^[A-Za-z][A-Za-z0-9]{1,35}$/.test(value) ? value : fallback];
  }));
}

/**
 * DFE sports-profile adapter. The shared controller owns every touch pointer;
 * this module only maps those gestures to the boxing simulation's inputs.
 * Pulse actions are consumed by read(); held actions are retained until release.
 */
export function createInput({ canvas, touchRoot, settings = {}, onPause = () => {}, onUnlock = () => {}, isEnabled = () => true, activePlayers = () => 2 } = {}) {
  const doc = canvas?.ownerDocument || touchRoot?.ownerDocument || globalThis.document;
  const win = doc?.defaultView || globalThis.window;
  let current = {};
  let destroyed = false;
  const keys = new Set();
  const pulses = [new Set(), new Set()];
  const touchHeld = { recover: false };
  let guardToggled = false;
  const movement = { x: 0, y: 0 };
  const unlisten = [];
  let geometry = null;
  const enabled = () => !destroyed && !doc?.hidden && isEnabled();
  const playerCount = () => Number(activePlayers()) >= 2 ? 2 : 1;
  const listen = (target, name, handler, options) => {
    if (!target?.addEventListener) return;
    target.addEventListener(name, handler, options);
    unlisten.push(() => target.removeEventListener(name, handler, options));
  };
  const query = selector => touchRoot?.querySelector?.(selector) || null;
  const controls = {
    move: query('#move-pad'), pass: query('[data-slot="A"]'), shoot: query('[data-slot="B"]'),
    lob: query('[data-slot="X"]'), through: query('[data-slot="Y"]'),
    contain: query('#touch-block'), sprint: query('#touch-slip'),
  };
  const knob = query('#move-knob');
  const recovery = query('#touch-recover') || doc?.querySelector?.('#touch-recover');

  function setTouchGuard(value) {
    guardToggled = Boolean(value);
    const guard = controls.contain;
    if (!guard) return;
    guard.textContent = guardToggled ? 'GUARD ON' : 'GUARD';
    guard.setAttribute?.('aria-pressed', String(guardToggled));
    guard.setAttribute?.('aria-label', guardToggled ? 'Guard on. Tap to lower guard.' : 'Tap to raise guard.');
    if (guardToggled) guard.classList?.add('active');
    else guard.classList?.remove('active');
  }
  const touchAttack = action => { setTouchGuard(false); pulses[0].add(action); };

  const touch = new TouchController({
    enabled,
    onMove: (x, y) => { movement.x = x; movement.y = y; },
    onAction: action => { pulses[0].add(action); },
    onUnlock,
    getDeadZone: () => current.touch.moveDeadZone,
  });
  if (controls.move) {
    controls.move.classList?.add('dfe-touch-stick');
    knob?.classList?.add('dfe-touch-knob');
    touch.bindMove(controls.move, { onPosition: (x, y) => {
      if (knob) knob.style.transform = `translate(${x * 100}%, ${y * 100}%)`;
    } });
  }
  for (const [slot, action] of Object.entries(FACE_ACTIONS)) {
    const element = query(`[data-slot="${slot}"]`);
    if (!element) continue;
    element.classList?.add('dfe-touch-button');
    element.setAttribute?.('aria-label', `${slot}: ${action}`);
    touch.bindGesture(element, {
      action, assistiveClick: true,
      onStart: () => touchAttack(action),
      onCancel: () => pulses[0].delete(action),
    });
  }
  const bindHold = (element, action) => {
    if (!element) return;
    element.style.touchAction = 'none';
    touch.bindGesture(element, {
      action,
      onStart: () => { touchHeld[action] = true; },
      onRelease: () => { touchHeld[action] = false; },
      onCancel: () => { touchHeld[action] = false; },
    });
  };
  if (controls.contain) {
    controls.contain.classList?.add('dfe-touch-button');
    touch.bindGesture(controls.contain, {
      action: 'block', assistiveClick: true,
      onStart: () => setTouchGuard(!guardToggled),
      onCancel: () => setTouchGuard(false),
    });
  }
  bindHold(recovery, 'recover');
  if (controls.sprint) {
    controls.sprint.classList?.add('dfe-touch-button');
    touch.bindGesture(controls.sprint, {
      action: 'slip', assistiveClick: true,
      onStart: () => touchAttack('slip'),
      onCancel: () => pulses[0].delete('slip'),
    });
  }

  let safeProbe = null;
  if (doc?.createElement && doc.body?.appendChild) {
    safeProbe = doc.createElement('div');
    safeProbe.setAttribute('aria-hidden', 'true');
    safeProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;inset:0 auto auto 0;width:0;height:0;padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px)';
    doc.body.appendChild(safeProbe);
  }

  function reset() {
    keys.clear();
    for (const player of pulses) player.clear();
    setTouchGuard(false);
    touchHeld.recover = false;
    movement.x = movement.y = 0;
    touch.reset();
  }

  function layout() {
    if (!touchRoot) return null;
    const bounds = touchRoot.getBoundingClientRect?.() || {};
    const width = bounds.width || win?.innerWidth || 390;
    const height = bounds.height || win?.innerHeight || 844;
    const styles = safeProbe && win?.getComputedStyle?.(safeProbe);
    const number = value => Math.max(0, Number.parseFloat(value) || 0);
    const safe = styles ? {
      top: number(styles.paddingTop), right: number(styles.paddingRight),
      bottom: number(styles.paddingBottom), left: number(styles.paddingLeft),
    } : {};
    geometry = fitSportsLayout({ width, height, safe, settings: current.touch });
    for (const [name, rect] of Object.entries(geometry.controls)) {
      const element = controls[name];
      if (!element) continue;
      for (const dimension of ['left', 'top', 'width', 'height']) element.style[dimension] = `${rect[dimension]}px`;
    }
    touchRoot.style.setProperty('--dfe-touch-opacity', current.touch.opacity);
    touchRoot.style.setProperty('--touch-top', `${Math.min(geometry.groups.move.top, geometry.groups.actions.top)}px`);
    touchRoot.dataset.fitted = String(geometry.fitted);
    touchRoot.dataset.fitsViewport = String(geometry.fitsViewport);
    return geometry;
  }

  function setSettings(next = {}) {
    reset();
    current = {
      ...next,
      touch: normalizeSportsSettings(next.touch),
      bindings: normalizeBindings(next.bindings),
      bindingsP2: normalizeBindings(next.bindingsP2, DEFAULT_BINDINGS_P2),
    };
    layout();
  }

  const isEditing = target => Boolean(target && (
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable || target.closest?.('[data-rebinding="true"]')
  ));
  function keydown(event) {
    if (destroyed || isEditing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    const maps = [current.bindings, current.bindingsP2].slice(0, playerCount());
    const pausing = maps.some(map => map.pause === event.code);
    if (pausing) {
      if (!event.repeat) { event.preventDefault?.(); reset(); onPause('key'); }
      return;
    }
    if (!enabled()) return;
    const matching = maps.map(map => Object.keys(map).filter(action => map[action] === event.code));
    if (!matching.some(list => list.length)) return;
    event.preventDefault?.();
    if (event.repeat || keys.has(event.code)) return;
    keys.add(event.code);
    onUnlock();
    matching.forEach((actions, player) => {
      for (const action of actions) if (PULSES.includes(action)) pulses[player].add(action);
    });
  }
  listen(win, 'keydown', keydown);
  listen(win, 'keyup', event => { keys.delete(event.code); });
  const interrupt = reason => {
    const wasEnabled = enabled();
    reset();
    if (wasEnabled) onPause(reason);
  };
  listen(win, 'blur', () => interrupt('blur'));
  listen(doc, 'visibilitychange', () => {
    if (doc.hidden) { reset(); onPause('hidden'); }
  });
  const resize = () => { interrupt('resize'); layout(); };
  listen(win, 'resize', resize);
  listen(win, 'orientationchange', resize);
  listen(win?.visualViewport, 'resize', resize);
  listen(canvas, 'contextmenu', event => { if (enabled()) event.preventDefault(); });

  function read(player = 0) {
    if (player !== 0 && player !== 1) return blank();
    if (player >= playerCount()) { pulses[player].clear(); return blank(); }
    if (!enabled()) { reset(); return blank(); }
    const result = blank();
    const map = player === 0 ? current.bindings : current.bindingsP2;
    const held = action => keys.has(map[action]);
    result.x = Number(held('right')) - Number(held('left'));
    result.y = Number(held('down')) - Number(held('up'));
    if (player === 0) {
      result.x += movement.x * current.touch.sensitivity;
      result.y += movement.y * current.touch.sensitivity;
    }
    const length = Math.hypot(result.x, result.y);
    if (length > 1) { result.x /= length; result.y /= length; }
    result.x = clamp(result.x, -1, 1);
    result.y = clamp(result.y, -1, 1);
    result.block = held('block') || (player === 0 && guardToggled);
    result.recover = held('recover') || result.block || (player === 0 && touchHeld.recover);
    for (const action of PULSES) result[action] = pulses[player].has(action);
    pulses[player].clear();
    return result;
  }

  setSettings(settings);
  return {
    read, reset, setSettings, layout,
    destroy() {
      if (destroyed) return;
      reset();
      destroyed = true;
      touch.destroy();
      for (const remove of unlisten) remove();
      safeProbe?.remove?.();
    },
    get touch() { return touch; },
    get bindings() { return { ...current.bindings }; },
    get bindingsP2() { return { ...current.bindingsP2 }; },
    get touchSettings() { return { ...current.touch }; },
    get geometry() { return geometry; },
  };
}

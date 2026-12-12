/** Input for The Long Reckoning. All browser listeners are removable. */
import { actionForToken, actionHeld, primaryBindings, normalizeBindings, createDefaultBindings, rebindControl } from './control-bindings.mjs';
export const ACTIONS = Object.freeze([
  ['moveUp', 'Move up', 'KeyW'], ['moveDown', 'Move down', 'KeyS'],
  ['moveLeft', 'Move left', 'KeyA'], ['moveRight', 'Move right', 'KeyD'],
  ['fire', 'Fire', 'Mouse0'], ['reload', 'Reload', 'KeyR'],
  ['interact', 'Help / interact', 'KeyE'], ['smoke', 'Throw smoke', 'KeyG'],
  ['regroup', 'Regroup squad', 'KeyQ'], ['hold', 'Squad hold position', 'KeyH'],
  ['crouch', 'Crouch', 'KeyC'], ['sprint', 'Sprint', 'ShiftLeft'],
  ['journal', 'Journal', 'KeyJ'], ['map', 'Field map', 'KeyM'],
  ['pause', 'Pause / mission menu', 'Escape'],
  ['orderMove','Send squad to point','Mouse2'],['orders','Squad orders','KeyV'],['cycleSoldier','Next soldier','KeyB'],['assist','Help wounded','KeyF'],['select1','Control first soldier','Digit1'],['select2','Control second soldier','Digit2'],['select3','Control third soldier','Digit3'],['fps','Performance display','F3'],
].map(([id, label, defaultKey]) => Object.freeze({ id, label, defaultKey })));

const STORAGE_KEY = 'dfe-reckoning-controls-v1';
const DEFAULTS = Object.freeze(Object.fromEntries(ACTIONS.map(a => [a.id, a.defaultKey])));
const ACTION_IDS = new Set(ACTIONS.map(a => a.id));
const RESERVED = new Set(['Tab', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'F5', 'F11', 'F12']);
const SPECIAL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'Enter', 'Escape', 'Backquote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Semicolon', 'Quote', 'Comma', 'Period', 'Slash', 'Backslash', 'CapsLock', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete']);
const CALLBACK_ACTIONS = new Set(['pause','journal','map','orderMove','orders','cycleSoldier','assist','select1','select2','select3','fps']);
const TOUCH_TOGGLES = new Set(['crouch', 'sprint']);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const validCode = value => typeof value === 'string' && !RESERVED.has(value) &&
  (/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Mouse[0-4])$/.test(value) || SPECIAL_KEYS.has(value));
const editable = target => !!target?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]');

// Reused from CHALK games/chalk/public/touch-input.mjs at c99f570253733b39ff796f929791037c5658322a.
// The gesture origin, analog response and fire hysteresis deliberately share
// its behavior; browser lifecycle and bindings remain Reckoning's own.
const finite = value => Number.isFinite(value) ? value : 0;
export const TOUCH_AIM_DEAD_ZONE = .12;
export const DEFAULT_TOUCH_FIRE_THRESHOLD = .88;
export function touchFireThresholds(value = DEFAULT_TOUCH_FIRE_THRESHOLD) {
  const start = Number.isFinite(value) ? clamp(value, .72, .96) : DEFAULT_TOUCH_FIRE_THRESHOLD;
  return { start, release: start - .10 };
}
export function stickVector(dx, dy, radius, deadZone = TOUCH_AIM_DEAD_ZONE) {
  if (![dx, dy, radius, deadZone].every(Number.isFinite) || radius <= 0 || deadZone < 0 || deadZone >= 1) return { x: 0, y: 0, magnitude: 0 };
  const length = Math.hypot(dx, dy), magnitude = clamp(length / radius, 0, 1);
  if (magnitude <= deadZone || !length) return { x: 0, y: 0, magnitude };
  const strength = (magnitude - deadZone) / (1 - deadZone);
  return { x: dx / length * strength, y: dy / length * strength, magnitude };
}
export function touchIntent({ moveX = 0, moveY = 0, aimX = 0, aimY = 0, aimStrength = 0, wasFiring = false, fireThreshold = DEFAULT_TOUCH_FIRE_THRESHOLD, blocked = false } = {}) {
  if (blocked) return { moveX: 0, moveY: 0, aiming: false, firing: false, sprint: false };
  moveX = finite(moveX); moveY = finite(moveY);
  const length = Math.hypot(moveX, moveY);
  if (length > 1) { moveX /= length; moveY /= length; }
  const strength = clamp(finite(aimStrength), 0, 1);
  const hasAim = Number.isFinite(aimX) && Number.isFinite(aimY) && Math.hypot(aimX, aimY) > 0;
  const aiming = hasAim && strength > TOUCH_AIM_DEAD_ZONE, thresholds = touchFireThresholds(fireThreshold);
  return { moveX, moveY, aiming,
    firing: aiming && strength >= (wasFiring === true ? thresholds.release : thresholds.start),
    sprint: Math.hypot(moveX, moveY) >= .92 && !aiming };
}
export function thumbOrigin(kind, x, y, centerX, centerY) {
  if (![x, y, centerX, centerY].every(Number.isFinite)) return null;
  return { x, y };
}
export function thumbDisplayOrigin(x, y, pad, base, viewport = pad) {
  if (![x,y,pad?.left,pad?.top,pad?.width,pad?.height,base?.width,base?.height].every(Number.isFinite) || pad.width<=0 || pad.height<=0 || base.width<=0 || base.height<=0) return null;
  const axis=(value,start,size,diameter,viewStart,viewSize)=>{
    const middle=start+size/2,half=Math.min(diameter,size)/2;
    let low=start+half,high=start+size-half;
    if(Number.isFinite(viewStart)&&Number.isFinite(viewSize)&&viewSize>0){low=Math.max(low,viewStart+half);high=Math.min(high,viewStart+viewSize-half);}
    if(low<=high)return clamp(value,low,high);
    if(Number.isFinite(viewStart)&&Number.isFinite(viewSize)&&viewSize>0){const visibleHalf=Math.min(half,viewSize/2);return clamp(middle,viewStart+visibleHalf,viewStart+viewSize-visibleHalf);}
    return middle;
  };
  return { x:axis(x,pad.left,pad.width,base.width,viewport?.left,viewport?.width), y:axis(y,pad.top,pad.height,base.height,viewport?.top,viewport?.height) };
}

/** Reckoning's fine aim damping uses elapsed seconds, including across ±π. */
export function smoothAimAngle(current, target, dt = 1 / 60, sensitivity = 1) {
  if (!Number.isFinite(target)) return Number.isFinite(current) ? current : -Math.PI / 2;
  if (!Number.isFinite(current)) return target;
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  const amount = 1 - Math.exp(-Math.max(0, finite(dt)) * 24 * clamp(finite(sensitivity) || 1, .2, 1.5));
  return current + delta * amount;
}

export function bindingLabel(code) {
  if (!code) return 'Unbound';
  const names = { Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', Escape: 'Esc', Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  return names[code] || code.replace(/^Key|^Digit/, '');
}

function readBindings() {
  let saved;
  try { saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || 'null'); } catch { /* unavailable or corrupt storage */ }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { ...DEFAULTS };
  const result = {}, used = new Set();
  // Deliberate saved choices take precedence over defaults on other actions.
  for (const { id } of ACTIONS) {
    if (!Object.hasOwn(saved, id)) continue;
    const code = saved[id];
    if (code === null) { result[id] = null; continue; }
    if (!validCode(code) || (code === 'Escape' && id !== 'pause') || used.has(code)) continue;
    result[id] = code; used.add(code);
  }
  for (const { id, defaultKey } of ACTIONS) {
    if (Object.hasOwn(result, id)) continue;
    result[id] = used.has(defaultKey) ? null : defaultKey;
    if (result[id]) used.add(result[id]);
  }
  return result;
}

export class InputController {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.options = options;
    this.touchRoot = options.touchRoot || null;
    this.bindings = readBindings();
    this.enabled = false;
    this.held = new Set();
    this.pulses = new Set();
    this.touchHeld = new Map();
    this.touchToggles = new Set();
    this.mouse = { x: .5, y: .35, active: false };
    this.aimType = 'mouse';
    this.aimAngle = -Math.PI / 2;
    this.zoomDelta = 0;
    this.settings = { touchOpacity: .5, touchScale: 1, leftHanded: false, aimSensitivity: 1, touchFireThreshold: DEFAULT_TOUCH_FIRE_THRESHOLD, showTouch: false, crouchMode: 'toggle' };
    this.listeners = [];
    this.sticks = { move: { id: null, x: 0, y: 0, amount: 0 }, aim: { id: null, x: 0, y: 0, amount: 0 } };
    this.pointerMedia = globalThis.matchMedia?.('(pointer: coarse)') || null;
    this.autoTouchCapable = !!this.pointerMedia?.matches;
    this.detectedTouch = false;
    this.touchCapable = this.autoTouchCapable;
    this.originalCanvasTouchAction = canvas.style.touchAction;
    this.originalTouchAction = this.touchRoot?.style.touchAction || '';
    this.listen(globalThis, 'keydown', e => this.keyDown(e));
    this.listen(globalThis, 'keyup', e => this.keyUp(e));
    this.listen(globalThis, 'blur', () => this.clear());
    this.listen(this.pointerMedia, 'change', event => { this.autoTouchCapable = !!event.matches; this.updateTouchAvailability(); });
    this.listen(globalThis.document, 'visibilitychange', () => { if (document.hidden) this.clear(); });
    this.listen(canvas, 'pointermove', e => this.pointerMove(e));
    this.listen(canvas, 'pointerdown', e => this.pointerDown(e));
    this.listen(globalThis, 'pointerup', e => this.pointerUp(e));
    this.listen(globalThis, 'pointercancel', e => this.pointerUp(e));
    this.listen(canvas, 'lostpointercapture', e => this.pointerUp(e));
    this.listen(canvas, 'contextmenu', e => { if (this.enabled) e.preventDefault(); });
    this.listen(canvas, 'wheel', e => {
      if (!this.enabled || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      const units = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 500 : 1;
      this.zoomDelta = clamp(this.zoomDelta + e.deltaY * units, -400, 400);
    }, { passive: false });
    if (this.touchRoot) this.buildTouch();
    this.setSettings({});
    this.setEnabled(false);
  }

  listen(target, type, fn, options) {
    target?.addEventListener?.(type, fn, options);
    this.listeners.push(() => target?.removeEventListener?.(type, fn, options));
  }

  actionFor(code) {
    if (code === 'Escape') return 'pause'; // Always retain a way out, even after rebinding.
    return this.multiBindings?actionForToken(code,this.multiBindings):ACTIONS.find(a => this.bindings[a.id] === code)?.id || null;
  }

  invoke(action) {
    const callbacks = { pause:'onPause',journal:'onJournal',map:'onMap',interact:'onInteract',orderMove:'onMoveOrder',orders:'onOrders',cycleSoldier:'onCycleSoldier',assist:'onAssist',select1:'onSelect1',select2:'onSelect2',select3:'onSelect3',fps:'onFPS' };
    if (callbacks[action]) this.options[callbacks[action]]?.();
  }

  keyDown(event) {
    if (!this.enabled || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || editable(event.target)) return;
    const action = this.actionFor(event.code);
    if (!action) return;
    event.preventDefault();
    if (event.repeat || this.held.has(event.code)) return;
    this.held.add(event.code);
    this.trigger(action);
    this.updatePressed();
  }

  keyUp(event) {
    this.held.delete(event.code);
    this.updatePressed();
  }

  pointerMove(event) {
    if (!this.enabled || event.pointerType === 'touch') return;
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.mouse.x = clamp((event.clientX - rect.left) / rect.width, 0, 1);
    this.mouse.y = clamp((event.clientY - rect.top) / rect.height, 0, 1);
    this.mouse.active = true; this.aimType = 'mouse';
  }

  pointerDown(event) {
    if (!this.enabled || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.pointerType === 'touch') { this.detectTouch(); return; }
    const code = `Mouse${event.button}`, action = this.actionFor(code);
    if (!action) return;
    event.preventDefault(); this.pointerMove(event);
    if(action==='orderMove'){this.options.onMoveOrder?.({x:this.mouse.x,y:this.mouse.y,immediate:true});return;}
    if(this.held.has(code))return;
    this.held.add(code);
    this.trigger(action);
    this.updatePressed();
    if (CALLBACK_ACTIONS.has(action) || !this.enabled) return;
    try { this.canvas.setPointerCapture(event.pointerId); } catch { /* capture may already be gone */ }
  }

  pointerUp(event) {
    if (event.pointerType !== 'touch') this.held.delete(`Mouse${event.button}`);
    this.touchHeld.delete(event.pointerId);
    for (const [name, state] of Object.entries(this.sticks)) if (state.id === event.pointerId) this.releaseStick(name);
    this.updatePressed();
  }

  detectTouch() {
    this.detectedTouch = true;
    this.updateTouchAvailability();
  }

  updateTouchAvailability() {
    const previous = this.touchCapable;
    this.touchCapable = this.settings.showTouch || this.autoTouchCapable || this.detectedTouch;
    if (previous && !this.touchCapable) this.clear();
    if (this.touchRoot) {
      this.touchRoot.classList.toggle('has-touch', this.touchCapable);
      this.touchRoot.hidden = !this.enabled || !this.touchCapable;
    }
  }

  buildTouch() {
    const root = this.touchRoot;
    root.classList.add('touch-controls');
    root.setAttribute('aria-label', 'Touch game controls');
    for (const [name, label] of [['move', 'Move'], ['aim', 'Aim / fire']]) {
      const stick = document.createElement('div');
      stick.className = `touch-stick touch-${name}`; stick.dataset.stick = name;
      stick.setAttribute('role', 'group'); stick.setAttribute('aria-label', name === 'move' ? 'Movement joystick; drag farther to run' : 'Aim joystick; light drag to aim, outer ring to fire');
      const base = document.createElement('span'); base.className = 'touch-base';
      for (const className of ['touch-ring', 'touch-knob', 'touch-label']) {
        const el = document.createElement('span'); el.className = className;
        if (className === 'touch-label') el.textContent = label;
        else el.setAttribute('aria-hidden', 'true');
        base.append(el);
      }
      stick.append(base);
      root.append(stick); this.sticks[name].element = stick;
      this.sticks[name].base = base;
      this.sticks[name].knob = stick.querySelector('.touch-knob');
      this.sticks[name].label = stick.querySelector('.touch-label');
      this.listen(stick, 'pointerdown', event => {
        if (!this.enabled || this.sticks[name].id !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
        event.preventDefault(); event.stopPropagation();
        if (event.pointerType !== 'mouse') this.detectTouch();
        const state = this.sticks[name], rect = stick.getBoundingClientRect(), measured = base.getBoundingClientRect();
        const baseRect = measured.width > 0 && measured.height > 0 ? measured : rect;
        const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
        const origin = thumbOrigin(name, event.clientX, event.clientY, cx, cy);
        const knob = state.knob.getBoundingClientRect(), radius = Math.min(baseRect.width, baseRect.height) * .34;
        const display = thumbDisplayOrigin(event.clientX, event.clientY, rect,
          { width: Math.max(baseRect.width, radius * 2 + knob.width), height: Math.max(baseRect.height, radius * 2 + knob.height) },
          this.canvas.getBoundingClientRect());
        if (!origin || !display || radius <= 0) return;
        Object.assign(state, { id: event.pointerId, origin, radius, dragged: false, firing: false, targetAngle: null });
        stick.style.setProperty('--stick-origin-x', `${display.x - cx}px`);
        stick.style.setProperty('--stick-origin-y', `${display.y - cy}px`);
        this.mouse.active = false;
        try { stick.setPointerCapture(event.pointerId); } catch { /* unsupported capture */ }
        this.moveStick(name, event);
      });
      this.listen(stick, 'pointermove', event => {
        if (!this.enabled || this.sticks[name].id !== event.pointerId) return;
        event.preventDefault(); this.moveStick(name, event);
      });
      this.listen(stick, 'lostpointercapture', event => { if (this.sticks[name].id === event.pointerId) this.releaseStick(name); });
      for (const type of ['pointerup', 'pointercancel']) this.listen(stick, type, event => { if (this.sticks[name].id === event.pointerId) this.releaseStick(name); });
    }
    const cluster = document.createElement('div'); cluster.className = 'touch-actions';
    for (const [action, label] of [['reload', 'Reload'], ['interact', 'Help'], ['smoke', 'Smoke'], ['orders', 'Squad'], ['crouch', 'Crouch'], ['sprint', 'Run']]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'touch-button'; button.dataset.action = action;
      button.textContent = label;
      button.setAttribute('aria-label', ACTIONS.find(a => a.id === action).label);
      if (TOUCH_TOGGLES.has(action)) button.setAttribute('aria-pressed', 'false');
      this.listen(button, 'pointerdown', event => {
        if (!this.enabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
        event.preventDefault(); event.stopPropagation();
        if (event.pointerType !== 'mouse') this.detectTouch();
        if (action === 'sprint') this.toggleTouchSprint();
        else {
          if (action !== 'crouch' || this.settings.crouchMode === 'hold') this.touchHeld.set(event.pointerId, action);
          this.trigger(action);
        }
        if(!this.enabled)return; // A command may open a modal and clear every pointer inside its callback.
        try { button.setPointerCapture(event.pointerId); } catch { /* unsupported capture */ }
        this.updatePressed();
      });
      this.listen(button, 'lostpointercapture', event => { this.touchHeld.delete(event.pointerId); this.updatePressed(); });
      // Hold mode also works when the visible crouch button has keyboard focus.
      this.listen(button, 'keydown', event => {
        if (action !== 'crouch' || this.settings.crouchMode !== 'hold' || !this.enabled || !['Space', 'Enter'].includes(event.code)) return;
        event.preventDefault(); event.stopPropagation();
        if (!event.repeat) { this.touchHeld.set('button-' + event.code, action); this.trigger(action); this.updatePressed(); }
      });
      this.listen(button, 'keyup', event => { this.touchHeld.delete('button-' + event.code); this.updatePressed(); });
      this.listen(button, 'blur', () => { this.touchHeld.delete('button-Space'); this.touchHeld.delete('button-Enter'); this.updatePressed(); });
      // Keyboard activation of accessible touch controls remains usable.
      this.listen(button, 'click', event => {
        if (event.detail !== 0 || !this.enabled) return;
        if (action === 'sprint') this.toggleTouchSprint();
        else this.trigger(action);
        this.updatePressed();
      });
      cluster.append(button);
    }
    root.append(cluster);
  }

  moveStick(name, event) {
    const state = this.sticks[name];
    if (!state.origin || state.id !== event.pointerId) return;
    const dx = event.clientX - state.origin.x, dy = event.clientY - state.origin.y;
    const wasAiming = name === 'aim' && state.amount > TOUCH_AIM_DEAD_ZONE && this.aimType === 'touch';
    if (Math.hypot(dx, dy) > 4) state.dragged = true;
    const vector = stickVector(dx, dy, state.radius);
    const amount = name === 'aim' && !state.dragged ? 0 : vector.magnitude;
    state.x = amount ? vector.x : 0; state.y = amount ? vector.y : 0; state.amount = amount;
    state.knob.style.transform = `translate(-50%, -50%) translate(${state.x * state.radius}px, ${state.y * state.radius}px)`;
    state.element.classList.toggle('is-active', amount > TOUCH_AIM_DEAD_ZONE);
    if (name === 'aim' && amount > TOUCH_AIM_DEAD_ZONE) {
      state.targetAngle = Math.atan2(dy, dx);
      if (!wasAiming) this.aimAngle = state.targetAngle;
      this.aimType = 'touch';
    }
    this.updateTouchIntent();
  }

  updateTouchIntent() {
    const aim = this.sticks.aim, move = this.sticks.move;
    const intent = touchIntent({ moveX: move.x, moveY: move.y, aimX: aim.x, aimY: aim.y,
      aimStrength: aim.id !== null ? aim.amount : 0, wasFiring: aim.firing,
      fireThreshold: this.settings.touchFireThreshold, blocked: !this.enabled });
    const helping = this.pulses.has('interact') || [...this.touchHeld.values()].includes('interact') || (this.multiBindings?actionHeld('interact',this.held,this.multiBindings):this.held.has(this.bindings.interact));
    if (helping) { intent.firing = false; intent.sprint = false; }
    aim.firing = intent.firing;
    aim.element?.classList.toggle('is-aiming', intent.aiming && !intent.firing);
    aim.element?.classList.toggle('is-firing', intent.firing);
    move.element?.classList.toggle('is-sprinting', intent.sprint && !this.actionActive('crouch'));
    if (aim.label) aim.label.textContent = intent.firing ? 'Fire' : intent.aiming ? 'Aim' : 'Aim / fire';
    if (move.label) move.label.textContent = intent.sprint && !this.actionActive('crouch') ? 'Run' : 'Move';
    return intent;
  }

  releaseStick(name) {
    const state = this.sticks[name];
    const pointerId = state.id;
    state.id = null; state.x = 0; state.y = 0; state.amount = 0;
    state.origin = null; state.targetAngle = null; state.dragged = false; state.firing = false;
    if (pointerId !== null) {
      try { if (state.element?.hasPointerCapture?.(pointerId)) state.element.releasePointerCapture(pointerId); } catch { /* capture may already be gone */ }
    }
    if (state.knob) state.knob.style.transform = 'translate(-50%, -50%)';
    state.element?.classList.remove('is-active', 'is-aiming', 'is-firing', 'is-sprinting');
    state.element?.style.removeProperty('--stick-origin-x');
    state.element?.style.removeProperty('--stick-origin-y');
    if (state.label) state.label.textContent = name === 'aim' ? 'Aim / fire' : 'Move';
    this.updateTouchIntent();
  }

  updatePressed() {
    this.touchRoot?.querySelectorAll('[data-action]').forEach(button => {
      const action = button.dataset.action;
      const pressed = action === 'crouch' ? this.actionActive(action) : this.touchToggles.has(action) || [...this.touchHeld.values()].includes(action);
      button.classList.toggle('is-pressed', pressed);
      if (TOUCH_TOGGLES.has(action)) button.setAttribute('aria-pressed', String(pressed));
      if (action === 'crouch') {
        const toggle = this.settings.crouchMode === 'toggle';
        button.textContent = toggle && pressed ? 'Stand' : 'Crouch';
        button.setAttribute('aria-label', toggle ? pressed ? 'Stand up (currently crouched)' : 'Toggle crouch' : 'Hold to crouch');
        button.setAttribute('title', toggle ? pressed ? 'Crouched · press to stand' : 'Press once to crouch; press again to stand' : 'Stay crouched while held');
      }
    });
  }

  actionActive(action) {
    if (action === 'crouch' && this.settings.crouchMode === 'toggle') return this.touchToggles.has('crouch');
    return this.pulses.has(action) || this.touchToggles.has(action) || [...this.touchHeld.values()].includes(action) ||
      (this.multiBindings ? actionHeld(action, this.held, this.multiBindings) : !!this.bindings[action] && this.held.has(this.bindings[action]));
  }

  toggleTouchSprint() {
    if (this.touchToggles.has('sprint')) this.touchToggles.delete('sprint');
    else { this.touchToggles.add('sprint'); this.touchToggles.delete('crouch'); }
  }

  trigger(action) {
    if (!this.enabled || !ACTION_IDS.has(action)) return;
    if (action === 'crouch') {
      this.touchToggles.delete('sprint');
      if (this.settings.crouchMode === 'toggle') {
        if (this.touchToggles.has('crouch')) this.touchToggles.delete('crouch');
        else this.touchToggles.add('crouch');
        return;
      }
      return; // Hold crouch is driven only by a held key or pointer, never an action pulse.
    }
    if (action === 'sprint') this.touchToggles.delete('crouch');
    if (CALLBACK_ACTIONS.has(action)) this.invoke(action);
    else { this.pulses.add(action); if (action === 'interact') this.invoke(action); }
  }

  sample(dt = 1 / 60) {
    if (!this.enabled) return { moveX: 0, moveY: 0, aimX: this.mouse.x, aimY: this.mouse.y, aimActive: false, fire: false, sprint: false, crouch: false, interact: false, reload: false, smoke: false, regroup: false, hold: false, zoomDelta: 0 };
    const active = action => this.actionActive(action);
    let moveX = (active('moveRight') ? 1 : 0) - (active('moveLeft') ? 1 : 0) + this.sticks.move.x;
    let moveY = (active('moveDown') ? 1 : 0) - (active('moveUp') ? 1 : 0) + this.sticks.move.y;
    const magnitude = Math.hypot(moveX, moveY);
    if (magnitude > 1) { moveX /= magnitude; moveY /= magnitude; }
    const aim = this.sticks.aim, intent = this.updateTouchIntent();
    if (this.aimType === 'touch' && intent.aiming && Number.isFinite(aim.targetAngle)) {
      this.aimAngle = smoothAimAngle(this.aimAngle, aim.targetAngle, dt, this.settings.aimSensitivity);
    }
    const result = { moveX, moveY, aimX: this.mouse.x, aimY: this.mouse.y,
      aimActive: this.aimType === 'touch' ? intent.aiming : this.mouse.active,
      fire: active('fire') || intent.firing,
      sprint: (active('sprint') || intent.sprint) && !intent.aiming && !active('crouch'), crouch: active('crouch'), interact: active('interact'),
      reload: active('reload'), smoke: active('smoke'), regroup: active('regroup'), hold: active('hold'),
      zoomDelta: this.zoomDelta };
    if (this.aimType === 'touch') result.aimAngle = this.aimAngle;
    this.pulses.clear(); this.zoomDelta = 0;
    return result;
  }

  clear({preserveCrouch=false}={}) {
    const crouched=preserveCrouch&&this.settings.crouchMode==='toggle'&&this.touchToggles.has('crouch');
    this.held.clear(); this.pulses.clear(); this.touchHeld.clear(); this.touchToggles.clear();
    if(crouched)this.touchToggles.add('crouch');
    this.zoomDelta = 0; this.mouse.active = false;
    this.releaseStick('move'); this.releaseStick('aim'); this.updatePressed();
  }

  setEnabled(enabled,{preserveCrouch=false}={}) {
    this.enabled = !!enabled;
    if (!this.enabled) this.clear({preserveCrouch});
    this.canvas.style.touchAction = this.enabled ? 'none' : this.originalCanvasTouchAction;
    if (this.touchRoot) {
      this.touchRoot.hidden = !this.enabled || !this.touchCapable;
      this.touchRoot.style.touchAction = this.enabled ? 'none' : this.originalTouchAction;
      this.touchRoot.classList.toggle('has-touch', this.touchCapable);
    }
  }

  setSettings(settings = {}) {
    if (['toggle', 'hold'].includes(settings.crouchMode) && settings.crouchMode !== this.settings.crouchMode) {
      this.touchToggles.delete('crouch'); this.pulses.delete('crouch');
      for (const token of this.held) if (this.actionFor(token) === 'crouch') this.held.delete(token);
      for (const [pointer, action] of this.touchHeld) if (action === 'crouch') this.touchHeld.delete(pointer);
      this.settings.crouchMode = settings.crouchMode;
    }
    if(settings.keyBindings){this.multiBindings=normalizeBindings(settings.keyBindings);this.bindings=primaryBindings(this.multiBindings);}
    if (Number.isFinite(settings.touchOpacity)) this.settings.touchOpacity = clamp(settings.touchOpacity, 0, 1);
    if (Number.isFinite(settings.touchScale)) this.settings.touchScale = clamp(settings.touchScale, .7, 1.5);
    if (Number.isFinite(settings.aimSensitivity)) this.settings.aimSensitivity = clamp(settings.aimSensitivity, .2, 1.5);
    if (Number.isFinite(settings.touchFireThreshold)) this.settings.touchFireThreshold = touchFireThresholds(settings.touchFireThreshold).start;
    if (typeof settings.leftHanded === 'boolean') this.settings.leftHanded = settings.leftHanded;
    if (typeof settings.showTouch === 'boolean') this.settings.showTouch = settings.showTouch;
    if (this.touchRoot) {
      this.touchRoot.style.setProperty('--touch-opacity', String(this.settings.touchOpacity));
      this.touchRoot.style.setProperty('--touch-scale', String(this.settings.touchScale));
      this.touchRoot.classList.toggle('is-left-handed', this.settings.leftHanded);
    }
    this.updateTouchAvailability();
    this.updatePressed();
  }

  getBindings() { return { ...this.bindings }; }
  getAllBindings() { return normalizeBindings(this.multiBindings||this.bindings); }

  rebind(action, code) {
    const result=rebindControl(this.getAllBindings(),action,0,code);
    if(!result.ok)return {...result,conflict:result.conflicts[0]?.action};
    this.clear();this.multiBindings=result.bindings;this.bindings=primaryBindings(this.multiBindings);this.persistBindings();
    return { ok: true, bindings: this.getBindings() };
  }

  resetBindings() { this.clear();this.multiBindings=createDefaultBindings();this.bindings=primaryBindings(this.multiBindings);this.persistBindings();return this.getBindings(); }

  persistBindings() {
    try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.bindings)); } catch { /* still usable when storage is disabled */ }
    this.options.onChangeBindings?.(this.getBindings(),this.getAllBindings());
  }

  destroy() {
    this.setEnabled(false);
    this.listeners.splice(0).forEach(remove => remove());
    this.canvas.style.touchAction = this.originalCanvasTouchAction;
    if (this.touchRoot) {
      this.touchRoot.replaceChildren(); this.touchRoot.style.touchAction = this.originalTouchAction;
      this.touchRoot.classList.remove('touch-controls', 'has-touch', 'is-left-handed');
    }
  }
}

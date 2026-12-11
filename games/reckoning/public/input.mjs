/** Input for The Long Reckoning. All browser listeners are removable. */
export const ACTIONS = Object.freeze([
  ['moveUp', 'Move up', 'KeyW'], ['moveDown', 'Move down', 'KeyS'],
  ['moveLeft', 'Move left', 'KeyA'], ['moveRight', 'Move right', 'KeyD'],
  ['fire', 'Fire', 'Mouse0'], ['reload', 'Reload', 'KeyR'],
  ['interact', 'Help / interact', 'KeyE'], ['smoke', 'Throw smoke', 'KeyG'],
  ['regroup', 'Regroup squad', 'KeyQ'], ['hold', 'Squad hold position', 'KeyH'],
  ['crouch', 'Crouch', 'KeyC'], ['sprint', 'Sprint', 'ShiftLeft'],
  ['journal', 'Journal', 'KeyJ'], ['map', 'Field map', 'KeyM'],
  ['pause', 'Pause / mission menu', 'Escape'],
].map(([id, label, defaultKey]) => Object.freeze({ id, label, defaultKey })));

const STORAGE_KEY = 'dfe-reckoning-controls-v1';
const DEFAULTS = Object.freeze(Object.fromEntries(ACTIONS.map(a => [a.id, a.defaultKey])));
const ACTION_IDS = new Set(ACTIONS.map(a => a.id));
const RESERVED = new Set(['Tab', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'F5', 'F11', 'F12']);
const SPECIAL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'Enter', 'Escape', 'Backquote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Semicolon', 'Quote', 'Comma', 'Period', 'Slash', 'Backslash', 'CapsLock', 'Home', 'End', 'PageUp', 'PageDown', 'Insert', 'Delete']);
const CALLBACK_ACTIONS = new Set(['pause', 'journal', 'map']);
const TOUCH_TOGGLES = new Set(['crouch', 'sprint']);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const validCode = value => typeof value === 'string' && !RESERVED.has(value) &&
  (/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Mouse[0-4])$/.test(value) || SPECIAL_KEYS.has(value));
const editable = target => !!target?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]');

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
    this.settings = { touchOpacity: .5, touchScale: 1, leftHanded: false, aimSensitivity: 1, showTouch: false };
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
    return ACTIONS.find(a => this.bindings[a.id] === code)?.id || null;
  }

  invoke(action) {
    const callbacks = { pause: 'onPause', journal: 'onJournal', map: 'onMap', interact: 'onInteract' };
    if (callbacks[action]) this.options[callbacks[action]]?.();
  }

  keyDown(event) {
    if (!this.enabled || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || editable(event.target)) return;
    const action = this.actionFor(event.code);
    if (!action) return;
    event.preventDefault();
    if (event.repeat || this.held.has(event.code)) return;
    this.held.add(event.code);
    if (CALLBACK_ACTIONS.has(action)) this.invoke(action);
    else { this.pulses.add(action); if (action === 'interact') this.invoke(action); }
  }

  keyUp(event) {
    this.held.delete(event.code);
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
    this.held.add(code);
    if (CALLBACK_ACTIONS.has(action)) this.invoke(action);
    else { this.pulses.add(action); if (action === 'interact') this.invoke(action); }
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
      stick.setAttribute('role', 'group'); stick.setAttribute('aria-label', name === 'move' ? 'Movement joystick' : 'Aim joystick; drag past the inner ring to fire');
      for (const className of ['touch-ring', 'touch-knob', 'touch-label']) {
        const el = document.createElement('span'); el.className = className;
        if (className === 'touch-label') el.textContent = label;
        else el.setAttribute('aria-hidden', 'true');
        stick.append(el);
      }
      root.append(stick); this.sticks[name].element = stick;
      this.sticks[name].knob = stick.querySelector('.touch-knob');
      this.listen(stick, 'pointerdown', event => {
        if (!this.enabled || this.sticks[name].id !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
        event.preventDefault(); event.stopPropagation();
        if (event.pointerType !== 'mouse') this.detectTouch();
        this.sticks[name].id = event.pointerId;
        try { stick.setPointerCapture(event.pointerId); } catch { /* unsupported capture */ }
        this.moveStick(name, event);
      });
      this.listen(stick, 'pointermove', event => {
        if (!this.enabled || this.sticks[name].id !== event.pointerId) return;
        event.preventDefault(); this.moveStick(name, event);
      });
      this.listen(stick, 'lostpointercapture', event => { if (this.sticks[name].id === event.pointerId) this.releaseStick(name); });
    }
    const cluster = document.createElement('div'); cluster.className = 'touch-actions';
    for (const [action, label] of [['reload', 'Reload'], ['interact', 'Help'], ['smoke', 'Smoke'], ['regroup', 'Regroup'], ['hold', 'Hold'], ['crouch', 'Crouch'], ['sprint', 'Run']]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'touch-button'; button.dataset.action = action;
      button.textContent = label;
      button.setAttribute('aria-label', ACTIONS.find(a => a.id === action).label);
      if (TOUCH_TOGGLES.has(action)) button.setAttribute('aria-pressed', 'false');
      this.listen(button, 'pointerdown', event => {
        if (!this.enabled || (event.pointerType === 'mouse' && event.button !== 0)) return;
        event.preventDefault(); event.stopPropagation();
        if (event.pointerType !== 'mouse') this.detectTouch();
        if (TOUCH_TOGGLES.has(action)) {
          if (this.touchToggles.has(action)) this.touchToggles.delete(action);
          else { this.touchToggles.add(action); this.touchToggles.delete(action === 'sprint' ? 'crouch' : 'sprint'); }
        } else { this.touchHeld.set(event.pointerId, action); this.trigger(action); }
        try { button.setPointerCapture(event.pointerId); } catch { /* unsupported capture */ }
        this.updatePressed();
      });
      this.listen(button, 'lostpointercapture', event => { this.touchHeld.delete(event.pointerId); this.updatePressed(); });
      // Keyboard activation of accessible touch controls remains usable.
      this.listen(button, 'click', event => {
        if (event.detail !== 0 || !this.enabled) return;
        this.trigger(action);
      });
      cluster.append(button);
    }
    root.append(cluster);
  }

  moveStick(name, event) {
    const state = this.sticks[name], rect = state.element.getBoundingClientRect();
    const wasAiming = name === 'aim' && state.amount > .16 && this.aimType === 'touch';
    const radius = Math.max(20, Math.min(rect.width, rect.height) * .34);
    const dx = event.clientX - rect.left - rect.width / 2, dy = event.clientY - rect.top - rect.height / 2;
    const length = Math.hypot(dx, dy), amount = Math.min(1, length / radius);
    const unitX = length ? dx / length : 0, unitY = length ? dy / length : 0;
    const deadzone = name === 'move' ? .14 : .16;
    const effective = Math.max(0, (amount - deadzone) / (1 - deadzone));
    state.x = unitX * effective; state.y = unitY * effective; state.amount = amount;
    state.knob.style.transform = `translate(-50%, -50%) translate(${unitX * amount * radius}px, ${unitY * amount * radius}px)`;
    state.element.classList.toggle('is-active', amount > deadzone);
    if (name === 'aim' && amount > deadzone) {
      state.targetAngle = Math.atan2(dy, dx);
      if (!wasAiming) this.aimAngle = state.targetAngle;
      this.aimType = 'touch';
    }
    if (name === 'aim') state.element.classList.toggle('is-firing', amount > .38);
  }

  releaseStick(name) {
    const state = this.sticks[name];
    const pointerId = state.id;
    state.id = null; state.x = 0; state.y = 0; state.amount = 0;
    if (pointerId !== null) {
      try { if (state.element?.hasPointerCapture?.(pointerId)) state.element.releasePointerCapture(pointerId); } catch { /* capture may already be gone */ }
    }
    if (state.knob) state.knob.style.transform = 'translate(-50%, -50%)';
    state.element?.classList.remove('is-active', 'is-firing');
  }

  updatePressed() {
    this.touchRoot?.querySelectorAll('[data-action]').forEach(button => {
      const action = button.dataset.action;
      const pressed = this.touchToggles.has(action) || [...this.touchHeld.values()].includes(action);
      button.classList.toggle('is-pressed', pressed);
      if (TOUCH_TOGGLES.has(action)) button.setAttribute('aria-pressed', String(pressed));
    });
  }

  trigger(action) {
    if (!this.enabled || !ACTION_IDS.has(action)) return;
    if (CALLBACK_ACTIONS.has(action)) this.invoke(action);
    else { this.pulses.add(action); if (action === 'interact') this.invoke(action); }
  }

  sample() {
    if (!this.enabled) return { moveX: 0, moveY: 0, aimX: this.mouse.x, aimY: this.mouse.y, aimActive: false, fire: false, sprint: false, crouch: false, interact: false, reload: false, smoke: false, regroup: false, hold: false, zoomDelta: 0 };
    const active = action => this.pulses.has(action) || this.touchToggles.has(action) || [...this.touchHeld.values()].includes(action) || (!!this.bindings[action] && this.held.has(this.bindings[action]));
    let moveX = (active('moveRight') ? 1 : 0) - (active('moveLeft') ? 1 : 0) + this.sticks.move.x;
    let moveY = (active('moveDown') ? 1 : 0) - (active('moveUp') ? 1 : 0) + this.sticks.move.y;
    const magnitude = Math.hypot(moveX, moveY);
    if (magnitude > 1) { moveX /= magnitude; moveY /= magnitude; }
    const aim = this.sticks.aim;
    if (this.aimType === 'touch' && Number.isFinite(aim.targetAngle)) {
      const delta = Math.atan2(Math.sin(aim.targetAngle - this.aimAngle), Math.cos(aim.targetAngle - this.aimAngle));
      this.aimAngle += delta * clamp(.32 * this.settings.aimSensitivity, .1, 1);
    }
    const result = { moveX, moveY, aimX: this.mouse.x, aimY: this.mouse.y,
      aimActive: this.aimType === 'touch' ? aim.amount > .16 : this.mouse.active,
      fire: active('fire') || (aim.id !== null && aim.amount > .38),
      sprint: active('sprint'), crouch: active('crouch'), interact: active('interact'),
      reload: active('reload'), smoke: active('smoke'), regroup: active('regroup'), hold: active('hold'),
      zoomDelta: this.zoomDelta };
    if (this.aimType === 'touch') result.aimAngle = this.aimAngle;
    this.pulses.clear(); this.zoomDelta = 0;
    return result;
  }

  clear({preserveCrouch=false}={}) {
    const crouched=preserveCrouch&&this.touchToggles.has('crouch');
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
    if (Number.isFinite(settings.touchOpacity)) this.settings.touchOpacity = clamp(settings.touchOpacity, 0, 1);
    if (Number.isFinite(settings.touchScale)) this.settings.touchScale = clamp(settings.touchScale, .7, 1.5);
    if (Number.isFinite(settings.aimSensitivity)) this.settings.aimSensitivity = clamp(settings.aimSensitivity, .3, 3);
    if (typeof settings.leftHanded === 'boolean') this.settings.leftHanded = settings.leftHanded;
    if (typeof settings.showTouch === 'boolean') this.settings.showTouch = settings.showTouch;
    if (this.touchRoot) {
      this.touchRoot.style.setProperty('--touch-opacity', String(this.settings.touchOpacity));
      this.touchRoot.style.setProperty('--touch-scale', String(this.settings.touchScale));
      this.touchRoot.classList.toggle('is-left-handed', this.settings.leftHanded);
    }
    this.updateTouchAvailability();
  }

  getBindings() { return { ...this.bindings }; }

  rebind(action, code) {
    if (!ACTION_IDS.has(action)) return { ok: false, reason: 'Unknown action.' };
    if (code !== null && !validCode(code)) return { ok: false, reason: 'Choose a letter, number, arrow, supported key, or mouse button. Browser shortcuts remain available.' };
    if (code === 'Escape' && action !== 'pause') return { ok: false, reason: 'Escape always opens the mission menu.' };
    const conflict = code === null ? null : ACTIONS.find(a => a.id !== action && this.bindings[a.id] === code);
    if (conflict) return { ok: false, conflict: conflict.id, reason: `${bindingLabel(code)} is assigned to ${conflict.label.toLowerCase()}.` };
    this.clear(); this.bindings[action] = code; this.persistBindings();
    return { ok: true, bindings: this.getBindings() };
  }

  resetBindings() { this.clear(); this.bindings = { ...DEFAULTS }; this.persistBindings(); return this.getBindings(); }

  persistBindings() {
    try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.bindings)); } catch { /* still usable when storage is disabled */ }
    this.options.onChangeBindings?.(this.getBindings());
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

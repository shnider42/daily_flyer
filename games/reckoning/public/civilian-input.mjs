/** Civilian walking and interaction. Combat controls intentionally live elsewhere. */
import { ACTIONS } from './input.mjs';

const ACTION_IDS = new Set(['moveUp', 'moveDown', 'moveLeft', 'moveRight', 'interact', 'pause', 'journal', 'map']);
const DEFAULTS = Object.freeze(Object.fromEntries(ACTIONS.filter(action => ACTION_IDS.has(action.id)).map(action => [action.id, action.defaultKey])));
const ARROWS = Object.freeze({ ArrowUp: 'moveUp', ArrowDown: 'moveDown', ArrowLeft: 'moveLeft', ArrowRight: 'moveRight' });
const RESERVED = new Set(['Tab', 'MetaLeft', 'MetaRight', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'F5', 'F11', 'F12']);
const CALLBACKS = Object.freeze({ interact: 'onInteract', pause: 'onPause', journal: 'onJournal', map: 'onMap' });
const UI_SELECTOR = 'input, textarea, select, button, a[href], summary, dialog, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="button"], [role="dialog"], [role="menu"], [role="listbox"], [role="slider"], [role="combobox"]';
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const hasModifier = event => event.ctrlKey || event.metaKey || event.altKey;
const isInterface = target => !!(target?.isContentEditable || target?.closest?.(UI_SELECTOR));

/**
 * sample() returns a unit-limited { moveX, moveY }; actions invoke callbacks once.
 * onDestination receives { x, y, clientX, clientY, pointerType }, with x/y in
 * normalized canvas coordinates. The caller owns world conversion and pathing.
 */
export class CivilianInput {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.options = options;
    this.document = canvas.ownerDocument || globalThis.document;
    this.touchRoot = options.touchRoot || null;
    this.enabled = false;
    this.destroyed = false;
    this.actionEnabled = true;
    this.actionLabel = 'Interact';
    this.heldKeys = new Set();
    this.heldPointers = new Map();
    this.interactPointers = new Set();
    this.captures = new Map();
    this.destinationPointer = null;
    this.stick = { id: null, x: 0, y: 0, amount: 0, element: null, knob: null };
    this.listeners = [];
    this.settings = { touchOpacity: .5, touchScale: 1, leftHanded: false, showTouch: false };
    this.pointerMedia = globalThis.matchMedia?.('(pointer: coarse)') || null;
    this.autoTouchCapable = !!this.pointerMedia?.matches;
    this.detectedTouch = false;
    this.touchCapable = false;
    this.originalCanvasTouchAction = canvas.style.touchAction;
    this.originalRoot = this.touchRoot ? {
      touchAction: this.touchRoot.style.touchAction,
      hidden: this.touchRoot.hidden,
      label: this.touchRoot.getAttribute('aria-label'),
      role: this.touchRoot.getAttribute('role'),
      opacity: this.touchRoot.style.getPropertyValue('--touch-opacity'),
      scale: this.touchRoot.style.getPropertyValue('--touch-scale'),
    } : null;

    this.setBindings(options.bindings);
    this.listen(globalThis, 'keydown', event => this.keyDown(event));
    this.listen(globalThis, 'keyup', event => this.heldKeys.delete(event.code));
    this.listen(globalThis, 'blur', () => this.clear());
    this.listen(this.document, 'visibilitychange', () => { if (this.document.hidden) this.clear(); });
    this.listen(this.document, 'focusin', event => { if (isInterface(event.target)) this.clear(); });
    this.listen(this.pointerMedia, 'change', event => {
      this.autoTouchCapable = !!event.matches;
      this.updateTouchAvailability();
    });
    this.listen(canvas, 'pointerdown', event => this.canvasDown(event));
    this.listen(globalThis, 'pointermove', event => this.pointerMove(event), { passive: false });
    this.listen(globalThis, 'pointerup', event => this.releasePointer(event, true));
    this.listen(globalThis, 'pointercancel', event => this.releasePointer(event));
    this.listen(canvas, 'lostpointercapture', event => this.releasePointer(event));
    this.listen(canvas, 'contextmenu', event => {
      if (this.enabled && !hasModifier(event) && this.actionFor('Mouse2')) event.preventDefault();
    });
    if (this.touchRoot) this.buildTouch();
    this.setSettings(options.settings);
    this.setEnabled(false);
  }

  listen(target, type, listener, options) {
    target?.addEventListener?.(type, listener, options);
    this.listeners.push(() => target?.removeEventListener?.(type, listener, options));
  }

  actionFor(code) {
    if (RESERVED.has(code)) return null;
    if (code === 'Escape') return 'pause';
    return Object.keys(this.bindings).find(action => this.bindings[action] === code) || ARROWS[code] || null;
  }

  keyDown(event) {
    if (!this.enabled || event.defaultPrevented || event.isComposing || hasModifier(event) || isInterface(event.target)) return;
    const action = this.actionFor(event.code);
    if (!action) return;
    event.preventDefault();
    if (event.repeat || this.heldKeys.has(event.code)) return;
    this.heldKeys.add(event.code);
    this.invoke(action);
  }

  invoke(action) {
    if (!this.enabled || (action === 'interact' && !this.actionEnabled)) return;
    const callback = CALLBACKS[action];
    if (callback) this.options[callback]?.();
  }

  capture(element, pointerId) {
    this.captures.set(pointerId, element);
    try { element.setPointerCapture(pointerId); } catch { /* global release listeners still clear this pointer */ }
  }

  releaseCapture(pointerId) {
    const element = this.captures.get(pointerId);
    this.captures.delete(pointerId);
    try {
      if (element?.hasPointerCapture?.(pointerId)) element.releasePointerCapture(pointerId);
    } catch { /* capture may already have been lost */ }
  }

  canvasDown(event) {
    if (!this.enabled || event.defaultPrevented || hasModifier(event)) return;
    if (event.pointerType === 'touch' || event.pointerType === 'pen') this.detectTouch();
    const action = event.pointerType === 'touch' ? null : this.actionFor(`Mouse${event.button}`);
    if (action) {
      event.preventDefault();
      if (this.heldPointers.has(event.pointerId)) return;
      this.heldPointers.set(event.pointerId, action);
      this.capture(this.canvas, event.pointerId);
      this.invoke(action);
      return;
    }
    if (event.button !== 0 || typeof this.options.onDestination !== 'function') return;
    event.preventDefault();
    if (this.destinationPointer) {
      // A second finger makes this a gesture, rather than two accidental walks.
      const pointerId = this.destinationPointer.id;
      this.destinationPointer = null;
      this.releaseCapture(pointerId);
      return;
    }
    this.destinationPointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, pointerType: event.pointerType || 'mouse' };
    this.capture(this.canvas, event.pointerId);
  }

  pointerMove(event) {
    if (!this.enabled) return;
    if (this.stick.id === event.pointerId) {
      event.preventDefault();
      this.moveStick(event);
    }
    const pending = this.destinationPointer;
    if (pending?.id === event.pointerId && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 10) pending.moved = true;
  }

  releasePointer(event, completed = false) {
    const pending = this.destinationPointer?.id === event.pointerId ? this.destinationPointer : null;
    if (pending) this.destinationPointer = null;
    this.heldPointers.delete(event.pointerId);
    this.interactPointers.delete(event.pointerId);
    if (this.stick.id === event.pointerId) this.releaseStick();
    this.releaseCapture(event.pointerId);
    this.updatePressed();
    if (!this.enabled || !completed || !pending || pending.moved || Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 10) return;
    const rect = this.canvas.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    const x = (event.clientX - rect.left) / rect.width, y = (event.clientY - rect.top) / rect.height;
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return;
    this.options.onDestination?.({ x, y, clientX: event.clientX, clientY: event.clientY, pointerType: pending.pointerType });
  }

  buildTouch() {
    const root = this.touchRoot;
    root.classList.add('civilian-touch-controls');
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', 'Civilian movement and interaction controls');
    const stick = this.document.createElement('div');
    stick.className = 'civilian-stick';
    stick.dataset.stick = 'move';
    stick.tabIndex = 0;
    stick.style.minWidth = 'max(80px, calc(112px * var(--touch-scale, 1)))';
    stick.style.minHeight = 'max(80px, calc(112px * var(--touch-scale, 1)))';
    stick.setAttribute('role', 'group');
    stick.setAttribute('aria-label', 'Movement joystick. Drag or use movement keys to walk.');
    for (const className of ['civilian-stick-ring', 'civilian-stick-knob', 'civilian-stick-label']) {
      const child = this.document.createElement('span');
      child.className = className;
      if (className.endsWith('-label')) child.textContent = 'Walk';
      else child.setAttribute('aria-hidden', 'true');
      stick.append(child);
      if (className.endsWith('-knob')) this.stick.knob = child;
    }
    this.stick.element = stick;
    this.listen(stick, 'pointerdown', event => {
      if (!this.enabled || hasModifier(event) || this.stick.id !== null || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.pointerType !== 'mouse') this.detectTouch();
      this.stick.id = event.pointerId;
      this.capture(stick, event.pointerId);
      this.moveStick(event);
    });
    this.listen(stick, 'lostpointercapture', event => this.releasePointer(event));

    const button = this.document.createElement('button');
    button.type = 'button';
    button.className = 'civilian-interact';
    button.dataset.action = 'interact';
    button.style.minWidth = 'max(48px, calc(64px * var(--touch-scale, 1)))';
    button.style.minHeight = 'max(48px, calc(64px * var(--touch-scale, 1)))';
    this.actionButton = button;
    this.listen(button, 'pointerdown', event => {
      if (!this.enabled || !this.actionEnabled || hasModifier(event) || event.button !== 0 || this.interactPointers.size) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.pointerType !== 'mouse') this.detectTouch();
      this.interactPointers.add(event.pointerId);
      this.capture(button, event.pointerId);
      this.updatePressed();
      this.invoke('interact');
    });
    this.listen(button, 'lostpointercapture', event => this.releasePointer(event));
    this.listen(button, 'click', event => {
      // Pointer presses already invoked the action. Native keyboard and assistive
      // technology activation still work without a global Enter/Space binding.
      if (event.detail === 0 && !hasModifier(event)) this.invoke('interact');
    });
    this.listen(button, 'keydown', event => {
      if (event.repeat && (event.code === 'Enter' || event.code === 'Space')) event.preventDefault();
    });
    root.append(stick, button);
    this.setAction(this.actionLabel, this.actionEnabled);
  }

  moveStick(event) {
    const state = this.stick, rect = state.element.getBoundingClientRect();
    const radius = Math.max(24, Math.min(rect.width, rect.height) * .34);
    const dx = event.clientX - rect.left - rect.width / 2, dy = event.clientY - rect.top - rect.height / 2;
    const length = Math.hypot(dx, dy), amount = Math.min(1, length / radius);
    const unitX = length ? dx / length : 0, unitY = length ? dy / length : 0;
    const effective = Math.max(0, (amount - .14) / .86);
    state.x = unitX * effective;
    state.y = unitY * effective;
    state.amount = amount;
    state.knob.style.transform = `translate(-50%, -50%) translate(${unitX * amount * radius}px, ${unitY * amount * radius}px)`;
    state.element.classList.toggle('is-active', amount > .14);
  }

  releaseStick() {
    const state = this.stick, pointerId = state.id;
    state.id = null;
    state.x = 0;
    state.y = 0;
    state.amount = 0;
    if (pointerId !== null) this.releaseCapture(pointerId);
    if (state.knob) state.knob.style.transform = 'translate(-50%, -50%)';
    state.element?.classList.remove('is-active');
  }

  updatePressed() {
    this.actionButton?.classList.toggle('is-pressed', this.enabled && this.actionEnabled && this.interactPointers.size > 0);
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
      this.stick.element.tabIndex = this.enabled && this.touchCapable ? 0 : -1;
    }
  }

  sample() {
    if (!this.enabled) return { moveX: 0, moveY: 0 };
    const actions = new Set([...this.heldKeys].map(code => this.actionFor(code)));
    for (const action of this.heldPointers.values()) actions.add(action);
    let moveX = Number(actions.has('moveRight')) - Number(actions.has('moveLeft')) + this.stick.x;
    let moveY = Number(actions.has('moveDown')) - Number(actions.has('moveUp')) + this.stick.y;
    const length = Math.hypot(moveX, moveY);
    if (length > 1) { moveX /= length; moveY /= length; }
    return { moveX, moveY };
  }

  clear() {
    this.heldKeys.clear();
    this.heldPointers.clear();
    this.interactPointers.clear();
    this.destinationPointer = null;
    this.releaseStick();
    for (const pointerId of [...this.captures.keys()]) this.releaseCapture(pointerId);
    this.updatePressed();
  }

  setEnabled(enabled) {
    if (this.destroyed) return;
    this.enabled = !!enabled;
    if (!this.enabled) this.clear();
    this.canvas.style.touchAction = this.enabled ? 'none' : this.originalCanvasTouchAction;
    if (this.touchRoot) this.touchRoot.style.touchAction = this.enabled ? 'none' : this.originalRoot.touchAction;
    if (this.actionButton) this.actionButton.disabled = !this.enabled || !this.actionEnabled;
    this.updateTouchAvailability();
  }

  setSettings(settings = {}) {
    if (Number.isFinite(settings.touchOpacity)) this.settings.touchOpacity = clamp(settings.touchOpacity, 0, 1);
    if (Number.isFinite(settings.touchScale)) this.settings.touchScale = clamp(settings.touchScale, .7, 1.5);
    if (typeof settings.leftHanded === 'boolean') this.settings.leftHanded = settings.leftHanded;
    if (typeof settings.showTouch === 'boolean') this.settings.showTouch = settings.showTouch;
    if (this.touchRoot) {
      this.touchRoot.style.setProperty('--touch-opacity', String(this.settings.touchOpacity));
      this.touchRoot.style.setProperty('--touch-scale', String(this.settings.touchScale));
      this.touchRoot.classList.toggle('is-left-handed', this.settings.leftHanded);
    }
    this.updateTouchAvailability();
  }

  setBindings(bindings = {}) {
    this.clear();
    this.bindings = { ...DEFAULTS };
    for (const action of ACTION_IDS) {
      if (!Object.hasOwn(bindings, action)) continue;
      const code = bindings[action];
      this.bindings[action] = typeof code === 'string' && !RESERVED.has(code) && (code !== 'Escape' || action === 'pause') ? code : null;
    }
  }

  setAction(label = 'Interact', enabled = true) {
    this.actionLabel = String(label || 'Interact');
    this.actionEnabled = !!enabled;
    if (!this.actionEnabled) {
      const pointers = [...this.interactPointers];
      this.interactPointers.clear();
      for (const pointerId of pointers) this.releaseCapture(pointerId);
    }
    if (this.actionButton) {
      this.actionButton.textContent = this.actionLabel;
      this.actionButton.setAttribute('aria-label', this.actionLabel);
      this.actionButton.disabled = !this.enabled || !this.actionEnabled;
    }
    this.updatePressed();
  }

  destroy() {
    if (this.destroyed) return;
    this.setEnabled(false);
    this.destroyed = true;
    this.listeners.splice(0).forEach(remove => remove());
    this.stick.element?.remove();
    this.actionButton?.remove();
    if (this.touchRoot) {
      const root = this.touchRoot, original = this.originalRoot;
      root.classList.remove('civilian-touch-controls', 'has-touch', 'is-left-handed');
      root.hidden = original.hidden;
      for (const [name, value] of [['role', original.role], ['aria-label', original.label]]) {
        if (value === null) root.removeAttribute(name);
        else root.setAttribute(name, value);
      }
      for (const [name, value] of [['--touch-opacity', original.opacity], ['--touch-scale', original.scale]]) {
        if (value) root.style.setProperty(name, value);
        else root.style.removeProperty(name);
      }
    }
  }
}

import { bindGameButton, movementInput, protectGameSurface, stickInput } from './vendor/pgi-controls.js';
import { normalizeGamePace } from './pace.js?v=6';
import { KEY_PRESETS, normalizeBindings, eventCode } from './desktop-bindings.js?v=11';

const SHOT_HOLD_MS = 1200;
const clamp01 = (value) => Math.max(0, Math.min(1, value));
const now = () => globalThis.performance?.now?.() ?? Date.now();
const editable = (target) => !!target?.closest?.('input, select, textarea, [contenteditable]:not([contenteditable="false"])');
const nativeControl = (target) => editable(target) ||
  !!target?.closest?.('button, a[href], summary, dialog, [role="button"], [role="slider"]');
const shotProfile = (context) => {
  const profile = context?.shotProfile;
  return { type: profile?.type || 'jumper',
    chargeMs: Number.isFinite(profile?.chargeMs) && profile.chargeMs > 0 ? profile.chargeMs : SHOT_HOLD_MS,
    ideal: Number.isFinite(profile?.ideal) ? clamp01(profile.ideal) : .65,
    quickFinish: profile?.quickFinish === true };
};

/** Pocket Sports input. Coordinates are screen coordinates: positive Y is down. */
export class Controls {
  constructor({ stick, knob, shoot, pass, sprint, steal, block, switcher, through, screen,
    onAction = () => {}, onPause = () => {}, active = () => true, pace = () => 1, settings = {},
    bindings = KEY_PRESETS.classic, onShortcut = () => {},
    context = () => ({ offense: true, canShoot: true, token: 'default' }) } = {}) {
    Object.assign(this, { stick, knob, shoot, sprint, onAction, onPause, active, pace, settings, context, bindings, onShortcut });
    this.keys = Object.create(null);
    this._stick = { x: 0, y: 0 };
    this._stickPointer = null;
    this._sprintPointers = new Set();
    this._shotOwner = null;
    this._shotAction = null;
    this._shotContext = null;
    this._shotProfile = null;
    this._lastContext = null;
    this._shotStarted = 0;
    this._keyboardShotClickUntil = 0;
    this._shotKey = null;
    this._listeners = [];

    const listen = (node, name, fn, options) => {
      if (!node?.addEventListener) return;
      node.addEventListener(name, fn, options);
      this._listeners.push(() => node.removeEventListener(name, fn, options));
    };
    const actionButton = (button, name) => {
      if (!button) return;
      protectGameSurface(button);
      bindGameButton(button, () => this._emit(name));
    };
    actionButton(pass, 'pass');
    actionButton(steal, 'steal');
    actionButton(block, 'block');
    actionButton(switcher, 'switch');
    actionButton(through, 'through');
    // Optional legacy surface; L and the main secondary button now use through.
    actionButton(screen, 'screen');

    if (stick) {
      protectGameSurface(stick);
      listen(stick, 'pointerdown', (event) => {
        if (!this._isActive() || this._stickPointer !== null || !this._validPointer(event)) return;
        event.preventDefault();
        this._stickPointer = event.pointerId;
        this._stickRect = stick.getBoundingClientRect();
        this._capture(stick, event.pointerId);
        stick.classList?.add('is-pressed');
        this._moveStick(event);
      });
      listen(stick, 'lostpointercapture', (event) => {
        if (event.pointerId === this._stickPointer) this._resetStick();
      });
    }

    if (shoot) {
      protectGameSurface(shoot);
      listen(shoot, 'pointerdown', (event) => {
        if (!this._available(shoot) || this._shotOwner !== null || !this._validPointer(event)) return;
        event.preventDefault();
        this._capture(shoot, event.pointerId);
        this._startShot(event.pointerId);
      });
      listen(shoot, 'lostpointercapture', (event) => {
        if (event.pointerId === this._shotOwner) this._finishShot(false);
      });
      listen(shoot, 'click', (event) => {
        event.preventDefault();
        // Pointer events already fired the action. Detail 0 preserves assistive clicks.
        if (event.detail === 0 && this._available(shoot) && now() > this._keyboardShotClickUntil)
          this._emit('shoot', { timing: 0.65 });
      });
    }

    if (sprint) {
      protectGameSurface(sprint);
      listen(sprint, 'pointerdown', (event) => {
        if (!this._available(sprint) || !this._validPointer(event)) return;
        event.preventDefault();
        this._sprintPointers.add(event.pointerId);
        this._capture(sprint, event.pointerId);
        sprint.classList?.add('is-pressed');
      });
      listen(sprint, 'lostpointercapture', (event) => this._releaseSprint(event.pointerId));
      listen(sprint, 'click', (event) => {
        event.preventDefault();
        // An assistive click toggles sprint; a physical hold still releases normally.
        if (event.detail === 0 && this._available(sprint)) {
          this._assistiveSprint = !this._assistiveSprint;
          sprint.setAttribute('aria-pressed', String(this._assistiveSprint));
        }
      });
    }

    listen(globalThis.window, 'pointermove', (event) => {
      if (event.pointerId === this._stickPointer) {
        if (event.cancelable) event.preventDefault();
        this._moveStick(event);
      }
    }, { passive: false });
    // Each surface owns its pointer. Releasing another thumb must not cancel it.
    listen(globalThis.window, 'pointerup', (event) => this._endPointer(event, true));
    listen(globalThis.window, 'pointercancel', (event) => this._endPointer(event, false));
    listen(globalThis.window, 'keydown', (event) => this._keyDown(event));
    listen(globalThis.window, 'keyup', (event) => this._keyUp(event));
    listen(globalThis.window, 'blur', () => this.clear());
    listen(globalThis.window, 'pagehide', () => this.clear());
    listen(globalThis.window, 'resize', () => this.clear());
    listen(globalThis.document, 'visibilitychange', () => {
      if (globalThis.document.hidden) this.clear();
    });
    listen(globalThis.document, 'focusin', (event) => {
      if (nativeControl(event.target)) this.clear();
    });
  }

  _isActive() {
    return !this._destroyed && !globalThis.document?.hidden &&
      (typeof this.active === 'function' ? this.active() : this.active !== false);
  }

  _available(button) {
    return this._isActive() && !button?.disabled && button?.getAttribute?.('aria-disabled') !== 'true';
  }

  _validPointer(event) {
    return event.pointerType !== 'mouse' || event.button === 0;
  }

  _emit(name, payload) {
    if (!this._isActive()) return;
    const context = this.syncContext();
    if (name === 'pass' && !context.offense) name = 'switch';
    if ((name === 'through' || name === 'screen') && !context.offense) name = 'block';
    // Assistive clicks do not have a physical hold/release pair.
    if (name === 'shoot') {
      if (!context.offense) name = 'steal';
      else if (!context.canShoot) return;
      else {
        const profile = shotProfile(context);
        payload = { shotType: profile.type, quickFinish: profile.quickFinish, ...payload };
      }
    }
    const actionPayload = context.possessionEpoch === undefined ? payload :
      { ...payload, possessionEpoch: context.possessionEpoch };
    this.onAction(name, actionPayload);
    this.syncContext();
  }

  syncContext() {
    const context = typeof this.context === 'function' ? this.context() : this.context;
    if (this._lastContext && context.token !== this._lastContext.token) this.cancelShot();
    this._lastContext = context;
    return context;
  }

  _capture(node, id) {
    try { node?.setPointerCapture?.(id); } catch { /* A global release listener is the fallback. */ }
  }

  _release(node, id) {
    if (id === null || id === 'keyboard') return;
    try { if (node?.hasPointerCapture?.(id)) node.releasePointerCapture(id); } catch { /* Already released. */ }
  }

  _moveStick(event) {
    if (!this._isActive()) { this.clear(); return; }
    const rect = this._stickRect;
    if (!rect) return;
    const radius = Math.max(18, Math.min(rect.width, rect.height) * 0.34);
    const input = stickInput(event.clientX - rect.left - rect.width / 2,
      event.clientY - rect.top - rect.height / 2, radius);
    this._stick = { x: input.x, y: input.y };
    // Individual translate composes with any CSS transform used to center the knob.
    if (this.knob) this.knob.style.translate = `${input.px}px ${input.py}px`;
  }

  _resetStick() {
    this._stickPointer = null;
    this._stick = { x: 0, y: 0 };
    this.stick?.classList?.remove('is-pressed');
    if (this.knob) this.knob.style.translate = '0px 0px';
  }

  _releaseSprint(id) {
    this._sprintPointers.delete(id);
    if (!this._sprintPointers.size) this.sprint?.classList?.remove('is-pressed');
  }

  _startShot(owner) {
    if (this._shotOwner !== null) return;
    const context = this.syncContext();
    // Own the physical press even when shooting is temporarily unavailable.
    // Expiring a guard or gaining possession must not turn it into a new press.
    this._shotOwner = owner;
    this._shotAction = context.offense ? (context.canShoot ? 'shoot' : null) : 'steal';
    this._shotContext = context.token;
    // Lock the meter to the shot the player started. Moving across the edge of
    // the lane must not suddenly speed up or reset an already held meter.
    this._shotProfile = this._shotAction === 'shoot' ? shotProfile(context) : null;
    this._shotStarted = now();
    this.shoot?.classList?.add('is-pressed');
    if (this._shotAction === 'steal') this._emit('steal');
  }

  _finishShot(fire) {
    if (this._shotOwner === null) return;
    const context = this.syncContext();
    const canFire = this._shotAction === 'shoot' && context.offense && context.canShoot &&
      this._shotContext === context.token;
    const timing = this.charge;
    const profile = this._shotProfile;
    const holdMs = this.charging ? Math.max(0, (now() - this._shotStarted) * normalizeGamePace(this.pace(), 1)) : 0;
    const owner = this._shotOwner;
    this._shotOwner = null;
    this._shotAction = null;
    this._shotContext = null;
    this._shotProfile = null;
    this._shotStarted = 0;
    this.shoot?.classList?.remove('is-pressed');
    if (owner === 'keyboard') {
      this._shotKey = null;
      this._keyboardShotClickUntil = now() + 100;
    }
    if (fire && canFire) this._emit('shoot', { timing,
      shotType: profile?.type || 'jumper', quickFinish: profile?.quickFinish === true,
      holdMs, chargeMs: profile?.chargeMs || SHOT_HOLD_MS });
  }

  _endPointer(event, fire) {
    if (event.pointerId === this._stickPointer) this._resetStick();
    this._releaseSprint(event.pointerId);
    if (event.pointerId === this._shotOwner) this._finishShot(fire);
  }

  _keyDown(event) {
    if (event.defaultPrevented) return;
    const code = eventCode(event);
    // Keep browser/OS shortcuts usable and do not retain movement after one.
    // A bare Control key remains available in the classic contain preset.
    if (event.metaKey || event.altKey || (event.ctrlKey && !/^Control/.test(code))) {
      this._clearKeyboard(); return;
    }
    // Escape remains available after tabbing to a court toolbar button. Native
    // dialogs and editable controls own their own dismissal/cancellation keys.
    if (code === 'Escape' && !editable(event.target) && !event.target?.closest?.('dialog') &&
        (!nativeControl(event.target) || this._isActive())) {
      event.preventDefault();
      if (!event.repeat && !this.keys[code]) { this.clear(); this.keys[code] = true; this.onPause(); }
      return;
    }
    if (nativeControl(event.target)) { this._clearKeyboard(); return; }
    const bindings = this._getBindings();
    if (bindings.pause.includes(code)) {
      event.preventDefault();
      if (!event.repeat && !this.keys[code]) { this.clear(); this.keys[code] = true; this.onPause(); }
      return;
    }
    if (!this._isActive()) return;
    const action = this._keyActions.get(code);
    if (!action) return;
    event.preventDefault();
    const held = this.keys[code];
    this.keys[code] = true;
    if (event.repeat || held) return;
    if (action === 'shoot') {
      if (this._shotOwner === null) { this._shotKey = code; this._startShot('keyboard'); }
    } else if (['pass', 'steal', 'block', 'switch', 'through', 'timeout'].includes(action)) this._emit(action);
    else if (/^play[1-4]$/.test(action)) this._emit('play', { index: Number(action.at(-1)) - 1 });
    else if (['camera', 'fullscreen', 'help'].includes(action)) this.onShortcut(action);
  }

  _keyUp(event) {
    this._getBindings();
    const code = eventCode(event);
    delete this.keys[code];
    if (this._shotOwner === 'keyboard' && this._shotKey === code) {
      if (!nativeControl(event.target)) event.preventDefault();
      this._finishShot(this._isActive() && !nativeControl(event.target) &&
        !event.metaKey && !event.ctrlKey && !event.altKey);
    }
  }

  _clearKeyboard() {
    this.keys = Object.create(null);
    if (this._shotOwner === 'keyboard') this._finishShot(false);
  }

  _getBindings() {
    const source = typeof this.bindings === 'function' ? this.bindings() : this.bindings;
    if (!this._bindings || source !== this._bindingSource) {
      this._clearKeyboard();
      this._bindingSource = source;
      this._bindings = normalizeBindings(source);
      this._keyActions = new Map(Object.entries(this._bindings)
        .flatMap(([action, codes]) => codes.map(code => [code, action])));
    }
    return this._bindings;
  }

  /** Mouse integration shares the same possession and release safeguards as touch. */
  beginShot(owner = 'mouse') {
    if (!this._isActive() || this._shotOwner !== null || owner === null) return false;
    this._startShot(owner);
    return true;
  }

  endShot(owner = 'mouse', fire = true) {
    if (this._shotOwner !== owner) return false;
    this._finishShot(fire && this._isActive());
    return true;
  }

  get charging() { return this._shotOwner !== null && this._shotAction === 'shoot'; }
  get shotProfile() {
    const context = typeof this.context === 'function' ? this.context() : this.context;
    return this._shotProfile ? { ...this._shotProfile } : shotProfile(context);
  }
  get charge() { return this.charging ? clamp01((now() - this._shotStarted) * normalizeGamePace(this.pace(), 1) / this._shotProfile.chargeMs) : 0; }

  cancelShot() {
    // Cancel intent, not ownership: a held thumb/key must still be released.
    this._shotAction = null;
    this._shotContext = null;
    this._shotProfile = null;
    this._shotStarted = 0;
    this.shoot?.classList?.remove('is-pressed');
  }

  read() {
    if (!this._isActive()) { this.clear(); return { x: 0, y: 0, sprint: false, contain: false }; }
    this.syncContext();
    const bindings = this._getBindings();
    const held = action => bindings[action].some(code => this.keys[code]);
    const movement = movementInput(this._stick, { w: held('up'), s: held('down'),
      a: held('left'), d: held('right') });
    const settings = typeof this.settings === 'function' ? this.settings() : this.settings;
    return { x: movement.x, y: -movement.y || 0,
      sprint: !!(held('sprint') || this._sprintPointers.size || this._assistiveSprint),
      contain: !!(held('contain') || settings?.contain) };
  }

  clear() {
    const stickId = this._stickPointer;
    const shotId = this._shotOwner;
    const sprintIds = [...this._sprintPointers];
    this.keys = Object.create(null);
    this._resetStick();
    this._finishShot(false);
    this._lastContext = null;
    this._sprintPointers.clear();
    this._assistiveSprint = false;
    this.sprint?.classList?.remove('is-pressed');
    this.sprint?.setAttribute?.('aria-pressed', 'false');
    this._release(this.stick, stickId);
    this._release(this.shoot, shotId);
    for (const id of sprintIds) this._release(this.sprint, id);
  }

  destroy() {
    this.clear();
    this._destroyed = true;
    for (const remove of this._listeners) remove();
    this._listeners.length = 0;
  }
}

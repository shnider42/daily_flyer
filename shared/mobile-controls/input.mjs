const noop = () => {};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const stickVector = (dx, dy, radius, requestedDeadZone) => {
  const x = dx / Math.max(1, radius), y = dy / Math.max(1, radius);
  const length = Math.hypot(x, y);
  const value = Number(requestedDeadZone);
  const deadZone = Number.isFinite(value) ? clamp(value, 0, 0.95) : 0.14;
  if (length <= deadZone) return [0, 0];
  const magnitude = (Math.min(1, length) - deadZone) / (1 - deadZone);
  return [x / length * magnitude, y / length * magnitude];
};

/**
 * Pointer ownership for DFE mobile controls. Coordinates are CSS pixels.
 * The host owns layout, sensitivity, action meaning, and lifecycle events;
 * call reset() when pausing, hiding, resizing, or changing control modes.
 */
export class TouchController {
  constructor({
    enabled = () => true,
    onMove = noop,
    onLook = noop,
    onAction = noop,
    onHold = noop,
    onUnlock = noop,
    getDeadZone = () => 0.14,
    getLookThreshold = () => 2,
  } = {}) {
    Object.assign(this, { enabled, onMove, onLook, onAction, onHold, onUnlock, getDeadZone, getLookThreshold });
    this._move = null;
    this._look = null;
    this._actions = new Map();
    this._pointers = new Map();
    this._unbind = new Set();
    this._destroyed = false;
  }

  get snapshot() {
    return {
      movePointer: this._move?.id ?? null,
      lookPointer: this._look?.id ?? null,
      firing: Boolean(this._look?.fire),
      actions: [...this._actions.values()].map(({ id, action }) => ({ pointerId: id, action })),
    };
  }

  _canStart(event) {
    return !this._destroyed && this.enabled()
      && Number.isFinite(event.pointerId)
      && (event.pointerType === 'touch' || event.button === undefined || event.button === 0);
  }

  _consume(event) {
    event.preventDefault?.();
    event.stopPropagation?.();
  }

  _capture(session) {
    this._pointers.set(session.id, session);
    session.element.classList?.add('pressed');
    try { session.element.setPointerCapture?.(session.id); } catch { /* Synthetic events may not have a native pointer. */ }
    this.onUnlock();
  }

  _release(session) {
    this._pointers.delete(session.id);
    session.element.classList?.remove('pressed');
    // Ownership is cleared before release: native lostpointercapture can fire here.
    try { session.element.releasePointerCapture?.(session.id); } catch { /* Already cancelled or removed. */ }
  }

  _listen(element, down, move, finish, extraListeners = []) {
    if (this._destroyed) throw new Error('Cannot bind a destroyed TouchController.');
    const listeners = [
      ['pointerdown', down],
      ['pointermove', move],
      ['pointerup', event => finish(event.pointerId, false, event)],
      ['pointercancel', event => finish(event.pointerId, true, event)],
      ['lostpointercapture', event => finish(event.pointerId, true, event)],
      ...extraListeners,
    ];
    for (const [type, listener] of listeners) element.addEventListener(type, listener, { passive: false });
    const unbind = () => {
      if (!this._unbind.delete(unbind)) return;
      for (const [type, listener] of listeners) element.removeEventListener(type, listener);
      finish(undefined, true);
    };
    // Cancellation retains the binding, so menus/settings can neutralize a
    // gesture without rebuilding the control or its listeners.
    unbind.cancel = () => finish(undefined, true);
    this._unbind.add(unbind);
    return unbind;
  }

  bindMove(element, { onPosition = noop } = {}) {
    const finish = id => {
      const session = this._move;
      if (!session || session.element !== element || (id !== undefined && id !== session.id)) return;
      this._move = null;
      this._release(session);
      onPosition(0, 0);
      this.onMove(0, 0);
    };
    const update = event => {
      const session = this._move;
      if (!session || session.element !== element || event.pointerId !== session.id) return;
      if (!this.enabled()) { this.reset(); return; }
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      this._consume(event);
      const { bounds } = session;
      const [x, y] = stickVector(
        event.clientX - bounds.left - bounds.width / 2,
        event.clientY - bounds.top - bounds.height / 2,
        Math.min(bounds.width, bounds.height) * 0.36,
        this.getDeadZone('move'),
      );
      onPosition(x, y);
      this.onMove(x, y);
    };
    return this._listen(element, event => {
      if (!this._canStart(event)) return;
      this._consume(event);
      if (this._move || this._pointers.has(event.pointerId)) return;
      this._move = { id: event.pointerId, element, bounds: element.getBoundingClientRect(), finish };
      this._capture(this._move);
      update(event);
    }, update, finish);
  }

  /** A floating-origin aim stick. The host applies the retained vector per frame. */
  bindAim(element, { onVector = noop, onPosition = noop } = {}) {
    const finish = id => {
      const session = this._look;
      if (!session || session.element !== element || (id !== undefined && id !== session.id)) return;
      this._look = null;
      this._release(session);
      onVector(0, 0);
      onPosition(0, 0);
    };
    return this._listen(element, event => {
      if (!this._canStart(event)) return;
      this._consume(event);
      if (this._look || this._pointers.has(event.pointerId)) return;
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      this._look = {
        id: event.pointerId, element, finish, fire: false,
        startX: event.clientX, startY: event.clientY,
        radius: element.getBoundingClientRect().width * 0.36,
      };
      this._capture(this._look);
      onVector(0, 0);
      onPosition(0, 0);
    }, event => {
      const session = this._look;
      if (!session || session.element !== element || event.pointerId !== session.id) return;
      if (!this.enabled()) { this.reset(); return; }
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      this._consume(event);
      const [x, y] = stickVector(
        event.clientX - session.startX, event.clientY - session.startY,
        session.radius, this.getDeadZone('aim'),
      );
      onVector(x, y);
      onPosition(x, y);
    }, finish);
  }

  bindLook(element, { fire = false, onPosition = noop } = {}) {
    const finish = id => {
      const session = this._look;
      if (!session || session.element !== element || (id !== undefined && id !== session.id)) return;
      this._look = null;
      this._release(session);
      if (session.fire) this.onHold('fire', false);
      onPosition(0, 0);
    };
    return this._listen(element, event => {
      if (!this._canStart(event)) return;
      this._consume(event);
      if (this._look || this._pointers.has(event.pointerId)) return;
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      const requestedThreshold = Number(this.getLookThreshold());
      this._look = {
        id: event.pointerId, element, fire, finish,
        startX: event.clientX, startY: event.clientY,
        x: event.clientX, y: event.clientY,
        threshold: Number.isFinite(requestedThreshold) ? Math.max(0, requestedThreshold) : 2,
        dragging: false,
      };
      this._capture(this._look);
      onPosition(0, 0);
      if (fire) { this.onHold('fire', true); this.onAction('fire'); }
    }, event => {
      const session = this._look;
      if (!session || session.element !== element || event.pointerId !== session.id) return;
      if (!this.enabled()) { this.reset(); return; }
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      this._consume(event);
      const totalX = event.clientX - session.startX;
      const totalY = event.clientY - session.startY;
      onPosition(totalX, totalY);
      if (!session.dragging && Math.hypot(totalX, totalY) < session.threshold) return;
      session.dragging = true;
      const dx = event.clientX - session.x;
      const dy = event.clientY - session.y;
      session.x = event.clientX;
      session.y = event.clientY;
      if (dx || dy) this.onLook(dx, dy);
    }, finish);
  }

  /**
   * Game-specific gestures share ownership without sharing their action rules.
   * getContext captures the press's original meaning before onStart runs.
   * Only a normal pointerup invokes onRelease; all other endings cancel.
   */
  bindGesture(element, {
    action = null, getContext = () => null,
    onStart = noop, onMove = noop, onRelease = noop, onCancel = noop,
    assistiveClick = false,
  } = {}) {
    const finish = (id, cancelled = true, event = null) => {
      const session = this._actions.get(element);
      if (!session || (id !== undefined && id !== session.id)) return;
      if (event) this._consume(event);
      this._actions.delete(element);
      this._release(session);
      // A page/menu becoming inactive cannot release a pending attack.
      (cancelled || !this.enabled() ? onCancel : onRelease)(event, session.context);
    };
    const click = event => {
      // Touch/mouse compatibility clicks already had their pointer gesture.
      // Native keyboard and assistive clicks have no pointer type and detail 0.
      if (event.detail !== 0 || event.pointerType || this._destroyed ||
          !this.enabled() || this._actions.has(element)) return;
      this._consume(event);
      const context = getContext(event);
      this.onUnlock();
      onStart(event, context);
      (this.enabled() ? onRelease : onCancel)(event, context);
    };
    return this._listen(element, event => {
      if (!this._canStart(event)) return;
      this._consume(event);
      if (this._actions.has(element) || this._pointers.has(event.pointerId)) return;
      const session = { id: event.pointerId, element, action, finish, context: getContext(event) };
      this._actions.set(element, session);
      this._capture(session);
      onStart(event, session.context);
    }, event => {
      const session = this._actions.get(element);
      if (!session || event.pointerId !== session.id) return;
      if (!this.enabled()) { this.reset(); return; }
      this._consume(event);
      onMove(event, session.context);
    }, finish, assistiveClick ? [['click', click]] : []);
  }

  bindAction(element, action) {
    return this.bindGesture(element, { action, onStart: () => this.onAction(action) });
  }

  reset() {
    this._move?.finish();
    this._look?.finish();
    for (const session of [...this._actions.values()]) session.finish();
  }

  destroy() {
    this.reset();
    for (const unbind of [...this._unbind]) unbind();
    this._destroyed = true;
  }
}

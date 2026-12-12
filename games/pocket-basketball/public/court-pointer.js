/** Court clicks share the same possession and hold safeguards as keyboard/touch. */
export class CourtPointer {
  constructor({canvas, view, controls, game, context, active, mouseEnabled, onAction}) {
    Object.assign(this, {canvas, view, controls, game, context, active, mouseEnabled, onAction});
    this.position = null; this.press = null; this.shot = null; this.mousePointerId = null; this.middlePointerId = null; this.mouseButtons = 0;
    this.listeners = [];
    const listen = (node, type, handler) => {
      node.addEventListener(type, handler);
      this.listeners.push(() => node.removeEventListener(type, handler));
    };
    listen(canvas, 'pointermove', event => {
      if (event.pointerType === 'mouse') {
        this.mousePointerId = event.pointerId;
        this.position = this.inside(event.clientX, event.clientY) ? {x:event.clientX, y:event.clientY} : null;
      }
      this.move(event);
    });
    listen(canvas, 'pointerleave', event => { this.position = null; this.markDrag(event); });
    listen(canvas, 'pointerdown', event => {
      if (event.pointerType === 'mouse') this.mousePointerId = event.pointerId;
      this.down(event);
    });
    listen(window, 'pointerdown', event => {
      if (event.pointerType === 'mouse' && Number.isFinite(event.buttons)) this.mouseButtons = event.buttons;
    });
    listen(window, 'pointermove', event => this.move(event));
    listen(window, 'pointerup', event => this.up(event));
    listen(window, 'pointercancel', event => this.cancel(event));
    listen(canvas, 'lostpointercapture', event => this.cancel(event));
    // Mouse events are a fallback for browsers that omit a chorded pointermove.
    // Pointer button transitions also work when preventDefault suppresses them.
    listen(canvas, 'mousedown', event => {
      if (this.mousePointerId !== null) this.down(this.mouseEvent(event));
    });
    listen(window, 'mouseup', event => {
      if (this.mousePointerId !== null) this.up(this.mouseEvent(event));
    });
    listen(canvas, 'contextmenu', event => {
      if (this.mouseEnabled() && (this.active() || this.shot)) event.preventDefault();
    });
    listen(canvas, 'auxclick', event => {
      if (this.mouseEnabled() && event.button === 1 && this.active()) event.preventDefault();
    });
    listen(window, 'blur', () => this.clear());
    listen(window, 'resize', () => this.clear());
    listen(document, 'visibilitychange', () => { if (document.hidden) this.clear(); });
  }
  mouseEvent(event) {
    return {pointerType:'mouse',pointerId:this.mousePointerId,button:event.button,buttons:event.buttons,
      clientX:event.clientX,clientY:event.clientY,preventDefault:()=>event.preventDefault()};
  }
  inside(x, y) {
    const rect = this.canvas.getBoundingClientRect();
    const right = rect.right ?? rect.left + rect.width, bottom = rect.bottom ?? rect.top + rect.height;
    return Number.isFinite(x) && Number.isFinite(y) && x>=rect.left && x<=right && y>=rect.top && y<=bottom;
  }
  targetAt(x, y) {
    const game = this.game();
    if (!game || !this.active() || !this.inside(x,y)) return null;
    return this.view.hitPlayer(x, y, game, {team:game.human, excludeId:game.controlled}) ?? null;
  }
  get targetId() {
    return this.position && this.mouseEnabled() ? this.targetAt(this.position.x,this.position.y) : null;
  }
  down(event) {
    if (event.pointerType === 'mouse' && Number.isFinite(event.buttons)) this.mouseButtons = event.buttons;
    if (!this.active()) return;
    const mouse = event.pointerType === 'mouse';
    if (mouse && !this.mouseEnabled()) return;
    if (event.button !== 0 && (!mouse || ![1,2].includes(event.button))) return;
    if (event.button === 0 && this.press) return;
    if (event.button === 2 && this.shot) return;
    if (event.button === 1 && this.middlePointerId === event.pointerId) return;
    event.preventDefault(); this.canvas.focus({preventScroll:true});
    if (mouse) this.position = {x:event.clientX, y:event.clientY};
    if (event.button === 2) {
      const owner = `court:${event.pointerId}`;
      const token = this.context().token;
      if (!this.controls.beginShot(owner)) return;
      this.shot = {id:event.pointerId,owner,token};
      this.capture(event.pointerId);
    } else if (event.button === 1) {
      this.middlePointerId = event.pointerId;
      if (!this.context().offense) this.onAction('block');
    } else {
      this.press = {id:event.pointerId,x:event.clientX,y:event.clientY,token:this.context().token,mouse,dragged:false};
      this.capture(event.pointerId);
    }
  }
  markDrag(event) {
    if (this.press?.id === event.pointerId && Math.hypot(event.clientX-this.press.x,event.clientY-this.press.y)>12)
      this.press.dragged = true;
  }
  move(event) {
    this.markDrag(event);
    if (event.pointerType !== 'mouse' || !Number.isFinite(event.buttons)) return;
    const added = event.buttons & ~this.mouseButtons;
    this.mouseButtons = event.buttons;
    // Chorded presses are pointermove events with a newly set button bit.
    // Starting outside the court never becomes a press merely by dragging in.
    if (event.target === this.canvas && this.inside(event.clientX,event.clientY)) {
      for (const [button,mask] of [[0,1],[2,2],[1,4]]) if (added & mask)
        this.down({...this.mouseEvent(event),pointerId:event.pointerId,button});
    }
    // Recover a release even if its mouseup was lost outside the viewport.
    if (this.shot?.id === event.pointerId && !(event.buttons & 2)) this.finishShot(event.pointerId, true);
    if (this.middlePointerId === event.pointerId && !(event.buttons & 4)) this.middlePointerId = null;
    if (this.press?.id === event.pointerId && this.press.mouse && !(event.buttons & 1))
      this.up({...event,pointerId:event.pointerId,button:0,clientX:event.clientX,clientY:event.clientY});
  }
  finishShot(id, fire) {
    if (this.shot?.id !== id) return;
    const shot = this.shot; this.shot = null;
    this.controls.endShot(shot.owner, fire && this.active() && this.mouseEnabled() && this.context().token === shot.token);
    this.releaseIfIdle(id);
  }
  up(event) {
    if (event.pointerType === 'mouse' && Number.isFinite(event.buttons)) this.mouseButtons = event.buttons;
    if (this.middlePointerId === event.pointerId && (event.button === 1 || event.buttons === 0)) this.middlePointerId = null;
    if (this.shot?.id === event.pointerId && (event.button === 2 || (event.pointerType === 'mouse' && event.buttons === 0))) {
      this.finishShot(event.pointerId, true);
    }
    if (event.pointerType === 'mouse' && event.buttons === 0 && event.button !== 0 && this.press?.id === event.pointerId) {
      // A missing earlier left release is stale intent, never a delayed pass.
      this.press = null; this.releaseIfIdle(event.pointerId);
    }
    if (event.button !== 0 || this.press?.id !== event.pointerId) return;
    const press = this.press; this.press = null; this.releaseIfIdle(event.pointerId);
    if (!this.active() || (press.mouse && !this.mouseEnabled()) || this.context().token !== press.token ||
        press.dragged || Math.hypot(event.clientX-press.x,event.clientY-press.y)>12 || !this.inside(event.clientX,event.clientY)) return;
    const id = this.targetAt(event.clientX,event.clientY);
    if (id === null) return;
    this.controls.cancelShot();
    this.onAction(this.context().offense ? 'pass' : 'switch', this.context().offense ? {targetId:id} : {id});
  }
  cancel(event) {
    if (this.press?.id === event.pointerId) this.press = null;
    if (this.middlePointerId === event.pointerId) this.middlePointerId = null;
    this.finishShot(event.pointerId, false);
    this.releaseIfIdle(event.pointerId);
  }
  capture(id) { try { this.canvas.setPointerCapture(id); } catch { /* Window release is a fallback. */ } }
  release(id) { try { if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id); } catch { /* Already released. */ } }
  releaseIfIdle(id) {
    if (this.press?.id !== id && this.shot?.id !== id) this.release(id);
  }
  clear() {
    const ids = [this.press?.id,this.shot?.id];
    this.position = null; this.press = null; this.middlePointerId = null;
    if (this.shot) { const shot=this.shot; this.shot=null; this.controls.endShot(shot.owner,false); }
    for (const id of ids) if (id !== undefined) this.release(id);
  }
  destroy() {
    this.clear();
    for (const remove of this.listeners) remove();
    this.listeners.length = 0;
  }
}

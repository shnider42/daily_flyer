import { TouchController } from './dfe-controls/input.mjs';
import { normalizeTouchSettings } from './dfe-controls/layout.mjs';

const clamp = (n, low, high) => Math.max(low, Math.min(high, Number.isFinite(n) ? n : low));
const noop = () => {};
const rect = (left, top, size) => ({left, top, width:size, height:size});
const editable = target => target?.isContentEditable || ['INPUT','TEXTAREA','SELECT'].includes(target?.tagName);
const gameKeys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','KeyQ','KeyE','KeyR','KeyC','Escape','KeyP']);
const keyCode = event => event.code || ({w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD',q:'KeyQ',e:'KeyE',r:'KeyR',c:'KeyC',p:'KeyP',' ':'Space'}[String(event.key).toLowerCase()] || event.key);

/** Fixed Y/X/B/A diamond fitted in actual CSS pixels, never with transforms. */
export function fitDrivingLayout({width, height, safe = {}, settings = {}}) {
  const s = normalizeTouchSettings({...settings, opacity:settings.opacity ?? settings.controlOpacity});
  const w = Math.max(240, Number(width) || 390), h = Math.max(240, Number(height) || 844);
  const edge = {left:0,right:0,top:0,bottom:0,...safe};
  for (const side of Object.keys(edge)) edge[side] = Math.max(0, Number(edge[side]) || 0);
  const available = Math.max(144, w - edge.left - edge.right);
  const gap = 6, separation = 16, minGroup = 44 * 3 + gap * 2;
  let inset = Math.max(8, Math.min(s.rightInset, (available - 84 - minGroup - separation) / 2));
  const verticalRoom = h - edge.top - edge.bottom - 78 - 8;
  let button = Math.min(s.buttonSize, Math.max(44, (verticalRoom - gap * 2) / 3));
  let move = Math.min(s.moveSize, Math.max(84, verticalRoom));
  const sideBySide = available >= 84 + minGroup + separation + 16;
  const contentWidth = available - inset * 2 - separation;
  if (sideBySide) {
    // Reduce the preferred sizes proportionally before clamping at real minima.
    const preferredWidth = move + button * 3 + gap * 2;
    const scale = Math.min(1, contentWidth / preferredWidth);
    move = Math.max(84, move * scale);
    button = Math.max(44, button * scale);
    if (move + button * 3 + gap * 2 > contentWidth) move = Math.max(84, contentWidth - button * 3 - gap * 2);
    if (move + button * 3 + gap * 2 > contentWidth) button = Math.max(44, (contentWidth - move - gap * 2) / 3);
  } else {
    inset = 8;
    button = Math.max(44, Math.min(button, (available - 16 - gap * 2) / 3));
    move = Math.min(move, available - 16);
  }
  const group = button * 3 + gap * 2;
  const lift = Math.max(8, Math.min(s.rightLift, h - edge.top - edge.bottom - 78 - group));
  const bottom = h - edge.bottom - lift;
  const leftHanded = settings.handedness === 'left' || settings.leftHanded === true;
  let groupLeft = leftHanded ? edge.left + inset : w - edge.right - inset - group;
  let groupTop = bottom - group;
  let moveLeft = leftHanded ? w - edge.right - inset - move : edge.left + inset;
  let moveTop = bottom - move;
  if (!sideBySide) {
    // Very narrow safe areas retain every target: stagger groups vertically.
    moveTop = h - edge.bottom - 8 - move;
    groupTop = Math.max(edge.top + 8, moveTop - separation - group);
    moveLeft = leftHanded ? w - edge.right - 8 - move : edge.left + 8;
    groupLeft = leftHanded ? edge.left + 8 : w - edge.right - 8 - group;
  }
  const step = button + gap;
  const controls = {
    move:rect(moveLeft, moveTop, move),
    reset:rect(groupLeft + step, groupTop, button),
    slide:rect(groupLeft, groupTop + step, button),
    gas:rect(groupLeft + step * 2, groupTop + step, button),
    brake:rect(groupLeft + step, groupTop + step * 2, button),
  };
  return {
    controls, leftTop:leftHanded ? groupTop : moveTop, rightTop:leftHanded ? moveTop : groupTop,
    applied:{moveSize:move,buttonSize:button,rightInset:inset,rightLift:lift},
    fitted:!sideBySide || move < s.moveSize - .01 || button < s.buttonSize - .01 || inset < s.rightInset || lift < s.rightLift,
  };
}

export class DrivingInput {
  constructor({enabled = () => true, onAction = noop, onUnlock = noop, getSettings = () => ({}), documentRef = globalThis.document, windowRef = globalThis.window} = {}) {
    Object.assign(this,{enabled,onAction,onUnlock,getSettings});
    this.document = documentRef; this.window = windowRef;
    this.keys = new Set(); this.steer = 0; this.gearUp = false; this.gearDown = false;
    this._listeners = []; this._lastVisible = null; this._lastTouch = null;
    const doc = this.document;
    this.elements = Object.fromEntries(Object.entries({move:'steerStick',knob:'steerKnob',gas:'touchGas',brake:'touchBrake',slide:'touchSlide',reset:'touchReset',wrapper:'touchControls'}).map(([key,id])=>[key,doc?.getElementById(id)]));
    this.controller = new TouchController({
      enabled:() => this.touch && this.enabled() && !this.document?.hidden,
      onMove:x => { this.steer = x; },
      onAction:action => { if (action === 'reset') this.onAction('reset'); },
      onUnlock:() => this.onUnlock(),
      getDeadZone:() => this._settings().moveDeadZone,
    });
    if (this.elements.move) this.controller.bindMove(this.elements.move, {onPosition:(x,y) => {
      const knob = this.elements.knob;
      if (!knob) return;
      const radius = (this.elements.move.getBoundingClientRect().width || 104) * .27;
      knob.style.transform = `translate(${x * radius}px, ${y * radius}px)`;
    }});
    for (const action of ['gas','brake','slide','reset']) if (this.elements[action]) this.controller.bindAction(this.elements[action],action);
    this._listen(this.window,'keydown',event => this._keydown(event));
    this._listen(this.window,'keyup',event => { this.keys.delete(keyCode(event)); });
    this._listen(this.window,'blur',() => this.reset());
    this._listen(this.window,'resize',() => {this.reset();this.layout();});
    this._listen(this.window,'orientationchange',() => {this.reset();this.layout();});
    this._listen(doc,'visibilitychange',() => {if (doc.hidden) this.reset();});
    if (doc?.createElement && doc.body?.appendChild) {
      this.safeProbe = doc.createElement('div');
      this.safeProbe.setAttribute('aria-hidden','true');
      this.safeProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);';
      doc.body.appendChild(this.safeProbe);
    }
    this.layout();
  }

  _listen(target,type,handler) {
    if (!target?.addEventListener) return;
    target.addEventListener(type,handler,{passive:false});
    this._listeners.push(()=>target.removeEventListener(type,handler));
  }

  _settings() {
    const settings = this.getSettings() || {};
    return {...settings,...normalizeTouchSettings({...settings,opacity:settings.opacity ?? settings.controlOpacity})};
  }

  get touch() {
    const mode = this.getSettings()?.touchMode || 'auto';
    if (mode === 'always' || mode === 'on') return true;
    if (mode === 'off') return false;
    return Boolean(this.window?.matchMedia?.('(pointer: coarse)').matches || (this.window?.navigator?.maxTouchPoints || 0) > 0);
  }

  _keydown(event) {
    // The host's document handler gets first chance to close a modal. Respect
    // that consumption so Escape cannot immediately reopen the paused state.
    if (event.defaultPrevented) return;
    const code = keyCode(event);
    if (!gameKeys.has(code) || editable(event.target)) return;
    if (code === 'Escape' || code === 'KeyP') {
      if (this.enabled()) event.preventDefault?.();
      if (!event.repeat) {this.reset();this.onAction('pause');}
      return;
    }
    if (!this.enabled() || this.document?.hidden) return;
    event.preventDefault?.();
    if (!event.repeat) this.onUnlock();
    if (code === 'KeyR' || code === 'KeyC') {
      if (!event.repeat) this.onAction(code === 'KeyR' ? 'reset' : 'camera');
      return;
    }
    if (code === 'KeyE') {if (!event.repeat) this.gearUp = true;return;}
    if (code === 'KeyQ') {if (!event.repeat) this.gearDown = true;return;}
    this.keys.add(code);
  }

  _visibility() {
    const touch = this.touch, visible = touch && this.enabled() && !this.document?.hidden;
    if (this._lastTouch !== touch) {
      if (this._lastTouch !== null) this.reset();
      this.document?.body?.classList?.toggle('touch-mode',touch);
      this._lastTouch = touch;
    }
    if (this._lastVisible !== visible) {
      this.elements.wrapper?.classList?.toggle('hidden',!visible);
      this.elements.wrapper?.setAttribute?.('aria-hidden',String(!visible));
      this._lastVisible = visible;
    }
  }

  read() {
    this._visibility();
    const settings = this._settings();
    const blank = {steer:0,throttle:0,brake:0,handbrake:false,automatic:settings.automatic !== false,gearUp:false,gearDown:false};
    if (!this.enabled() || this.document?.hidden) {this.reset();return blank;}
    const actions = new Set(this.controller.snapshot.actions.map(item=>item.action));
    const has = (...keys) => keys.some(key=>this.keys.has(key));
    const keyboardSteer = Number(has('KeyD','ArrowRight')) - Number(has('KeyA','ArrowLeft'));
    const brake = has('KeyS','ArrowDown') || actions.has('brake') ? 1 : 0;
    const throttle = has('KeyW','ArrowUp') || actions.has('gas') || (this.touch && settings.autoThrottle === true && !brake) ? 1 : 0;
    const result = {
      steer:clamp(keyboardSteer || this.steer * settings.touchSensitivity,-1,1),
      throttle, brake, handbrake:has('Space') || actions.has('slide'),
      automatic:settings.automatic !== false,gearUp:this.gearUp,gearDown:this.gearDown,
    };
    this.gearUp = false; this.gearDown = false;
    return result;
  }

  reset() {
    this.keys.clear(); this.gearUp = false; this.gearDown = false; this.steer = 0;
    this.controller.reset();
  }

  layout() {
    this.reset();
    const settings = this._settings();
    const computed = this.safeProbe && this.window?.getComputedStyle?.(this.safeProbe);
    const safe = computed ? {top:parseFloat(computed.paddingTop)||0,right:parseFloat(computed.paddingRight)||0,bottom:parseFloat(computed.paddingBottom)||0,left:parseFloat(computed.paddingLeft)||0} : {};
    const geometry = fitDrivingLayout({width:this.window?.innerWidth || 390,height:this.window?.innerHeight || 844,safe,settings});
    for (const [key,bounds] of Object.entries(geometry.controls)) {
      const element = this.elements[key];
      if (!element) continue;
      for (const property of ['left','top','width','height']) element.style[property] = `${bounds[property]}px`;
      element.style.right = 'auto'; element.style.bottom = 'auto';
    }
    this.document?.documentElement?.style?.setProperty('--control-opacity',String(settings.opacity));
    this._visibility();
    return geometry;
  }

  destroy() {
    this.reset(); this.controller.destroy();
    for (const unsubscribe of this._listeners) unsubscribe();
    this._listeners = []; this.safeProbe?.remove();
  }
}

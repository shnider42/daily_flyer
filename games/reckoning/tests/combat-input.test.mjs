import test from 'node:test';
import assert from 'node:assert/strict';
import { InputController, stickVector, touchIntent, touchFireThresholds, smoothAimAngle } from '../public/input.mjs';
import { normalizeBindings } from '../public/control-bindings.mjs';

class Events {
  constructor(){this.listeners=new Map();this.parentNode=null;}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  emit(type,properties={}){
    const event={type,target:this,defaultPrevented:false,stopped:false,preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;},...properties};
    this.dispatch(event);return event;
  }
  dispatch(event){for(const fn of [...(this.listeners.get(event.type)||[])])fn(event);if(!event.stopped)this.parentNode?.dispatch(event);}
}
class Element extends Events {
  constructor(tag,document){
    super();this.tagName=tag.toUpperCase();this.ownerDocument=document;this.children=[];this.dataset={};this.attributes=new Map();this.captured=new Set();
    const values=new Set();this.classList={values,add(...names){names.forEach(name=>values.add(name));},remove(...names){names.forEach(name=>values.delete(name));},contains(name){return values.has(name);},toggle(name,on){if(on??!values.has(name))values.add(name);else values.delete(name);}};
    this.style={touchAction:'',setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}};
    this.rect={left:0,top:0,width:390,height:700};
  }
  set className(value){this.classList.values.clear();value.split(/\s+/).filter(Boolean).forEach(name=>this.classList.add(name));}
  setAttribute(name,value){this.attributes.set(name,String(value));}
  getAttribute(name){return this.attributes.get(name)??null;}
  append(...children){for(const child of children){child.parentNode=this;this.children.push(child);}}
  replaceChildren(){this.children.forEach(child=>child.parentNode=null);this.children=[];}
  querySelectorAll(selector){
    const results=[];
    for(const child of this.children){
      if(selector.startsWith('.')&&child.classList.contains(selector.slice(1))||selector==='[data-action]'&&child.dataset.action)results.push(child);
      results.push(...child.querySelectorAll(selector));
    }return results;
  }
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  closest(){return null;}
  getBoundingClientRect(){return this.rect;}
  setPointerCapture(id){this.captured.add(id);}
  hasPointerCapture(id){return this.captured.has(id);}
  releasePointerCapture(id){if(this.captured.delete(id))this.emit('lostpointercapture',{pointerId:id});}
}
function environment(t,saved={}){
  const window=new Events(),document=new Events(),media=new Events(),instances=[];
  document.parentNode=window;document.hidden=false;document.createElement=tag=>new Element(tag,document);media.matches=true;
  const replacements={document,matchMedia:()=>media,addEventListener:window.addEventListener.bind(window),removeEventListener:window.removeEventListener.bind(window),localStorage:{getItem:()=>JSON.stringify(saved),setItem(){}}};
  const previous=new Map(Object.keys(replacements).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const [key,value] of Object.entries(replacements))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
  t.after(()=>{instances.forEach(input=>input.destroy());for(const [key,descriptor] of previous){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}});
  return{window,document,make(options={}){
    const canvas=document.createElement('canvas'),root=document.createElement('div');canvas.parentNode=document;root.parentNode=document;
    const input=new InputController(canvas,{touchRoot:root,...options});instances.push(input);
    for(const [i,state] of Object.values(input.sticks).entries()){
      state.element.rect={left:i?224:12,top:540,width:154,height:148};
      state.base.rect={left:i?245:33,top:558,width:112,height:112};state.knob.rect={left:0,top:0,width:42.56,height:42.56};
    }
    input.setEnabled(true);return{input,canvas,root,move:input.sticks.move.element,aim:input.sticks.aim.element};
  }};
}
const point=(element,type,id,x,y)=>element.emit(type,{pointerId:id,clientX:x,clientY:y,pointerType:'touch',button:0});
const angleGap=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));

test('crouch toggles once per key press and is shared by alternate mouse and touch controls',t=>{
  const env=environment(t),{input,canvas,root}=env.make();
  input.setSettings({keyBindings:normalizeBindings({crouch:['KeyC','Mouse3']})});
  const button=root.querySelectorAll('[data-action]').find(b=>b.dataset.action==='crouch');
  env.window.emit('keydown',{code:'KeyC'});
  env.window.emit('keydown',{code:'KeyC',repeat:true});
  env.window.emit('keydown',{code:'KeyC'});
  env.window.emit('keyup',{code:'KeyC'});
  for(let i=0;i<4;i++)assert.equal(input.sample().crouch,true);
  assert.equal(button.textContent,'Stand');assert.equal(button.getAttribute('aria-pressed'),'true');
  canvas.emit('pointerdown',{pointerId:7,pointerType:'mouse',button:3,clientX:100,clientY:100});
  assert.equal(input.sample().crouch,false,'turning off must take effect even before releasing the alternate binding');
  env.window.emit('pointerup',{pointerId:7,pointerType:'mouse',button:3});
  point(button,'pointerdown',9);point(env.window,'pointerup',9);
  assert.equal(input.sample().crouch,true);
  button.emit('click',{detail:0});assert.equal(input.sample().crouch,false,'accessible activation uses the same latch');
  assert.equal(button.textContent,'Crouch');assert.equal(button.getAttribute('aria-pressed'),'false');
});

test('hold crouch ends on key release, touch cancellation and focused-button release',t=>{
  const env=environment(t),{input,root}=env.make();input.setSettings({crouchMode:'hold'});
  const button=root.querySelectorAll('[data-action]').find(b=>b.dataset.action==='crouch');
  env.window.emit('keydown',{code:'KeyC'});assert.equal(input.sample().crouch,true);
  env.window.emit('keyup',{code:'KeyC'});assert.equal(input.sample().crouch,false);
  point(button,'pointerdown',2);assert.equal(input.sample().crouch,true);
  point(env.window,'pointercancel',2);assert.equal(input.sample().crouch,false);
  button.emit('keydown',{code:'Space'});assert.equal(input.sample().crouch,true);
  button.emit('keyup',{code:'Space'});assert.equal(input.sample().crouch,false);
  point(button,'pointerdown',3);button.emit('lostpointercapture',{pointerId:3});assert.equal(input.sample().crouch,false);
  assert.equal(button.getAttribute('aria-label'),'Hold to crouch');
});

test('crouch blocks automatic touch sprint; deliberate sprint stands up',t=>{
  const env=environment(t),{input,root,move}=env.make();
  env.window.emit('keydown',{code:'KeyC'});env.window.emit('keyup',{code:'KeyC'});
  point(move,'pointerdown',1,80,610);point(move,'pointermove',1,140,610);
  let state=input.sample();assert.equal(state.crouch,true);assert.equal(state.sprint,false);assert.equal(input.sticks.move.label.textContent,'Move');
  env.window.emit('keydown',{code:'ShiftLeft'});state=input.sample();assert.equal(state.crouch,false);assert.equal(state.sprint,true);
  env.window.emit('keyup',{code:'ShiftLeft'});point(env.window,'pointerup',1);
  env.window.emit('keydown',{code:'KeyC'});env.window.emit('keyup',{code:'KeyC'});
  const sprint=root.querySelectorAll('[data-action]').find(b=>b.dataset.action==='sprint');
  point(sprint,'pointerdown',2);point(env.window,'pointerup',2);
  state=input.sample();assert.equal(state.crouch,false);assert.equal(state.sprint,true);
});

test('menus keep keyboard crouch while releasing actions; mode changes and focus loss clear it',t=>{
  const env=environment(t),{input}=env.make();
  env.window.emit('keydown',{code:'KeyC'});env.window.emit('keyup',{code:'KeyC'});
  env.window.emit('keydown',{code:'KeyW'});env.window.emit('keydown',{code:'KeyG'});
  input.setEnabled(false,{preserveCrouch:true});input.setEnabled(true);
  let state=input.sample();assert.equal(state.crouch,true);assert.equal(state.moveY,0);assert.equal(state.smoke,false);
  input.setSettings({volume:.2});assert.equal(input.sample().crouch,true);
  input.setSettings({crouchMode:'hold'});assert.equal(input.sample().crouch,false);
  input.setSettings({crouchMode:'toggle'});
  env.window.emit('keydown',{code:'KeyC'});env.window.emit('keyup',{code:'KeyC'});env.window.emit('blur');
  assert.equal(input.sample().crouch,false);
  env.window.emit('keydown',{code:'KeyC'});env.window.emit('keyup',{code:'KeyC'});input.clear();
  assert.equal(input.sample().crouch,false,'changing soldiers or actions must not inherit the previous stance');
});

test('CHALK response preserves analog motion and separates an aim band from hysteretic fire',()=>{
  const half=stickVector(20,0,40);
  assert.ok(half.x>.4&&half.x<.5);assert.equal(half.y,0);
  assert.deepEqual(stickVector(NaN,0,40),{x:0,y:0,magnitude:0});
  assert.equal(Math.hypot(...Object.values(stickVector(200,200,40)).slice(0,2)),1);
  assert.equal(touchIntent({moveX:half.x}).moveX,half.x);
  assert.deepEqual(touchFireThresholds(),{start:.88,release:.78});
  const aiming={aimX:1,aimY:0,aimStrength:.5};
  assert.equal(touchIntent(aiming).aiming,true);assert.equal(touchIntent(aiming).firing,false);
  assert.equal(touchIntent({...aiming,aimStrength:.9}).firing,true);
  assert.equal(touchIntent({...aiming,aimStrength:.84,wasFiring:true}).firing,true);
  assert.equal(touchIntent({...aiming,aimStrength:.77,wasFiring:true}).firing,false);
  assert.equal(touchIntent({...aiming,aimStrength:.84}).firing,false);
  assert.equal(touchIntent({moveX:1}).sprint,true);
  assert.equal(touchIntent({...aiming,moveX:1}).sprint,false);
});

test('touchdown at either pad edge is neutral; independent deliberate drags move, aim and fire',t=>{
  const {input,move,aim}=environment(t).make();
  point(move,'pointerdown',1,20,550);point(aim,'pointerdown',2,370,680);
  let state=input.sample();
  assert.equal(state.moveX,0);assert.equal(state.moveY,0);assert.equal(state.aimActive,false);assert.equal(state.fire,false);
  assert.deepEqual(input.sticks.aim.origin,{x:370,y:680},'clamping the visible circle must not change the true thumb origin');
  const radius=input.sticks.move.radius;
  point(move,'pointermove',1,20+radius*.5,550);
  point(aim,'pointermove',2,370-radius*.5,680);
  state=input.sample();assert.ok(state.moveX>.4&&state.moveX<.5);assert.ok(angleGap(state.aimAngle,Math.PI)<1e-9);
  assert.equal(state.aimActive,true);assert.equal(state.fire,false);assert.equal(state.sprint,false);
  point(aim,'pointermove',2,370-radius*.9,680);assert.equal(input.sample().fire,true);
  point(aim,'pointermove',2,370-radius*.84,680);assert.equal(input.sample().fire,true);
  point(aim,'pointermove',2,370-radius*.77,680);assert.equal(input.sample().fire,false);
  point(aim,'pointermove',2,370-radius*.84,680);assert.equal(input.sample().fire,false);
  point(move,'pointerup',1,20,550);assert.equal(input.sample().moveX,0);
  assert.equal(input.sample().aimActive,true,'releasing the movement finger must preserve the aim gesture');
  point(aim,'pointercancel',2,370,680);state=input.sample();
  assert.equal(state.fire,false);assert.equal(state.aimActive,false);assert.equal(input.sticks.aim.targetAngle,null);
});

test('outer movement drag runs; aimed movement stays controlled and pause consumes every gesture',t=>{
  const env=environment(t),{input,move,aim}=env.make();
  point(move,'pointerdown',1,80,610);point(move,'pointermove',1,130,610);
  assert.equal(input.sample().sprint,true);
  point(aim,'pointerdown',2,300,610);point(aim,'pointermove',2,325,610);
  assert.equal(input.sample().sprint,false);
  point(aim,'pointermove',2,350,610);assert.equal(input.sample().fire,true);
  input.touchToggles.add('crouch');input.setEnabled(false,{preserveCrouch:true});
  assert.equal(move.captured.size+aim.captured.size,0);input.setEnabled(true);
  let state=input.sample();assert.equal(state.moveX,0);assert.equal(state.fire,false);assert.equal(state.crouch,true);
  point(aim,'pointermove',2,350,610);assert.equal(input.sample().fire,false,'a stale move after a menu must not rearm fire');
  point(aim,'pointerdown',3,350,610);assert.equal(input.sample().fire,false,'a new touchdown starts neutral');
  point(aim,'pointermove',3,300,610);assert.equal(input.sample().fire,true);
  env.window.emit('blur');state=input.sample();assert.equal(state.fire,false);assert.equal(state.crouch,false);
  assert.equal(input.sticks.aim.id,null);
});

test('aim damping is frame independent across angle wrap and stops on release',t=>{
  const start=Math.PI-.2,target=-Math.PI+.25;
  const run=hz=>{let angle=start;for(let frame=0;frame<hz;frame++)angle=smoothAimAngle(angle,target,1/hz,.3);return angle;};
  assert.ok(angleGap(run(30),run(120))<1e-12);
  assert.ok(smoothAimAngle(start,target,.01)>start,'the short path crosses +π instead of turning backwards');
  assert.equal(smoothAimAngle(start,target,0),start);
  const {input,aim}=environment(t).make();
  point(aim,'pointerdown',1,300,610);point(aim,'pointermove',1,325,610);
  point(aim,'pointermove',1,300,635);const before=input.sample(1/120).aimAngle;
  assert.ok(before>0&&before<Math.PI/2);
  point(aim,'pointerup',1,300,635);
  for(let frame=0;frame<20;frame++)assert.equal(input.sample(1/30).aimAngle,before);
});

test('stored unbindings, conflicts and Escape survive the touch port',t=>{
  let pauses=0;
  const env=environment(t,{moveUp:null,fire:null}),{input,canvas}=env.make({onPause:()=>pauses++});
  env.window.emit('keydown',{code:'KeyW'});assert.equal(input.sample().moveY,0);
  canvas.emit('pointerdown',{pointerId:1,pointerType:'mouse',button:0,clientX:100,clientY:100});assert.equal(input.sample().fire,false);
  assert.equal(input.rebind('moveUp','KeyS').ok,false);
  assert.equal(input.rebind('pause','KeyP').ok,true);
  env.window.emit('keydown',{code:'Escape'});assert.equal(pauses,1);
  env.window.emit('keyup',{code:'Escape'});env.window.emit('keydown',{code:'KeyP'});assert.equal(pauses,2);
});

test('both configured binding slots drive combat without leaking mutable preferences',t=>{
  const env=environment(t),{input,canvas}=env.make();
  input.setSettings({keyBindings:normalizeBindings({moveUp:['KeyI','KeyK'],fire:['Mouse0','Mouse3']})});
  env.window.emit('keydown',{code:'KeyK'});assert.equal(input.sample().moveY,-1);
  env.window.emit('keyup',{code:'KeyK'});assert.equal(input.sample().moveY,0);
  canvas.emit('pointerdown',{pointerId:20,pointerType:'mouse',button:3,clientX:100,clientY:100});
  assert.equal(input.sample().fire,true);env.window.emit('pointerup',{pointerId:20,pointerType:'mouse',button:3});
  assert.equal(input.sample().fire,false);
  const exported=input.getAllBindings();exported.fire[1]='KeyL';
  assert.equal(input.getAllBindings().fire[1],'Mouse3');assert.equal(input.getBindings().fire,'Mouse0');
  env.window.emit('keydown',{code:'ArrowUp'});assert.equal(input.sample().moveY,0,'explicit alternate bindings can remove the default arrow');
});

test('an alternate help binding keeps touch fire suppressed after the first input sample',t=>{
  const env=environment(t),{input,aim}=env.make();
  input.setSettings({keyBindings:normalizeBindings({interact:['KeyE','KeyZ']})});
  point(aim,'pointerdown',1,300,610);point(aim,'pointermove',1,350,610);assert.equal(input.sample().fire,true);
  env.window.emit('keydown',{code:'KeyZ'});
  for(let i=0;i<5;i++){
    const sampled=input.sample();assert.equal(sampled.interact,true);assert.equal(sampled.fire,false);assert.equal(sampled.sprint,false);
  }
  env.window.emit('keyup',{code:'KeyZ'});assert.equal(input.sample().interact,false);
});

test('mouse or touch squad-menu callbacks can disable controls without recapturing a pointer',t=>{
  const env=environment(t);let controller,orders=0;
  const {input,canvas,root,aim}=env.make({onOrders:()=>{orders++;controller.setEnabled(false);}});controller=input;
  input.setSettings({keyBindings:normalizeBindings({orders:['KeyV','Mouse3']})});
  point(aim,'pointerdown',1,300,610);point(aim,'pointermove',1,350,610);assert.equal(input.sample().fire,true);
  canvas.emit('pointerdown',{pointerId:9,pointerType:'mouse',button:3,clientX:100,clientY:100});
  assert.equal(orders,1);assert.equal(input.enabled,false);assert.equal(canvas.captured.size+aim.captured.size,0);
  input.setEnabled(true);assert.equal(input.sample().fire,false);
  const command=root.querySelectorAll('[data-action]').find(button=>button.dataset.action==='orders');
  assert.ok(command,'touch has an explicit squad-menu control');
  point(command,'pointerdown',10);
  assert.equal(orders,2);assert.equal(command.captured.size,0);assert.equal(input.touchHeld.size,0);
});

test('legacy rebinding and resetting remain effective after modern preferences have been applied',t=>{
  const env=environment(t);let exported;
  const {input}=env.make({onChangeBindings:(_primary,all)=>{exported=all;}});
  input.setSettings({aimSensitivity:.2,keyBindings:normalizeBindings({fire:['Mouse0','KeyZ']})});
  assert.equal(input.settings.aimSensitivity,.2);
  assert.ok(smoothAimAngle(0,1,.05,.2)<smoothAimAngle(0,1,.05,.3));
  assert.equal(input.rebind('fire','KeyL').ok,true);assert.deepEqual(exported.fire,['KeyL','KeyZ']);
  env.window.emit('keydown',{code:'KeyL'});assert.equal(input.sample().fire,true);env.window.emit('keyup',{code:'KeyL'});
  input.resetBindings();assert.deepEqual(exported.fire,['Mouse0',null]);
  env.window.emit('keydown',{code:'KeyL'});assert.equal(input.sample().fire,false);
  env.window.emit('keyup',{code:'KeyL'});env.window.emit('keydown',{code:'ArrowUp'});assert.equal(input.sample().moveY,-1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { GroundOrderTap, touchGroundAction } from '../public/touch-input.mjs';
import { createDefaultBindings, rebindControl, eventToken, actionsForToken, actionHeld } from '../public/control-bindings.mjs';
import { DesktopWheelZoom } from '../public/desktop-input.mjs';
import { EquipmentSelection, EquipmentWheelSteps } from '../public/equipment.mjs';

// Exercise the actual app listeners, not a second implementation of dispatch.
// The event surfaces model a multi-button mouse: pointerdown on the first press,
// mousedown/up for every transition, pointerup only after the last release.
const app = await readFile(new URL('../public/app.mjs', import.meta.url), 'utf8');
const start = app.indexOf("canvas.addEventListener('pointerdown', event => {", app.indexOf('function dispatchControl'));
const end = app.indexOf("window.addEventListener('keydown'", start);
assert.ok(start > 0 && end > start, 'the production desktop/touch listener block must be available');
const listeners = app.slice(start, end);
const confirmation = app.match(/^const orderConfirmButton = .*$/m)?.[0];
assert.ok(confirmation, 'use the app’s actual destination-confirmation rule');

class Surface {
  handlers = new Map();
  registrations = [];
  captured = null;
  addEventListener(type, handler, options) { this.handlers.set(type, [...this.handlers.get(type) || [], handler]); this.registrations.push({type,options}); }
  setPointerCapture(id) { this.captured = id; }
  focus() {}
  emit(type, options = {}) {
    const event = { type, target: this, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 100, clientY: 100, timeStamp: 100,
      prevented: false, defaultPrevented: false, preventDefault() { this.prevented = true; this.defaultPrevented = true; }, ...options };
    for (const handler of this.handlers.get(type) || []) handler(event);
    return event;
  }
}

function fixture(bindings = createDefaultBindings()) {
  const canvas = new Surface(), window = new Surface(), keys = new Set(), calls = [];
  const state = {
    canvas, window, keys, preferences: { keyBindings: bindings }, pointer: { x: 0, y: 0, valid: false, fire: false },
    desktopPointerId: null, mode: 'playing', paused: false, showMap: false, placingOrder: false, placingPing: false, gearOpen: false,
    isSpectating: () => false, spectatorUI: null,
    document: { querySelector: () => null }, game: { role: 'leader' },
    screenPoint: event => ({ x: event.clientX, y: event.clientY, inside: true }),
    renderer: { screenToWorld: (x, y) => ({ x, y }) },
    groundOrderTap: new GroundOrderTap(), eventToken, actionsForToken, touchGroundAction,
    equipmentSelection: new EquipmentSelection(), equipmentFireBlocked: false, equipmentBlockedFireTokens: new Set(), releaseEquipmentInput() {},
    syncMapUI() {}, pingLocation: point => calls.push({ type: 'ping', point }),
    clearInput() { state.groundOrderTap.cancel(); keys.clear(); }, closeGear() { state.gearOpen = false; },
    dispatchControl: action => calls.push(action),
    doOrder: (type, point) => { calls.push({ type, point }); state.placingOrder = false; },
  };
  state.canAct = () => !state.paused && !state.showMap && !state.placingOrder && !state.placingPing;
  state.held = action => actionHeld(action, keys, state.preferences.keyBindings);
  vm.runInNewContext(confirmation + '\n' + listeners, state);
  return { state, canvas, window, keys, calls };
}

function wheelFixture() {
  const wheelStart=app.indexOf("canvas.addEventListener('wheel'");
  const wheelEnd=app.indexOf("canvas.addEventListener('pointermove'",wheelStart);
  const saveStart=app.indexOf('function save()');
  const saveEnd=app.indexOf('function saveOperation()',saveStart);
  const pagehide=app.match(/^window\.addEventListener\('pagehide'.*$/m)?.[0];
  assert.ok(wheelStart>0&&wheelEnd>wheelStart&&saveStart>0&&saveEnd>saveStart&&pagehide,'use the production wheel listener, zoom setter, storage writer and pagehide flush');
  const canvas=new Surface(), window=new Surface(), writes=[], timers=new Map();
  const elements=new Map([
    ['coopOverlay',{hidden:true}],
    ['cameraZoom',{value:'1'}],
    ['cameraZoomValue',{textContent:'100%'}],
  ]);
  let now=0,nextTimer=1;
  const state={
    canvas,window,preferences:{cameraZoom:1,mobileCameraZoom:.75,guidance:'simple',keyBindings:createDefaultBindings()},
    desktopWheelZoom:new DesktopWheelZoom(),cameraZoomSaveTimer:null,
    equipmentSelection:new EquipmentSelection(),equipmentWheelSteps:new EquipmentWheelSteps(),scopeWheelSteps:new EquipmentWheelSteps(),observing:false,
    touch:false,mode:'playing',paused:false,showMap:false,placingOrder:false,placingPing:false,soldierSelectionPending:false,vehicleActionPending:false,
    isSpectating:()=>false,spectatorUI:null,
    controlledActor:{id:1,alive:true,downed:false},dialogOpen:false,isOnline:false,coop:{connected:true},
    keys:new Set(['KeyW','ShiftLeft','Mouse0']),pointer:{x:640,y:360,valid:true,fire:true},
    $:id=>elements.get(id),text:(id,value)=>{elements.get(id).textContent=String(value);},
    STORAGE:'dfe-chalk-v1',localStorage:{setItem:(key,value)=>writes.push({key,value:JSON.parse(value)})},
    setTimeout(callback,delay){const id=nextTimer++;timers.set(id,{callback,due:now+delay});return id;},
    clearTimeout(id){timers.delete(id);},
  };
  state.document={querySelector:()=>state.dialogOpen?{}:null};
  state.player=()=>state.controlledActor;
  state.online=()=>state.isOnline;
  state.held=action=>actionHeld(action,state.keys,state.preferences.keyBindings);
  vm.runInNewContext(app.slice(saveStart,saveEnd)+'\n'+app.slice(wheelStart,wheelEnd)+'\n'+pagehide,state);
  function advance(milliseconds) {
    now+=milliseconds;
    for(const [id,timer] of [...timers]) if(timer.due<=now){timers.delete(id);timer.callback();}
  }
  return {state,canvas,window,elements,writes,timers,advance};
}

test('mission wheel zoom synchronizes camera controls and preserves held movement, fire and cursor aim', () => {
  const {state,canvas,elements,writes,timers}=wheelFixture();
  const beforeKeys=[...state.keys],beforePointer={...state.pointer};
  assert.equal(canvas.registrations.find(listener=>listener.type==='wheel').options.passive,false,'the mission handler can prevent browser scrolling');
  assert.equal(canvas.emit('wheel',{deltaY:-100,deltaMode:0}).prevented,true);
  assert.equal(state.preferences.cameraZoom,1.05);
  assert.equal(elements.get('cameraZoom').value,'1.05');
  assert.equal(elements.get('cameraZoomValue').textContent,'105%');
  assert.equal(state.preferences.mobileCameraZoom,.75);
  assert.deepEqual([...state.keys],beforeKeys);
  assert.deepEqual(state.pointer,beforePointer);
  assert.equal(writes.length,0,'storage is deferred while the wheel gesture is active');
  assert.equal(timers.size,1);
  assert.equal(canvas.emit('wheel',{deltaY:-100,shiftKey:true,timeStamp:120}).prevented,true,'vertical wheel remains available while Shift is held to sprint');
  assert.equal(state.preferences.cameraZoom,1.1);
});

test('wheel input is untouched outside an available desktop mission camera', () => {
  const cases=[
    ['menu',f=>{f.state.mode='menu';}],
    ['results',f=>{f.state.mode='result';}],
    ['pause',f=>{f.state.paused=true;}],
    ['map',f=>{f.state.showMap=true;}],
    ['order placement',f=>{f.state.placingOrder=true;}],
    ['ping placement',f=>{f.state.placingPing=true;}],
    ['touch controls',f=>{f.state.touch=true;}],
    ['soldier selection',f=>{f.state.soldierSelectionPending=true;}],
    ['missing camera subject',f=>{f.state.controlledActor=null;}],
    ['modal dialog',f=>{f.state.dialogOpen=true;}],
    ['co-op overlay',f=>{f.elements.get('coopOverlay').hidden=false;}],
    ['disconnected co-op',f=>{f.state.isOnline=true;f.state.coop.connected=false;}],
  ];
  for(const [name,block] of cases) {
    const f=wheelFixture();block(f);
    assert.equal(f.canvas.emit('wheel',{deltaY:-100}).prevented,false,`${name}: browser input remains unconsumed`);
    assert.equal(f.state.preferences.cameraZoom,1,`${name}: camera setting remains unchanged`);
    assert.equal(f.elements.get('cameraZoomValue').textContent,'100%');
    assert.equal(f.timers.size,0);assert.equal(f.writes.length,0);
  }
});

test('pausing discards partial wheel input while downed and spectator cameras remain available', () => {
  const {state,canvas}=wheelFixture();
  canvas.emit('wheel',{deltaY:-40,timeStamp:100});
  state.paused=true;
  assert.equal(canvas.emit('wheel',{deltaY:-100,timeStamp:110}).prevented,false);
  state.paused=false;
  canvas.emit('wheel',{deltaY:-60,timeStamp:120});
  assert.equal(state.preferences.cameraZoom,1,'the pre-pause fragment cannot complete a post-pause zoom step');
  for(const casualty of [{alive:true,downed:true},{alive:false,downed:true}]) {
    state.controlledActor={id:1,...casualty};
    assert.equal(canvas.emit('wheel',{deltaY:-100,timeStamp:500}).prevented,true,'camera zoom is available while incapacitated or following a surviving soldier');
  }
  assert.equal(state.preferences.cameraZoom,1.1);
});

test('browser modifiers and horizontal gestures remain unconsumed by the mission wheel listener', () => {
  for(const options of [{ctrlKey:true},{metaKey:true},{altKey:true},{deltaX:200,deltaY:-50},{deltaX:100,deltaY:0},{defaultPrevented:true}]) {
    const {state,canvas,timers}=wheelFixture();
    const event=canvas.emit('wheel',{deltaY:-100,...options});
    assert.equal(event.prevented,false);
    assert.equal(state.preferences.cameraZoom,1);
    assert.equal(timers.size,0);
  }
});

test('a wheel burst saves once after settling and persists the latest preferences', () => {
  const {state,canvas,writes,timers,advance}=wheelFixture();
  canvas.emit('wheel',{deltaY:-100,timeStamp:100});
  advance(200);
  canvas.emit('wheel',{deltaY:-100,timeStamp:300});
  state.preferences={...state.preferences,guidance:'expert'};
  advance(249);
  assert.equal(writes.length,0);
  advance(1);
  assert.equal(writes.length,1);
  assert.equal(writes[0].key,'dfe-chalk-v1');
  assert.equal(writes[0].value.cameraZoom,1.1);
  assert.equal(writes[0].value.guidance,'expert','the debounce must not overwrite unrelated newer preferences');
  assert.equal(writes[0].value.mobileCameraZoom,.75);
  assert.equal(timers.size,0);
  advance(1000);
  assert.equal(writes.length,1);
});

test('leaving the page immediately flushes a pending zoom without duplicate storage writes', () => {
  const {canvas,window,writes,timers,advance}=wheelFixture();
  canvas.emit('wheel',{deltaY:100});
  window.emit('pagehide');
  assert.equal(writes.length,1);
  assert.equal(writes[0].value.cameraZoom,.95);
  assert.equal(timers.size,0);
  advance(1000);window.emit('pagehide');
  assert.equal(writes.length,1,'neither the cleared timer nor a second pagehide rewrites the same gesture');
});

test('middle mouse pings while fire is held and releasing fire does not await every mouse button', () => {
  const { canvas, window, keys, calls } = fixture();
  const firstPress = canvas.emit('pointerdown', { button: 0, buttons: 1 });
  assert.equal(firstPress.prevented, false, 'desktop pointerdown must allow compatibility mouse transitions');
  canvas.emit('mousedown', { button: 0, buttons: 1 });
  canvas.emit('mousedown', { button: 1, buttons: 5 });
  assert.deepEqual(calls, ['fire', 'ping']);
  assert.equal(keys.has('Mouse0'), true);
  window.emit('mouseup', { button: 0, buttons: 4 });
  assert.equal(keys.has('Mouse0'), false, 'fire releases before the final pointerup');
  assert.equal(calls.includes('moveOrder'), false);
});

test('lost pointer capture neutralizes held mouse actions without releasing keyboard movement', () => {
  const { canvas, keys, state } = fixture();
  keys.add('Mouse0'); keys.add('Mouse4'); keys.add('KeyW');
  canvas.emit('lostpointercapture');
  assert.deepEqual([...keys], ['KeyW']);
  assert.equal(state.pointer.fire, false);
  assert.equal(state.desktopPointerId, null);
});

test('ping rebound to left mouse stays separate from destination confirmation', () => {
  const bindings = rebindControl(createDefaultBindings(), 'ping', 0, 'Mouse0', { resolveConflict: true }).bindings;
  const { canvas, state, calls } = fixture(bindings);
  state.placingOrder = true;
  canvas.emit('mousedown', { button: 0 });
  assert.deepEqual(calls, ['ping']);
  assert.equal(state.placingOrder, true);
  canvas.emit('mousedown', { button: 2 });
  assert.equal(state.placingOrder, false);
  assert.equal(calls[1].type, 'move');
  assert.deepEqual({ ...calls[1].point }, { x: 100, y: 100 });
});

test('two mouse ping bindings leave a usable third destination-confirmation button', () => {
  let bindings = rebindControl(createDefaultBindings(), 'ping', 0, 'Mouse0', { resolveConflict: true }).bindings;
  bindings = rebindControl(bindings, 'ping', 1, 'Mouse2', { resolveConflict: true }).bindings;
  const { canvas, state, calls } = fixture(bindings);
  state.placingOrder = true;
  canvas.emit('mousedown', { button: 2 });
  assert.deepEqual(calls, ['ping']);
  assert.equal(state.placingOrder, true);
  canvas.emit('mousedown', { button: 1 });
  assert.equal(calls[1].type, 'move');
  assert.equal(state.placingOrder, false);
});

test('touch taps do not generate desktop fire or duplicate orders', () => {
  const { canvas, state, calls, keys } = fixture();
  const touch = canvas.emit('pointerdown', { pointerType: 'touch', pointerId: 8 });
  assert.equal(touch.prevented, true);
  assert.equal(state.pointer.valid, false);
  canvas.emit('mousedown', { sourceCapabilities: { firesTouchEvents: true } });
  assert.deepEqual(calls, []);
  assert.equal(keys.size, 0);
});


test('mobile map taps place only a ping for either role and leave orders unchanged', () => {
  for (const role of ['leader', 'member']) {
    const { canvas, state, calls } = fixture();
    state.game.role = role; state.showMap = true;
    canvas.emit('pointerdown', { pointerType: 'touch', pointerId: 4 });
    canvas.emit('pointerup', { pointerType: 'touch', pointerId: 4, timeStamp: 210 });
    assert.equal(calls.length, 1); assert.equal(calls[0].type, 'ping');
    assert.equal(state.showMap, true, 'the overview stays open after marking a place');
  }
});

test('mobile explicit ping wins over a leader ground order, while dragging cannot issue it', () => {
  const { canvas, state, calls } = fixture();
  state.placingPing = true;
  canvas.emit('pointerdown', { pointerType: 'touch', pointerId: 5 });
  canvas.emit('pointerup', { pointerType: 'touch', pointerId: 5, clientX: 130, timeStamp: 220 });
  assert.equal(calls.length, 0); assert.equal(state.placingPing, true);
  canvas.emit('pointerdown', { pointerType: 'touch', pointerId: 6, timeStamp: 300 });
  canvas.emit('pointerup', { pointerType: 'touch', pointerId: 6, timeStamp: 390 });
  assert.equal(calls.length, 1); assert.equal(calls[0].type, 'ping');
  assert.equal(state.placingPing, false);
});

test('closing equipment on a ground tap consumes the tap instead of ordering the squad', () => {
  const { canvas, state, calls } = fixture();
  state.gearOpen = true;
  canvas.emit('pointerdown', { pointerType: 'touch', pointerId: 7 });
  canvas.emit('pointerup', { pointerType: 'touch', pointerId: 7, timeStamp: 210 });
  assert.equal(state.gearOpen, false); assert.equal(calls.length, 0);
});

test('mobile explicit movement waits for a completed tap and canceled pointers never issue it', () => {
  const { canvas, state, calls } = fixture();
  state.placingOrder = true;
  canvas.emit('pointerdown', { pointerType: 'touch', pointerId: 9 });
  assert.equal(calls.length, 0, 'touch-down is not a destination confirmation');
  canvas.emit('pointercancel', { pointerType: 'touch', pointerId: 9 });
  canvas.emit('pointerup', { pointerType: 'touch', pointerId: 9, timeStamp: 200 });
  assert.equal(calls.length, 0);
  canvas.emit('pointerdown', { pointerType: 'touch', pointerId: 10, timeStamp: 300 });
  canvas.emit('pointerup', { pointerType: 'touch', pointerId: 10, timeStamp: 400 });
  assert.equal(calls[0].type, 'move');
});

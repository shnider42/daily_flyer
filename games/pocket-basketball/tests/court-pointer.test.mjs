import test from 'node:test';
import assert from 'node:assert/strict';
import { CourtPointer } from '../public/court-pointer.js';
import { CourtView } from '../public/view.js';

class Surface {
  constructor() { this.listeners = new Map(); this.captured = new Set(); this.focusCount = 0; }
  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(handler);
  }
  removeEventListener(type, handler) { this.listeners.get(type)?.delete(handler); }
  focus() { this.focusCount++; }
  getBoundingClientRect() { return {left:100,top:50,width:900,height:600,right:1000,bottom:650}; }
  setPointerCapture(id) { this.captured.add(id); }
  hasPointerCapture(id) { return this.captured.has(id); }
  releasePointerCapture(id) {
    if (this.captured.delete(id)) this.emit('lostpointercapture', {pointerId:id});
  }
  emit(type, values = {}) {
    const event = {type,target:this,pointerType:'mouse',pointerId:7,button:0,
      clientX:400,clientY:300,preventDefault() { this.defaultPrevented = true; },...values};
    for (const handler of this.listeners.get(type) || []) handler(event);
    if (this.bubble && !['lostpointercapture','pointerleave'].includes(type))
      for (const handler of this.bubble.listeners.get(type) || []) handler(event);
    return event;
  }
}

function setup() {
  const win = globalThis.window = new Surface(), doc = globalThis.document = new Surface();
  const canvas = new Surface(); canvas.bubble = win; doc.hidden = false;
  const state = {active:true,enabled:true,context:{offense:true,token:'home:1'},target:1};
  const game = {human:0,controlled:0,players:[
    {id:0,team:0,active:true,x:250,y:470,height:79},
    {id:1,team:0,active:true,x:250,y:470,height:79},
    {id:100,team:1,active:true,x:250,y:470,height:79}
  ]};
  const hitCalls = [], actions = [], starts = [], ends = [];
  const view = {hitPlayer(...args) { hitCalls.push(args); return state.target; }};
  const controls = {owner:null,cancellations:0,
    beginShot(owner) { if (this.owner) return false; this.owner=owner; starts.push(owner); return true; },
    endShot(owner,fire) { if (this.owner!==owner) return false; this.owner=null; ends.push({owner,fire}); return true; },
    cancelShot() { this.cancellations++; }
  };
  const pointer = new CourtPointer({canvas,view,controls,game:()=>game,context:()=>state.context,
    active:()=>state.active,mouseEnabled:()=>state.enabled,onAction:(name,payload)=>actions.push({name,payload})});
  return {win,doc,canvas,state,game,view,controls,pointer,hitCalls,actions,starts,ends};
}

test('court clicks pass or switch once with the human team filter and exclude the controlled player', () => {
  const h = setup();
  h.canvas.emit('pointerdown', {buttons:1}); h.canvas.emit('mousedown', {buttons:1});
  h.win.emit('pointerup', {buttons:0}); h.win.emit('mouseup', {buttons:0});
  assert.deepEqual(h.actions, [{name:'pass',payload:{targetId:1}}]);
  assert.deepEqual(h.hitCalls[0], [400,300,h.game,{team:0,excludeId:0}]);
  h.state.context = {offense:false,token:'away:2'};
  h.canvas.emit('pointerdown', {buttons:1}); h.win.emit('pointerup', {buttons:0});
  assert.deepEqual(h.actions.at(-1), {name:'switch',payload:{id:1}});
  assert.equal(h.controls.cancellations, 2);
  assert.equal(h.canvas.captured.size, 0);
  h.pointer.destroy();
});

test('right mouse holds release once and losing capture or pointer cancellation never fires', () => {
  const h = setup();
  h.canvas.emit('pointerdown', {button:2,buttons:2}); h.canvas.emit('mousedown', {button:2,buttons:2});
  assert.deepEqual(h.starts, ['court:7']);
  h.win.emit('pointerup', {button:2,buttons:0}); h.win.emit('mouseup', {button:2,buttons:0});
  assert.deepEqual(h.ends, [{owner:'court:7',fire:true}]);
  h.canvas.emit('pointerdown', {button:2,buttons:2});
  h.canvas.releasePointerCapture(7);
  h.win.emit('pointerup', {button:2,buttons:0});
  h.canvas.emit('pointerdown', {button:2,buttons:2});
  h.win.emit('pointercancel'); h.win.emit('pointerup', {button:2,buttons:0});
  assert.deepEqual(h.ends.map(end=>end.fire), [true,false,false]);
  assert.equal(h.actions.length,0);
  h.pointer.destroy();
});

test('right release while left is held finishes the shot without cancelling the left owner', () => {
  const h = setup();
  h.canvas.emit('pointerdown', {button:2,buttons:2}); h.canvas.emit('mousedown', {button:2,buttons:2});
  // A second held mouse button produces pointermove, not another pointerdown.
  h.canvas.emit('pointermove', {button:0,buttons:3}); h.canvas.emit('mousedown', {button:0,buttons:3});
  assert.equal(h.pointer.press.id,7);
  h.canvas.emit('pointermove', {button:2,buttons:1}); h.win.emit('mouseup', {button:2,buttons:1});
  assert.deepEqual(h.ends,[{owner:'court:7',fire:true}]);
  assert.ok(h.canvas.hasPointerCapture(7), 'capture remains until the other button releases');
  h.win.emit('pointerup',{button:0,buttons:0}); h.win.emit('mouseup',{button:0,buttons:0});
  assert.deepEqual(h.actions,[{name:'pass',payload:{targetId:1}}]);
  assert.equal(h.ends.length,1);
  assert.equal(h.canvas.captured.size,0);
  h.pointer.destroy();
});

test('mouse events cover chords without pointermove and preserve the right hold after a left release', () => {
  const h = setup();
  h.canvas.emit('pointerdown',{button:0,buttons:1}); h.canvas.emit('mousedown',{button:0,buttons:1});
  h.canvas.emit('mousedown',{button:2,buttons:3});
  assert.deepEqual(h.starts,['court:7']);
  h.win.emit('mouseup',{button:0,buttons:2});
  assert.ok(h.canvas.hasPointerCapture(7));
  assert.equal(h.pointer.shot.owner,'court:7');
  assert.equal(h.ends.length,0);
  h.win.emit('pointerup',{button:2,buttons:0}); h.win.emit('mouseup',{button:2,buttons:0});
  assert.deepEqual(h.ends,[{owner:'court:7',fire:true}]);
  assert.equal(h.actions.length,1);
  h.pointer.destroy();
});

test('pointer button transitions handle chords even when compatibility mouse events are suppressed', () => {
  const h=setup();
  h.canvas.emit('pointerdown',{button:0,buttons:1});
  h.canvas.emit('pointermove',{button:2,buttons:3});
  assert.deepEqual(h.starts,['court:7']);
  h.canvas.emit('pointermove',{button:2,buttons:1});
  assert.deepEqual(h.ends,[{owner:'court:7',fire:true}]);
  h.win.emit('pointerup',{button:0,buttons:0});
  assert.equal(h.actions.length,1);
  h.pointer.destroy();
});

test('a button held outside the court or through clearing cannot become a fresh press on movement', () => {
  const h=setup();
  h.win.emit('pointerdown',{button:0,buttons:1,clientX:1050});
  h.canvas.emit('pointermove',{button:-1,buttons:1});
  h.win.emit('pointerup',{button:0,buttons:0});
  assert.equal(h.actions.length,0);
  h.canvas.emit('pointerdown',{button:2,buttons:2});
  h.pointer.clear();
  h.canvas.emit('pointermove',{button:-1,buttons:2});
  assert.equal(h.starts.length,1,'a held button still needs a physical release before another shot');
  h.win.emit('pointerup',{button:2,buttons:0});
  assert.deepEqual(h.ends,[{owner:'court:7',fire:false}]);
  h.pointer.destroy();
});

test('middle button blocks once despite pointer/mouse compatibility events and chorded presses', () => {
  const h = setup(); h.state.context.offense=false;
  h.canvas.emit('pointerdown',{button:1,buttons:4}); h.canvas.emit('mousedown',{button:1,buttons:4});
  h.win.emit('pointerup',{button:1,buttons:0}); h.win.emit('mouseup',{button:1,buttons:0});
  assert.deepEqual(h.actions,[{name:'block',payload:undefined}]);
  h.canvas.emit('pointerdown',{button:2,buttons:2});
  h.canvas.emit('mousedown',{button:1,buttons:6}); h.win.emit('mouseup',{button:1,buttons:2});
  assert.equal(h.actions.length,2);
  assert.equal(h.ends.length,0,'middle release does not end a right hold');
  h.pointer.destroy();
});

test('possession changes, disabled mouse and inactive play invalidate old presses and shot releases', () => {
  for (const invalidate of [h=>h.state.context={offense:false,token:'away:2'},h=>h.state.enabled=false,h=>h.state.active=false]) {
    const h = setup();
    h.canvas.emit('pointerdown',{buttons:1}); h.canvas.emit('mousedown',{button:2,buttons:3});
    invalidate(h);
    h.win.emit('mouseup',{button:0,buttons:2}); h.win.emit('pointerup',{button:2,buttons:0});
    assert.equal(h.actions.length,0);
    assert.deepEqual(h.ends.map(end=>end.fire),[false]);
    h.pointer.destroy();
  }
});

test('dragging away and back, releasing outside or cancelling cannot become a pass', () => {
  const h = setup();
  h.canvas.emit('pointerdown',{buttons:1});
  h.canvas.emit('pointermove',{buttons:1,clientX:460});
  h.canvas.emit('pointermove',{buttons:1,clientX:400});
  h.win.emit('pointerup',{buttons:0});
  h.canvas.emit('pointerdown',{buttons:1,clientX:995});
  h.win.emit('pointerup',{buttons:0,clientX:1003});
  h.canvas.emit('pointerdown',{buttons:1}); h.win.emit('pointercancel'); h.win.emit('pointerup',{buttons:0});
  assert.deepEqual(h.actions,[]);
  assert.equal(h.canvas.captured.size,0);
  h.pointer.destroy();
});

test('disabled mouse leaves native events alone while touch taps keep their own pointer', () => {
  const h = setup(); h.state.enabled=false;
  const mouse=h.canvas.emit('pointerdown',{buttons:1});
  assert.equal(mouse.defaultPrevented,undefined);
  assert.equal(h.canvas.emit('contextmenu').defaultPrevented,undefined);
  h.canvas.emit('pointermove',{buttons:0}); assert.equal(h.pointer.targetId,null);
  h.canvas.emit('pointerdown',{pointerType:'touch',pointerId:11,buttons:1});
  h.canvas.emit('pointerdown',{pointerType:'touch',pointerId:12,buttons:1,clientX:700});
  h.win.emit('pointerup',{pointerType:'touch',pointerId:12,buttons:0,clientX:700});
  assert.equal(h.pointer.press.id,11,'another finger cannot replace or release the first tap');
  h.win.emit('pointerup',{pointerType:'touch',pointerId:11,buttons:0});
  assert.deepEqual(h.actions,[{name:'pass',payload:{targetId:1}}]);
  assert.equal(h.starts.length,0);
  h.pointer.destroy();
});

test('focus loss, resize, hidden page and explicit clear cancel all owners without late actions', () => {
  for (const clear of [h=>h.win.emit('blur'),h=>h.win.emit('resize'),
    h=>{h.doc.hidden=true;h.doc.emit('visibilitychange');},h=>h.pointer.clear()]) {
    const h=setup();
    h.canvas.emit('pointerdown',{buttons:1}); h.canvas.emit('mousedown',{button:2,buttons:3});
    clear(h);
    h.win.emit('mouseup',{button:0,buttons:2}); h.win.emit('pointerup',{button:2,buttons:0});
    assert.deepEqual(h.ends.map(end=>end.fire),[false]);
    assert.equal(h.actions.length,0); assert.equal(h.pointer.targetId,null); assert.equal(h.canvas.captured.size,0);
    h.pointer.destroy();
  }
});

test('hover targets use current camera coordinates and cannot be stolen by the carrier or opponents', () => {
  for (const rotated of [false,true]) {
    const h=setup();
    h.canvas.getContext=()=>({});
    const view=new CourtView(h.canvas);
    view.ready=true; view.rotated=rotated; view.origin={x:450,y:300}; view.center={x:250,y:470}; view.scale=.8;
    h.pointer.view=view;
    h.game.players[1].x=260; h.game.players[1].y=480;
    const target=h.game.players[1], screen=view._point(target.x,target.y), unit=view._spriteUnit(target);
    h.canvas.emit('pointermove',{buttons:0,clientX:screen.x+100,clientY:screen.y+50-11*unit});
    assert.equal(h.pointer.targetId,1);
    view.center={x:270,y:490};
    const moved=view._point(target.x,target.y);
    h.canvas.emit('pointermove',{buttons:0,clientX:moved.x+100,clientY:moved.y+50-11*unit});
    assert.equal(h.pointer.targetId,1,'camera changes use the newly drawn position');
    h.canvas.emit('pointerleave'); assert.equal(h.pointer.targetId,null);
    h.canvas.emit('pointermove',{buttons:0,clientX:1003,clientY:300}); assert.equal(h.pointer.targetId,null);
    h.pointer.destroy();
  }
});

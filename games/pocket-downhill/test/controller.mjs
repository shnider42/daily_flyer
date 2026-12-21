// Sample the standard controller layout with a minimal stand-in for the HUD.
import assert from 'node:assert/strict';
const ui=new Map();
function element(id){
  if(!ui.has(id))ui.set(id,{
    classList:{toggle(){},remove(){}},style:{setProperty(){},removeProperty(){}},
    querySelector(){return element("knob")},addEventListener(){},
  });
  return ui.get(id);
}
const slide=element('slide');
slide.dataset={hold:'slide'};
slide.setPointerCapture=()=>{};
slide.classList.add=()=>{};
const listeners={};
globalThis.document={getElementById:element,querySelector:()=>slide,querySelectorAll:s=>s==='[data-hold]'?[slide]:[]};
globalThis.window={addEventListener(type,fn){listeners[type]=fn}};
globalThis.innerWidth=430;
globalThis.innerHeight=932;
globalThis.matchMedia=()=>({matches:false});
const buttons=Array.from({length:17},()=>({pressed:false,value:0}));
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
  getGamepads:()=>[{connected:true,axes:[0],buttons}]
}});
const {controls}=await import('../site/controls.js');
const {defaults}=await import('../site/setup.js');
const sent=[];
const input=controls(defaults,id=>sent.push(id));
function press(index,heldFrames=3){
  buttons[index].pressed=true;
  for(let i=0;i<heldFrames;i++)input.sample(1/60);
  buttons[index].pressed=false;
  input.sample(1/60);
}
element('shade').hidden=true;
input.set('menu');
press(15);press(14);press(3);press(2);press(8);press(0);
assert.deepEqual(sent.splice(0),['next','prev','mode','traffic','lab','ride']);
press(12);
listeners.keydown({code:'KeyC',preventDefault(){}});
element('shade').hidden=false;
element('panel').dataset={screen:'route'};
press(15);press(14);
listeners.keydown({code:'ArrowRight',preventDefault(){}});
listeners.keydown({code:'ArrowLeft',preventDefault(){}});
assert.deepEqual(sent.splice(0),['route','route','filterNext','filterPrev','filterNext','filterPrev']);
element('shade').hidden=true;
press(1);
assert.deepEqual(sent.splice(0),[]);
input.set('play');
press(1,15);
listeners.keydown({code:'KeyB',preventDefault(){}});
listeners.keydown({code:'KeyB',repeat:true,preventDefault(){}});
assert.deepEqual(sent.splice(0),['bail','bail']);
input.set('play',true);
press(1);
listeners.keydown({code:'KeyB',preventDefault(){}});
press(0);
assert.deepEqual(sent.splice(0),['recover']);
input.set('paused');
element('shade').hidden=false;
const panel=element('panel'),items=Array.from({length:3},()=>({focus(){document.activeElement=this}}));
panel.dataset={screen:'fall'};
element('content').querySelectorAll=()=>items;
items[0].focus();
press(12);
assert.equal(document.activeElement,items[2]);
press(13);
assert.equal(document.activeElement,items[0]);
press(13);press(0);press(1);
assert.equal(document.activeElement,items[1]);
assert.deepEqual(sent,['confirm','back']);
console.log('Verified gamepad course selection, recovery and first-fall choices.');

// Touch and keyboard presses can begin and end between slow frames.
element('shade').hidden=true;
input.set('play');
const touch={pointerId:7,stopPropagation(){},preventDefault(){}};
const key={code:'Space',preventDefault(){}};
for(const tap of [
  ()=>{slide.onpointerdown(touch);listeners.pointerup(touch)},
  ()=>{listeners.keydown(key);listeners.keyup(key)}
]){
  tap();
  input.sample(0);
  assert.equal(input.sample(1/30).slide,true);
  assert.equal(input.sample(1/30).slide,false);
  tap();
  input.reset();
  assert.equal(input.sample(1/30).slide,false);
}
buttons[0].pressed=true;
assert.equal(input.sample(1/30).slide,true);
buttons[0].pressed=false;
assert.equal(input.sample(1/30).slide,false);
console.log('Verified short slide taps, input reset and controller slide release.');


// Older builds saved the complete options object when a rider changed
// course. Only the old defaults should move, and only once per save.
assert.equal(defaults.traffic,true);
assert.equal(defaults.autoRecover,false);
assert.equal(defaults.opacity,.5);
const old={autoRecover:true,traffic:false,opacity:.82,courseId:'glow',wheels:'grip',assist:.3};
let data=old;
globalThis.localStorage={getItem:key=>key==='downhill.v1.options'?JSON.stringify(data):null};
const {settings:migrated}=await import('../site/setup.js?old');
assert.equal(migrated.autoRecover,false);
assert.equal(migrated.traffic,true);
assert.equal(migrated.opacity,.5);
assert.equal(migrated.wheels,'grip');
assert.equal(migrated.assist,.3);
assert.equal(migrated.courseId,'glow');
data={...old,opacity:.65};
assert.equal((await import('../site/setup.js?custom')).settings.opacity,.65);
data={...migrated,autoRecover:true,traffic:false,opacity:.8};
const {settings:reopened}=await import('../site/setup.js?reopened');
assert.deepEqual(reopened,data);
console.log('Verified Bail bindings, new ride defaults and saved preferences.');

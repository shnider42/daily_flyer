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
input.set('play',true);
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

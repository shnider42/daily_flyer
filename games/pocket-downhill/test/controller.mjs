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
globalThis.document={getElementById:element,querySelectorAll:()=>[]};
globalThis.window={addEventListener(){}};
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
press(15);press(14);press(0);
assert.deepEqual(sent.splice(0),['next','prev','ride']);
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

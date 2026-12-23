// Run without hardware. Exercise the input layer with the standard Gamepad layout
// and independently captured pointer IDs.
import assert from 'node:assert/strict';
import {Input} from '../public/input.js';
const events={},elements=new Map();
function el(k){if(!elements.has(k)) elements.set(k,{style:{},dataset:{input:k},classList:{add(){},remove(){}},setPointerCapture(){},getBoundingClientRect(){return {left:0,width:120}}});return elements.get(k)}
const pedals=['brake','gas','handbrake','up','down'];
globalThis.document={getElementById:el,querySelectorAll:k=>k==='[data-input]'?pedals.map(el):[],addEventListener(){}};
globalThis.window={addEventListener(k,cb){events[k]=cb}};
const pad={connected:true,axes:[.56],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>[pad]}});
let actions=[],mode='race';
const input=new Input(k=>actions.push(k),()=>mode);
function push(key,v=1){pad.buttons[key]={pressed:v>.5,value:v};input.poll()}
push(7,.85);push(6,.25);push(1);input.poll();
assert.deepEqual(actions,['up']);
assert.equal(input.read().gas,.85);assert.equal(input.read().brake,.25);
assert(Math.abs(input.read().steer-.5)<1e-6);
assert(!input.read().handbrake);push(1,0);push(2);
assert.deepEqual(actions,['up','down']);
push(2,0);push(3);push(3,0);push(4);assert(input.read().back);
assert.deepEqual(actions,['up','down','cam']);
push(4,0);push(6,0);push(7,0);pad.axes[0]=0;
const touch=(id,x=0)=>({pointerId:id,clientX:x,preventDefault(){}});
el('steer').onpointerdown(touch(1,0));el('gas').onpointerdown(touch(2));
assert.equal(input.read().gas,1);assert.equal(input.read().steer,-1);
el('steer').onpointermove(touch(1,120));assert.equal(input.read().steer,1);
el('up').onpointerdown(touch(3));assert.equal(actions.at(-1),'up');assert.equal(input.read().gas,1);
el('steer').onpointercancel(touch(1));assert.equal(input.read().steer,0);
el('gas').onlostpointercapture(touch(2));assert.equal(input.read().gas,0);
events.keydown({code:'KeyW',preventDefault(){}});assert.equal(input.read().gas,1);
events.blur();assert.equal(input.read().gas,0);
push(5);push(5,0);
events.keydown({code:'KeyF',preventDefault(){}});
assert.deepEqual(actions.slice(-2),['service','service']);
push(13);input.poll();push(13,0);
events.keydown({code:'KeyT',preventDefault(){}});
assert.deepEqual(actions.slice(-2),['quick','quick']);
mode='menu';push(8);push(8,0);
events.keydown({code:'KeyL',preventDefault(){}});
assert.deepEqual(actions.slice(-2),['lab','lab']);
push(2);push(2,0);
events.keydown({code:'KeyO',preventDefault(){}});
assert.deepEqual(actions.slice(-2),['online','online']);
console.log('Keyboard, gamepad, multi-touch and canceled-pointer checks passed.');

mode='race';
for(const i of [12,15,14]){push(i);push(i,0)}
assert.deepEqual(actions.slice(-3),['exit','bike','turns']);
for(const code of ['KeyG','KeyB','KeyN'])events.keydown({code,preventDefault(){}});
assert.deepEqual(actions.slice(-3),['exit','bike','turns']);
events.keydown({code:'ShiftLeft',preventDefault(){}});assert(input.read().tuck);
events.keyup({code:'ShiftLeft'});assert(!input.read().tuck);
push(2);assert(input.read().tuck);push(2,0);assert(!input.read().tuck);

input.outside=()=>true;
for(const i of [5,1]){push(i);push(i,0)}
assert.deepEqual(actions.slice(-2),['ebike','bail']);
for(const code of ['KeyE','KeyX'])events.keydown({code,preventDefault(){}});
assert.deepEqual(actions.slice(-2),['ebike','bail']);
input.outside=()=>false;
for(const i of [5,1]){push(i);push(i,0)}
assert.deepEqual(actions.slice(-2),['service','up']);

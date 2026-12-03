import test from 'node:test';
import assert from 'node:assert/strict';
import {DrivingInput, fitDrivingLayout} from '../public/controls.mjs';

class Target {
  constructor(){this.listeners=new Map();this.style={setProperty:(k,v)=>{this.style[k]=v;}};this.attrs={};this.classes=new Set();this.classList={add:k=>this.classes.add(k),remove:k=>this.classes.delete(k),toggle:(k,b)=>b?this.classes.add(k):this.classes.delete(k)};this.captures=new Set();}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  dispatch(type,props={}){const e={pointerType:'touch',button:0,preventDefault(){this.prevented=true;this.defaultPrevented=true;},stopPropagation(){},...props};for(const fn of [...(this.listeners.get(type)||[])])fn(e);return e;}
  getBoundingClientRect(){return{left:parseFloat(this.style.left)||0,top:parseFloat(this.style.top)||0,width:parseFloat(this.style.width)||104,height:parseFloat(this.style.height)||104};}
  setPointerCapture(id){this.captures.add(id);}
  releasePointerCapture(id){this.captures.delete(id);}
  setAttribute(k,v){this.attrs[k]=v;}
}
function harness(extra={}){
  const ids=['steerStick','steerKnob','touchGas','touchBrake','touchSlide','touchReset','touchControls'];
  const elements=Object.fromEntries(ids.map(id=>[id,new Target()]));
  const doc=new Target();doc.body=new Target();doc.documentElement=new Target();doc.getElementById=id=>elements[id];doc.hidden=false;
  const win=new Target();win.innerWidth=390;win.innerHeight=844;win.matchMedia=()=>({matches:false});
  let enabled=true;const settings={touchMode:'always',...extra},actions=[];
  const input=new DrivingInput({documentRef:doc,windowRef:win,enabled:()=>enabled,getSettings:()=>settings,onAction:a=>actions.push(a)});
  const steer=(type,id,x=.9)=>{const r=elements.steerStick.getBoundingClientRect();return elements.steerStick.dispatch(type,{pointerId:id,clientX:r.left+r.width*(.5+x*.36),clientY:r.top+r.height*.5});};
  return{input,e:elements,doc,win,settings,actions,steer,setEnabled:v=>{enabled=v;}};
}

test('driving controls retain independent steering and gas pointers',()=>{
  const h=harness();h.steer('pointerdown',1);h.e.touchGas.dispatch('pointerdown',{pointerId:2});
  const result=h.input.read();assert.ok(result.steer>.5);assert.equal(result.throttle,1);
  assert.equal(h.input.controller.snapshot.movePointer,1);assert.deepEqual(h.input.controller.snapshot.actions,[{pointerId:2,action:'gas'}]);
  h.e.touchGas.dispatch('pointercancel',{pointerId:2});assert.equal(h.input.read().throttle,0);assert.ok(h.input.read().steer>.5);
  h.steer('pointerup',1);assert.equal(h.input.read().steer,0);h.input.destroy();
});

test('a third pointer cannot steal or release an owned control',()=>{
  const h=harness();h.steer('pointerdown',11);h.e.touchGas.dispatch('pointerdown',{pointerId:12});
  h.steer('pointerdown',13,-1);h.steer('pointercancel',13);h.e.touchGas.dispatch('pointerup',{pointerId:13});
  assert.equal(h.input.controller.snapshot.movePointer,11);assert.equal(h.input.read().throttle,1);assert.ok(h.input.read().steer>.5);
  h.e.touchGas.dispatch('lostpointercapture',{pointerId:12});assert.equal(h.input.read().throttle,0);h.input.destroy();
});

test('pause, blur, visibility, settings geometry, and resize clear held input',()=>{
  const h=harness();
  for(const stop of [()=>h.input.reset(),()=>h.win.dispatch('blur'),()=>{h.doc.hidden=true;h.doc.dispatch('visibilitychange');},()=>h.input.layout(),()=>h.win.dispatch('resize')]){
    h.doc.hidden=false;h.steer('pointerdown',1);h.e.touchGas.dispatch('pointerdown',{pointerId:2});stop();
    assert.equal(h.input.controller.snapshot.movePointer,null);assert.equal(h.input.controller.snapshot.actions.length,0);assert.equal(h.input.read().throttle,0);
  }
  h.doc.hidden=false;h.steer('pointerdown',1);h.setEnabled(false);assert.equal(h.input.read().steer,0);assert.ok(h.e.touchControls.classes.has('hidden'));h.input.destroy();
});

test('keyboard edges, editable fields, and scroll consumption follow gameplay state',()=>{
  const h=harness({touchMode:'off'});
  const e=h.win.dispatch('keydown',{code:'ArrowUp'});assert.equal(e.prevented,true);assert.equal(h.input.read().throttle,1);
  h.win.dispatch('keyup',{code:'ArrowUp'});assert.equal(h.input.read().throttle,0);
  h.win.dispatch('keydown',{code:'KeyE'});assert.equal(h.input.read().gearUp,true);assert.equal(h.input.read().gearUp,false);
  h.win.dispatch('keydown',{code:'KeyE',repeat:true});assert.equal(h.input.read().gearUp,false);
  h.win.dispatch('keydown',{code:'KeyW',target:{tagName:'INPUT'}});assert.equal(h.input.read().throttle,0);
  h.win.dispatch('keydown',{code:'Escape'});assert.deepEqual(h.actions,['pause']);
  h.win.dispatch('keydown',{code:'Escape',defaultPrevented:true});assert.deepEqual(h.actions,['pause'], 'an Escape consumed by the modal must not toggle pause twice');
  h.setEnabled(false);assert.equal(h.win.dispatch('keydown',{code:'ArrowDown'}).prevented,undefined);h.input.destroy();
});

test('auto throttle is touch-only, brake overrides it, and Y reset triggers once',()=>{
  const h=harness({autoThrottle:true});assert.equal(h.input.read().throttle,1);
  h.e.touchBrake.dispatch('pointerdown',{pointerId:1});assert.equal(h.input.read().throttle,0);assert.equal(h.input.read().brake,1);
  h.e.touchReset.dispatch('pointerdown',{pointerId:2});h.e.touchReset.dispatch('pointerdown',{pointerId:3});assert.deepEqual(h.actions,['reset']);
  h.settings.touchMode='off';assert.equal(h.input.read().throttle,0);h.input.destroy();
});

test('all size/position extremes fit common phones, preserve diamond slots and 44px targets',()=>{
  const dimensions=[[320,568],[390,844],[428,746],[844,390],[1366,768]];
  for(const [width,height] of dimensions)for(const safe of [{},{top:20,bottom:34},{left:44,right:44,bottom:20}])for(const handedness of ['right','left'])for(const extreme of [0,1]){
    const settings=extreme?{moveSize:160,buttonSize:80,rightInset:64,rightLift:120,handedness}:{moveSize:84,buttonSize:44,rightInset:0,rightLift:8,handedness};
    const layout=fitDrivingLayout({width,height,safe,settings});const c=layout.controls;
    const label=JSON.stringify({width,height,safe,settings});
    for(const r of Object.values(c)){
      assert.ok(r.width>=44&&r.height>=44,label);
      assert.ok(r.left>=0&&r.top>=0&&r.left+r.width<=width+.01&&r.top+r.height<=height+.01,label);
    }
    const all=Object.values(c);for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
      const a=all[i],b=all[j];const overlap=a.left<b.left+b.width-1&&a.left+a.width>b.left+1&&a.top<b.top+b.height-1&&a.top+a.height>b.top+1;
      assert.equal(overlap,false,`${label}, overlap ${i}/${j}`);
    }
    assert.ok(c.reset.top<c.slide.top&&c.brake.top>c.slide.top&&c.slide.left<c.gas.left,label);
  }
});

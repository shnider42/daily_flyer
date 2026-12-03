import test from 'node:test';
import assert from 'node:assert/strict';
import {GunnerControls} from '../public/gunner-controls.mjs';
import {GUNSHIP_AIM_LIMITS,getGunshipStation} from '../public/gunship.mjs';
import {normalizeSettings,loadSettings,saveSettings} from '../public/settings.mjs';
import {DEFAULT_GUNNER_BINDINGS,DEFAULT_KEY_BINDINGS,normalizeGunnerBindings} from '../public/keybindings.mjs';

class Surface{
  constructor(tag='DIV'){this.tag=tag;this.events=new Map();this.style={};this.captures=new Set();this.classList={add(){},remove(){}};}
  addEventListener(type,fn){if(!this.events.has(type))this.events.set(type,new Set());this.events.get(type).add(fn);}
  removeEventListener(type,fn){this.events.get(type)?.delete(fn);}
  dispatch(type,event={}){const e={target:this,button:0,preventDefault(){this.defaultPrevented=true;},...event};for(const fn of this.events.get(type)||[])fn(e);return e;}
  closest(){return this.tag==='INPUT'?this:null;}
  getBoundingClientRect(){return {width:100,height:100};}
  setPointerCapture(id){this.captures.add(id);}
  hasPointerCapture(id){return this.captures.has(id);}
  releasePointerCapture(id){this.captures.delete(id);}
}
function withGunner(run,{pointerLock=true}={}){
  const oldWindow=globalThis.window,oldDocument=globalThis.document,oldWarn=console.warn;
  const window=globalThis.window=new Surface(),document=globalThis.document=new Surface();window.visualViewport=new Surface();
  const elements={surface:new Surface(),pad:new Surface(),knob:new Surface(),fire:new Surface()};
  document.defaultView=window;document.pointerLockElement=null;for(const el of Object.values(elements))el.ownerDocument=document;
  const lock={mode:'void',requests:[],exits:0,
    grant(request=this.requests.at(-1)){document.pointerLockElement=elements.surface;document.dispatch('pointerlockchange');request?.resolve?.();},
    lose(){document.pointerLockElement=null;document.dispatch('pointerlockchange');},
    fail(request=this.requests.at(-1)){document.dispatch('pointerlockerror');request?.reject?.(new Error('Capture denied'));},
    capture(){elements.surface.dispatch('pointerdown',{pointerId:1,pointerType:'mouse',clientX:50,clientY:50});this.grant();document.dispatch('mouseup');},
  };
  if(pointerLock){
    elements.surface.requestPointerLock=()=>{
      const request={};lock.requests.push(request);
      if(lock.mode==='throw')throw new Error('Capture denied');
      if(lock.mode==='promise')return new Promise((resolve,reject)=>Object.assign(request,{resolve,reject}));
    };
    document.exitPointerLock=()=>{lock.exits++;document.pointerLockElement=null;document.dispatch('pointerlockchange');};
  }
  const edges=[],actions=[],cancellations=[],states=[],warnings=[];let pauses=0;console.warn=(...args)=>warnings.push(args);
  const c=new GunnerControls({...elements,settings:normalizeSettings(),onPress:()=>edges.push(c.read(0).fire),onRelease:()=>edges.push(c.read(0).fire),onAction:(...a)=>actions.push(a),onPause:()=>pauses++,onCancel:()=>cancellations.push(c.read(0).fire),onPointerLockChange:state=>states.push(state)});
  c.setActive(true);
  const cleanup=()=>{c.destroy();globalThis.window=oldWindow;globalThis.document=oldDocument;console.warn=oldWarn;};
  let result;
  try{result=run({c,window,document,...elements,edges,actions,cancellations,states,warnings,lock,get pauses(){return pauses;}});}
  catch(error){cleanup();throw error;}
  if(result&&typeof result.then==='function')return Promise.resolve(result).finally(cleanup);
  cleanup();return result;
}

test('two thumbs aim and fire independently, without aircraft flight inputs or a release jump',()=>withGunner(({c,pad,fire})=>{
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:35,clientY:67});
  assert.equal(c.read(.1).yaw,0,'touch placement is neutral');
  pad.dispatch('pointermove',{pointerId:1,clientX:73,clientY:29});
  fire.dispatch('pointerdown',{pointerId:2,pointerType:'touch'});
  const aimed=c.read(.1);assert.ok(aimed.yaw>0&&aimed.pitch>0);assert.equal(aimed.fire,true);
  for(const key of ['roll','throttle','flightPitch'])assert.equal(key in aimed,false);
  fire.dispatch('pointerup',{pointerId:2});assert.equal(c.read(0).fire,false);
  const before=c.yaw;c.read(.1);assert.ok(c.yaw>before,'releasing fire does not release aim');
  pad.dispatch('pointerup',{pointerId:1});const held=c.read(0);c.read(.1);assert.equal(c.yaw,held.yaw);assert.equal(c.pitch,held.pitch);
  assert.equal(pad.captures.size,0);assert.equal(fire.captures.size,0);
}));

test('a short captured mouse, touch or keyboard tap emits press and release even between animation frames',()=>withGunner(({c,document,fire,window,edges,lock})=>{
  lock.capture();
  const inputs=[()=>{document.dispatch('mousedown');document.dispatch('mouseup');},()=>{fire.dispatch('pointerdown',{pointerId:2,pointerType:'touch'});fire.dispatch('pointerup',{pointerId:2});},()=>{window.dispatch('keydown',{code:'Space'});window.dispatch('keyup',{code:'Space'});}];
  for(const tap of inputs){edges.length=0;tap();assert.deepEqual(edges,[true,false]);assert.equal(c.read(0).fire,false);}
}));

test('captured mouse aim follows screen direction, stays within gun limits and zoom reduces movement sensitivity',()=>withGunner(({c,surface,document,lock})=>{
  lock.capture();
  document.dispatch('mousemove',{clientX:50,clientY:50,movementX:40,movementY:-30});assert.ok(c.yaw>0&&c.pitch>0);
  const unzoomed=c.yaw;c.recenter();c.toggleZoom();
  document.dispatch('mousemove',{clientX:50,clientY:50,movementX:40,movementY:-30});assert.ok(c.yaw<unzoomed);
  for(let i=0;i<100;i++)document.dispatch('mousemove',{clientX:50,clientY:50,movementX:100,movementY:-100});
  assert.equal(c.yaw,GUNSHIP_AIM_LIMITS.yawMax);assert.equal(c.pitch,GUNSHIP_AIM_LIMITS.pitchMax);
  const saved=c.read(0);surface.dispatch('pointermove',{pointerType:'touch',clientX:0,clientY:100});assert.deepEqual(c.read(0),saved,'a stray touch cannot steal the aim pad');
}));

test('switching station releases held fire and keeps sight orientation; invalid seats are ignored',()=>withGunner(({c,window,fire,actions})=>{
  c.yaw=.2;c.pitch=-.1;fire.dispatch('pointerdown',{pointerId:2,pointerType:'touch'});assert.equal(c.read(0).fire,true);
  window.dispatch('keydown',{code:'Digit3'});assert.equal(c.seat,'105mm');assert.equal(c.yaw,.2);assert.equal(c.pitch,-.1);assert.equal(c.read(0).fire,false);assert.equal(fire.captures.size,0);
  assert.deepEqual(actions.at(-1),['seat','105mm']);c.selectSeat('invalid');assert.equal(c.seat,'105mm');
  window.dispatch('keydown',{code:'Digit1'});assert.equal(c.seat,'25mm');window.dispatch('keydown',{code:'Digit2'});assert.equal(c.seat,'40mm');
}));

test('pause, blur, lost capture and reconnect deactivation cannot leave the trigger held',()=>withGunner(({c,window,document,pad,fire,surface})=>{
  for(const release of [()=>window.dispatch('blur'),()=>document.dispatch('visibilitychange'),()=>c.setActive(false)]){
    document.hidden=true;c.setActive(true);window.dispatch('keydown',{code:'Space'});pad.dispatch('pointerdown',{pointerId:1,clientX:50,clientY:50});fire.dispatch('pointerdown',{pointerId:2});
    release();assert.equal(c.read(0).fire,false);assert.equal(pad.captures.size,0);assert.equal(fire.captures.size,0);
    c.setActive(true);window.dispatch('keydown',{code:'Space',repeat:true});assert.equal(c.read(0).fire,false,'resume requires a new key press');
  }
  surface.dispatch('pointerdown',{pointerId:3,pointerType:'mouse',clientX:4,clientY:5});surface.dispatch('lostpointercapture',{pointerId:3});assert.equal(c.read(0).fire,false);
  window.dispatch('keydown',{code:'Space'});window.dispatch('keydown',{code:'Escape'});assert.equal(c.read(0).fire,false);
}));

test('gunner remaps persist separately from pilot keys and respect forms/browser shortcuts',()=>withGunner(({c,window,document})=>{
  let data=JSON.stringify({keyBindings:{...DEFAULT_KEY_BINDINGS,fire:'KeyJ'},gunnerBindings:{...DEFAULT_GUNNER_BINDINGS,fire:'KeyK',seat105:'KeyJ'}});
  const storage={getItem(){return data;},setItem(k,v){data=v;}};
  c.settings=loadSettings(storage);assert.equal(c.settings.keyBindings.fire,'KeyJ');assert.equal(c.settings.gunnerBindings.seat105,'KeyJ');
  assert.equal(saveSettings(c.settings,storage),true);assert.deepEqual(loadSettings(storage),c.settings);
  window.dispatch('keydown',{code:'Space'});assert.equal(c.read(0).fire,false);window.dispatch('keydown',{code:'KeyK'});assert.equal(c.read(0).fire,true);
  window.dispatch('keydown',{code:'KeyJ'});assert.equal(c.seat,'105mm');assert.equal(c.read(0).fire,false);
  const text=new Surface('INPUT');document.dispatch('focusin',{target:text});const e=window.dispatch('keydown',{target:text,code:'ArrowUp'});assert.equal(!!e.defaultPrevented,false);assert.equal(c.read(.1).pitch,0);
  assert.equal(!!window.dispatch('keydown',{code:'KeyK',ctrlKey:true}).defaultPrevented,false);assert.equal(c.read(0).fire,false);
  assert.equal(normalizeGunnerBindings({aimUp:'Escape'}).aimUp,'ArrowUp');assert.equal(normalizeGunnerBindings({aimUp:'Space'}).fire,null);
}));


test('forced cancellation is distinct from a normal trigger release so quick taps still reach the host',()=>withGunner(({c,window,edges,cancellations})=>{
  window.dispatch('keydown',{code:'Space'});window.dispatch('keyup',{code:'Space'});assert.deepEqual(edges,[true,false]);assert.deepEqual(cancellations,[]);
  window.dispatch('keydown',{code:'Space'});c.setActive(false);assert.deepEqual(cancellations,[false]);assert.equal(c.read(0).fire,false);
  c.setActive(true);window.dispatch('keydown',{code:'Space'});window.dispatch('blur');assert.deepEqual(cancellations,[false,false]);
}));

test('accepted station assignments constrain shortcuts and changes cancel all held input',()=>withGunner(({c,window,fire,pad,cancellations})=>{
  assert.equal(c.configure({seats:['40mm'],seat:'40mm'}),true);
  window.dispatch('keydown',{code:'Digit3'});assert.equal(c.seat,'40mm','a shortcut cannot claim an unassigned station');
  assert.equal(c.selectSeat('25mm'),false);assert.equal(c.seat,'40mm');
  window.dispatch('keydown',{code:'Space'});fire.dispatch('pointerdown',{pointerId:1,pointerType:'touch'});pad.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:50,clientY:50});
  c.yaw=.3;c.pitch=.2;c.zoom=true;
  const before=cancellations.length;
  c.configure({seats:['40mm'],seat:'40mm'});assert.equal(c.read(0).fire,true,'an unchanged roster refresh does not interrupt the trigger');assert.equal(cancellations.length,before);
  c.configure({seats:['105mm'],seat:'105mm'});assert.equal(c.read(0).fire,false);assert.equal(fire.captures.size,0);assert.equal(pad.captures.size,0);assert.equal(c.zoom,false);assert.equal(c.yaw,0);assert.equal(c.pitch,0);
  c.reset({seat:'25mm'});assert.equal(c.seat,'105mm','reset cannot reintroduce a different station');
  assert.equal(c.configure({seats:['invalid'],seat:'invalid'}),false);assert.equal(c.seat,'105mm');
}));

test('new aircraft stations use their own arcs and preserve primary-action trigger edges',()=>withGunner(({c,window,edges})=>{
  for(const seat of['b17-top','b17-tail','b17-bombardier','b17-observer','c47-loadmaster','f14-rio']){
    const limits=getGunshipStation(seat).aimLimits;
    assert.equal(c.configure({seats:[seat],seat}),true);assert.equal(c.seat,seat);
    c.yaw=100;c.pitch=100;c.constrain();assert.equal(c.yaw,limits.yawMax);assert.equal(c.pitch,limits.pitchMax);
    c.yaw=-100;c.pitch=-100;c.constrain();assert.equal(c.yaw,limits.yawMin);assert.equal(c.pitch,limits.pitchMin);
    edges.length=0;window.dispatch('keydown',{code:'Space'});window.dispatch('keyup',{code:'Space'});assert.deepEqual(edges,[true,false]);
    const input=c.read(0);assert.equal(input.seat,seat);assert.equal(input.fire,false);assert.equal('throttle' in input,false);
  }
}));

test('crew secondary, radar and defense keys are independently remappable and fire once per press',()=>withGunner(({c,window,actions})=>{
  c.configure({seats:['f14-rio'],seat:'f14-rio'});
  for(const code of['KeyV','KeyR','KeyX']){window.dispatch('keydown',{code});window.dispatch('keydown',{code,repeat:true});window.dispatch('keyup',{code});}
  assert.deepEqual(actions.map(a=>a[0]),['secondary','radar','countermeasure']);assert.equal(c.read(0).fire,false);
  c.settings.gunnerBindings=normalizeGunnerBindings({...c.settings.gunnerBindings,secondary:'KeyN',radar:'KeyB',countermeasure:'KeyH'});
  actions.length=0;
  for(const code of['KeyV','KeyR','KeyX']){window.dispatch('keydown',{code});window.dispatch('keyup',{code});}
  assert.deepEqual(actions,[],'old keys are released after remapping');
  for(const code of['KeyN','KeyB','KeyH']){window.dispatch('keydown',{code});window.dispatch('keyup',{code});}
  assert.deepEqual(actions.map(a=>a[0]),['secondary','radar','countermeasure']);
  assert.equal(c.settings.keyBindings.radar,'KeyR','pilot bindings stay separate');
}));

test('new station defaults preserve older custom keys during preference migration',()=>{
  const older={...DEFAULT_GUNNER_BINDINGS,zoom:'KeyV'};delete older.secondary;delete older.radar;delete older.countermeasure;
  const migrated=normalizeGunnerBindings(older);
  assert.equal(migrated.zoom,'KeyV');assert.equal(migrated.secondary,null,'a newly added default cannot steal a saved key');assert.equal(migrated.radar,'KeyR');assert.equal(migrated.countermeasure,'KeyX');
  const settings=normalizeSettings({gunnerBindings:older,keyBindings:{radar:'KeyB'}});let saved;
  assert.equal(saveSettings(settings,{setItem(k,v){saved=v;}}),true);
  const loaded=loadSettings({getItem(){return saved;}});assert.deepEqual(loaded.gunnerBindings,migrated);assert.equal(loaded.keyBindings.radar,'KeyB');
});

test('entering mouse capture consumes the click and requires a fresh station-action press',()=>withGunner(({c,surface,document,lock,edges,states})=>{
  c.configure({seats:['b17-bombardier'],seat:'b17-bombardier'});
  assert.equal(c.pointerLockState,'unlocked');assert.deepEqual(states,[],'construction does not invoke the UI callback');
  const entry=surface.dispatch('pointerdown',{pointerId:7,pointerType:'mouse',clientX:25,clientY:35});
  assert.equal(entry.defaultPrevented,true);assert.equal(lock.requests.length,1);assert.equal(c.pointerLockState,'requesting');
  document.dispatch('mousedown');assert.equal(c.read(0).fire,false);assert.deepEqual(edges,[]);
  lock.grant();document.dispatch('mousedown');assert.equal(c.read(0).fire,false,'entry compatibility event is still consumed after an immediate grant');
  assert.equal(c.pointerLockState,'locked');assert.equal(surface.captures.size,0,'pointer capture is not used as a substitute');
  surface.dispatch('pointerup',{pointerId:7,pointerType:'mouse'});
  const next=surface.dispatch('pointerdown',{pointerId:7,pointerType:'mouse'});
  assert.equal(!!next.defaultPrevented,false,'locked pointerdown allows the browser MouseEvent');
  document.dispatch('mousedown');assert.equal(c.read(0).fire,true);assert.deepEqual(edges,[true]);
  document.dispatch('mouseup');assert.deepEqual(edges,[true,false]);assert.deepEqual(states,['requesting','locked']);
}));

test('an explicit capture button permits the first fresh mouse click after acquisition',()=>withGunner(({c,document,lock,edges})=>{
  assert.equal(c.requestPointerLock(),true);lock.grant();document.dispatch('mousedown');document.dispatch('mouseup');
  assert.deepEqual(edges,[true,false]);assert.equal(c.requestPointerLock(),true);assert.equal(lock.requests.length,1);
}));

test('unlocked movement never aims and locked PointerEvents cannot double relative MouseEvent motion',()=>withGunner(({c,surface,document,lock})=>{
  c.configure({seats:['b17-tail'],seat:'b17-tail'});
  for(const x of[0,500,1000])surface.dispatch('pointermove',{pointerType:'mouse',clientX:x,clientY:x,movementX:50,movementY:-50});
  document.dispatch('mousemove',{movementX:50,movementY:-50});assert.equal(c.yaw,0);assert.equal(c.pitch,0);
  lock.capture();
  for(let i=0;i<20;i++){
    surface.dispatch('pointermove',{pointerType:'mouse',clientX:80,clientY:80,movementX:10,movementY:-5});
    document.dispatch('mousemove',{clientX:80,clientY:80,movementX:10,movementY:-5});
  }
  assert.ok(Math.abs(c.yaw-.34)<1e-12);assert.ok(Math.abs(c.pitch-.17)<1e-12,'fixed screen coordinates do not limit aiming');
  const before=c.read(0);document.dispatch('mousemove',{clientX:1000,clientY:0,movementX:NaN,movementY:Infinity});assert.deepEqual(c.read(0),before);
}));

test('Escape and unexpected lock loss cancel held input and pause exactly once in either event order',()=>{
  for(const keyFirst of[false,true])withGunner(context=>{
    const {c,window,document,lock,pad,cancellations,surface}=context;lock.capture();
    window.dispatch('keydown',{code:'Space'});window.dispatch('keydown',{code:'ArrowRight'});document.dispatch('mousedown');
    pad.dispatch('pointerdown',{pointerId:3,pointerType:'touch',clientX:50,clientY:50});
    const count=cancellations.length;
    if(keyFirst){window.dispatch('keydown',{code:'Escape'});lock.lose();}else{lock.lose();window.dispatch('keydown',{code:'Escape'});}
    assert.equal(context.pauses,1);assert.equal(c.read(.1).fire,false);assert.equal(c.keys.size,0);assert.equal(pad.captures.size,0);
    assert.equal(cancellations.length,count+1,'a single cancellation clears pending action intent');assert.equal(c.pointerLockState,'unlocked');
    const yaw=c.yaw,requests=lock.requests.length;
    document.dispatch('mousemove',{movementX:30,movementY:0});document.dispatch('mousedown');surface.dispatch('pointerdown',{pointerId:1,pointerType:'mouse'});
    assert.equal(c.yaw,yaw);assert.equal(c.read(0).fire,false);assert.equal(lock.requests.length,requests,'Escape cannot recapture while pause is pending');
    c.setActive(false);c.setActive(true);lock.capture();assert.equal(c.pointerLockState,'locked');
  });
});

test('intentional teardown releases capture and input without an extra pause',()=>{
  const releases=[({c})=>c.releasePointerLock(),({c})=>c.setActive(false),({c})=>c.reset(),({c})=>c.configure({seats:['b17-tail'],seat:'b17-tail'}),({window})=>window.dispatch('blur'),({window})=>window.dispatch('resize'),({document})=>{document.hidden=true;document.dispatch('visibilitychange');},({c})=>c.destroy()];
  for(const release of releases)withGunner(context=>{
    const {c,document,window,lock}=context;lock.capture();document.dispatch('mousedown');window.dispatch('keydown',{code:'Space'});
    release(context);document.dispatch('pointerlockchange');
    assert.equal(document.pointerLockElement,null);assert.equal(lock.exits,1);assert.equal(c.read(0).fire,false);assert.equal(context.pauses,0);
  });
});

test('zoom, recenter, and legacy station selection retain capture while releasing the old trigger',()=>withGunner(({c,document,window,lock})=>{
  lock.capture();document.dispatch('mousedown');window.dispatch('keydown',{code:'Digit2'});
  assert.equal(c.seat,'40mm');assert.equal(c.read(0).fire,false);assert.equal(c.pointerLockState,'locked');
  c.toggleZoom();c.recenter();assert.equal(document.pointerLockElement,c.surface);assert.equal(lock.exits,0);
}));

test('cancelled pending requests cannot capture after reset or a rapid station reactivation',async()=>{
  for(const mode of['void','promise'])await withGunner(async context=>{
    const {c,lock,document}=context;lock.mode=mode;
    assert.equal(c.requestPointerLock(),true);c.reset();c.setActive(false);c.setActive(true);
    assert.equal(c.requestPointerLock(),false,'do not overlap requests whose native result is still pending');
    lock.grant();await Promise.resolve();assert.equal(document.pointerLockElement,null);assert.equal(lock.exits,1);assert.equal(c.pointerLockState,'unlocked');assert.equal(context.pauses,0);
    assert.equal(c.requestPointerLock(),true);lock.grant();await Promise.resolve();assert.equal(c.pointerLockState,'locked');
  });
});

test('late grants after destroy are released for Promise and legacy void APIs',async()=>{
  for(const mode of['void','promise'])await withGunner(async context=>{
    const {c,lock,document,states}=context;lock.mode=mode;c.requestPointerLock();c.destroy();
    const before=[...states];assert.equal(document.events.get('pointerlockchange').size,1,'only the weak late-grant guard remains attached');
    lock.grant();await Promise.resolve();
    assert.equal(document.pointerLockElement,null);assert.equal(lock.exits,1);assert.equal(context.pauses,0);assert.deepEqual(states,before,'a destroyed controller cannot update UI');
    assert.equal(document.events.get('mousemove').size,0);assert.equal(document.events.get('pointerlockerror').size,0);
  });
});

test('a native grant cancelled before its queued change events settles and permits a later retry',async()=>{
  for(const mode of['void','promise'])await withGunner(async context=>{
    const {c,lock,document,surface}=context;lock.mode=mode;c.requestPointerLock();
    document.pointerLockElement=surface;
    document.exitPointerLock=()=>{lock.exits++;document.pointerLockElement=null;};
    c.reset();document.dispatch('pointerlockchange');document.dispatch('pointerlockchange');
    lock.requests[0].resolve?.();await Promise.resolve();assert.equal(context.pauses,0);
    assert.equal(c.requestPointerLock(),true);lock.grant();await Promise.resolve();assert.equal(c.pointerLockState,'locked');
  });
});

test('legacy grants lost before their queued events allow retry and still reject stale grants after destruction',()=>withGunner(context=>{
  const {c,lock,document,window,surface}=context;c.requestPointerLock();
  document.pointerLockElement=surface;document.pointerLockElement=null;window.dispatch('blur');
  document.dispatch('pointerlockchange');document.dispatch('pointerlockchange');
  c.setActive(false);c.setActive(true);assert.equal(c.requestPointerLock(),true,'a void request with null-only settlement cannot block retry forever');
  c.setActive(false);document.dispatch('pointerlockchange');c.destroy();
  lock.grant();assert.equal(document.pointerLockElement,null);assert.equal(lock.exits,1);assert.equal(context.pauses,0);
}));

test('late rejected requests cannot invoke a destroyed controller’s cancellation or UI callbacks',async()=>withGunner(async({c,lock,cancellations,states,warnings})=>{
  lock.mode='promise';c.requestPointerLock();c.destroy();
  const before=cancellations.length,previousStates=[...states];lock.fail();await Promise.resolve();
  assert.equal(cancellations.length,before);assert.deepEqual(states,previousStates);assert.deepEqual(warnings,[]);
}));

test('unsupported capture keeps mouse aiming disabled while keyboard and touch remain usable',()=>withGunner(({c,surface,window,pad,fire,document,edges})=>{
  assert.equal(c.pointerLockState,'unavailable');assert.equal(c.requestPointerLock(),false);
  surface.dispatch('pointerdown',{pointerId:1,pointerType:'mouse'});surface.dispatch('pointerup',{pointerId:1,pointerType:'mouse'});
  document.dispatch('mousedown');document.dispatch('mouseup');assert.deepEqual(edges,[]);
  surface.dispatch('pointermove',{pointerType:'mouse',clientX:100,clientY:100});assert.equal(c.yaw,0);
  window.dispatch('keydown',{code:'ArrowRight'});assert.ok(c.read(.1).yaw>0);window.dispatch('keyup',{code:'ArrowRight'});
  window.dispatch('keydown',{code:'Space'});window.dispatch('keyup',{code:'Space'});assert.deepEqual(edges,[true,false]);
  pad.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:50,clientY:50});pad.dispatch('pointermove',{pointerId:2,clientX:80,clientY:20});
  fire.dispatch('pointerdown',{pointerId:3,pointerType:'touch'});assert.equal(c.read(.1).fire,true);assert.ok(c.pitch>0);
},{pointerLock:false}));

test('failed capture is safe for thrown errors, Promise rejection and duplicate browser error events, and allows explicit retry',async()=>withGunner(async context=>{
  const {c,lock,states,edges,warnings}=context;lock.mode='throw';assert.equal(c.requestPointerLock(),false);assert.equal(c.pointerLockState,'unavailable');assert.deepEqual(edges,[]);
  lock.mode='promise';assert.equal(c.requestPointerLock(),true);lock.fail();await Promise.resolve();
  assert.equal(c.pointerLockState,'unavailable');assert.equal(states.filter(s=>s==='unavailable').length,2,'event and rejection report one failure');
  assert.equal(warnings.length,2);assert.match(warnings[1][0],/\(Error\): Capture denied/,'the Promise reason survives an earlier detail-free error event');
  assert.equal(c.requestPointerLock(),true);lock.requests.at(-1).reject(new Error('Promise-only failure'));await Promise.resolve();
  assert.equal(c.pointerLockState,'unavailable');assert.equal(context.pauses,0);assert.equal(c.read(0).fire,false);
  assert.equal(c.requestPointerLock(),true);lock.grant();await Promise.resolve();assert.equal(c.pointerLockState,'locked');
}));

test('rejections from cancelled or superseded requests do not log stale browser errors',async()=>withGunner(async({c,lock,document,warnings})=>{
  lock.mode='promise';c.requestPointerLock();const cancelled=lock.requests.at(-1);c.releasePointerLock();cancelled.reject(new Error('Old cancellation'));await Promise.resolve();
  assert.deepEqual(warnings,[]);
  c.requestPointerLock();const superseded=lock.requests.at(-1);document.dispatch('pointerlockerror');
  c.requestPointerLock();superseded.reject(new Error('Old failure'));await Promise.resolve();assert.deepEqual(warnings,[]);
  lock.grant();await Promise.resolve();assert.equal(c.pointerLockState,'locked');
}));

test('another element’s capture is neither requested nor released by the station',()=>withGunner(context=>{
  const {c,document,lock}=context,other=new Surface();document.pointerLockElement=other;
  assert.equal(c.requestPointerLock(),false);assert.equal(lock.requests.length,0);assert.equal(document.pointerLockElement,other);
  c.releasePointerLock();c.setActive(false);assert.equal(lock.exits,0);assert.equal(document.pointerLockElement,other);assert.equal(context.pauses,0);
}));

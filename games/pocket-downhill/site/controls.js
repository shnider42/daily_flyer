import {$} from './icons.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function controls(prefs,command){
  const keys=new Set(),held=new Map(),pad=$('pad'),stick=$('stick'),knob=stick.querySelector('b');
  let touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0,gamepad=false;
  let pushTap=false,slideTap=false,x=0,joy=null,anchor=0,prev=[],mode='menu',crashed=false,locked=false,buttonAxis=0;
  const hit=code=>[...held.values()].includes(code);
  const layout=()=>{
    const {steering,lefty,buttons,opacity,lift}=prefs;
    const phone=prefs.touch==='show'||prefs.touch!=='hide'&&touch&&!gamepad;
    $('touch').hidden=!phone||crashed;
    $('keys').hidden=phone||crashed||!prefs.hints;
    $('stick').hidden=steering==='arrows';$('arrows').hidden=steering!=='arrows';
    $('touch').classList.toggle('mirror',lefty);
    const w=innerWidth,h=innerHeight;
    const d=Math.max(44,Math.min(clamp(Math.min(w*.19,h*.20),65,105)*buttons,(w*.5-Math.max(22,.05*w))/2.12,(h*.6-12)/2));
    const vars=$('hud').style;
    vars.setProperty('--viewH',h+'px');vars.setProperty('--diameter',d+'px');
    vars.setProperty('--opacity',opacity);vars.setProperty('--lift',Math.max(0,Math.min(h*.15*lift,h*.69-2.08*d-24))+'px');
    $('keys').textContent=gamepad?'Left stick carve   ·   X push   ·   RT tuck   ·   LT brake   ·   A slide   ·   B bail   ·   Y camera':'A / D carve   ·   E push   ·   W tuck   ·   S brake   ·   Space slide   ·   B bail   ·   C camera';
    $('desktopHint').textContent=gamepad?'D-pad ↑   Courses   /   Y   Mode   /   A   Drop in':!touch?'C   Courses   /   M   Mode   /   Enter   Drop in':'';
  };
  function source(kind){
    if(kind==='pad'&&!gamepad){gamepad=true;layout()}
    if(kind!=='pad'&&gamepad){gamepad=false;layout()}
    if(kind==='touch'&&!touch){touch=true;layout()}
  }
  function release(e){
    if(joy===e.pointerId){
      joy=null;x=0;
      knob.style.transform='';
      stick.style.removeProperty('left');stick.style.removeProperty('right');stick.style.removeProperty('bottom');
      stick.classList.remove('down');
    }
    const k=held.get(e.pointerId);
    held.delete(e.pointerId);
    if(k&&!hit(k))document.querySelector('[data-hold='+k+']').classList.remove('down');
  }
  function reset(){
    for(const pointerId of [...held.keys(),joy])release({pointerId});
    keys.clear();pushTap=slideTap=false;x=buttonAxis=0;locked=true;
  }
  const move=e=>{
    // Roll one thumb between the two drive buttons without dropping
    // steering. Only switch inside the other target, never in the gap.
    const heldDrive=held.get(e.pointerId);
    if(heldDrive==='push'||heldDrive==='tuck'){
      const to=heldDrive==='push'?'tuck':'push';
      const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-hold]');
      if(target?.dataset.hold===to){
        held.set(e.pointerId,to);
        if(!hit(heldDrive))document.querySelector('[data-hold='+heldDrive+']').classList.remove('down');
        target.classList.add('down');
        if(to==='push')pushTap=true;
      }
      return;
    }
    if(joy!==e.pointerId)return;
    x=clamp((e.clientX-anchor)/prefs.travel,-1,1);
    knob.style.transform='translateX('+(x*56)+'%)';
  };
  pad.addEventListener('pointerdown',e=>{
    if(prefs.steering==='arrows'||joy!==null||crashed)return;
    e.preventDefault();source('touch');pad.setPointerCapture(e.pointerId);
    const box=stick.getBoundingClientRect(),zone=pad.getBoundingClientRect();
    joy=e.pointerId;stick.classList.add('down');
    if(prefs.steering==='floating'){
      anchor=e.clientX;
      const loc=clamp(anchor-zone.left,box.width*.45,zone.width-box.width*.45);
      stick.style.left=(loc-box.width/2)+'px';stick.style.right='auto';
      stick.style.bottom=clamp(zone.bottom-e.clientY-box.height/2,0,zone.height-box.height)+'px';
    }else anchor=box.left+box.width/2;
    move(e);
  });
  document.querySelectorAll('[data-hold]').forEach(el=>el.onpointerdown=e=>{
    e.stopPropagation();e.preventDefault();if(crashed)return;
    if(el.dataset.hold==='push')pushTap=true;
    if(el.dataset.hold==='slide')slideTap=true;
    source('touch');el.setPointerCapture(e.pointerId);held.set(e.pointerId,el.dataset.hold);el.classList.add('down');
  });
  window.addEventListener('pointermove',move);
  for(const event of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(event,release);
  window.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')source('touch')},true);
  function moveFilter(direction){
    if($('panel').dataset.screen!=='route')return false;
    command(direction>0?'filterNext':'filterPrev');
    return true;
  }
  function moveSelection(direction){
    const panel=$('panel');
    if(!['fall','finish','route','options','pause','lab','pin'].includes(panel.dataset.screen))return false;
    const buttons=[...$('content').querySelectorAll('button')];
    const i=buttons.indexOf(document.activeElement);
    const next=i<0?buttons.find(b=>b.classList.contains('on'))||buttons[0]:
      buttons[(i+direction+buttons.length)%buttons.length];
    next?.focus();
    return true;
  }
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(!$('shade').hidden){
      if(e.code==='Escape'&&!e.repeat)command('back');
      if(e.code==='ArrowLeft'&&moveFilter(-1)||e.code==='ArrowRight'&&moveFilter(1))e.preventDefault();
      if(e.code==='ArrowUp'&&moveSelection(-1)||e.code==='ArrowDown'&&moveSelection(1))e.preventDefault();
      if(e.repeat&&['Space','Enter'].includes(e.code))e.preventDefault();
      return;
    }
    if(mode==='play'&&e.code==='KeyB'){
      e.preventDefault();
      if(!crashed&&!e.repeat)command('bail');
      return;
    }
    if(mode==='menu'&&document.activeElement?.matches('button')&&['Enter','Space'].includes(e.code))return;
    const action=mode==='menu'?{ArrowLeft:'prev',ArrowRight:'next',Enter:'ride',Space:'ride',KeyM:'mode',KeyH:'help',KeyO:'setup',KeyT:'traffic',KeyL:'lab',KeyC:'route'}:
      {Escape:'pause',KeyP:'pause',KeyC:'camera',KeyR:'recover',Enter:'recover'};
    if(action[e.code]){
      e.preventDefault();if(!e.repeat)command(action[e.code]);return;
    }
    if(mode==='play'&&['KeyA','KeyD','KeyW','KeyE','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft'].includes(e.code)){
      if(e.code==='KeyE'&&!e.repeat)pushTap=true;
      if((e.code==='Space'||e.code==='ShiftLeft')&&!e.repeat&&!crashed)slideTap=true;
      e.preventDefault();source('keyboard');keys.add(e.code);
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  function sample(dt){
    let g;try{g=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected)}catch{}
    let axis=0,buttons=[];
    if(g){
      buttons=g.buttons.map(b=>b.pressed||b.value>.2);
      axis=g.axes[0]||0;
      if(buttons.some(Boolean)||Math.abs(axis)>.25)source('pad');
      if(!buttons.some(Boolean)&&Math.abs(axis)<.2)locked=false;
      const previous=prev;
      const edge=n=>buttons[n]&&!previous[n];
      prev=buttons;
      if(edge(9))command($('shade').hidden?(mode==='menu'?'ride':'pause'):'back');
      else if(!$('shade').hidden){
        if(edge(1))command('back');
        else if(edge(0))command('confirm');
        else if(edge(12)||edge(14)&&!moveFilter(-1))moveSelection(-1);
        else if(edge(13)||edge(15)&&!moveFilter(1))moveSelection(1);
      }
      else if(mode==='menu'){if(edge(12))command('route');if(edge(0))command('ride');if(edge(14))command('prev');if(edge(15))command('next');if(edge(3))command('mode');if(edge(2))command('traffic');if(edge(8))command('lab')}
      else if(crashed&&edge(0))command('recover');
      else if(mode==='play'&&!crashed&&edge(1))command('bail');
      else if(edge(3))command('camera');
      if(locked){buttons=[];axis=0}
    }else if(gamepad){prev=[];gamepad=false;layout()}
    const right=keys.has('KeyD')||keys.has('ArrowRight')||hit('right')||buttons[15];
    const left=keys.has('KeyA')||keys.has('ArrowLeft')||hit('left')||buttons[14];
    const target=(right?1:0)-(left?1:0);
    buttonAxis+=(target-buttonAxis)*(1-Math.exp(-dt*(target?8:13)));
    const raw=x||axis||buttonAxis;
    const t=clamp((Math.abs(raw)-prefs.dead)/(1-prefs.dead),0,1);
    const steer=clamp(Math.sign(raw)*Math.pow(t,prefs.curve)*prefs.sensitivity,-1,1);
    // A short tap may start and end between two animation frames.
    const push=!!(pushTap||hit('push')||keys.has('KeyE')||buttons[2]);
    const slide=!!(slideTap||hit('slide')||keys.has('Space')||keys.has('ShiftLeft')||buttons[0]);
    if(dt>0)pushTap=slideTap=false;
    return {steer,push,tuck:!!(hit('tuck')||keys.has('KeyW')||keys.has('ArrowUp')||buttons[7]),
      brake:!!(hit('brake')||keys.has('KeyS')||keys.has('ArrowDown')||buttons[6]),
      slide};
  }
  return {sample,layout,reset,set(m,fall=false){mode=m;crashed=fall;reset();layout()},
    rumble(force=.75,duration=220){if(!gamepad||!prefs.vibrate)return;
      try{Array.from(navigator.getGamepads()).find(g=>g)?.vibrationActuator?.playEffect('dual-rumble',{duration,strongMagnitude:force,weakMagnitude:force*.7})?.catch(()=>{})}catch{}}
  };
}

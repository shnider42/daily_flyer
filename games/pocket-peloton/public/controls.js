import {$} from './icons.js';
const clamp=(x,lo=-1,hi=1)=>Math.max(lo,Math.min(hi,x));
export function controls(prefs,command){
  let touch=navigator.maxTouchPoints>0||matchMedia('(pointer: coarse)').matches,usingPad=false;
  const keys=new Set(),held=new Map(),zone=$('pad'),stick=$('stick'),thumb=stick.querySelector('b');
  let joy=null,x=0,origin=0,prev=[],buttonState=[],axis=0;
  function layout(){
    const active=prefs.touch==='show'||(prefs.touch==='auto'&&touch&&!usingPad);
    $('hud').classList.toggle('touch',active);
    $('touch').hidden=!active;
    $('touch').classList.toggle('mirror',prefs.lefty);
    $('stick').hidden=prefs.steer==='arrows';
    $('arrows').hidden=!$('stick').hidden;
    const size=Math.max(43,Math.min((innerWidth/2-26)/2.27,innerHeight*.225,Math.min(innerWidth*.18,innerHeight*.18,99)*prefs.size));
    $('hud').style.setProperty('--alpha',prefs.opacity);
    $('hud').style.setProperty('--size',size+'px');
    $('hud').style.setProperty('--lift',(prefs.lift*innerHeight*.095)+'px');
    $('hint').textContent=active||!prefs.hints?'':usingPad?'Stick  Steer   ·   RT  Pedal   ·   LT  Brake   ·   A  Sprint   ·   X  Tuck   ·   B  Bail   ·   Y  Camera':'A / D  Steer   ·   W  Pedal   ·   S  Brake   ·   Space  Sprint   ·   Shift  Tuck   ·   B  Bail   ·   C  Camera';
    if(prefs.auto)$('hint').textContent=$('hint').textContent.replace('W  Pedal','Q  Coast').replace('RT  Pedal','LB  Coast');
    $('shortcut').textContent=active?'':usingPad?'D-pad  Stages    /    Y  Mode    /    A  Start':'← →   Stages     /     M   Mode     /     Enter   Start';
    document.querySelector('[data-hold=pedal]').lastChild.textContent=prefs.auto?'Coast':'Pedal';
  }
  function source(kind){
    const gamepad=kind==='pad',nowTouch=touch||kind==='touch';
    if(usingPad!==gamepad||touch!==nowTouch){touch=nowTouch;usingPad=gamepad;layout()}
  }
  function release(e){
    if(e.pointerId===joy){
      x=0;joy=null;thumb.style.transform='';stick.classList.remove('down');
    }
    const old=held.get(e.pointerId);
    held.delete(e.pointerId);
    if(old&&![...held.values()].includes(old))old.classList.remove('down');
  }
  function move(e){
    if(joy===e.pointerId){
      x=clamp((e.clientX-origin)/prefs.travel);
      thumb.style.transform='translateX('+x*72+'%)';
    }else if(held.has(e.pointerId)){
      const to=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-hold]');
      if(to&&held.get(e.pointerId)!==to){
        release(e);held.set(e.pointerId,to);to.classList.add('down');
      }
    }
  }
  zone.onpointerdown=e=>{
    if(joy!==null||prefs.steer==='arrows')return;
    e.preventDefault();source('touch');joy=e.pointerId;zone.setPointerCapture(joy);
    const box=stick.getBoundingClientRect();
    origin=prefs.steer==='floating'?e.clientX:box.x+box.width*.5;
    stick.classList.add('down');move(e);
  };
  for(const btn of document.querySelectorAll('[data-hold]'))btn.onpointerdown=e=>{
    e.stopPropagation();e.preventDefault();source('touch');btn.setPointerCapture(e.pointerId);
    held.set(e.pointerId,btn);btn.classList.add('down');
  };
  for(const name of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(name,release,true);
  document.addEventListener('pointermove',move);
  document.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')source('touch')},true);
  document.addEventListener('touchstart',e=>{
    if(e.cancelable&&e.target.closest('#pad,[data-hold]')&&!(window.visualViewport?.scale>1.01))e.preventDefault();
  },{capture:true,passive:false});
  document.addEventListener('dblclick',e=>{if(touch&&!e.target.closest('label,input,select'))e.preventDefault()});
  const hot={Escape:'pause',KeyP:'pause',KeyC:'cam',KeyB:'bail',KeyM:'mode',Enter:'ok',KeyR:'remount',ArrowLeft:'prev',ArrowRight:'next',Space:'space'};
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return;
    if(!$('shade').hidden&&e.code!=='Escape')return;
    if(e.code==='Enter'&&e.target.closest?.('button')&&!e.target.closest('[hidden]'))return;
    if(e.code.startsWith('Arrow')||e.code==='Space')e.preventDefault();
    if(!e.repeat){
      source('keys');keys.add(e.code);
      if(hot[e.code])command(hot[e.code]);
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));
  const active=(i)=>buttonState[i]?.value||0;
  function poll(){
    const pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean);
    if(!pad){axis=0;prev=[];buttonState=[];if(usingPad)source('keys');return}
    buttonState=pad.buttons;
    const raw=pad.axes[0]||0;
    axis=Math.sign(raw)*clamp((Math.abs(raw)-.12)/.88,0,1);
    if(axis||buttonState.some(b=>b.pressed))source('pad');
    const mapping={0:'accept',1:'bail',3:'cam',9:'pause',12:'up',13:'down',14:'prev',15:'next'};
    for(const i in mapping)if(active(i)>.5&&!prev[i])command(mapping[i]);
    prev=buttonState.map(b=>b.value>.5);
  }
  return {layout,poll,reset(){
    keys.clear();for(const pointerId of [...held.keys(),joy])release({pointerId});
  },read(){
    const holds=[...held.values()].map(el=>el.dataset.hold);
    const has=(code,...names)=>holds.includes(code)||names.some(k=>keys.has(k));
    const right=has('right','KeyD','ArrowRight')||active(15),left=has('left','KeyA','ArrowLeft')||active(14);
    const steer=clamp(x+axis+Number(right)-Number(left));
    const brake=has('brake','KeyS','ArrowDown')?1:active(6);
    const tuck=!!(has('tuck','ShiftLeft','ShiftRight')||active(2));
    const sprint=!!(has('sprint','Space')||active(0));
    const pedal=prefs.auto?Number(!has('pedal','KeyQ')&&!active(4)):has('pedal','KeyW','ArrowUp')?1:active(7);
    return {steer,brake,tuck,sprint,pedal:tuck||brake>.05?0:pedal};
  }};
}

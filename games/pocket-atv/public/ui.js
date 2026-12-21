import {railAt,railLength,trainAt} from './rail.js'
export const $=s=>document.querySelector(s)
const glyphs={
 fire:'M13 2q1 6 5 9l1-5q7 15-7 16Q1 22 4 11l3 3q0-6 6-12M9 21q-2-4 3-8 5 4 3 8',
 leave:'M12 5V2H4v20h8v-3M9 12h12l-5-5m5 5-5 5',
 pad:'M8 5h8q4 0 5 5l1 7q-1 5-6-1H8q-5 6-6 1l1-7q1-5 5-5M6 11h4M8 9v4m7-2h.1m2-2h.1',
 pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
 music:'M9 18V5l12-3v13M9 9l12-3M9 18a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0',
 help:'M2 12a10 10 0 1 0 20 0 10 10 0 0 0-20 0M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2.2m0 3v.1',
 settings:'M3 6h10m4 0h4M3 12h4m4 0h10M3 18h11m4 0h3M13 6a2 2 0 1 0 4 0 2 2 0 0 0-4 0M7 12a2 2 0 1 0 4 0 2 2 0 0 0-4 0M14 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
 flag:'M4 22V4q4-3 8 0t8 0v10q-4 3-8 0t-8 0',
 go:'m5 5 7 7-7 7m8-14 7 7-7 7',
 down:'m5 9 7 7 7-7',
 friends:'M4 8a4 4 0 1 0 8 0 4 4 0 0 0-8 0M1 20v-1q0-5 7-5t7 5v1M16 5a3.5 3.5 0 0 1 0 7m1 3q6 0 6 5',
 ride:'M3 14Q2 3 12 3t9 10l-1 6-9 2q-6-2-8-7ZM20 9l-11 1q0 5 5 5h6M3 13l4-1',
 camera:'M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 0-8 0 4 4 0 0 0 8 0',
 pause:'M8 5v14M16 5v14',
 arrow:'M12 2 3 20l9-4 9 4z',
 close:'M5 5l14 14M5 19 19 5',
 brake:'M3 6h18M3 12h18M3 18h18',
 gas:'m4 18 8-7 8 7M4 11l8-7 8 7',
 bolt:'M15 2 4 14h7l-2 8 11-13h-7z',
 pop:'M12 18V3M5 10l7-7 7 7M3 20h18',
 mine:'M3 19v-3l4-5h10l4 5v3zM9 11V8h6v3M12 2v2M4 5l2 2m14-2-2 2',
 style:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',
 free:'M12 2a10 10 0 1 0 .01 0M9 9l8-2-2 8-8 2z',
 back:'M20 12H4m7-7-7 7 7 7'
}
export function icons(root=document) {
  for(const el of root.querySelectorAll('[data-icon]')){
    const k=el.dataset.icon
    el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[k]+'" fill="'+(k==='arrow'||k==='bolt'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(k==='pause'?4:2.2)+'" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  }
}
export const control={steer:0,lean:0,gas:false,brake:false,action:false,boost:false,flick:false,look:null,clutch:false,trick1:false,trick2:false}
const held=new Map(), keys=new Set()
let activeId=null,orbit=null
const walking=()=>$('#play').classList.contains('onFoot')
const prone=()=>$('#play').classList.contains('fallen')
function lean(value){
  if(value>.48&&control.lean<=.48)control.flick=true
  control.lean=value
}
function center(){
  activeId=null;control.steer=control.lean=0
  $('#stick i').style.transform='';$('#stick').classList.remove('held')
}
function buttons(){
  const touched=new Set(held.values())
  if(touched.has('reverse')){touched.add('brake');touched.add('gas')}
  if(touched.has('rev')){touched.add('clutch');touched.add('gas')}
  for(const button of document.querySelectorAll('[data-key]')){
    const k=button.dataset.key
    control[k]=keys.has(k)||touched.has(k)
    button.classList.toggle('held',control[k])
  }
}
export function release(){
  orbit=null;control.flick=false;control.look=null
  keys.clear();held.clear();control.sprint=false;center();buttons()
}
export function controls(action,classic) {
  const zone=$('#steerZone'),stick=$('#stick')
  let x,y,r
  function move(e){
    if(e.pointerId!==activeId)return
    const dx=e.clientX-x,dy=e.clientY-y,len=Math.max(r,Math.hypot(dx,dy))
    const curve=n=>Math.sign(n)*Math.min(1,Math.pow(Math.max(0,Math.abs(n)-.075)/.85,1.23))
    control.steer=curve(dx/len)
    lean(curve(-dy/len))
    $('#stick i').style.transform='translate('+dx*r/len+'px,'+dy*r/len+'px)'
  }
  zone.onpointerdown=e=>{
    if(activeId!==null)return
    if(prone())action('up')
    activeId=e.pointerId;zone.setPointerCapture(activeId)
    const b=stick.getBoundingClientRect();r=b.width*.33
    x=b.x+b.width/2;y=b.y+b.height/2
    if(Math.hypot(e.clientX-x,e.clientY-y)>b.width*.56){x=e.clientX;y=e.clientY}
    stick.classList.add('held');move(e)
  }
  zone.onpointermove=move
  for(const b of document.querySelectorAll('[data-key]')){
    b.onpointerdown=e=>{
      if(prone()){action('up');return}
      if(walking()){
        const task={trick1:'jump',trick2:'dive',clutch:'service'}[b.dataset.key]
        if(task){action(task);return}
      }
      b.setPointerCapture(e.pointerId);held.set(e.pointerId,b.dataset.key);buttons()
    }
    // Slide between face buttons without lifting the throttle thumb.
    b.onpointermove=e=>{
      if(walking()||!classic()||!held.has(e.pointerId))return
      const k=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-key]:enabled')?.dataset.key
      if(!k||k===held.get(e.pointerId))return
      const origin=b.dataset.key
      held.set(e.pointerId,origin==='brake'&&k==='gas'?'reverse':origin==='clutch'&&k==='gas'?'rev':k)
      buttons()
    }
  }
  const play=$('#play')
  // A second thumb on Bail or a mine must work while Gas is still held.
  // Mobile browsers may suppress the click for secondary touches.
  for(const b of play.querySelectorAll('#pedals [data-act]')){
    b.onpointerdown=e=>{
      if(b.disabled||e.button!==0)return
      action(b.dataset.act,b)
    }
  }
  play.onpointerdown=e=>{
    if(e.target!==play||orbit)return
    if(prone()){action('up');return}
    if(!classic())return
    play.setPointerCapture(e.pointerId)
    orbit={id:e.pointerId,x:e.clientX,y:e.clientY,zoom:e.clientX>innerWidth*.82}
    control.look={thrill:!orbit.zoom}
  }
  play.onpointermove=e=>{
    if(orbit?.id!==e.pointerId)return
    const x=(e.clientX-orbit.x)/76,y=(e.clientY-orbit.y)/76
    control.look=control.clutch?{dolly:y}:orbit.zoom?{zoom:y}:Math.hypot(x,y)<.1?{thrill:true}:{x,y}
  }
  const end=e=>{
    if(e.pointerId===orbit?.id){orbit=null;control.look=null}
    if(e.type==='pointercancel'&&e.pointerId===activeId)control.flick=false
    if(e.pointerId===activeId)center()
    if(held.delete(e.pointerId))buttons()
  }
  for(const n of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(n,end,true)
  const classicKeys={ArrowUp:'forward',ArrowDown:'back',Space:'boost',ShiftLeft:'clutch',ShiftRight:'clutch',
    KeyZ:'trick1',KeyX:'trick2',KeyV:'rear',KeyF:'thrill',KeyI:'lookUp',KeyK:'lookDown',KeyJ:'lookLeft',KeyL:'lookRight',KeyU:'zoom'}
  const key=e=>{
    if(e.key==='Escape'&&e.type==='keydown'){action($('#overlay').hidden?'pause':'back');return}
    if(!$('#overlay').hidden||$('#play').hidden)return
    const trigger=({KeyB:'interact',KeyG:'arm',KeyT:'service'})[e.code]||(walking()&&({Space:'jump',KeyZ:'jump',KeyX:'dive'})[e.code])
    if(e.type==='keydown'&&!e.repeat&&prone()&&!trigger){action('up');e.preventDefault();return}
    if(trigger){
      e.preventDefault()
      if(e.type==='keydown'&&!e.repeat)action(trigger)
      if(e.type==='keydown')return
    }
    if(e.code==='ShiftLeft'||e.code==='ShiftRight')control.sprint=e.type==='keydown'&&walking()
    const k=((classic()||walking())&&classicKeys[e.code])||({KeyW:'gas',ArrowUp:'gas',KeyS:'brake',ArrowDown:'brake',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',Space:'action',ShiftLeft:'boost',KeyE:'forward',KeyQ:'back',KeyC:'camera',KeyM:'mine',KeyR:'reset'})[e.code]
    if(!k)return
    e.preventDefault()
    if(e.type==='keydown'){keys.add(k);if(!e.repeat&&['mine','camera','reset'].includes(k))action(k)}
    else keys.delete(k)
    if(activeId===null){control.steer=+keys.has('right')-keys.has('left');lean(+keys.has('forward')-keys.has('back'))}
    buttons()
    if(classic()&&!orbit){
      const x=+keys.has('lookRight')-keys.has('lookLeft'),y=+keys.has('lookDown')-keys.has('lookUp')
      const rear=keys.has('rear'),thrill=keys.has('thrill'),zoom=keys.has('zoom')
      control.look=x||y||rear||thrill?{x,y:control.clutch||zoom?0:y,zoom:zoom?y:0,dolly:control.clutch?y:0,rear,thrill}:null
    }
  }
  window.addEventListener('keydown',key);window.addEventListener('keyup',key)
  window.addEventListener('blur',release);window.addEventListener('resize',release)
  document.addEventListener('contextmenu',e=>{if(e.target.tagName!=='INPUT')e.preventDefault()})
  document.addEventListener('click',e=>{
    const b=e.target.closest('[data-act]')
    if(b&&(!b.closest('#pedals')||e.detail===0))action(b.dataset.act,b)
  })
}
export function map(canvas,w,players=[],me=null,next=-1,rings=[],cars=null) {
  if(w.open)return yardMap(canvas,w,players,me,cars)
  const c=canvas.getContext('2d'),mid=canvas.width/2,scale=mid/(me?460:407)
  c.clearRect(0,0,mid*2,mid*2)
  c.save();c.translate(mid,mid)
  if(me){
    c.beginPath();c.arc(0,0,mid-2,0,Math.PI*2);c.fillStyle='#08141dbb';c.fill()
  }
  c.beginPath()
  for(const p of w.route)c.lineTo(p.x*scale,p.z*scale)
  c.closePath();c.strokeStyle='#030d16aa';c.lineWidth=11;c.stroke();c.strokeStyle=me?'#fff9e8':'#ffde29';c.lineWidth=6;c.stroke()
  function marker(p,color,r){
    c.beginPath();c.arc(p.x*scale,p.z*scale,r,0,Math.PI*2)
    c.fillStyle=color;c.fill();c.strokeStyle='#0a161e';c.lineWidth=2;c.stroke()
  }
  for(const ring of rings)if(!ring.found)marker(ring,'#33ffef',5.4)
  if(next>=0)marker(w.gates[next],'#ffdc00',13)
  for(const p of players)if(p.s&&p.s!==me)marker(p.s.foot||p.s,p.color,8)
  if(me){
    if(me.foot){marker(me,"#ff9138",11);me=me.foot}
    c.translate(me.x*scale,me.z*scale);c.rotate(me.yaw)
    c.beginPath();c.moveTo(0,-18);c.lineTo(12,13);c.lineTo(0,7);c.lineTo(-12,13);c.closePath()
    c.fillStyle='#61eaff';c.fill();c.lineWidth=4;c.strokeStyle='#021821';c.stroke()
  }
  c.restore()
}

// A square map preserves the open corners outside the line. The gold train
// is driven by simulation time and never resampled against the local clock.
const line=Array.from({length:160},(_,i)=>railAt(i*railLength/160))
function yardMap(canvas,w,players,me,cars){
  const c=canvas.getContext('2d'),large=canvas.width>300
  const scale=112/w.limit
  c.save();c.scale(canvas.width/256,canvas.height/256)
  c.clearRect(0,0,256,256)
  c.translate(128,128)
  function dot(p,r,color){
    c.beginPath();c.arc(p.x*scale,p.z*scale,r,0,Math.PI*2)
    c.fillStyle=color;c.fill();c.strokeStyle='#07131e';c.lineWidth=large?1:2;c.stroke()
  }
  function pointer(p,color,size){
    c.save();c.translate(p.x*scale,p.z*scale);c.rotate(p.yaw)
    c.beginPath();c.moveTo(0,-size);c.lineTo(size*.76,size*.86);c.lineTo(0,size*.48);c.lineTo(-size*.76,size*.86);c.closePath()
    c.fillStyle=color;c.fill();c.lineWidth=size*.21;c.strokeStyle='#07131e';c.stroke();c.restore()
  }
  c.fillStyle=large?'#10252c':'#071b25d9'
  c.beginPath();c.roundRect(-126,-126,252,252,large?3:22);c.fill()
  c.strokeStyle='#b1d6e127';c.lineWidth=.75
  for(let x=-112;x<=112;x+=28){
    c.beginPath();c.moveTo(x,-112);c.lineTo(x,112);c.moveTo(-112,x);c.lineTo(112,x);c.stroke()
  }
  c.beginPath();for(const p of line)c.lineTo(p.x*scale,p.z*scale)
  c.closePath();c.strokeStyle=large?'#9aaeb0':'#e4eff0';c.lineWidth=large?3:5;c.stroke()
  if(large){
    c.setLineDash([1,2]);c.strokeStyle='#081b29';c.lineWidth=1.8;c.stroke();c.setLineDash([])
    c.fillStyle='#ff9256'
    for(const r of w.ramps){
      c.save();c.translate(r.x*scale,r.z*scale);c.rotate(r.yaw)
      c.beginPath();c.moveTo(0,-2.3);c.lineTo(1.75,1.3);c.lineTo(-1.75,1.3);c.fill();c.restore()
    }
  }
  for(const p of w.landmarks){
    dot(p,large?1.65:5.5,'#eff8d4')
    if(large){
      c.font='800 7.5px body, sans-serif'
      const x=p.x*scale,z=p.z*scale+9
      c.textAlign='center';c.lineWidth=2.5;c.strokeStyle='#0a212c';c.strokeText(p.name,x,z)
      c.fillStyle='#fafcf9';c.fillText(p.name,x,z)
    }
  }
  const train=cars||trainAt(6)
  for(const wagon of train.slice(1))dot(wagon,large?2.4:4.5,'#ffac2d')
  for(const p of players)if(p.s&&p.s!==me)dot(p.s.foot||p.s,large?4:8,p.color)
  if(me?.foot)dot(me,large?4:8,'#ff9138')
  if(me)pointer(me.foot||me,'#5eeaff',large?6.2:14)
  pointer(train[0],'#ffdb24',large?5.6:me?11:16)
  c.restore()
}

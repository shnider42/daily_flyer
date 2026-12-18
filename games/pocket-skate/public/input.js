import {clamp} from './parks.js'
import {arrows} from './tricks.js'
export const direction=(x,y)=>Math.round(Math.atan2(x,-y)*4/Math.PI+8)%8
export function motion(dx,dy,state){
 const d=Math.hypot(dx,dy)
 if(d>.27&&state.start===undefined){state.start=direction(dx,dy);state.x=dx;state.y=dy}
 if(d>.33&&state.start!==undefined){
   const current=direction(dx,dy)
   if(current!==state.start&&Math.hypot(dx-state.x,dy-state.y)>.43)state.swept=true
   state.pose=current
 }
 if(d<.18&&state.start!==undefined)state.swept=true
 if(state.swept && (state.start===0||state.start===4))state.group=state.start===4?1:2
}
const keyArrows=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
const activeKeys=['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyF','KeyR','KeyX','Space','KeyC','KeyT','KeyM',...keyArrows]
const get=id=>document.getElementById(id)
const dead=(n=0)=>Math.abs(n)<.16?0:Math.sign(n)*clamp((Math.abs(n)-.16)/.78)
export function controls(api){
 const touches={},keys=new Set()
 let steerX=0,steerY=0,cmd=null,gpCmd=null,prev=[],select='keys'
 const use=type=>{
   if(select===type)return
   select=type;get('app').classList.toggle('touch',type==='touch');api.mode(type)
 }
 const game=()=>api.active()
 const clearStick=el=>{
   for(const c of el.querySelectorAll('i,b'))c.style.transform=''
   el.classList.remove('active')
 }
 function bind(id,group){
   const el=get(id)
   function move(e){
     const s=touches[id]
     if(!s||s.pointer!==e.pointerId)return
     const x=(e.clientX-s.x0)/s.r,y=(e.clientY-s.y0)/s.r,d=Math.max(1,Math.hypot(x,y))
     if(group<0){
       steerX=dead(x/d);steerY=dead(y/d)
     }else{
       motion(x,y,s)
       if(group===0){
         const label=s.group===1?'Scoop':s.group===2?'Nose':arrows[s.pose]
         get('flick').querySelector('b').textContent=s.start===undefined?'Ollie':label
       }
     }
     for(const c of el.querySelectorAll('i,b'))c.style.transform='translate('+x/d*s.r*.64+'px,'+y/d*s.r*.64+'px)'
   }
   el.addEventListener('pointermove',move)
   el.addEventListener('pointerdown',e=>{
     if(!game()||touches[id])return
     use('touch');e.preventDefault();el.setPointerCapture(e.pointerId)
     const b=el.getBoundingClientRect()
     touches[id]={pointer:e.pointerId,x0:group===-1?b.x+b.width/2:e.clientX,y0:group===-1?b.y+b.height/2:e.clientY,r:Math.max(30,b.width*.37),group,pose:0}
     el.classList.add('active');move(e)
   })
   function release(e){
     const s=touches[id]
     if(!s||s.pointer!==e.pointerId)return
     if(group===-1)steerX=steerY=0
     else if(game()&&e.type==='pointerup'){
       move(e)
       api.trick(group||s.group,s.pose)
     }
     delete touches[id];clearStick(el);get('flick').querySelector('b').textContent='Ollie'
   }
   for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,release)
 }
 bind('steer',-1);bind('flick',0);bind('railPad',5);bind('manualPad',6)
 get('turnPad').onclick=api.turn
 const group=()=>keys.has('KeyR')?5:keys.has('KeyF')?6:keys.has('KeyE')?1:keys.has('KeyQ')?2:0
 window.addEventListener('keydown',e=>{
   if(e.repeat){if(game())e.preventDefault();return}
   if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();api.pause();return}
   if(!game()){
     if(['Enter','Space'].includes(e.code)&&!get('modal').open&&document.activeElement===document.body){e.preventDefault();api.start()}
     return
   }
   if(!activeKeys.includes(e.code))return
   e.preventDefault();use('keys')
   keys.add(e.code)
   if(e.code==='KeyC')api.camera()
   if(e.code==='KeyX')api.turn()
   if(e.code==='KeyT')api.retry()
   if(e.code==='KeyM')api.marker()
   if(['Space','KeyR','KeyF',...keyArrows].includes(e.code)){
     const x=Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft'))
     const y=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'))
     cmd={group:group(),pose:x||y?direction(x,y):0}
   }
 })
 window.addEventListener('keyup',e=>{
   if(!keys.has(e.code))return
   keys.delete(e.code)
   if(!game())return
   if(cmd&&[...keyArrows,'KeyF','KeyR','Space'].includes(e.code)&&!keyArrows.some(k=>keys.has(k))&&!keys.has('Space')){
      api.trick(cmd.group,cmd.pose);cmd=null
   }
 })
 function poll(){
   const input={
    turn:steerX||Number(keys.has('KeyD'))-Number(keys.has('KeyA')),
    push:keys.has('KeyW')?1:touches.steer && steerY<.2?Math.max(.76,-steerY):0,
    brake:keys.has('KeyS')?1:Math.max(0,steerY),
    charge:!!(touches.flick||cmd&&cmd.group<3)
   }
   let gp
   try{gp=Array.from(navigator.getGamepads?.()||[]).find(Boolean)}catch{}
   if(!gp){prev=[];gpCmd=null;return input}
   const b=gp.buttons.map(t=>t.pressed),down=i=>b[i]&&!prev[i],up=i=>!b[i]&&prev[i]
   if(b.some(Boolean)||gp.axes.some(n=>Math.abs(n)>.32))use('gamepad')
   if(down(9)||down(1)&&get('modal').open)api.pause()
   else if(!game()){
     if(down(0))api.confirm()
     if(down(14))api.change(-1)
     if(down(15))api.change(1)
     if(down(4))api.change(-2)
     if(down(5))api.change(2)
   }else{
     input.turn=dead(gp.axes[0])||input.turn
     input.push=Math.max(input.push,-dead(gp.axes[1]),b[2]?1:0)
     input.brake=Math.max(input.brake,dead(gp.axes[1]))
     const x=gp.axes[2]||0,y=gp.axes[3]||0,r=Math.hypot(x,y)
     if(down(3))api.camera()
     if(down(1))api.turn()
     if(down(8))api.retry()
     if(down(13))api.marker()
     if(!gpCmd&&(r>.65||down(0)||down(4)||down(5)))gpCmd={group:0,pose:0}
     if(gpCmd){
       if(r>.55)gpCmd.pose=direction(x,y)
       if(b[5])gpCmd.group=5
       else if(b[4])gpCmd.group=6
       else if(b[7])gpCmd.group=1
       else if(b[6])gpCmd.group=2
       input.charge||=gpCmd.group<3
       if(r<.38&&!b[0]&&!b[4]&&!b[5]){
         api.trick(gpCmd.group,gpCmd.pose);gpCmd=null
       }
     }
   }
   prev=b;return input
 }
 const clear=()=>{
   for(const id in touches){clearStick(get(id));delete touches[id]}
   steerX=steerY=0;cmd=gpCmd=null;keys.clear()
   get('flick').querySelector('b').textContent='Ollie'
 }
 if(navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches)use('touch')
 else api.mode('keys')
 document.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')use('touch')},true)
 window.addEventListener('contextmenu',e=>e.preventDefault())
 return {poll,clear,switchMode:use}
}

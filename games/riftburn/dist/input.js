const by=id=>document.getElementById(id),clamp=(v,a=-1,b=1)=>Math.min(b,Math.max(a,v))
export class Input {
 constructor(host){
   Object.assign(this,host)
   this.keys=new Set();this.touches=new Map();this.lastPad=[]
   this.touch=matchMedia('(pointer:coarse)').matches||new URLSearchParams(location.search).has('touch')
   this.reset()
   const canvas=by('hud')
   addEventListener('keydown',e=>{
     if(this.playing()){
       e.preventDefault()
       if(!e.repeat){
        if(e.code==='Escape'||e.code==='KeyP')return this.pause()
        if(e.code==='KeyV')return this.cycle()
        if(e.code==='KeyM')return this.mute()
        if(e.code==='KeyF')return this.auto()
       }
       this.keys.add(e.code)
     }else if(e.code==='Escape'){e.preventDefault();this.back()}
     else if(!['INPUT','BUTTON'].includes(document.activeElement.tagName)){
       if(e.code==='Enter'||e.code==='Space'){e.preventDefault();this.activate()}
       else if(e.code==='ArrowDown'||e.code==='ArrowUp'){e.preventDefault();this.navigate(e.code==='ArrowUp'?-1:1)}
     }else if(document.activeElement.tagName==='BUTTON'&&(e.code==='ArrowUp'||e.code==='ArrowDown')){
       e.preventDefault();this.navigate(e.code==='ArrowDown'?1:-1)
     }
   })
   addEventListener('keyup',e=>this.keys.delete(e.code))
   canvas.addEventListener('contextmenu',e=>e.preventDefault())
   const measure=e=>({x:e.clientX,y:e.clientY})
   canvas.addEventListener('pointerdown',e=>{
     if(!this.playing())return
     e.preventDefault()
     canvas.setPointerCapture(e.pointerId)
     if(e.pointerType==='mouse'){
       this.mouse=e.buttons
       this.touches.set(e.pointerId,{...measure(e),kind:'aim'})
       if(document.pointerLockElement!==canvas&&canvas.requestPointerLock){
         try{canvas.requestPointerLock()?.catch(()=>{})}catch{}
       }
     }else{
       this.touch=true;by('game').classList.add('touch')
       const move=e.clientX<innerWidth*.41&&![...this.touches.values()].some(t=>t.kind==='move')
       this.touches.set(e.pointerId,{...measure(e),kind:move?'move':'aim'})
       if(move){const el=by('stick');el.style.left=e.clientX-el.offsetWidth*.5+'px';el.style.top=e.clientY-el.offsetHeight*.5+'px'}
     }
   })
   document.addEventListener('mousedown',e=>{if(this.playing()&&document.pointerLockElement===canvas)this.mouse=e.buttons})
   document.addEventListener('mouseup',e=>this.mouse=e.buttons)
   document.addEventListener('pointermove',e=>{
     if(!this.playing())return
     const point=this.touches.get(e.pointerId)
     if(e.pointerType==='mouse'&&document.pointerLockElement===canvas){
       this.mouse=e.buttons;this.dx+=clamp(e.movementX,-120,120)*.0026;this.dy-=clamp(e.movementY,-120,120)*.0026
     }else if(point?.kind==='aim'){
       const k=e.pointerType==='mouse'?.0031:Math.min(.009,4.1/innerWidth)
       this.dx+=(e.clientX-point.x)*k;this.dy-=(e.clientY-point.y)*k
       Object.assign(point,measure(e))
     }else if(point?.kind==='move'){
       const size=by('stick').offsetWidth*.39,dx=e.clientX-point.x,dy=e.clientY-point.y,h=Math.max(Math.hypot(dx,dy),size)
       this.x=dx/h;this.y=-dy/h
       by('stick').firstElementChild.style.transform='translate('+size*this.x+'px,'+(-size*this.y)+'px)'
     }
   })
   const release=e=>{
     if(e.pointerType==='mouse')this.mouse=e.buttons
     const p=this.touches.get(e.pointerId)
     if(p?.kind==='move')this.center()
     if(p?.btn){this.keys.delete(p.btn.dataset.hold);p.btn.classList.remove('down')}
     this.touches.delete(e.pointerId)
   }
   for(const ev of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(ev,release)
   for(const btn of document.querySelectorAll('[data-hold]')){
     btn.onpointerdown=e=>{
       e.preventDefault()
       if(!this.playing())return
       btn.setPointerCapture(e.pointerId);btn.classList.add('down')
       this.keys.add(btn.dataset.hold);this.touches.set(e.pointerId,{btn})
     }
   }
   document.addEventListener('pointerlockchange',()=>{
     if(!document.pointerLockElement&&this.playing())this.pause()
   })
   document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false})
   addEventListener('blur',()=>{if(this.playing())this.pause();this.reset()})
 }
 center(){this.x=this.y=0;by('stick').removeAttribute('style');by('stick').firstElementChild.style.transform=''}
 reset(){
   this.mouse=this.dx=this.dy=0;this.keys.clear();this.touches.clear();this.center()
   for(const el of document.querySelectorAll('[data-hold]'))el.classList.remove('down')
   if(document.pointerLockElement)document.exitPointerLock()
 }
 poll(){
   let pad=null
   try{pad=Array.from(navigator.getGamepads?.()||[]).find(Boolean)}catch{}
   const k=code=>Number(this.keys.has(code))
   const down=i=>!!pad?.buttons[i]?.pressed
   const press=i=>down(i)&&!this.lastPad[i]
   const axis=i=>{const a=pad?.axes[i]||0;return Math.sign(a)*Math.max(0,(Math.abs(a)-.15)/.85)}
   const controls={drive:clamp(this.y+k('KeyW')-k('KeyS')-axis(1)),slide:clamp(this.x+k('KeyD')-k('KeyA')+axis(0)),
     turn:clamp(k('ArrowRight')-k('ArrowLeft')+axis(2)),tilt:clamp(k('ArrowUp')-k('ArrowDown')-axis(3)),
     dx:this.dx*this.options.sens,dy:this.dy*this.options.sens,
     nav:k('KeyG')||down(10),lift:k('KeyR')-k('KeyC')+down(5)-down(4),level:k('KeyZ')||down(11),
     fire:this.mouse&1||k('Space')||down(7),missile:this.mouse&2||k('KeyE')||down(6),
     roll:k('KeyQ')||down(1),boost:k('ShiftLeft')||k('ShiftRight')||down(0),
     auto:this.options.auto||(this.touch&&this.options.touchfire),pad:!!pad}
   this.dx=this.dy=0
   if(pad){
     let action
     if(this.playing()){
       if(press(9))action=this.pause
       else if(press(3))action=this.cycle
       else if(press(2))action=this.auto
     }else{
       if(press(12)||press(13))action=()=>this.navigate(down(12)?-1:1)
       if(press(0)||press(9))action=this.activate
       if(press(1))action=this.back
       if((press(14)||press(15))&&document.activeElement.type==='range'){
         const r=document.activeElement;r.valueAsNumber+=Number(r.step)*(press(14)?-1:1);r.dispatchEvent(new Event('input'))
       }
     }
     this.lastPad=pad.buttons.map(b=>b.pressed)
     if(action)action()
   }
   return controls
 }
}

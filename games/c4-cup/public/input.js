const $=id=>document.getElementById(id);
const raceKeys={KeyG:'exit',KeyB:'bike',KeyN:'turns',KeyT:'quick',KeyF:'service',KeyE:'up',KeyQ:'down',KeyC:'cam',KeyR:'reset',KeyP:'pause',Escape:'pause'};
const menuKeys={KeyG:'scout',KeyL:'lab',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',KeyQ:'prev',KeyE:'next',KeyO:'online',KeyM:'mode',Enter:'accept'};
const driving=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD','Space','KeyV','ShiftLeft','ShiftRight'];
const racePad={12:'exit',15:'bike',14:'turns',0:'handbrake',1:'up',2:'down',3:'cam',5:'service',8:'reset',13:'quick',9:'pause'};
const menuPad={10:'scout',8:'lab',0:'accept',1:'back',3:'mode',2:'online',4:'prev',5:'next',9:'pause',12:'up',13:'down',14:'left',15:'right'};

export class Input {
 constructor(action,state,outside=()=>false){
  this.outside=outside;this.action=action;this.state=state;this.previous=[];this.pad=null;this.clear();
  window.addEventListener('keydown',e=>{
   if(e.metaKey||e.ctrlKey||e.altKey)return;
   const race=state()==='race',menu=state()==='menu';
   if(state()==='guidebook'&&['Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
    if(e.code==='Enter'&&e.target.tagName==='BUTTON')return;
    e.preventDefault();action(menuKeys[e.code]);return
   }
   if(!race&&!menu)return;
   const rider=race&&this.outside();
   const key=rider&&e.code==='KeyE'?'ebike':rider&&e.code==='KeyX'?'bail':(race?raceKeys:menuKeys)[e.code];
   if(menu&&['SELECT','INPUT'].includes(e.target?.tagName))return;
   if(menu&&e.code==='Enter'&&e.target.tagName==='BUTTON')return;
   if(!key&&!(race&&driving.includes(e.code)))return;
   e.preventDefault();if(e.repeat)return;
   this.keys.add(e.code);if(key)action(key)
  });
  window.addEventListener('keyup',e=>this.keys.delete(e.code));
  window.addEventListener('blur',()=>this.clear());
  window.addEventListener('gamepaddisconnected',()=>{if(this.pad&&state()==='race')action('pause');this.pad=null});
  const stick=$('steer'),nub=$('stick'),ring=$('ring');
  const move=e=>{
   if(this.pointer!==e.pointerId)return;
   const box=ring.getBoundingClientRect(),r=box.width*.38;
   let x=Math.min(1,Math.max(-1,(e.clientX-box.left-box.width/2)/r));
   this.steer=Math.sign(x)*Math.pow(Math.max(0,Math.abs(x)-.055)/.945,1.3);
   nub.style.transform='translateX('+(x*r*.92)+'px)';
  };
  stick.onpointerdown=e=>{if(this.pointer!=null)return;e.preventDefault();stick.setPointerCapture(e.pointerId);this.pointer=e.pointerId;move(e)};
  stick.onpointermove=move;
  const end=e=>{if(this.pointer===e.pointerId){this.pointer=null;this.steer=0;nub.style.transform=''}};
  stick.onpointerup=end;stick.onpointercancel=end;stick.onlostpointercapture=end;
  for(let button of document.querySelectorAll('[data-input]')){
   const k=button.dataset.input;
   button.onpointerdown=e=>{
    e.preventDefault();button.setPointerCapture(e.pointerId);
    this.held.set(e.pointerId,k);button.classList.add('held');
    if(k==='up'||k==='down')action(k);
   };
   const up=e=>{this.held.delete(e.pointerId);if(!Array.from(this.held.values()).includes(k))button.classList.remove('held')};
   button.onlostpointercapture=up;button.onpointercancel=up;button.onpointerup=up
  }
  document.oncontextmenu=e=>{if(state()==='race')e.preventDefault()};
  for(let type of ['gesturestart','gesturechange','gestureend'])document.addEventListener(type,e=>e.preventDefault(),{passive:false});
 }
 clear(){
  this.keys=new Set();this.steer=0;this.pointer=null;this.held=new Map();
  $('stick').style.transform='';document.querySelectorAll('.held').forEach(x=>x.classList.remove('held'))
 }
 poll(){
  try{this.pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p&&p.connected)}catch{this.pad=null}
  if(!this.pad){this.previous=[];return}
  const buttons=this.pad.buttons.map(b=>b.pressed),map=this.state()==='race'?racePad:menuPad;
  for(let k in map)if(buttons[k]&&!this.previous[k]){const rider=map===racePad&&this.outside();
   this.action(rider&&k==='1'?'bail':rider&&k==='5'?'ebike':map[k]);break}
  this.previous=buttons
 }
 read(){
  const is=(a,b)=>this.keys.has(a)||this.keys.has(b);
  const active=Array.from(this.held.values()),button=k=>this.pad?.buttons[k]?.value||0;
  let axis=this.pad?.axes[0]||0;
  axis=Math.sign(axis)*Math.max(0,(Math.abs(axis)-.12)/.88);
  return {steer:this.steer||Number(is('KeyD','ArrowRight'))-Number(is('KeyA','ArrowLeft'))||axis,
   gas:is('KeyW','ArrowUp')||active.includes('gas')?1:button(7),
   brake:is('KeyS','ArrowDown')||active.includes('brake')?1:button(6),
   handbrake:this.keys.has('Space')||active.includes('handbrake')||button(0)>.3,
   tuck:is('ShiftLeft','ShiftRight')||active.includes('tuck')||button(2)>.3,
   back:this.keys.has('KeyV')||button(4)>.3}
 }
 vibrate(s){
  try{this.pad?.vibrationActuator?.playEffect('dual-rumble',{duration:80+140*s,strongMagnitude:s,weakMagnitude:.5*s})?.catch(()=>{})}catch{}
 }
}

import {guide,prizeNote} from './guide.js';
import {outings} from './outing.js';
import {shape,coats,stats,marks,regions} from './progression.js';
import {course} from './arena.js';
import {makeStadium} from './stadium.js';
import * as T from 'three';
import {makeGrove,sky,bake,put,shadow,inPond} from './world.js';
import {makePet,makeEgg} from './pets.js';
import * as props from './props.js';
const $=id=>document.getElementById(id);
const {PI,sin,cos,max,min,abs,hypot}=Math, tau=2*PI,clamp=(x,l=0,h=1)=>max(l,min(x,h));
const scene=new T.Scene(),cam=new T.PerspectiveCamera(43,1,.07,130);
const W=() => innerWidth,H=() => innerHeight;
let gl;
try{gl=new T.WebGLRenderer({canvas:$('view'),antialias:true,alpha:false,powerPreference:'high-performance'})}catch{
 $('error').hidden=false;$('error').textContent='Pocket Grove needs WebGL 2. Try Safari or Chrome with hardware acceleration enabled.';throw new Error('WebGL unavailable');
}
gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;gl.shadowMap.autoUpdate=false;gl.shadowMap.needsUpdate=true;
const sunshine=new T.DirectionalLight(0xfff6e2,2.1),hemi=new T.HemisphereLight(0xf4faff,0x9985a8,1.85);
sunshine.position.set(-7,12,9);sunshine.castShadow=true;
Object.assign(sunshine.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.3,far:46});
sunshine.shadow.mapSize.set(1024,1024);sunshine.shadow.normalBias=.024;sunshine.shadow.bias=-.00033;
scene.add(hemi,sunshine);scene.fog=new T.FogExp2(0x9ed2ff,.033);
const land=put(scene,new T.Group()),track=put(scene,new T.Group());track.visible=false;
const exhibition=put(scene,new T.Group());
const stadiumTick=makeStadium(exhibition);
let arenaTick;
const skyTick=sky(scene),landTick=makeGrove(land);
const models=[0,1,2,3].map(i=>{let m=makePet(i);scene.add(m.root);m.shade=shadow(scene,1);m.root.visible=m.shade.visible=i<2;return m});
const eggs=[0,1].map(i=>{let e=put(land,makeEgg(i),i*2-1,.09,3.2);e.visible=false;return e});
let mode='title',clock=0,prev=performance.now(),position=new T.Vector3(),look=new T.Vector3();
function resize(){
 gl.setPixelRatio(min(devicePixelRatio,1.22,Math.sqrt(510000/(W()*H()))));gl.setSize(W(),H(),false);
 cam.aspect=W()/H();cam.updateProjectionMatrix()
}
addEventListener('resize',resize);resize();
function titleScreen(t,dt){
 const narrow=clamp((1.13-cam.aspect)/.68),dist=max(5.34,4.22/cam.aspect);
 cam.position.set(.17*sin(t*.38),1.45+narrow*.61,dist);
 cam.lookAt(0,1.18+narrow*.16,0);
 stadiumTick(t,cam.aspect);
 for(let i=0;i<2;i++){
  const {root,shade,update}=models[i],sign=i*2-1;
  const x=sign*(1.04-.315*narrow),z=i?-.05:.08,scale=(i?1.055:1.17)-.12*narrow;
  root.position.set(x,0,z);shade.position.set(x,.024,z);shade.material.opacity=.72;shade.scale.setScalar(scale*1.08);
  root.scale.setScalar(scale);root.rotation.set(0,-sign*(.5-.15*narrow)+.075*sin(t*1.35+i*4),0);
  update(t,dt,(t+i*3.63)%9>8.25?'happy':'idle',0,.69);
 }
}
import {icon,petIcon} from './icons.js';
import {fresh,loadGarden,traits,cap,growth,dayOf,tend,care,raceFor,cheer,raceStep,results,award,jumps} from './logic.js';
const KEY='dfe.pocketGrove.v1';
let state=fresh(),writable=true;
try{state=loadGarden(localStorage.getItem(KEY))}catch{writable=false}
function save(){
 if(!writable)return;
 try{localStorage.setItem(KEY,JSON.stringify(state))}catch{writable=false;note('Saving is unavailable in this browser.')}
}
const pet=()=>state.pets[state.selected],esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tune=$('tune');
let toastTimer=0,startedAudio=false;
function note(s,seconds=2.8){
 $('toast').textContent=s;$('toast').hidden=!s;toastTimer=seconds;
}
function music(){
 tune.volume=state.volume;
 if(state.music&&startedAudio&&!document.hidden)tune.play().catch(()=>{});else tune.pause();
 $('music').innerHTML=icon(state.music?'music':'mute');
 $('music').setAttribute('aria-pressed',state.music);
}
function toggleMusic(){state.music=!state.music;startedAudio=true;music();save()}
$('music').onclick=toggleMusic;music();
$('settings').innerHTML=icon('gear');$('settings').onclick=options;
$('exitRace').innerHTML=icon('pause');$('exitRace').onclick=options;
$('start').innerHTML=icon('play')+(state.pets.some(p=>p.born)?'Continue':'Press Start');$('start').disabled=false;
const nests=[0,1].map(i=>put(land,bake(props.nest(i),false),i*2-1,0,3.2));
const ball=put(land,bake(props.ball(),false),2.31,.33,1.57),board=put(land,bake(props.board(),false),-2.52,0,1.7,1,1.13);
const ballShade=shadow(land,.42),boardShade=shadow(land,.77),morsel=bake(props.berry(),false);
const snack=[morsel,morsel.clone()];snack.forEach(q=>land.add(q));
const hoop=new T.Mesh(new T.RingGeometry(.65,.71,42),new T.MeshBasicMaterial({color:0xfffead,side:T.DoubleSide,transparent:true,opacity:.89,depthWrite:false}));
hoop.rotation.x=-PI/2;land.add(hoop);
const effects=[],puff=new T.OctahedronGeometry(.066),tints=[0xff6477,0xffdd45,0xf6fff9,0xff9dcc,0x6dcbff].map(color=>new T.MeshBasicMaterial({color}));
function burst(x,y,z,count=20){
 for(let j=0;j<count;j++){
  const b=put(scene,new T.Mesh(puff,tints[j%tints.length]),x,y,z);
  effects.push({b,dx:(Math.random()-.5)*3,dy:Math.random()*2.6+1.3,dz:(Math.random()-.5)*3,life:1});
 }
}
function particles(dt){
 for(let j=effects.length-1;j>=0;j--){let e=effects[j],b=e.b;e.life-=dt*1.15;b.position.x+=dt*e.dx;b.position.z+=dt*e.dz;b.position.y+=dt*e.dy;e.dy-=dt*6;
  b.scale.set(e.life,e.life*1.8,e.life);b.rotation.z+=dt*6;
  if(e.life<=0){scene.remove(b);effects.splice(j,1)}
 }
}
let yaw=0,pitch=.295,focus=new T.Vector3(0,.61,3.2),night=0,follow=false,modal='',canClose=true,race=null,prepared=false,lastSave=0,fruitCD=0;
const data=state.pets.map((p,i)=>({pose:'idle',angle:0,time:0,dur:0,action:'',wait:6+3*i,dest:null,tag:document.createElement('button'),speed:0,step:0,air:0,free:0}));
const slot=()=>data[state.selected];
data.forEach((a,i)=>{a.tag.className='tag';a.tag.onclick=()=>{if(!state.pets[i].born)hatch(i);else if(state.selected!==i)select(i);else profile()};$('float').append(a.tag)});
let keys={},stick=[0,0],axis=[0,0],padLook=[0,0],padWas=[],padIndex=0;
let touch='ontouchstart'in window||navigator.maxTouchPoints>0;
function touchMode(){document.body.classList.toggle('touch',touch&&pet().born)}
function resetInput(){
 keys={};stick=[0,0];axis=[0,0];padLook=[0,0];pointers.clear();joy=null;$('stick').firstChild.style.transform='';pointer=null
}
let pointer=null;
const petTrait=i=>traits[state.pets[i].species];
const appearances=[];
function refresh(){
 for(let i=0;i<2;i++){
  const p=state.pets[i],look=shape(p),{species,color,pattern,parts,prize}=p;
  const key=[p.uid,species,color,pattern,parts.ears,parts.feet,parts.tail,prize,look.focus,look.tier,look.alignment].join('/');
  if(appearances[i]?.key===key)continue;
  const old=models[i],model=makePet(i,{...p,...look});
  model.root.traverse(n=>n.castShadow=false);
  model.root.visible=old.root.visible;
  model.root.position.copy(old.root.position);model.root.rotation.copy(old.root.rotation);model.root.scale.copy(old.root.scale);
  model.shade=old.shade;
  scene.remove(old.root);old.dispose();scene.add(model.root);models[i]=model;
  if(appearances[i]?.color!==color){
   land.remove(eggs[i]);eggs[i].traverse(n=>n.geometry?.dispose());
   eggs[i]=put(land,makeEgg(color),i*2-1,.09,3.2);
   eggs[i].traverse(n=>n.castShadow=false);eggs[i].visible=false;
  }
  const before=appearances[i];
  if(before&&p.uid===before.uid&&look.tier&&(look.tier!==before.tier||look.focus!==before.focus)&&!modal&&mode==='garden'){
   burst(p.x,1,p.z,26);note(p.name+' · '+marks[look.focus]+' '+(look.tier===2?'II':'I')+'!',3.5);
  }
  appearances[i]={key,color,uid:p.uid,...look};
 }
}
refresh();
// Draw a snapshot of the outfit with the game's renderer. No extra WebGL
// context or continuous render pass is needed while browsing a menu.
let backView=false;
function preview(side,parts=pet().parts){
 const dest=$('portrait');if(!dest)return;
 backView=side===undefined?!backView:!!side;
 const room=new T.Scene(),camera=new T.OrthographicCamera(-1.31,1.31,1.18,-1.18,.01,20);
 room.background=new T.Color(0xbce7ff);
 const model=makePet(state.selected,{...pet(),...shape(pet()),parts});
 model.update(1,1/30,'idle',0,growth(pet()));
 model.root.rotation.y=backView?2.58:-.35;
 room.add(model.root,new T.HemisphereLight(0xfffaff,0x99a0cf,1.96));
 const lamp=new T.DirectionalLight(0xfff7ed,2.12);
 lamp.position.set(-3,6,5);room.add(lamp);
 camera.position.set(0,1.64,5);camera.lookAt(0,.95,0);
 const width=min(380,canvas.width,canvas.height*380/340),height=Math.round(width*340/380);
 const ratio=gl.getPixelRatio();
 gl.setViewport(0,0,width/ratio,height/ratio);gl.render(room,camera);
 dest.getContext('2d').drawImage(canvas,0,canvas.height-height,width,height,0,0,dest.width,dest.height);
 gl.setViewport(0,0,W(),H());model.dispose();gl.render(scene,cam);
}
function resetSlot(i){
 for(let j=0;j<2;j++){stop(j);snack[j].visible=false}
 data[i].angle=yaw;data[i].fall=false;refresh();follow=true;
}
let oldCamera;
function begin(index,timed=false){
 if(!pet().born)return;
 for(let j=0;j<2;j++){stop(j);snack[j].visible=false}
 if(mode!=='trail')oldCamera={yaw,pitch};
 mode='trail';yaw=0;pitch=.62;resetInput();
 land.visible=false;$('float').hidden=$('petList').hidden=$('extras').hidden=true;
 touchMode();refresh();trip.begin(index,timed)
}
function home(){
 trip.end();mode='garden';yaw=oldCamera.yaw;pitch=oldCamera.pitch;
 $('float').hidden=$('petList').hidden=$('extras').hidden=false;
 resetInput();refresh();returnHome();gardenTick(0);
}
const pages=guide({state,pet,esc,panel,opt:(...a)=>opt(...a),primary:(...a)=>primary(...a),save,hud,close,note,begin,preview,refresh,brook:racePanel,profile,home,resetSlot});
const trip=outings({scene,cam,gl,state,pet,models,project,burst,note,meet:pages.encounter,save,panel,primary:(...a)=>primary(...a),refresh});
const actionButton=(id,ico,text)=>'<button data-act="'+id+'">'+icon(ico)+text+'</button>';
function updateHud(){
 const n=dayOf(state),dark=night>.5;
 if($('day').dataset.n!==n+''+dark){$('day').innerHTML=icon(dark?'moon':'sun')+'Day '+n;$('day').dataset.n=n+''+dark}
 if($('berries').dataset.n!==String(state.berries)){$('berries').innerHTML=icon('berry')+state.berries;$('berries').dataset.n=String(state.berries)}
}
function hud(){
 touchMode();updateHud();
 $('bar').innerHTML=pet().born?[['pet','pet','Pet'],['feed','berry','Feed'],['toys','game','Play'],['profile','book','Journal'],['map','map','Explore']].map(x=>actionButton(...x)).join(''):actionButton('hatch',petTrait(state.selected).icon,'Hatch egg');
 if(slot().action==='ride')$('bar').innerHTML=actionButton('trick','board','Jump!');
 $('extras').innerHTML=(pet().born?actionButton('compete','cup','Compete'):'')+
  (state.nextId>2||state.pets.every(q=>q.born)?actionButton('nest','egg','Nursery'):'');
 $('petList').innerHTML='';
 for(let i=0;i<2;i++){
  let p=state.pets[i],a=data[i],label=p.born?p.name:coats[p.color]+' egg';
  let b=document.createElement('button');b.innerHTML=(p.born?petIcon(p):icon('egg'))+'<span>'+esc(label)+'</span>';b.setAttribute('aria-label','Select '+label);b.className=i===state.selected?'picked':'';
  b.onclick=()=>select(i);$('petList').append(b);
  a.tag.textContent=p.born?p.name:'Hatch';a.tag.className='tag'+(i===state.selected?' active':'');
 }
}
$('extras').onclick=$('bar').onclick=e=>{let b=e.target.closest('[data-act]');if(b)command(b.dataset.act)};
$('berries').onclick=()=>note('Berries grow every 32 seconds. Tap an apple tree to gather more.');
function select(i){
 state.selected=i;follow=true;hud();save();
}
function start(){
 if(mode!=='title')return;
 for(let i=0;i<2;i++)stop(i);
 startedAudio=true;music();mode='garden';gl.shadowMap.needsUpdate=true;$('title').hidden=true;$('garden').hidden=false;land.visible=true;
 follow=state.pets.some(p=>p.born);
 focus.set(follow?pet().x:0,.84,follow?pet().z:3.2);
 cam.position.set(focus.x,focus.y+1.25,focus.z+5.3);
 yaw=0;pitch=.295;hud();
 if(!writable)note('Can’t save here. Your garden will last for this visit.',6);
 else if(!follow)note('Tap an egg to meet your first friend.',6);
 else note('Welcome back to the grove!');
}
$('start').onclick=start;
function hatch(i){
 const p=state.pets[i],a=data[i];if(p.born)return;
 state.selected=i;p.born=true;p.memory='Hatched on day '+dayOf(state)+'.';
 act(i,'hatching',1.23);follow=true;hud();save();a.angle=yaw;
 note(p.name+' hatched! Tap Explore to meet wild animals.',4);
}
function act(i,name,duration,dest=null){
 const a=data[i];a.action=name;a.time=0;a.dur=duration;a.dest=dest;a.wait=4+Math.random()*4;a.air=0;a.step=0;
}
function stop(i){
 let a=data[i];if(a.action==='ride')board.rotation.x=board.rotation.z=board.position.y=0;
 if(a.action==='fetch'){ball.position.y=.33;ball.position.x=clamp(ball.position.x,-8,8);ball.position.z=clamp(ball.position.z,-6,6)}
 act(i,'',0);a.pose='idle';
}
function unbusy(i){
 if(data[i].action==='hatching')return false;
 if(['eat','ride','fetch','pool','pet'].includes(data[i].action)){note('Let '+state.pets[i].name+' finish first.');return false}
 stop(i);return true
}
function command(id){
 if(mode==='trail'&&!modal){
  if(id==='exitTrail')return home();
  if(id==='nextTrail')return pages.act('map');
  return trip.action();
 }
 if(id==='trick')return trick();
 if(modal||mode!=='garden')return;
 let i=state.selected,a=slot(),p=pet();
 if(id==='nest')return pages.act('nest');
 if(!p.born){hatch(i);return}
 if(a.action==='ride')return trick();
 if(id==='profile')return profile();
 if(id==='toys')return toys();
 if(id==='race')return pages.act('compete');
 if(pages.act(id))return;
 if(!unbusy(i))return;
 follow=true;
 if(id==='feed'){
  if(!care(state,i,'feed'))return note(!state.berries?'Tap an apple tree to pick berries.':p.name+' is full.');
  act(i,'eat',1.85);note('Sweet berry · Fullness '+Math.round(p.food)+'%')
 }else if(id==='pet'){
  const shy=p.fear>0;
  care(state,i,'pet');act(i,'pet',1.85);burst(p.x,.84,p.z,9);
  note(shy?p.name+' feels brave again.':'Bond '+p.bond+' · '+p.name+' loves that!');
 }else if(id==='ride'){
  if(data.some(q=>q.action==='ride'))return note('The board is in use.');
  if(p.fear>0)return note(p.name+' is nervous. Try a cuddle first.');
  if(inPond(p.x,p.z))return note('Guide '+p.name+' onto dry land to ride.');
  act(i,'ride',3.52);a.trick=false;a.fall=false;
  a.sx=p.x;a.sz=p.z;a.direction=p.x>0?-1:1;a.vz=clamp((2-p.z)*.65,-3,3);
  a.vx=a.direction*min(6.1,abs(p.x)+4.65);
  $('bar').innerHTML=actionButton('trick','board','Jump!');
  note('Jump when the board picks up speed!',2);
 }else if(id==='fetch'){
  if(data.some(q=>q.action==='fetch'))return note('The ball is in play.');
  act(i,'fetch',7);
  a.sx=p.x;a.sz=p.z;a.bx=clamp(p.x+(p.x>0?-4:4),-5,5);a.bz=clamp(p.z+(p.z>1?-2:2),-1,6);
 }else if(id==='swim'){
  act(i,'pool',12,{x:-5.25,z:-2.66});note('Off to the pond!');
 }else if(id==='call'){
  let j=1-i,o=state.pets[j];
  if(!o.born)return select(j);
  if(!unbusy(j))return;
  act(j,'visit',10,{x:p.x+(p.x>0?-1.25:1.25),z:p.z});note(p.name+' called '+o.name+'.')
 }
 save()
}
function trick(){
 const a=slot();if(a.action!=='ride'||a.trick||a.fall)return;
 if(a.time<.7){note('Wait for a little more speed!',1);return}
 if(a.time>2.57){note('Too late for a trick this time.',1.2);return}
 a.trick=true;a.jumpAt=a.time;note('Kickflip!',1.5)
}
function project(el,x,y,z){
 const q=new T.Vector3(x,y,z).project(cam);
 let u=(q.x+1)*W()*.5,v=(1-q.y)*H()*.5;
 el.hidden=q.z>=1||u<30||u>W()-30||v<35||v>H()-35;
 if(!el.hidden){el.style.left=u+'px';el.style.top=v+'px'}
}
const spheres=[[-6.25,1,.75],[7.4,1.9,.75],[2.55,-8,.86],[5.85,-6.4,2.9],[-9,-4.8,1],[-9,6.3,1],[9,7,1],[9,-4.9,1]];
function keepInBounds(p){
 p.x=clamp(p.x,-8.9,8.9);p.z=clamp(p.z,-7.82,7.7);
 if(p.x<-3.5&&p.z<-4.05)p.z=-4.05;
 for(let [x,z,r] of spheres){
  let d=hypot(x-p.x,z-p.z);
  if(d<r){p.x=x+(p.x-x)*r/(d||1);p.z=z+(p.z-z)*r/(d||1)}
 }
}
function turn(a,angle,dt){
 const d=angle-a.angle;a.angle+=Math.atan2(sin(d),cos(d))*(1-Math.exp(-dt*10));
}
function move(p,a,x,z,speed,dt){
 if(!x&&!z)return;
 const d=hypot(x,z),v=min(speed*dt,d)/d;
 p.x+=x*v;p.z+=z*v;turn(a,Math.atan2(x,z),dt);
 a.pose='run';a.speed=clamp(speed/4);keepInBounds(p)
}
function wander(i){
 let p=state.pets[i],q=state.pets[1-i],a=data[i],r=Math.random();
 if(p.food<23&&state.berries){care(state,i,'feed');act(i,'eat',2);return}
 if(r<.17){act(i,'sleep',5+Math.random()*3);return}
 if(q.born&&r<.33&&hypot(q.x-p.x,q.z-p.z)>2){
  act(i,'visit',8,{x:q.x+(q.x>0?-1.16:1.16),z:q.z});return
 }
 let dest=(p.skill==='swim'&&r<.59)?{x:-5.5,z:-2.4}:(p.skill==='run'&&r<.53)?{x:board.position.x,z:board.position.z}:
 {x:clamp(p.x+Math.random()*8-4,-6,6),z:clamp(p.z+Math.random()*6-3,-3.5,6)};
 act(i,'wander',6,dest);
}
function simulate(i,dt,dx,dz){
 const a=data[i],p=state.pets[i],q=state.pets[1-i],active=state.selected===i;
 a.time+=dt;a.pose='idle';a.speed=0;a.air=0;
 if(!p.born)return;
 if(active&&(dx||dz)&&!['hatching','pet','eat','fetch','ride','pool'].includes(a.action)){
  stop(i);follow=true;
  move(p,a,dx,dz,(2.9+p.run*.013)*min(1,hypot(dx,dz)),dt);
  if(inPond(p.x,p.z))p.swim=cap(p.swim+dt*.8);
  else p.run=cap(p.run+dt*.46);
  a.free=1.2;
 }else if(a.action==='hatching'){
  let f=clamp((a.time-.35)/.88);a.pose='happy';a.air=.68*sin(f*PI);
  if(f>0&&!a.step){a.step=1;burst(p.x,.87,p.z,30)}
 }else if(a.action==='pet'||a.action==='eat'||a.action==='happy'||a.action==='sleep'){
  a.pose=a.action;
  if(a.action!=='sleep')turn(a,yaw,dt);
 }else if(a.action==='ride'){
  let u=clamp(a.time/3.52),f=.5-.5*cos(u*PI),h=a.trick?clamp((a.time-a.jumpAt)/.86):0;
  p.x=a.sx+a.vx*f;p.z=a.sz+a.vz*f+.55*sin(f*tau);keepInBounds(p);
  let dir=Math.atan2(a.vx,a.vz+3.46*cos(f*tau));
  a.angle=dir;a.pose='ride';a.air=.2+.94*sin(PI*h);
  board.position.set(p.x,a.air-.2,p.z);board.rotation.order='YXZ';board.rotation.set(0,dir,h*tau);
  if(u>.79&&!a.trick&&!a.step){
   a.step=1;a.fall=Math.random()<(.48-.003*p.run)||inPond(p.x,p.z);
   if(a.fall){burst(p.x,.5,p.z);care(state,i,'spill');if(active)note('Wipeout! A cuddle will help.')}
  }
  if(a.fall){a.pose='sad';a.air=.27*sin(PI*(u-.79)/.21);board.position.x+=a.direction*(u-.79)*6;board.rotation.z=sin((u-.79)*PI*4)}
  if(a.time>=a.dur&&!a.fall){care(state,i,'ride');if(!a.trick)p.memory='Cruised through the grove.';if(a.trick)p.run=cap(p.run+5);if(active)note('Ride complete · Run '+Math.round(p.run));burst(p.x,.8,p.z,10);board.position.z-=1.04}
 }else if(a.action==='fetch'){
  if(!a.step){
   let f=clamp(a.time/1.32);
   ball.position.set(a.sx+(a.bx-a.sx)*f,.33+abs(sin(f*PI*1.98))*(1.9-1.65*f),a.sz+(a.bz-a.sz)*f);ball.rotation.z+=dt*6;
   if(a.time>.51)move(p,a,a.bx-p.x,a.bz-p.z,3.55,dt);
   if(f>=1&&hypot(p.x-a.bx,p.z-a.bz)<.62)a.step=1;
  }else{
   move(p,a,a.sx-p.x,a.sz-p.z,3.5,dt);
   ball.position.set(p.x+.58*sin(a.angle),.39,p.z+.58*cos(a.angle));
   if(hypot(p.x-a.sx,p.z-a.sz)<.16){
    care(state,i,'fetch');ball.position.x=clamp(p.x+sin(a.angle)*1.1,-8,8);ball.position.z=clamp(p.z+cos(a.angle)*1.1,-6,6);a.time=a.dur;burst(p.x,.75,p.z,10);
    if(active)note('Good catch! Run '+Math.round(p.run))
   }
  }
 }else if(a.action==='pool'&&a.step){
  let f=(a.time-a.step)/3.85;
  p.x=-5.25+1.5*sin(tau*f);p.z=-2.66+1.23*(1-cos(tau*f))*.65;
  turn(a,Math.atan2(cos(tau*f)*1.5,sin(tau*f)*.8),dt);
  if(f>=1){care(state,i,'swim');a.time=a.dur;if(active)note('Swim '+Math.round(p.swim)+' · Back on shore!');act(i,'walk',2,{x:-3.18,z:-.64});burst(p.x,.6,p.z,14)}
 }else if(a.dest){
  const dx=a.dest.x-p.x,dz=a.dest.z-p.z;
  move(p,a,dx,dz,a.action==='wander'?(i?1.15:1.66):3.75,dt);
  if(hypot(dx,dz)<.23){
   if(a.action==='pool'){a.step=a.time;a.dest=null}
   else if(a.action==='visit'&&q.born&&hypot(q.x-p.x,q.z-p.z)<1.96){
    p.bond=cap(p.bond+2);q.bond=cap(q.bond+2);p.memory='Played with '+q.name+'.';act(i,'happy',2);burst(p.x,.94,p.z,10)
   }else {a.time=a.dur;if(active&&hypot(p.x+1.4,p.z+8)<1.25)pages.act('compete')}
  }
 }else{
  a.free-=dt;if(a.free<=0)turn(a,yaw,dt);
  a.wait-=dt;if(a.wait<=0)wander(i);
 }
 if(inPond(p.x,p.z)&&!a.air&&a.pose!=='eat'&&a.pose!=='pet')a.pose='swim';
 if(a.action&&a.time>=a.dur){
  const ride=a.action==='ride';stop(i);if(ride&&active)hud();save()
 }
}
function landscapeTick(dt){
 const ax=stick[0]+axis[0]+(+!!(keys.d||keys.arrowright))-(+!!(keys.a||keys.arrowleft));
 const az=stick[1]+axis[1]+(+!!(keys.s||keys.arrowdown))-(+!!(keys.w||keys.arrowup));
 if(dt){
  if(mode==='garden'){tend(state,dt);fruitCD-=dt}
  yaw+=padLook[0]*dt*2.4;pitch=clamp(pitch+padLook[1]*dt*1.65,.24,.98);
 }
 if(mode==='trail'){
  trip.tick(clock,dt,{yaw,pitch,dx:ax*cos(yaw)+az*sin(yaw),dz:-ax*sin(yaw)+az*cos(yaw)});
  updateHud();if(dt&&clock-lastSave>4){save();lastSave=clock}
  return;
 }
 gardenTick(dt,ax,az)
}
function gardenTick(dt,ax=0,az=0){
 if(dt){
  for(let i=0;i<2;i++)simulate(i,dt,ax*cos(yaw)+az*sin(yaw),-ax*sin(yaw)+az*cos(yaw));
  refresh();
  const [p,q]=state.pets;
  if(p.born&&q.born){
   let d=hypot(p.x-q.x,p.z-q.z);
   if(d<1.02){let ang=Math.atan2(q.x-p.x,q.z-p.z);q.x+=sin(ang)*(1.02-d)/2;p.x-=sin(ang)*(1.02-d)/2;q.z+=cos(ang)*(1.02-d)/2;p.z-=cos(ang)*(1.02-d)/2;keepInBounds(p);keepInBounds(q)}
  }
  if(clock-lastSave>4){save();lastSave=clock}
 }
 const p=pet(),a=slot(),z=state.zoom;
 const f=follow?p:{x:0,z:3.2},moving=a.action==='ride'||a.action==='fetch';
 focus.lerp(look.set(f.x,.84,f.z),1-Math.exp(-dt*(moving?5.5:3.7)));
 let dist=max(5.94,cam.aspect<.9?min(11,(follow?3.4:4)/cam.aspect/.79):0)*z+(moving?1.5:0);
 if(!follow)dist=max(6.44,dist);
 let elev=pitch+.047*(cam.aspect<1);
 position.set(sin(yaw)*cos(elev),sin(elev),cos(yaw)*cos(elev)).multiplyScalar(dist).add(focus);
 // Pull the camera forward at trees and the cottage to keep the selected animal visible.
 for(const [x0,z0,r] of [...spheres,[-5,9,1],[4.9,9,1]]){
  const vx=position.x-focus.x,vz=position.z-focus.z,x=x0-focus.x,y=z0-focus.z;
  const dot=(x*vx+y*vz)/(vx*vx+vz*vz||1),perp=hypot(x-dot*vx,y-dot*vz),radius=r>2?3.15:2;
  if(dot>0&&dot<1.15&&perp<radius&&hypot(x,y)>1.45){
   const pull=clamp(dot-radius/hypot(vx,vz),.25,1);
   position.y+=max(0,4.8-position.y)*clamp((radius-perp)*2);
   position.x=focus.x+vx*pull;position.z=focus.z+vz*pull;
  }
 }
 cam.position.lerp(position,1-Math.exp(-dt*8));cam.lookAt(focus);cam.updateMatrixWorld();
 hoop.visible=p.born&&a.action!=='hatching';hoop.position.set(p.x,inPond(p.x,p.z)?.11:.032,p.z);
 hoop.scale.setScalar(1+.03*sin(clock*4));
 for(let i=0;i<2;i++){
  const q=state.pets[i],b=data[i],m=models[i],scale=.98+growth(q)*.26;
  let egg=!q.born||b.action==='hatching'&&b.time<.35;
  nests[i].visible=eggs[i].visible=egg;eggs[i].rotation.z=sin(clock*3.4+i*2.8)*(egg&&q.born?.3:.057);
  m.root.visible=!egg;m.shade.visible=true;
  let pond=inPond(q.x,q.z),height=pond?-.195:0;
  m.root.position.set(q.x,b.air+height,q.z);m.root.scale.setScalar(scale*(b.action==='hatching'?clamp((b.time-.35)/.3,.01,1):1));
  m.root.rotation.set(0,b.angle,b.fall&&b.action==='ride'?min(1,(b.time-2.77)*2.4):0);
  m.shade.material.opacity=pond?.35:.72;m.shade.position.set(q.x,pond?.092:.023,q.z);m.shade.scale.setScalar(egg?1.2:scale*.85);
  m.update(clock,dt,b.pose,b.speed,growth(q));
  snack[i].visible=b.pose==='eat';
  if(snack[i].visible)snack[i].position.set(q.x+.51*sin(b.angle),.38+.09*sin(b.time*11)+height,q.z+.51*cos(b.angle));
  project(b.tag,q.x,(egg?1.72:1.78*scale)+b.air+height,q.z);
 }
 const a0=data[0].tag,a1=data[1].tag;
 if(!a0.hidden&&!a1.hidden&&abs(parseFloat(a0.style.left)-parseFloat(a1.style.left))<.5*(a0.offsetWidth+a1.offsetWidth)+4&&abs(parseFloat(a0.style.top)-parseFloat(a1.style.top))<42){
  const el=parseFloat(a0.style.top)<parseFloat(a1.style.top)?a0:a1;el.style.top=(parseFloat(el.style.top)-39)+'px'
 }
 // Keep the fixed controls usable when the camera sweeps a label behind them.
 for(const tag of [a0,a1]){
  if(tag.hidden)continue;
  const nearTop=parseFloat(tag.style.top)<250;
  const box=nearTop&&tag.getBoundingClientRect();
  const covered=nearTop&&['top','petList','tools','extras'].some(id=>{
   const r=$(id).getBoundingClientRect();
   return box.left<r.right+5&&box.right>r.left-5&&box.top<r.bottom+5&&box.bottom+10>r.top;
  });
  tag.style.visibility=covered?'hidden':'';
 }
 ballShade.position.set(ball.position.x,.017,ball.position.z);boardShade.position.set(board.position.x,.02,board.position.z);updateHud()
}
function panel(title,body,closable=true){
 resetInput();modal=title;canClose=closable;$('toast').hidden=true;$('overlay').hidden=false;padIndex=0;
 $('panel').innerHTML='<h2>'+title+'</h2>'+body+(closable?'<button class="circle close" data-do="close" aria-label="Close">'+icon('close')+'</button>':'');
 $('panel').scrollTop=0;$('panel').setAttribute('aria-label',title);
 if(padWas.length)padFocus(0)
}
function close(force=false){if(!force&&!canClose)return;modal='';$('overlay').hidden=true;$('panel').innerHTML='';resetInput()}
const opt=(id,ico,name,description='')=>'<button class="opt" data-do="'+id+'">'+icon(ico)+'<span>'+name+(description?'<small>'+description+'</small>':'')+'</span></button>';
const primary=(id,text)=>'<button class="primary" data-do="'+id+'">'+text+'</button>';
function options(){
 const racing=mode==='race',visiting=mode==='trail';
 if(racing&&race.done)return;
 panel(racing?'Race paused':'Settings',
 '<label class="row">Music<input type="range" id="volume" min="0" max="1" step="0.05" value="'+state.volume+'"></label>'+
 (!racing?'<label class="row">Camera distance<input id="zoom" type="range" min=".75" max="1.45" step=".05" value="'+state.zoom+'"></label>'+
 opt('cycle',state.cycle?'moon':'sun',state.cycle?'Day & night':'Always sunny','Tap to switch the light cycle.'):'')+
 opt('help','book','How to play')+ (racing?opt('home','pet','Leave race','Return without a result.'):visiting?opt('trailHome','map','Back to grove','Keep discoveries and leave the trail.'):mode==='garden'?opt('title','pet','Save & return to title'):'')+
 '<small>'+(writable?'Progress saves automatically in this browser.':'Saving unavailable in this browser.')+'</small>'+primary('close',racing?'Resume':'Done'));
 $('volume').oninput=e=>{state.volume=+e.target.value;state.music=state.volume>0;startedAudio=true;music();save()};
 if(!racing)$('zoom').oninput=e=>{state.zoom=+e.target.value;save()}
}
function help(){
 panel('How to play','<p>Hatch each egg, then tap a portrait to switch friends. Tap grass to move or drag the garden to turn the camera. Pinch to zoom.</p><p>Explore to meet animals. Train with them in the field guide or wear their parts in Style. Win prizes in Compete. Hatch both garden eggs and reach 15 Bond each to unlock breeding.</p><p>Tap an apple tree for berries. Pet your friend after a spill. Play fetch, skate or swim to train. Raise your bond to make cheers last longer.</p><p><b>Keyboard</b><br>WASD or arrows to move, Q to switch, Space to hatch, pet, jump or cheer. F feeds, T opens toys, J opens the journal, R opens competitions, E explores and N opens the nursery. Space tracks the next animal or boosts in Ring Rush. Esc pauses.</p><p><b>Controller</b><br>Move and look with the sticks. A to choose, hatch, pet, jump or cheer. B goes back. X feeds, Y opens toys. Use bumpers to switch, the D-pad to navigate, left trigger for the journal and right trigger for competitions. D-pad up opens Explore, down opens the nursery. A tracks animals or boosts. Menu pauses.</p>'+primary('options','Back'))
}
function profile(){
 const p=pet(),trait=petTrait(state.selected),stage=growth(p),m=shape(p);
 const row=(key,label)=>'<div class="row"><b>'+label+'</b><div class="meter"><div style="width:'+Math.round(p[key])+'%"></div></div><span>'+Math.round(p[key])+'</span></div>';
 panel('Journal','<div class="row">'+petIcon(p,'face')+'<input id="name" type="text" aria-label="Pet name" maxlength="12" value="'+esc(p.name)+'">'+primary('rename','Rename')+'</div>'+
 '<h3>'+trait.type+' · '+(stage<.15?'Hatchling':stage<.68?'Sprout':'Blossom')+'</h3>'+'Gen '+p.generation+' · '+coats[p.color]+' · '+p.pattern+' · '+stats[p.skill]+' affinity'+
 (p.parents.length?'<small>Parents · '+p.parentNames.map(esc).join(' & ')+'</small>':'')+
 '<div class="pair">'+primary('style','Style')+'<button data-do="guide">Train</button><button data-do="nest">Nursery</button></div>'+
 '<div class="stats">'+row('food','Fullness')+row('bond','Bond')+row('run','Run')+row('swim','Swim')+'</div>'+
 '<h3>'+m.alignment+(m.tier?' · '+marks[m.focus]+' '+(m.tier===1?'I':'II'):'')+'</h3>'+
 '<p>At 40 and 70, the leading skill changes your pet. Run grows ankle plumes, Swim adds fins and Bond opens a blossom.</p>'+
 '<small>Petting and feeding make gentle pets with longer cheers. Fetch and skating make bold pets who move faster on trails.</small>'+
 '<p>'+esc(p.memory)+'</p><b>Brook Dash</b><p>'+p.wins+' wins in '+p.races+' races'+(p.best?' · Best '+p.best.toFixed(2)+'s':'')+'</p>'+
 opt('call',petTrait(1-state.selected).icon,state.pets[1-state.selected].born?'Call '+esc(state.pets[1-state.selected].name):'Find the other egg'));
 $('name').onkeydown=e=>{if(e.key==='Enter')rename()};
}
function rename(){
 const name=$('name').value.trim().slice(0,12);if(!name)return $('name').focus();
 pet().name=name;save();hud();close();note('Hello, '+name+'!')
}
function toys(){
 const p=pet();panel('Play together',opt('fetch','game','Fetch','Chase the ball to practice running.')+
 opt('ride','board','Skateboard',p.fear?'A cuddle will help after that spill.':'Jump mid-ride to land a trick.')+
 opt('swim','swim','Pond swim','Practice swimming under the waterfall.')+
 opt('call','whistle',state.pets[1-state.selected].born?'Call '+esc(state.pets[1-state.selected].name):'Find the other egg'))
}
function racePanel(){
 const p=pet();
 panel('Brook Dash','<p>Four runners, three hurdles and a pond. Your friend runs on their own. Time three cheers to give them a boost.</p>'+
 '<div class="row">'+petIcon(p,'face')+'<b>'+esc(p.name)+'</b><span>Run '+Math.round(p.run)+' · Swim '+Math.round(p.swim)+'</span></div>'+
 '<p>'+(p.food<45?'A berry before the race will help with speed.':p.best?'Personal best · '+p.best.toFixed(2)+'s':'Train in the garden to improve your time.')+'</p>'+
 primary('go','Start race'))
}
$('overlay').onclick=e=>{if(e.target===$('overlay'))close()};
$('panel').onclick=e=>{
 let id=e.target.closest('[data-do]')?.dataset.do;if(!id)return;
 if(id==='help')return help();if(id==='options')return options();
 if(id==='cycle'){state.cycle=!state.cycle;save();return options()}
 if(id==='rename')return rename();
 if(id==='retry'){close(true);return begin(1,true)}
 if(id==='prizes'){close(true);if(mode==='trail')home();else returnHome();refresh();return pages.act('style')}
 if(pages.act(id))return;
 close(true);
 if(id==='title'){save();mode='title';$('garden').hidden=true;$('title').hidden=false;$('start').innerHTML=icon('play')+'Continue';return}
 if(id==='go')return startRace();if(id==='home')return returnHome();if(id!=='close')command(id)
}
const place=n=>['1st','2nd','3rd','4th'][n];
function startRace(){
 if(mode==='trail')home();
 if(!prepared){arenaTick=course(track);prepared=true}
 for(let i=0;i<2;i++){stop(i);snack[i].visible=false}
 refresh();race=raceFor(state,state.selected);mode='race';land.visible=false;track.visible=true;
 $('garden').hidden=$('tools').hidden=true;$('track').hidden=false;$('runner').textContent=pet().name;
 for(let m of models){m.root.visible=m.shade.visible=true;m.root.scale.setScalar(.94);m.shade.scale.setScalar(.82)}
 raceTick(0,true)
}
function returnHome(){
 mode='garden';track.visible=false;land.visible=true;race=null;follow=true;gl.shadowMap.needsUpdate=true;
 models.slice(2).forEach(m=>m.root.visible=m.shade.visible=false);
 $('tools').hidden=$('garden').hidden=false;$('track').hidden=true;hud();focus.set(pet().x,.66,pet().z);cam.position.set(focus.x,focus.y+2,focus.z+6);save()
}
$('cheer').onclick=()=>cheer(race);
function raceTick(dt,instant=false){
 if(race.done)return;
 let remaining=dt;
 while(remaining>1e-6){let step=min(remaining,1/60);raceStep(race,step);remaining-=step}
 let a=race.rows[1],x=-1,z=20-a.dist,order=results(race);
 const rank=order.indexOf(a);
 $('count').textContent=race.time<0?Math.ceil(-race.time):race.time<.64?'Go!':'';
 $('place').textContent=race.time<0?'Brook Dash':place(rank)+' · '+max(0,a.finish||race.time).toFixed(1)+'s';
 $('progress').firstChild.style.width=a.dist*2.5+'%';
 $('cheer').disabled=!!(a.boost||a.finish||race.time<0||!race.charges);
 $('cheer').textContent=a.finish?'Finished!':a.boost?'Go, go, go!':race.charges?'Cheer × '+race.charges:'Keep going!';
 for(let r of race.rows){
  let m=models[r.id],h=0;
  for(let d of jumps)h=max(h,1.09*(1-((r.dist-d)/1.29)**2));
  const wet=r.dist>=13.5&&r.dist<22.5,xx=r.lane*2-3,zz=20-r.dist;
  m.root.position.set(xx,.04+h-(wet?.21:0),zz);m.shade.position.set(xx,wet?.069:.028,zz);m.shade.material.opacity=h>0?.42:wet?.34:.72;
  m.root.rotation.set(0,r.finish?0:PI,0);
  m.update(clock,dt,r.finish?'happy':race.time<0?'idle':wet?'swim':h?'jump':'run',r.boost?1:.7,.4);
  if(r.boost&&dt&&Math.random()<.36)burst(xx,.16,zz+.26,1)
 }
 let slim=cam.aspect<1.24,groupZ=20-race.rows.reduce((s,b)=>s+b.dist,0)/4;
 const mid=race.time<0?20:clamp(groupZ,z-2,z+2),dist=slim?min(28,max(9.2,10.92/cam.aspect)):9.2;
 const pan=.5+.5*sin(.43*race.time);
 // Cut from the front-facing lineup to a tracking view before the start.
 const lineup=race.time< -1.01;
 const cross=clamp((a.dist-10)/6)*clamp((26-a.dist)/6);
 if(lineup)position.set(slim?0:-1.7+race.time*.4,dist*.168,mid-dist*.97);
 else position.set(slim?0:3.12+1.06*pan+2.3*cross,dist*(slim?.315:.3+.08*pan),mid+dist*(slim?.955:.91-.22*cross));
 const cut=race.lineup!==lineup;
 race.lineup=lineup;
 cam.position.lerp(position,instant||cut?1:1-Math.exp(-dt*8));
 cam.lookAt(0,lineup?.97:slim?.91:.63,mid+(lineup?0:-1.4));cam.updateMatrixWorld();project($('runner'),x,models[a.id].root.position.y+1.78,z);
 if(race.done){
  award(state,race);save();
  panel(place(rank)+' place!',order.map((r,j)=>'<div class="row"><b>'+place(j)+'</b><span>'+esc(r.name)+(r===a?' · You':'')+'</span><b>'+r.finish.toFixed(2)+'s</b></div>').join('')+
  '<p>'+(race.reward?'Earned '+race.reward+' '+(race.reward===1?'berry':'berries'):'Berry basket full')+' · Run +3 · Swim +3</p>'+prizeNote(race.won)+'<div class="row">'+primary('home','Back to grove')+primary('go','Race again')+'</div>',false)
 }
}
const ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0);
function tap(x,y){
 if(!['garden','trail'].includes(mode)||modal)return;
 const screen=new T.Vector2(x/W()*2-1,1-y/H()*2);ray.setFromCamera(screen,cam);
 if(mode==='trail')return trip.tap(ray.ray,floor);
 let hit=new T.Vector3(),r=ray.ray;let best=1e4,idx=-1;
 for(let i=0;i<2;i++){
  const p=state.pets[i];let c=new T.Vector3(p.x,.7+data[i].air,p.z);
  if(r.intersectSphere(new T.Sphere(c,.82),hit)&&hit.distanceTo(r.origin)<best){idx=i;best=hit.distanceTo(r.origin)}
 }
 if(idx!==-1){
  if(!state.pets[idx].born)hatch(idx);else if(state.selected!==idx)select(idx);else command('pet');return
 }
 for(const [x,z] of [[-6.25,1],[2.55,-8],[9,7]]){
  if(r.intersectSphere(new T.Sphere(new T.Vector3(x,3.3,z),2.2),hit)){
   if(fruitCD>0)return note('Fresh fruit in '+Math.ceil(fruitCD)+'s.');
   if(state.berries===20)return note('Your berry basket is full.');
   state.berries=min(20,state.berries+3);fruitCD=15;burst(x,2,z);save();note('Picked berries!');return
  }
 }
 if(!pet().born)return note('Hatch the selected egg first.');
 if(r.intersectSphere(new T.Sphere(ball.position,.5),hit))return command('fetch');
 if(r.intersectSphere(new T.Sphere(board.position,.65),hit))return command('ride');
 if(r.intersectSphere(new T.Sphere(new T.Vector3(-1.4,1,-8),1.9),hit))return command('race');
 if(r.intersectPlane(floor,hit)){
  if(inPond(hit.x,hit.z))return command('swim');
  if(!unbusy(state.selected))return;
  follow=true;keepInBounds(hit);act(state.selected,'walk',9,{x:hit.x,z:hit.z})
 }
}
const canvas=$('view'),pointers=new Map();
let spread=0;
const separation=()=>{let [a,b]=pointers.values();return hypot(a.x-b.x,a.y-b.y)};
canvas.onpointerdown=e=>{
 if(!['garden','trail'].includes(mode)||modal)return;
 if(e.pointerType==='touch'){touch=true;touchMode()}
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 pointer={x:e.clientX,y:e.clientY,d:0};
 if(pointers.size===2){spread=separation();pointer.d=99}
};
canvas.onpointermove=e=>{
 if(!pointer||!pointers.has(e.pointerId)||!['garden','trail'].includes(mode)||modal)return;
 const p=pointers.get(e.pointerId),dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
 pointer.d+=hypot(dx,dy);
 if(pointers.size===2){let d=separation();if(d>0)state.zoom=clamp(state.zoom*spread/d,.75,1.45);spread=d}
 else if(pointer.d>6){yaw-=dx*.007;pitch=clamp(pitch+dy*.006,.24,.98)}
};
canvas.onpointercancel=canvas.onlostpointercapture=e=>{pointers.delete(e.pointerId);if(!pointers.size)pointer=null};
canvas.onpointerup=e=>{pointers.delete(e.pointerId);if(!pointers.size){if(pointer&&pointer.d<8)tap(e.clientX,e.clientY);pointer=null}};
canvas.onwheel=e=>{if(['garden','trail'].includes(mode)&&!modal){e.preventDefault();state.zoom=clamp(state.zoom+e.deltaY*.001,.75,1.45)}};
let joy=null;
function joystick(e){
 if(joy!==e.pointerId)return;
 const r=$('stick').getBoundingClientRect(),x=(e.clientX-r.x-r.width*.5)/(.39*r.width),y=(e.clientY-r.y-r.height*.5)/(.39*r.height),d=max(1,hypot(x,y));
 stick=[x/d,y/d];$('stick').firstChild.style.transform='translate('+x/d*60+'%,'+y/d*60+'%)'
}
$('stick').onpointerdown=e=>{joy=e.pointerId;$('stick').setPointerCapture(joy);joystick(e)};
$('stick').onpointermove=joystick;
$('stick').onpointerup=$('stick').onpointercancel=$('stick').onlostpointercapture=e=>{
 if(e.pointerId!==joy)return;stick=[0,0];joy=null;$('stick').firstChild.style.transform=''
};
for(let ev of ['gesturestart','gesturechange','gestureend','dblclick','contextmenu'])document.addEventListener(ev,e=>e.preventDefault(),{passive:false});
function padFocus(delta=0,click=false){
 const buttons=Array.from($('panel').querySelectorAll('button:not(:disabled)'));
 if(!buttons.length)return;
 padIndex=(padIndex+buttons.length+delta)%buttons.length;
 buttons.forEach((b,i)=>b.classList.toggle('focus',i===padIndex));
 buttons[padIndex].scrollIntoView({block:'nearest'});
 if(click)buttons[padIndex].click()
}
function primaryAction(){
 if(modal)return padFocus(0,true);
 if(mode==='title')return start();
 if(mode==='race')return cheer(race);
 if(mode==='trail')return trip.action();
 if(slot().action==='ride')return trick();
 command('pet')
}
function pause(){
 if(modal){if(modal==='How to play')return options();if(canClose)close();else{close(true);if(mode==='trail')home();else returnHome()}return}
 options()
}
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 let k=e.key.toLowerCase();
 if(k==='escape'){if(!e.repeat)pause();return}
 if(e.target.tagName==='INPUT')return;
 if(k==='tab')return;
 if(modal){
  if(k==='arrowdown'||k==='arrowright')padFocus(1);
  else if(k==='arrowup'||k==='arrowleft')padFocus(-1);
  else if(k==='enter'||k===' '){if(e.target.tagName==='BUTTON'&&$('panel').contains(e.target))return;if(!e.repeat)primaryAction()}
  else return;
  e.preventDefault();return;
 }
 keys[k]=true;
 if([' ','enter','arrowdown','arrowup','arrowleft','arrowright'].includes(k))e.preventDefault();
 if(e.repeat)return;
 if(k===' '||k==='enter')primaryAction();
 else if(mode==='trail'&&k==='e'&&!trip.trial)pages.act('map');
 else if(mode==='garden'){
  if(k==='q')select(1-state.selected);
  else if(k==='e')command('map');else if(k==='n')command('nest');
  else if(k==='r')command('race');else if(k==='f')command('feed');else if(k==='j')command('profile');else if(k==='t')command('toys')
 }
});
addEventListener('keyup',e=>{delete keys[e.key.toLowerCase()]});
const dead=x=>abs(x||0)<.16?0:x;
function gamepad(){
 let pad;try{pad=navigator.getGamepads&&Array.from(navigator.getGamepads()).find(g=>g?.connected)}catch{return}
 if(!pad){axis=[0,0];padLook=[0,0];padWas=[];return}
 const pressed=pad.buttons.map(b=>b.pressed),edge=n=>pressed[n]&&!padWas[n];
 axis=[dead(pad.axes[0]),dead(pad.axes[1])];padLook=[dead(pad.axes[2]),dead(pad.axes[3])];
 if(edge(9)&&mode==='title'&&!modal)start();
 else if(edge(9)||edge(1))pause();
 else if(edge(0))primaryAction();
 else if(modal){
  if(edge(12)||edge(14))padFocus(-1);if(edge(13)||edge(15))padFocus(1);
 }else if(mode==='trail'){
  if(edge(3)&&!trip.trial)pages.act('map');
 }else if(mode==='garden'){
  if(edge(12))command('map');else if(edge(13))command('nest');
  else if(edge(4)||edge(5)||edge(14)||edge(15))select(1-state.selected);
  else if(edge(2))command('feed');else if(edge(3))command('toys');else if(edge(6))command('profile');else if(edge(7))command('race')
 }
 padWas=pressed;
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){save();resetInput()}prev=performance.now();music()});
addEventListener('pagehide',save);addEventListener('blur',resetInput);
const fogDay=new T.Color(0x9ed2ff),fogNight=new T.Color(0x8c88ba),lightDay=new T.Color(0xfff6e2),lightNight=new T.Color(0xc3c9ff);
for(const m of [...models.map(m=>m.root),...eggs])m.traverse(n=>n.castShadow=false);

function frame(now){
 let dt=clamp((now-prev)*.001,0,.12);prev=now;
 if(!document.hidden){
  clock+=dt;gamepad();if(modal)dt=0;
  exhibition.visible=mode==='title';land.visible=mode==='garden';
  if(mode==='title'){
   for(let i=0;i<2;i++){nests[i].visible=eggs[i].visible=snack[i].visible=false;models[i].root.visible=true}
   ball.visible=board.visible=hoop.visible=ballShade.visible=boardShade.visible=false;
   titleScreen(clock,dt);
  }else if(['garden','trail'].includes(mode)){
   ball.visible=board.visible=ballShade.visible=boardShade.visible=true;
   landscapeTick(dt);
  }else {raceTick(dt);arenaTick(clock,race.lineup)}
  if(land.visible)landTick(clock,cam,focus);
  let n=mode==='garden'&&state.cycle?clamp((state.elapsed%480-300)/48)*clamp((480-state.elapsed%480)/60):0;
  if(mode==='trail'&&trip.fog===regions[2].fog)n=.78;
  night+=(n-night)*(1-Math.exp(-dt*4));
  scene.fog.density=mode==='race'?.013:mode==='title'?.013:.026;
  sunshine.color.copy(lightDay).lerp(lightNight,night);sunshine.intensity=2.1-1.41*night;hemi.intensity=1.85-.77*night;
  if(mode==='trail')scene.fog.color.set(trip.fog);else scene.fog.color.copy(fogDay).lerp(fogNight,night);skyTick(clock,night,cam,mode);particles(dt);
  if(toastTimer>0&&(toastTimer-=dt)<=0)$('toast').hidden=true;
  gl.render(scene,cam);
 }
 requestAnimationFrame(frame)
}
frame(performance.now());

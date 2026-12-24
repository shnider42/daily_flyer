import * as T from 'three';
import {makeTrail} from './trails.js';
import {regions,wildlife,finishRings,goldTime} from './progression.js';
import {prizeNote} from './guide.js';
import {growth,tend} from './logic.js';
import {icon,petIcon} from './icons.js';

const {sin,cos,hypot,max,min,PI}=Math;
const clamp=(n,lo,hi)=>max(lo,min(hi,n));
export const gates=[[1.5,2.1],[5,-1],[2,-5],[-3.3,-5],[-5,-.3],[-1,3.4]];
const $=id=>document.getElementById(id);
function ringCourse(){
 const group=new T.Group();
 const shell=new T.TorusGeometry(.93,.115,7,30),band=new T.TorusGeometry(.93,.027,5,30);
 const gold=new T.MeshBasicMaterial({color:0xffac12}),shine=new T.MeshBasicMaterial({color:0xffff8f});
 const ghost=new T.MeshBasicMaterial({color:0xe6ffff,transparent:true,opacity:.43});
 gates.forEach(([x,z],i)=>{
  const hoop=new T.Mesh(shell,gold),edge=new T.Mesh(band,shine);
  hoop.add(edge);edge.position.z=.115;hoop.position.set(x,.98,z);group.add(hoop);
 });
 return {group,display(i,t,yaw){
  group.children.forEach((ring,j)=>{
   ring.visible=j>=i;
   ring.rotation.y=yaw+.28*sin(t*2+j);
   ring.position.y=1.08+.08*sin(t*4+j);
   ring.children[0].visible=i===j;
   ring.material=i===j?gold:ghost;
  })
 }};
}

// The garden keeps its own coordinates. Only discoveries and care progress
// are committed during an outing, so reloading always lands on safe ground.
export function outings({scene,cam,gl,state,pet,models,project,burst,note,meet,save,panel,primary,refresh}){
 const cache=[],rings=ringCourse();
 scene.add(rings.group);rings.group.visible=false;
 const target=new T.Vector3(),eye=new T.Vector3(),toward=new T.Vector3();
 const direction=$('direction');
 let world,region,trial,found,walker,aim,yaw,angle,elapsed,done,boost,charges,checkpoint;
 function begin(index,timed){
  if(world)world.root.visible=false;
  region=regions[index];trial=timed;
  if(!cache[index]){
   cache[index]=makeTrail(index);
   scene.add(cache[index].root);
  }
  world=cache[index];world.root.visible=true;
  gl.shadowMap.needsUpdate=true;
  found=new Set();walker={...world.spawn};aim=null;angle=PI;
  elapsed=trial?-2:0;checkpoint=0;done=false;boost=0;charges=2;
  rings.group.visible=trial;
  for(let group of [...world.animals,...world.fruit])group.visible=!trial;
  $('wildTags').replaceChildren();
  if(!trial)region.wild.forEach((id,i)=>{
   const b=document.createElement('button');
   b.className='tag wild';b.textContent=wildlife[id].name;
   b.onclick=()=>walk(world.animals[i].position);
   $('wildTags').append(b);
  });
  $('trailUI').hidden=false;direction.hidden=false;
  $('direction').disabled=trial;
  $('bar').innerHTML='<button data-act="exitTrail">'+petIcon(pet())+'Grove</button>'+
    (trial?'<button data-act="boost" id="boost"></button>':'<button data-act="nextTrail">'+icon('map')+'Map</button><button data-act="track">'+icon('pet')+'Track</button>');
  target.set(walker.x,.65,walker.z);
  for(let [i,m] of models.entries())m.shade.visible=m.root.visible=i===state.selected;
  note(trial?'Steer through the gold rings. Use two boosts!':'Tap an animal or walk up to it.',2.7);
  tick(0,0,{yaw:0,pitch:.62,dx:0,dz:0},true);
 }
 function end(){
  world.root.visible=false;world=null;rings.group.visible=false;
  $('wildTags').replaceChildren();$('trailUI').hidden=true;gl.shadowMap.needsUpdate=true;
  note('');
 }
 function current(){
  if(trial)return rings.group.children[checkpoint]?.position;
  const unvisited=world.animals.filter((a,i)=>!found.has(i));
  const list=unvisited.length?unvisited:world.fruit.filter(a=>a.visible);
  let near=null,d=Infinity;
  for(const {position:p} of list){
   const dist=hypot(walker.x-p.x,walker.z-p.z);
   if(dist<d){d=dist;near=p}
  }
  return near;
 }
 function walk(pos){
  if(!pos||done||elapsed<0)return;
  aim={x:clamp(pos.x,-8,8),z:clamp(pos.z,-7,7)};
 }
 function action(){
  if(!world||done)return;
  if(trial){
   if(elapsed>=0&&charges&&boost<=0){boost=1.1;charges--}
  }else if(current())walk(current());
  else note('Trail complete! Pick another area on the map.');
 }
 direction.onclick=action;
 function tap(ray,floor){
  const h=new T.Vector3();
  if(trial&&current()&&ray.intersectSphere(new T.Sphere(current(),1.07),h))return walk(current());
  if(!trial)for(const group of [...world.animals,...world.fruit]){
   if(!group.visible)continue;
   toward.copy(group.position);toward.y+=world.animals.includes(group)?.61:.1;
   if(ray.intersectSphere(new T.Sphere(toward,.8),h))return walk(group.position);
  }
  if(ray.intersectPlane(floor,h))walk(h);
 }
 function collect(p){
  const hit=(pos,r)=>hypot(pos.x-walker.x,pos.z-walker.z)<r;
  if(trial){
   if(!hit(current(),1.04))return;
   burst(walker.x,1,walker.z,22);
   checkpoint++;
   if(checkpoint<gates.length)return;
   done=true;
   const result=finishRings(state,elapsed);
   save();
   panel(result.gold?'Gold time!':'Ring Rush', '<div class="reward">6 rings · '+elapsed.toFixed(2)+'s</div>'+
    '<p>Personal best · '+p.ringBest.toFixed(2)+'s<br>Gold target · '+goldTime+'s</p>'+
    '<p>'+(result.berries?'+'+result.berries+(result.berries===1?' berry':' berries'):'Berry basket full')+' · Swim +5 · Run +3</p>'+prizeNote(result.won)+
    '<div class="pair">'+primary('trailHome','Back to grove')+'<button data-do="retry">Try again</button></div>',false);
   return;
  }
  for(const berry of world.fruit){
   if(!berry.visible||!hit(berry.position,.85))continue;
   berry.visible=false;burst(berry.position.x,.38,berry.position.z,12);
   const gain=min(2,20-state.berries);
   state.berries+=gain;p.food=min(100,p.food+6);
   note((gain?'+'+gain+' berries':'Basket full')+' · Fullness +6',1.6);save();
  }
  for(let i=0;i<2;i++){
   const a=world.animals[i];
   if(!found.has(i)&&hit(a.position,1.38)){
    found.add(i);aim=null;angle=Math.atan2(a.position.x-walker.x,a.position.z-walker.z);
    burst(a.position.x,.7,a.position.z);
    meet(region.wild[i]);break;
   }
  }
 }
 function tick(t,dt,input,instant=false){
  let {dx,dz,pitch}=input;
  yaw=input.yaw;
  const p=pet(),wet=world.wet,water=wet(walker.x,walker.z);
  let running=false;
  if(dt&&!done){
   tend(state,dt);
   elapsed+=dt;
   if(dx||dz)aim=null;
   if(aim){
    dx=aim.x-walker.x;dz=aim.z-walker.z;
    if(hypot(dx,dz)<.1){dx=dz=0;aim=null}
   }
   if(elapsed>=0){
    const d=hypot(dx,dz);
    if(d>.01){
     running=true;
     const speed=(water?2.5+p.swim*.022:3.3+p.run*.018)*(boost>0?1.72:1)*(p.nature<=-2?1.08:1);
     const step=aim?min(speed*dt,d):speed*dt*min(1,d);
     walker.x=clamp(walker.x+dx/d*step,-8,8);walker.z=clamp(walker.z+dz/d*step,-7,7);
     const a=Math.atan2(dx,dz)-angle;
     angle+=Math.atan2(sin(a),cos(a))*(1-Math.exp(-dt*13));
    }
    boost=max(0,boost-dt);collect(p);
   }
  }
  const m=models[state.selected],size=.98+growth(p)*.22;
  m.root.position.set(walker.x,water?-.165:0,walker.z);
  m.root.scale.setScalar(size);m.root.rotation.set(0,angle,0);
  m.shade.position.set(walker.x,.04,walker.z);m.shade.material.opacity=water?.32:.64;
  m.shade.scale.setScalar(size);
  m.update(t,dt,done?'happy':water?'swim':running?'run':'idle',running?1:0,growth(p));
  const dist=max(8.6,min(13,5.1/cam.aspect))*state.zoom;
  const elevation=clamp(pitch,.38,1.14);
  toward.set(walker.x,.58,walker.z);
  target.lerp(toward,instant?1:1-Math.exp(-dt*9));
  eye.set(sin(yaw)*cos(elevation),sin(elevation),cos(yaw)*cos(elevation)).multiplyScalar(dist).add(target);
  cam.position.copy(eye);cam.lookAt(target);cam.updateMatrixWorld();
  world.tick(t,dt,cam);
  if(trial){
   rings.display(checkpoint,t,yaw);
   $('boost').disabled=boost>0||elapsed<0||!charges;
   $('boost').textContent=boost>0?'Go!':'Boost × '+charges;
  }else for(let [i,b] of Array.from($('wildTags').children).entries()){
   const pos=world.animals[i].position;
   project(b,pos.x,1.78,pos.z);
   b.hidden=b.hidden||found.has(i)||parseFloat(b.style.top)<124;
  }
  const message=trial?(elapsed<0?'Ready · '+Math.ceil(-elapsed):checkpoint+'/6 rings · '+elapsed.toFixed(1)+'s'):
    region.name+' · '+found.size+'/2';
  if($('where').textContent!==message)$('where').textContent=message;
  const point=current();direction.hidden=!point;
  if(!trial){
   const track=$('bar').querySelector('[data-act=track]');
   if(track.dataset.stage!==(point?String(found.size):'done')){
    track.dataset.stage=point?String(found.size):'done';
    track.innerHTML=point?(found.size===2?icon('berry')+'Gather':icon('pet')+'Track'):icon('shine')+'Done';
   }
   track.disabled=!point;
  }
  if(point){
   const x=point.x-walker.x,z=point.z-walker.z;
   direction.firstChild.style.transform='rotate('+(Math.atan2(z,x)+yaw)+'rad)';
   direction.lastChild.textContent=Math.ceil(hypot(x,z))+' m';
  }
 }
 return {begin,end,tick,tap,action,get trial(){return trial},get done(){return done},get fog(){return region.fog}};
}

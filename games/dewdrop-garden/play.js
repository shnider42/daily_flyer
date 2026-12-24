import {navigatorFor} from './routes.js';
import {resumeTrip} from './trips.js';
import * as T from 'three';
import {makeValley} from './valley.js';
import {makeKeeper,makeBud,makeEgg} from './buds.js';
import {shadow,light,outing} from './outdoors.js';
import {makeMeet} from './meet.js';
import {pet,clamp} from './life.js';
import {wild} from './wild.js';

const {cos,sin,PI,atan2,hypot}=Math;
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const ease=(dt,r=6)=>1-Math.exp(-dt*r);
const yaw=(o,goal,dt)=>o.rot+=atan2(sin(goal-o.rot),cos(goal-o.rot))*ease(dt,11);
function step(o,to,n,dt){
 const d=dist(o,to),a=atan2(to.x-o.x,to.z-o.z);
 o.x+=sin(a)*Math.min(n*dt,d);o.z+=cos(a)*Math.min(n*dt,d);yaw(o,a,dt);return d;
}
const signature=p=>JSON.stringify([p.color,p.accent,p.pattern,p.stage,p.dominant,p.alignment,p.parts,p.hat,p.born]);
function model(p){return p.born?makeBud(p):makeEgg(p)}
export function createWorld(s,canvas,onReach){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
 renderer.setClearColor(0x000000,0);
 const camera=new T.PerspectiveCamera(46,1,.06,210);
 const home=new T.Scene();light(home);
 const base={scene:home,...makeValley(home)},trips=[];
 let nav,trip,cut=true,lookUntil=0;
 let adaptive=1,lowFrames=0,highFrames=0;
 let map=base,area=-1,meet,arena,clock=0,zoom=1,heading=0,tilt=0,target=null,held=false,jump=0,focus=new T.Vector3(),engaged=false,spotlight=0;
 const avatar={x:1.54,z:.63,rot:-.45,model:makeKeeper(),shadow:shadow(home,.72)};
 home.add(avatar.model.root);
 const crew=new Map(),location=new T.Vector3(),ray=new T.Raycaster();
 const positions=[[0,1.96],[-1.52,.96],[.65,-.84],[-2.9,1],[2.94,1.5]];
 const active=()=>crew.get(s.current);
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  camera.aspect=w/h;camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.85,Math.sqrt(2600000/(w*h)))*s.quality*adaptive);renderer.setSize(w,h,false);
 }
 resize();
 const portraitCache=new Map();
 function portrait(p,id,back=false){
  const key=id||signature(p)+back;
  if(portraitCache.has(key))return portraitCache.get(key);
  const sc=new T.Scene();light(sc);const m=id?wild(id):model(p);sc.add(m.root);if(back)m.root.rotation.y=2.8;m.update(.01,.01,'idle',0);
  const ortho=new T.OrthographicCamera(-.84,.84,.84,-.84,.1,20);
  ortho.position.set(.5,1.19,4);ortho.lookAt(0,id?.61:.76,0);
  const buffer=new T.WebGLRenderTarget(192,192,{samples:2});buffer.texture.colorSpace=T.SRGBColorSpace;
  renderer.setRenderTarget(buffer);renderer.render(sc,ortho);
  const bytes=new Uint8Array(192*192*4);renderer.readRenderTargetPixels(buffer,0,0,192,192,bytes);
  renderer.setRenderTarget(null);buffer.dispose();m.dispose();
  const c=document.createElement('canvas');c.width=c.height=192;let ctx=c.getContext('2d'),im=ctx.createImageData(192,192);
  for(let row=0;row<192;row++)im.data.set(bytes.subarray(row*768,(row+1)*768),(191-row)*768);
  ctx.putImageData(im,0,0);const src=c.toDataURL();if(portraitCache.size>72)portraitCache.clear();
  portraitCache.set(key,src);return src;
 }
 function updateTeam(){
  const shown=area===-1?s.team:[s.current];
  for(let [id,c] of crew)if(!shown.includes(id)){
   c.model.dispose();c.shadow.removeFromParent();c.shadow.geometry.dispose();c.shadow.material.dispose();crew.delete(id)
  }
  for(let [k,id] of shown.entries()){
   let c=crew.get(id),p=pet(s,id);
   if(!c){let [x,z]=positions[k];c={x,z,rot:0,p,wait:6+k*1.2,shadow:shadow(map.scene,.71),until:0};crew.set(id,c)}
   if(c.key!==signature(p)){c.model?.dispose();c.key=signature(p);c.model=model(p)}
   map.scene.add(c.model.root,c.shadow)
  }
 }
 updateTeam();
 const fx=new T.Group(),particles=[],sphere=new T.SphereGeometry(1,12,8),sparkGeo=new T.OctahedronGeometry(.09);
 const paint=[0xffdb13,0xff6680,0xffffff,0x63fafa,0xb5ef42].map(color=>new T.MeshBasicMaterial({color}));
 home.add(fx);
 const toy=new T.Group();fx.add(toy);
 const rubber=new T.Mesh(sphere,new T.MeshLambertMaterial({color:0xff4d37}));rubber.scale.setScalar(.28);toy.add(rubber);
 const ring=new T.Mesh(new T.TorusGeometry(.262,.04,8,24),new T.MeshLambertMaterial({color:0xffec5d}));toy.add(ring);
 const apple=new T.Group(),red=new T.Mesh(sphere,new T.MeshLambertMaterial({color:0xff5029})),leaf=new T.Mesh(sphere,new T.MeshLambertMaterial({color:0x8ee72d}));
 red.scale.set(.176,.19,.176);leaf.position.set(.08,.19,0);leaf.scale.set(.096,.049,.076);apple.add(red,leaf);fx.add(apple);
 const circle=new T.Mesh(new T.RingGeometry(.24,.32,28),new T.MeshBasicMaterial({color:0xffffae,side:T.DoubleSide}));circle.rotation.x=-PI/2;fx.add(circle);
 let game=null,friend=null,friendSide=1;
 function sparks(o=active()){
  for(let i=0;i<19;i++){
   let m=new T.Mesh(sparkGeo,paint[i%5]);m.position.set(o.x,map.ground(o.x,o.z)+.82,o.z);fx.add(m);
   particles.push({m,life:1,dx:sin(i*2.39)*(.4+.64*Math.random()),dz:cos(i*2.39),vy:1.45+Math.random()*2.6})
  }
 }
 function cancel(){
  target=null;game=null;friend?.dispose();friend=null;spotlight=0;
 }
 function travel(id){
  cancel();held=false;area=id;heading=tilt=jump=lookUntil=0;zoom=1;cut=true;
  map=id<0?base:(trips[id]??=outing(id));
  nav=map.nav??=navigatorFor(map,id);
  trip=id<0?null:resumeTrip(s,id,map.things);
  map.scene.add(avatar.model.root,avatar.shadow,fx);
  for(const obj of particles)obj.m.removeFromParent();particles.length=0;
  updateTeam();
  Object.assign(avatar,id<0?{x:1.54,z:.63,rot:-.45}:{x:trip.x,z:trip.z,rot:PI});
  restrict(avatar);
  let k=0;for(const c of crew.values()){
   [c.x,c.z]=id<0?positions[c.p.uid===s.current?0:++k]:[avatar.x-1.4,avatar.z+.33];
   restrict(c);
   c.rot=id<0?0:PI;c.dest=null;c.follow=null;c.until=0;c.wait=4+Math.random()*5;
  }
  engaged=id!==-1;focus.set(avatar.x,map.ground(avatar.x,avatar.z)+1.3,avatar.z)
 }
 travel(-1);
 function restrict(o){return nav.restrict(o)}
 function poolAt(o){
  const pools=map.pools||[{x:-2.95,z:-4.45}];
  return pools.reduce((p,q)=>dist(q,o)<dist(p,o)?q:p)
 }
 function plan(type,item,r,guide=false){
  const points=nav.route(avatar,item);
  if(!points.length){if(dist(avatar,item)<=r){if(type!=='walk')onReach(type,item)}else onReach('blocked');return}
  target={type,item,r,points,guide,stall:0};
  if(guide){engaged=true;lookUntil=0;spotlight=0}
 }
 function hike(item){
   target=null;
   if(item.root&&!item.found)plan('find',item,1.07,true);
   else plan('walk',restrict({x:item.x,z:item.z,name:item.name}),.13,true);
 }
 function near(){
  if(area>=0){
   let item=null,d=Infinity;
   for(const o of map.things)if(!o.found){const n=dist(avatar,o);if(n<d){item=o;d=n}}
   return item?{type:'find',item}:{type:'home'}
  }
  if(held)return {type:'drop'};
  if(!pet(s).born)return {type:'hatch'};
  if(dist(avatar,map.door)<1.4)return {type:'nest'};
  const tree=map.trees.findIndex(t=>dist(avatar,t)<1.82);
  if(tree>=0)return {type:'pick',index:tree};
  if(map.pond(avatar.x,avatar.z))return {type:'swim'};
  return {type:'pet'}
 }
 function command(type,item){
  cancel();let c=active();
  if(type==='swim'){item=map.pond(avatar.x,avatar.z)?{x:avatar.x,z:avatar.z}:poolAt(avatar)}
  else if(!item)item=c;
  if(type==='find'&&!item.root)return;
  if(held||type==='drop'){onReach(type,item);return}
  c.dest=null;plan(type,item,type==='find'?1.08:type==='swim'?.36:1.25,type==='find'||type==='swim')
 }
 function perform(type,id){
  cancel();updateTeam();const c=active();
  if(held&&type!=='lift')putDown();
  if(type==='lift'){held=true;engaged=true;avatar.rot=heading+.99;return}
  if(type==='drop')return;
  if(type==='swim'){
   const pool=poolAt(avatar),a=atan2(pool.x-avatar.x,pool.z-avatar.z);
   c.x=avatar.x+sin(a)*1.26;c.z=avatar.z+cos(a)*1.26;restrict(c)
  }
  if(type==='fetch'){
   let a=atan2(-avatar.x,-avatar.z)+.25;const to={x:avatar.x+sin(a)*4.6,z:avatar.z+cos(a)*4.6};restrict(to);
   game={type,at:clock,to,start:{x:avatar.x,z:avatar.z},owner:c};return
  }
  if(type==='teach'){
   friend=wild(id);fx.add(friend.root);
  }
  // Frame an interaction from the side so neither character hides the other.
  if(type!=='swim'){
   let dx=avatar.x-c.x,dz=avatar.z-c.z;
   if(Math.abs(dx*cos(heading)-dz*sin(heading))<.86&&dist(avatar,c)<2.9){
    const a=atan2(dx,dz);
    const correction=atan2(sin(a-heading),cos(a-heading));
    heading+=correction-(correction>=0?1:-1)*2.04;
   }
  }
  friendSide=((avatar.x-c.x)*cos(heading)-(avatar.z-c.z)*sin(heading))<0?-1:1;
  c.act=({feed:'eat',pet:'pet',swim:'swim'})[type]||'cheer';c.until=clock+(type==='teach'?2.6:1.83);c.dest=null;
  avatar.rot=atan2(c.x-avatar.x,c.z-avatar.z);c.rot=heading;
  spotlight=clock+1.85;game={type,at:clock,owner:c};sparks();
 }
 function putDown(){
  if(held){let c=active();held=false;c.x=avatar.x+sin(avatar.rot)*1.1;c.z=avatar.z+cos(avatar.rot)*1.1;restrict(c);c.rot=heading;c.wait=3;c.dest=null}
 }
 function switchPet(){
  putDown();cancel();updateTeam();const c=active();
  if(dist(avatar,c)>3.5){avatar.x=c.x+1.35;avatar.z=c.z-.44;restrict(avatar)}
  c.dest=null;c.follow=null;c.wait=5;c.rot=heading;engaged=false;spotlight=clock+1.8;cut=true
 }
 function meetStart(id){
  cancel();putDown();arena=new T.Scene();meet=makeMeet(arena,camera,pet(s),id);
 }
 function meetEnd(){meet?.dispose();meet=null;arena=null}
 function walk(dt,dx,dz){
  const speed=Math.min(1,hypot(dx,dz));
  if(speed>.1){target=null;engaged=true;spotlight=0;
   const dir=heading+atan2(dx,dz);
   avatar.x+=sin(dir)*4.77*speed*dt;avatar.z+=cos(dir)*4.77*speed*dt;yaw(avatar,dir,dt);restrict(avatar);return speed
  }
  if(!target)return 0;
  const {item,type,r,points,guide}=target;
  if(type==='find'&&item.found){target=null;return 0}
  if(dist(avatar,item)<=r||!points.length){
   target=null;
   if(type!=='walk'&&dist(avatar,item)<=r+.25)onReach(type,item);
   return 0
  }
  if(dist(avatar,item)>2.6)engaged=true;
  const prev={x:avatar.x,z:avatar.z};
  let move=dt*4.9;
  while(move>1e-5&&points.length){
   const point=points[0],d=dist(avatar,point);
   const n=Math.min(move,d);
   if(d>.00001){
    const angle=atan2(point.x-avatar.x,point.z-avatar.z);
    avatar.x+=n/d*(point.x-avatar.x);avatar.z+=n/d*(point.z-avatar.z);yaw(avatar,angle,dt);
    if(guide&&lookUntil<clock&&dist(avatar,item)>2.3){
     // Ease around corners while preserving a manual camera drag.
     const delta=angle+PI-heading;heading+=atan2(sin(delta),cos(delta))*ease(dt,3.8)
    }
   }
   move-=n;
   if(n>=d)points.shift();else break;
  }
  restrict(avatar);
  if(target){
   target.stall=dist(prev,avatar)<.08*dt?target.stall+dt:0;
   if(target.stall>1.1){target=null;onReach('blocked')}
  }
  return 1;
 }
 function follow(c,pace,dt){
  if(nav.clear(c,avatar)){c.follow=null;step(c,avatar,pace,dt);return}
  if(!c.follow?.length||clock>c.replan){
   c.follow=nav.route(c,avatar);c.replan=clock+.7;
  }
  if(c.follow.length&&step(c,c.follow[0],pace,dt)<=pace*dt+.0001)c.follow.shift();
 }
 const normal=new T.Vector3(),flat=new T.Vector3(0,0,1);
 function pose(c,action,speed,dt,y=0){
  const water=map.pond(c.x,c.z),keeper=c===avatar;
  const floor=map.ground(c.x,c.z);
  c.model.root.position.set(c.x,floor+y-(water?(keeper?.46:.24):0),c.z);c.model.root.rotation.y=c.rot;
  c.shadow.position.set(c.x,floor+.035,c.z);c.shadow.visible=!water;c.shadow.material.opacity=.76-y*.4;
  if(!water){
   const {x,z}=c;
   normal.set(map.ground(x-.5,z)-map.ground(x+.5,z),1,map.ground(x,z-.5)-map.ground(x,z+.5)).normalize();
   c.shadow.quaternion.setFromUnitVectors(flat,normal)
  }
  c.model.update(clock,dt,water&&['idle','walk','run'].includes(action)?'swim':action,speed)
 }
 function behave(c,dt){
  const lead=active()===c,p=c.p;let action='idle',speed=0;
  if(lead&&held){
   c.model.root.position.set(avatar.x+sin(avatar.rot)*.81,avatar.model.root.position.y+(p.born?.88:.93),avatar.z+cos(avatar.rot)*.81);
   c.model.root.rotation.y=avatar.rot;c.shadow.visible=false;c.model.update(clock,dt,'held',0);return
  }
  if(!p.born){pose(c,'idle',0,dt);return}
  if(game?.type==='fetch'&&c===game.owner){
   const age=clock-game.at;
   toy.visible=true;
   let where=game.got?avatar:game.to;
   if(age>9){game=null;toy.visible=false;onReach('return');return}
   if(!game.got&&age<.65){
    let f=age/.65;toy.position.set(game.start.x+(where.x-game.start.x)*f,.31+(1-f)*.78+4*f*(1-f),game.start.z+(where.z-game.start.z)*f);toy.position.y+=map.ground(toy.position.x,toy.position.z);
   }else if(!game.got)toy.position.set(where.x,map.ground(where.x,where.z)+.28,where.z);
   if(age>.18){
    if(step(c,where,3.5,dt)<(game.got?1.42:.25)){
     if(!game.got)game.got=true;else{game=null;onReach('return');return}
    }
    action='run';speed=1;
   }
   if(game.got)toy.position.set(c.x+.39*sin(c.rot),map.ground(c.x,c.z)+.6,c.z+.39*cos(c.rot));
   toy.rotation.y=clock*6;
  }else if(c.until>clock){action=c.act;yaw(c,heading,dt)}
  else if(target?.item===c)yaw(c,atan2(avatar.x-c.x,avatar.z-c.z),dt);
  else{
   c.wait-=dt;
   let d=dist(avatar,c);
   if(lead&&d>(area>=0?1.85:2.85)){
    const pace=4.45+p.stats.run*.016+(p.alignment==='moon'?.55:0);
    follow(c,pace+clamp((d-3.1)*1.55,0,5),dt);action='run';speed=.95;c.dest=null;c.wait=2.8
   }else{
    if(c.wait<0&&!c.dest&&(!lead||engaged)){
     const a=Math.random()*2*PI,r=lead?1.65:2.5+Math.random()*3.5;
     const around=lead||dist(c,avatar)<9?avatar:c;c.dest={x:around.x+r*sin(a),z:around.z+r*cos(a)};
     if(!lead&&p.talent==='swim'&&Math.random()<.6){const pool=poolAt(c);c.dest={x:pool.x+1.45*sin(a),z:pool.z+1.15*cos(a)}}
     else if(!lead&&p.alignment==='sun')c.dest={x:active().x+1.22*cos(a),z:active().z+1.22*sin(a)};
     restrict(c.dest);c.wait=lead?3.3:7.4;
    }
    if(c.dest){
     if(step(c,c.dest,p.talent==='run'?1.56:1.14,dt)<.14||c.wait<0){c.dest=null;c.wait=3+Math.random()*6}
     else{speed=.45;action='walk'}
    }else{
     yaw(c,heading+.14*sin(clock*1.34+c.p.uid),dt);
     if(!lead&&c.wait>4.8&&!map.pond(c.x,c.z))action='sleep';
    }
   }
  }
  if(!game&&c.until<=clock&&!held){
   for(const b of [avatar,...crew.values()]){
    if(c===b)continue;
    let d=dist(b,c),r=b===avatar?1.02:.91;
    if(d<r){
     const a=atan2(c.x-b.x,c.z-b.z);
     c.x+=sin(a)*(r-d)*ease(dt,9);c.z+=cos(a)*(r-d)*ease(dt,9)
    }
   }
  }
  restrict(c);
  pose(c,action,speed,dt,action==='cheer'?.27*Math.max(0,sin((c.until-clock)*8)):0)
 }
 function tick(dt,x,z,paused=false){
  if(!paused&&dt>0){
   lowFrames=dt>.043?lowFrames+1:Math.max(0,lowFrames-1);
   highFrames=dt<.021?highFrames+1:0;
   if(lowFrames>10&&adaptive>.56){adaptive=Math.max(.56,adaptive-.15);lowFrames=0;resize()}
   if(highFrames>360&&adaptive<1){adaptive=Math.min(1,adaptive+.1);highFrames=0;resize()}
  }
  if(meet){
   const result=meet.update(paused?0:dt);renderer.render(arena,camera);return result
  }
  if(!paused){
   clock+=dt;
   const speed=walk(dt,x,z);
   if(held&&speed<.1){yaw(avatar,heading+.99,dt*.28)}
   if(trip){trip.x=avatar.x;trip.z=avatar.z}
   if(area>=0){
    const at=map.things.find(o=>!o.found&&dist(avatar,o)<1.02);
    if(at){if(target?.item===at)target=null;onReach('find',at)}
   }
   jump=Math.max(0,jump-dt);
   let age=game?clock-game.at:99;
   let touch=game&&age<1.4&&['pet','teach','feed','hatch'].includes(game.type);
   pose(avatar,held?'carry':jump?'jump':speed>.67?'run':speed>.1?'walk':touch?'pet':'idle',speed,dt,jump?.86*sin(jump*PI/.65):0);
   toy.visible=false;apple.visible=game?.type==='feed'&&age<1.56;
   for(let c of crew.values())behave(c,dt);
   if(apple.visible){const c=game.owner;apple.position.set(c.x+sin(heading)*.34,map.ground(c.x,c.z)+.69+.12*cos(clock*12),c.z+cos(heading)*.34);apple.scale.setScalar(1-age*.5)}
   if(friend){
    let c=game.owner;
    friend.root.position.set(c.x-1.1*friendSide*cos(heading),map.ground(c.x-1.1*friendSide*cos(heading),c.z+1.1*friendSide*sin(heading))+.04,c.z+1.1*friendSide*sin(heading));friend.root.rotation.y=heading+.37*friendSide;friend.update(clock,dt);
    if(age>2.6){friend.dispose();friend=null}
   }
   if(game&&age>2.65&&game.type!=='fetch')game=null;
   for(let i=particles.length-1;i>=0;i--){
    let b=particles[i];b.m.position.x+=dt*b.dx;b.m.position.z+=dt*b.dz;b.m.position.y+=dt*b.vy;b.vy-=dt*5;b.life-=dt*.95;b.m.scale.setScalar(b.life);b.m.rotation.y+=dt*6;
    if(b.life<=0){b.m.removeFromParent();particles.splice(i,1)}
   }
  }
  circle.visible=target?.type==='walk';if(circle.visible)circle.position.set(target.item.x,map.ground(target.item.x,target.item.z)+.05,target.item.z);
  const c=active(),portrait=camera.aspect<.86,close=spotlight>clock&&!held;
  const weight=held?0:close?.84:engaged?Math.min(.24,1.02/Math.max(.01,dist(c,avatar))):.65;
  let fx0=avatar.x+(c.x-avatar.x)*weight,fz=avatar.z+(c.z-avatar.z)*weight;
  if(engaged&&!close&&!held&&!c.p.born){fx0=avatar.x;fz=avatar.z}
  if(held){fx0+=sin(avatar.rot)*.38;fz+=cos(avatar.rot)*.38}
  if(!engaged&&!close&&area<0&&clock<5&&dist(avatar,{x:1.54,z:.63})<.1){fx0=0;fz=.53}
  const short=canvas.clientHeight<550,up=portrait?-.12:short?-.28:0;
  location.set(fx0,close?(short?.88:1.01):engaged?.87+up*.48:1.3+up,fz);
  location.y+=map.ground(fx0,fz);
  focus.lerp(location,cut?1:ease(dt,6));
  const reach=(close?4.05:engaged?6.2:6.55)*(portrait?1.37:short?1.13:1.03)*zoom;
  const height=(close?1.05:engaged?2.92:1.96)+tilt;
  location.set(focus.x+sin(heading)*reach,focus.y+height*zoom,focus.z+cos(heading)*reach);
  // Lift above an uphill sightline instead of sending the camera under a ridge.
  for(let t=.25;t<1.01;t+=.25){
   const floor=map.ground(focus.x+(location.x-focus.x)*t,focus.z+(location.z-focus.z)*t);
   location.y=Math.max(location.y,focus.y+(floor+.46-focus.y)/t)
  }
  camera.position.lerp(location,cut||clock<.09||camera.position.lengthSq()>700?1:ease(dt,8));
  cut=false;
  camera.position.y=Math.max(camera.position.y,map.ground(camera.position.x,camera.position.z)+.47);
  camera.fov=portrait?55:46;camera.updateProjectionMatrix();camera.lookAt(focus);
  map.update(clock,dt,camera,avatar);renderer.render(map.scene,camera);
 }
 function marker(){
  const c=active();location.copy(c.model.root.position);location.y+=(c.p.born?1.72:1.49)+sin(clock*3)*.064;location.project(camera);
  return {x:(location.x+1)*canvas.clientWidth*.5,y:(1-location.y)*canvas.clientHeight*.5,visible:location.z<1&&!held&&clock>spotlight&&Math.abs(location.x)<.98&&Math.abs(location.y)<.85}
 }
 function tap(x,y){
  ray.setFromCamera({x:x/canvas.clientWidth*2-1,y:1-y/canvas.clientHeight*2},camera);
  for(const c of crew.values()){
   if(ray.intersectObject(c.model.root,true).length)return {id:c.p.uid}
  }
  if(area>=0)for(let o of map.things)if(!o.found&&o.root.visible&&ray.intersectObject(o.root,true).length)return {item:o};
  // Cast against the actual height field. A horizontal plane misses hilltops.
  const origin=ray.ray.origin,dir=ray.ray.direction;
  const gap=t=>origin.y+dir.y*t-map.ground(origin.x+dir.x*t,origin.z+dir.z*t);
  for(let t=.4;t<=75;t+=.4){
   if(gap(t)>0)continue;
   let lo=t-.4,hi=t;
   for(let i=0;i<8;i++){const mid=(lo+hi)/2;if(gap(mid)>0)lo=mid;else hi=mid}
   const point=restrict({x:origin.x+dir.x*hi,z:origin.z+dir.z*hi});
   engaged=true;plan('walk',point,.13);return
  }
 }
 return {tick,resize,marker,hike,get chart(){return map},get avatar(){return avatar},get heading(){return heading},get path(){return target},stop:()=>{target=null},near,tap,command,perform,travel,portrait,updateTeam,sparks,switchPet,putDown,meetStart,meetEnd,
  center:()=>{heading=0;tilt=0;zoom=1},turn:(dx,dy)=>{if(dx||dy)lookUntil=clock+3;heading-=dx;tilt=clamp(tilt+dy,-1,3.5)},zoom:dz=>zoom=clamp(zoom*dz,.72,1.45),
  jump:()=>{if(!jump)jump=.65},get held(){return held},get area(){return area},get things(){return map.things},
  cheer:()=>meet?.cheer(),get racing(){return !!meet},get canAct(){return !target}
 }
}

// Bounded batches shared by all 32 riders. Trail nodes use track coordinates
// so they follow the contours of a bend without a screen-space smear.
import * as T from './three.module.js';
const {min,max,abs,sin,cos}=Math;
const color=n=>new T.Color(n);
const soot=color(0x373845),shell=color(0xe5cba6),steel=color(0xffc057),light=color(0xffebae);
function batch(scene,count,opacity,overlay=false){
  const pos=new T.BufferAttribute(new Float32Array(count*9),3).setUsage(T.DynamicDrawUsage);
  const tint=new T.BufferAttribute(new Float32Array(count*9),3).setUsage(T.DynamicDrawUsage);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',pos);
  geometry.setAttribute('color',tint);
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    side:T.DoubleSide,depthTest:!overlay,depthWrite:false,opacity,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  mesh.frustumCulled=false;
  if(overlay)mesh.renderOrder=10;
  scene.add(mesh);
  let n=0;
  function vertex(p,c){
    pos.setXYZ(n,p.x,p.y,p.z);tint.setXYZ(n,c.r,c.g,c.b);n++;
  }
  return {
    triangle(a,b,c,col){
      if(n+3>pos.count)return;
      vertex(a,col);vertex(b,col);vertex(c,col);
    },
    finish(){
      mesh.visible=n>0;geometry.setDrawRange(0,n);
      if(n)pos.needsUpdate=tint.needsUpdate=true;
      n=0;
    }
  };
}

export function createImpacts(scene){
  const marks=batch(scene,1440,.51),bits=batch(scene,680,.84),dust=batch(scene,380,.17);
  const tip=batch(scene,2,1,true);
  const yellow=color(0xffdc21),ink=color(0x152239);
  const up=new T.Vector3(),right=new T.Vector3();
  const trails=[],bursts=[];
  let owners=new WeakMap(),lastRace;
  function trail(source,road,now,width){
    const start=owners.get(source);
    if(start&&now-start.t<.25&&abs(source.s-start.s)+abs(source.x-start.x)<.28)return;
    const point=(x)=>{
      const p=road.at(source.s,x);
      return {x:p.x,y:p.y+.018,z:p.z};
    };
    const end={l:point(source.x-width),r:point(source.x+width),s:source.s,x:source.x,t:now};
    owners.set(source,end);
    if(!start||now-start.t>.25||abs(end.s-start.s)>4.5)return;
    if(trails.length>=720)trails.shift();
    trails.push({start,end});
  }
  function sparks(source,road,now,seed){
    const p=road.at(source.s,source.x);
    if(bursts.length>=48)bursts.shift();
    bursts.push({p,t:now,seed,energy:source.impulse,metal:source.bike,
      s:source.s,dir:source.vx,heading:p.heading,grade:p.grade,v:source.v});
  }
  function clear(){
    trails.length=bursts.length=0;
    owners=new WeakMap();
  }
  function update(race,road,camera,view,height){
    if(lastRace!==race){clear();lastRace=race}
    const now=race.time,player=race.player;
    const hasSmoke=trails.length||bursts.length;
    right.setFromMatrixColumn(camera.matrixWorld,0);up.setFromMatrixColumn(camera.matrixWorld,1);
    for(const r of race.riders){
      const w=r.wreck;
      if(!w){
        if(r.brake>.76&&r.v>8&&abs(r.s-player.s)<50)trail(r,road,now,.025);
        else if(hasSmoke)owners.delete(r);
        continue;
      }
      for(const p of [w.bike,w.body]){
        if(abs(p.s-player.s)>50)continue;
        if(p.y<.1&&p.v>1.4)trail(p,road,now,p.bike?.034:.067);
        else owners.delete(p);
        if(p.hits&&w.age-p.lastHit<.19&&seen.get(p)!==p.hits){
          seen.set(p,p.hits);
          sparks(p,road,now,r.id*71.3+p.hits*11);
        }
      }
    }
    while(trails.length&&now-trails[0].end.t>9)trails.shift();
    for(const {start:a,end:b} of trails){
      if(abs(player.s-b.s)>65)continue;
      marks.triangle(a.l,a.r,b.l,soot);marks.triangle(b.l,b.r,a.r,soot);
    }
    while(bursts.length&&now-bursts[0].t>.86)bursts.shift();
    for(const b of bursts){
      const t=now-b.t,E=b.energy;
      if(abs(player.s-b.s)>36)continue;
      const point=(u,h,v)=>new T.Vector3(b.p.x+cos(b.heading)*u+sin(b.heading)*v,b.p.y+h+b.grade*v,
                                         b.p.z+sin(b.heading)*u-cos(b.heading)*v);
      const n=b.metal?6+E*6:4;
      for(let i=0;i<n;i++){
        const a=b.seed+i*5.15;
        const vy=(1.3+.94*cos(a*2))*E;
        const y=t*(vy-4.9*t);
        if(y<0)continue;
        const vx=sin(a)*(1.4+E*2)+b.dir*.38,vz=b.v*.33+cos(a)*1.9;
        const p=point(vx*t,y+.04,vz*t);
        const tail=point(vx*(t-.029),max(.02,y+.04-(vy-9.8*t)*.029),vz*(t-.029));
        const hot=b.metal&&i%3!==0&&E>.37&&t<.24;
        bits.triangle(p,tail,p.clone().addScaledVector(right,hot?.018:.034),hot?(i%2?steel:light):soot);
      }
      for(let i=0;i<3;i++){
        const a=b.seed+2.2*i;
        const size=(.06+t*.57)*E*(1-t/.86);
        const p=point(t*(sin(a)+b.dir*.32),.07+t*(.26+.16*sin(a)),t*(b.v*.17+cos(a)));
        const l=p.clone().addScaledVector(right,-size),r=p.clone().addScaledVector(right,size);
        dust.triangle(l,r,p.clone().addScaledVector(up,size*.86),shell);
        dust.triangle(l,r,p.clone().addScaledVector(up,-size*.51),shell);
      }
    }
    if(view==='crash'&&player.wreck){
      const p=road.at(player.s,player.x);
      const anchor=new T.Vector3(p.x,p.y+1.05+player.wreck.body.y,p.z);
      const size=anchor.distanceTo(camera.position)*Math.tan(camera.fov*Math.PI/360)*2*min(10,height*.020)/height;
      const offset=(x,y)=>anchor.clone().addScaledVector(right,x*size).addScaledVector(up,y*size);
      tip.triangle(offset(-1.2,1.32),offset(1.2,1.32),offset(0,-.45),ink);
      tip.triangle(offset(-.85,1.10),offset(.85,1.10),offset(0,-.1),yellow);
    }
    marks.finish();bits.finish();dust.finish();tip.finish();
  }
  const seen=new WeakMap();
  return update;
}

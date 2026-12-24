import * as T from 'three';
import {makeBud} from './buds.js';

const {PI, sin, cos, abs, min, max} = Math;
const limit = (x,a=0,b=1) => min(b,max(a,x));
const mix = (a,b,t) => a+(b-a)*t;
const ramp = (x,a,b) => limit((x-a)/(b-a));
const tan = x => Math.tan(x * PI/180);
const lanes = [-2.55,-.85,.85,2.55];
const courses = [
  {length:44, water:[-100,-99], jumps:[8,18,28,37], level:12},
  {length:38, water:[3,35], jumps:[], level:30},
  {length:64, water:[37,52], jumps:[6,58], level:46}
];
const gold = 0xffc323, ivory = 0xfffdeb, deep = 0x283663, scarlet = 0xf45150;
const palette = [0xff8497,0xffd253,0x5fe4d9,0x9372df];
const hill = z => 3.2*(ramp(z,10,19)-ramp(z,23,27));
const flat = () => 0;

function rivals(player,level) {
  const guest=(name,color,accent,pattern,diff,dominant,parts)=>{
    const stats={};
    for (const k of ['run','swim','power','fly','stamina'])
      stats[k]=max(2,level+diff+(dominant===k?5:0));
    return {name,color,accent,pattern,stats,parts,dominant,stage:level>40?2:level>20?1:0,
      food:72,bond:28,alignment:'neutral',hat:null};
  };
  return [
    guest('Luma','#ff949d','#fff7bb','stars',-8,'power',{ears:'bunny'}),
    player,
    guest('Clover','#82dc89','#ffe699','spots',1,'run',{tail:'squirrel'}),
    guest('Indi','#a290fb','#ffeaa9','stripes',-3,'swim',{back:'bird'})
  ];
}

// All course dressing is batched by primitive and material, including the crowd.
function scenery(scene,id,c,y) {
  let seed=927+id;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const choose=arr=>arr[Math.floor(arr.length*random())];
  const paint=new T.MeshLambertMaterial();
  const bright=new T.MeshBasicMaterial();
  const meshes=new Map();
  const block=new T.BoxGeometry(), ball=new T.SphereGeometry(1,8,5);
  const pebble=new T.IcosahedronGeometry(1,0), cone=new T.CylinderGeometry(0,1,1,9);
  const rod=new T.CylinderGeometry(1,1,1,8);
  const flag=new T.ConeGeometry(1,1,3);
  const temp=new T.Object3D();
  function add(shape,color,x,h,z,w,b=w,d=w,rx=0,ry=0,rz=0,material=paint,order='YXZ'){
    if(!meshes.has(shape))meshes.set(shape,new Map());
    const batches=meshes.get(shape);
    if(!batches.has(material))batches.set(material,[]);
    temp.position.set(x,h,z);
    temp.rotation.set(rx,ry,rz,order);
    temp.scale.set(w,b,d);
    temp.updateMatrix();
    batches.get(material).push([temp.matrix.clone(),color]);
  }
  const box=(...args)=>add(block,...args);
  const gem=(...args)=>add(pebble,...args);
  const orb=(...args)=>add(ball,...args);
  const mark=(...args)=>add(block,...args,0,0,0,bright);
  const {length:L,jumps,water:[a,b]}=c;
  const ocean=id===1;
  const alpine=id===2;
  const wet=z=>z>=a && z<b;
  const greens=alpine?[0x269776,0x348a79,0x62b564]:[0x52b850,0x92d344,0x3eaa54];
  const grass=alpine?[0x7bd17b,0x6acc77]:[0xa7d94f,0x99d34b];
  box(ocean?0x2ad1db:0x6db446,0,-1.08,L/2,132,1,150);

  // The elevation profile is shared by the lane geometry, shadows and race.
  for(let z=-12;z<L+15;z++){
    const v=z+.5, base=y(v), slope=y(z+1)-y(z), angle=-Math.atan(slope);
    const span=Math.hypot(1,slope);
    const tint=wet(v)?[0x2bcbd5,0x36d3dc][(z+200)%2]:ocean?0xffd890:grass[Math.floor((z+200)/2)%2];
    const strip=(color,x,lift,width,thickness,length=span,material=paint) =>
      add(block,color,x,base+lift-thickness*cos(angle)/2,v-thickness*sin(angle)/2,
          width,thickness,length+.003,angle,0,0,material);
    strip(tint,0,0,6.84,.2);
    if(base>0){
      const low=min(y(z),y(z+1))-.07;
      box(0x92775f,0,(low-1)/2,v,6.78,low+1,1);
    }
    for(let k=-2;k<=2;k++){
      if(abs(k)===2 || !wet(v)) strip(ivory,k*1.7,.012,abs(k)===2?.09:.045,.016,span,bright);
      else {
        orb(z%2?0xfffdee:0xff7157,k*1.7,.02,v,.068,.062,.18);
        orb(ivory,k*1.7,.02,v-.42,.046,.038,.067);
      }
    }
    for(let i=0;i<14;i++){
      const x=random()*6.62, pos=z+random();
      box(wet(v)?choose([0xb4ffff,0x71f3fa,0x1cb0c9]):ocean?0xefbc6d:choose([0xc8ec83,0x78bd58]),
        x-3.31,y(pos)+.008,pos,.06+random()*(wet(v)?.39:.13),.007,.035,angle);
    }
    for(const s of [-1,1]){
      strip(ocean?0xffe39e:alpine?0x56b567:0x6cbc46,s*5.58,-.036,4.27,.21);
      strip((z+200)%2?ivory:scarlet,3.57*s,.059,.25,.14);
      if(z%2===0){
        add(rod,0xb46b49,4.7*s,base+.35,v,.088,.94,.088);
        orb(ivory,4.7*s,base+.83,v,.112);
      }
      strip(ivory,s*4.7,.65,.09,.12);
      strip(0xdd8e4e,s*4.7,.33,.064,.085);
      if(z%3===0){
        let xx=4.07*s,zz=v-.16;
        for(let k=0;k<5;k++) gem(k===0?gold:ivory,xx+.1*cos(k*PI*.5),y(zz)+.12,zz+.10*sin(k*PI*.5),.095,.075,.095);
        gem(gold,xx,y(zz)+.165,zz,.085);
        gem(greens[0],xx,y(zz)+.02,zz,.31,.12,.23);
      }
    }
  }
  for(const at of [0,L]){
    for(let i=0;i<24;i++) for(let k=0;k<3;k++){
      mark((i+k)%2?deep:ivory,(i-11.5)*6.8/24,.023,at+(k-1)*.27,6.8/24,.017,.27);
    }
  }
  for(const x of lanes){
    for(const z of jumps){
      for(const s of [-1,1]){
        box(deep,x+s*.715,.27,z,.075,.54,.084);
        box(gold,x+s*.715,.525,z,.11,.08,.12);
        box(deep,x+s*.715,.067,z,.16,.116,.49);
      }
      for(let i=-3;i<=3;i++) box(i%2?scarlet:ivory,x+i*.2,.411,z,.201,.16,.09);
      box(0x659d47,x,.018,z-.1,1.45,.012,.144);
    }
    for(const z of alpine?[2,13,16,21,33,54]:ocean?[1.6,36.6]:[4,14,24,33,41]){
      const angle=-Math.atan(y(z+1)-y(z));
      for(const s of [-1,1])for(const k of [-.18,.18]){
        const zz=z+k;
        add(block,ivory,x+s*.159,y(zz)+.025,zz,.43,.024,.105,angle,s*.57,0,bright,'XYZ');
      }
    }
  }

  // Small stepped spectator terraces, flags and cotton-candy trees.
  function tree(x,z,h,scale){
    if(ocean){
      add(rod,0xbe7e48,x,h+1.45*scale,z,.155*scale,3*scale,.155*scale,0,0,.16);
      for(let k=0;k<7;k++){
        const t=k*2*PI/7,dx=cos(t),dz=sin(t);
        gem(greens[k%3],x+scale*(1.05*dx-.47),h+2.93*scale,z+1.05*scale*dz,1.43*scale,.25*scale,.475*scale,0,-t,-.12);
        if(k%3===0)orb(0xb26138,x+scale*(dx*.28-.46),h+2.68*scale,z+dz*.28*scale,.226*scale);
      }
    }else if(alpine){
      add(rod,0xa06c4c,x,h+.72*scale,z,.184,1.8*scale,.184);
      for(let k=0;k<3;k++){
        const r=(1.41-k*.28)*scale;
        add(cone,greens[k],x,h+(1.53+k*.87)*scale,z,r,2.06*scale,r);
      }
    }else{
      add(rod,0x965437,x,h+.95*scale,z,.266*scale,2.31*scale,.266*scale);
      for(let k=0;k<3;k++)orb(greens[k],x+scale*(k-1)*.83,h+(k===1?3.36:2.61)*scale,z,1.22*scale,1.44*scale,1.31*scale);
      for(let k=0;k<5;k++)orb(k%2?0xff6e52:gold,x+scale*(random()*2-1),h+scale*(2.7+random()*.89),z+scale*1.135,.16*scale);
    }
  }
  for(const s of [-1,1]){
    for(let z=-11;z<L+9;z+=4){
      tree(s*(10+random()*3),z,-.54,.92+random()*.95);
      if(!ocean || random()<.5)gem(choose(greens),s*8.92,-.63,z,2.8,1.5+random()*1.41,3.83);
    }
    for(let z=-6;z<=L+6;z+=3){
      const base=y(z);
      if(z%9===0){
        add(rod,ivory,5.3*s,base+1.71,z,.042,3.59,.042);
        orb(gold,5.3*s,base+3.6,z,.12);
        add(flag,choose(palette),5.3*s,base+2.98,z+.669,.55,1.38,.072,PI/2,0,0,bright);
        add(flag,ivory,5.3*s,base+2.98,z+.234,.38,.42,.078,PI/2,0,0,bright);
      }
      if(alpine && z>7&&z<29 || z>5 && z<L-5 && abs(z-L*.5)>6){
        for(let k=0;k<3;k++)orb(choose(greens),s*(5.6+random()*1.35),base+.1,z+k-.89,.72,.68+random()*.72,.83);
        continue;
      }
      for(let k=0;k<3;k++){
        const x=s*(5.69+k*.86),h=base+.46+k*.58;
        box(0x744e42,x,h-.4,z,.89,.8,3);
        box(0xf9b85f,x,h,z,.92,.13,3.01);
        for(let m=-1;m<=1;m++){
          const zz=z+m*.947+random()*.09, skin=choose([...palette,ivory,0x61c2f8,0xff9a50]);
          gem(skin,x,h+.36,zz,.257,.34,.31);
          orb(skin,x-s*.04,h+.78,zz,.355,.327,.38);
          gem(0x8acf5a,x,h+1.128,zz,.11,.128,.079,random()-.5);
          for(let eye of [-1,1]){
            gem(0x263756,x-s*.369,h+.792,zz+eye*.149,.034,.071,.039);
            gem(skin,x-s*.159,h+.41+random()*.27,zz+eye*.33,.105,.175,.11,eye*.47);
          }
        }
      }
    }
    // End markers stay outside the camera path.
    for(const z of [-2.9,L]){
      const x=s*3.966;
      add(rod,deep,x,1.93,z,.17,3.86,.17);
      for(let i=0;i<6;i++)add(rod,i%2?scarlet:ivory,x,.46+i*.56,z,.196,.49,.196);
      add(rod,gold,x,3.83,z,.235,.14,.235);
      orb(gold,x,4.17,z,.31);
      for(let row=0;row<4;row++)for(let col=0;col<6;col++)
        mark((row+col)%2?ivory:deep,x+s*(col+.5)*.297,3.62-row*.297,z,.3,.3,.075);
    }
    for(let k=0;k<3;k++)tree(s*(5+k*3),-12-k,-.38,.82+k*.28);
  }
  // A drooping ribbon of pennants frames the field at the starting line.
  for(let i=-7;i<=7;i++){
    const x=i*.511,h=3.49+.032*x*x;
    add(block,ivory,x,h,-2.9,.54,.043,.052,0,0,.064*x,bright);
    add(flag,palette[(i+8)%4],x,h-.31,-2.9,.282,.621,.043,0,0,PI,bright);
  }
  for(let i=0;i<33;i++){
    const a=PI*2*i/33,r=29+random()*15,x=r*sin(a),z=r*cos(a)+L*.3;
    const h=(alpine?21:12)*(random()*.6+.62)*(abs(x)<13?.61:1);
    if(abs(x)>14||z< -17){
      if(alpine){
        add(cone,0x5e91ac,x,h/2-.65,z,11,h,11);
        add(cone,ivory,x,h*.884-.6,z,2.61,h*.232,2.61);
      }else orb(ocean?0x63bbb1:0x68b774,x,-2,z,10,h,10);
    }
    const alt=10+random()*7;
    for(let k=-1;k<=1;k++)add(ball,ivory,x+k*2.72,alt,z,4.56,k===0?3.05:1.91,3.1,0,0,0,bright);
  }
  for(const [geometry,batches] of meshes)for(const [material,entries] of batches){
    const mesh=new T.InstancedMesh(geometry,material,entries.length);
    const color=new T.Color();
    entries.forEach(([mat,hex],i)=>{mesh.setMatrixAt(i,mat);mesh.setColorAt(i,color.setHex(hex))});
    scene.add(mesh);
  }
}

export function makeMeet(scene,camera,p,id){
  const c=courses[id],y=id===2 ? hill : flat, L=c.length;
  const {water:[poolIn,poolOut]}=c;
  const defaultScene={background:scene.background,fog:scene.fog};
  const originalFov=camera.fov;
  const sky=[0x77d8ff,0x64d7f7,0x91c9ff][id];
  scene.background=new T.Color(sky);
  scene.fog=new T.Fog(0xc8efff,16,67);
  const sun=new T.DirectionalLight(0xffefcc,2.12);sun.position.set(-6,11,5);
  const ambient=new T.HemisphereLight(0xfffeff,0xc9d8fc,1.98);
  scene.add(sun,ambient);
  scenery(scene,id,c,y);

  function mesh(geo,params){
    const m=new T.Mesh(geo,new T.MeshBasicMaterial(params));scene.add(m);return m;
  }
  const shade=new T.CircleGeometry(.61,24);
  const entrants=rivals(p,c.level).map((pet,i)=>{
    const bud=makeBud(pet),rig=new T.Group();
    rig.add(bud.root);scene.add(rig);
    const shadow=mesh(shade,{color:0x164148,transparent:true,opacity:.25,depthWrite:false});
    return {pet,bud,rig,shadow,x:lanes[i],i,z:0,time:0,boost:0,pace:.985+Math.random()*.03};
  });
  const player=entrants[1];
  const ring=mesh(new T.RingGeometry(.608,.671,48),{color:gold});
  const inside=mesh(new T.RingGeometry(.57,.608,48),{color:ivory});
  const pointer=mesh(new T.ConeGeometry(.193,.27,4),{color:gold});
  pointer.rotation.z=PI;
  const edge=mesh(new T.ConeGeometry(.248,.36,4),{color:deep,side:T.BackSide});
  const fx=new T.InstancedMesh(new T.OctahedronGeometry(),new T.MeshBasicMaterial(),160);
  fx.frustumCulled=false;
  fx.setColorAt(0,new T.Color(ivory));
  fx.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(fx);
  const obj=new T.Object3D(),col=new T.Color();
  function particle(x,h,z,size,color,tall=1,tilt=0){
    obj.position.set(x,h,z);obj.rotation.z=tilt;
    obj.scale.set(size,tall*size,size);
    obj.updateMatrix();
    fx.setMatrixAt(fx.count,obj.matrix);fx.setColorAt(fx.count++,col.setHex(color));
  }

  const order=(a,b)=>b.z-a.z || a.time-b.time || a.i-b.i;
  const state={countdown:3,time:0,rank:1,progress:0,section:'Ready',cheers:3,boosting:false,done:false,results:[]};
  let time=-3,anim=0,finishAnim=0,disposed=false;

  function section(z){
    if(z>=L)return 'Finish';
    if(z>=poolIn && z<poolOut)return 'Swim';
    if(id===2){
      if(z>=10 && z<19)return 'Climb';
      if(z>=23 && z<35)return 'Glide';
    }
    for(const pos of c.jumps)if(abs(pos-z)<1.7)return 'Hurdles';
    return 'Run';
  }
  // Resolve crossings inside the step so photo finishes don't depend on frame rate.
  function advance(delta){
    time+=delta;
    if(abs(time)<1e-10)time=0;
    if(time<=0)return;
    const dt=min(delta,time);
    for(const e of entrants){
      if(e.time)continue;
      const s=e.pet.stats;
      const part=section(e.z);
      let pace=part==='Glide'?3+.048*s.fly :
        part==='Swim'?1.87+.024*s.swim :
        part==='Climb'?1.62+.031*s.power :
        part==='Hurdles'?2.25+.028*s.power :
        2.82+.023*s.run;
      // The same energy and stamina model applies to all lanes.
      const fatigue=(e.z/L)**1.5*(1-s.stamina*.01)*(id===1?.35:id===2?.27:.12);
      pace*=e.pace*(.916+.0011*e.pet.food)*(1-fatigue)*(1+.026*sin(time*3+e.i*2));
      if(e.boost>0){
        const extra=part==='Run'?.43:part==='Glide'?.48:part==='Swim'?.51:.72;
        pace*=1+extra*min(dt,e.boost)/dt;
        e.boost=max(0,e.boost-dt);
      }
      e.z+=pace*dt;
      if(e.z>=L){
        e.time=time-(e.z-L)/pace;
        e.z=L;e.boost=0;
      }
    }
  }
  function pose(e,dt){
    const {x,z,rig,shadow,i}=e;
    const part=section(z),wet=part==='Swim';
    let h=y(z),action=time<0?'idle':e.time?'cheer':wet?'swim':'run';
    const slope=(y(z+.2)-y(z-.2))/.4;
    rig.rotation.x=0;
    if(wet){
      h-=.156*min(1,(z-poolIn)*2,(poolOut-z)*2);
      for(let k=0;k<12;k++){
        const t=(anim*1.83+k*.255+i*.317)%1,s=k%2?1:-1;
        particle(x+s*(.26+t*.42),.041+sin(t*PI)*(.1+.046*(k%5)),z-t*.87,
          .077*(1-t*.79),k%3?0xf0fffe:0x97ffff,1.52,s*.4);
      }
    }else if(part==='Glide'){
      const u=(z-23)/12;
      h=3.2*(1-u)+1.02*sin(u*PI);
      rig.rotation.z=.12*sin(anim*3.5);
      action='fly';
    }else {
      rig.rotation.z=0;
      rig.rotation.x=slope*.34;
      for (const pos of c.jumps){
        const r=(z-pos)/1.54;
        if(abs(r)<1){
          h+=1.05*(1-r*r);
          rig.rotation.x=r*.22;
          action='jump';
        }
      }
    }
    rig.position.set(x,h,z);
    e.bud.update(anim+i*2.17,dt,action,action==='idle'||e.time?0:e.boost?1:.85);
    shadow.position.set(x,y(z)+.045,z);
    shadow.rotation.x=-PI/2-Math.atan(slope);
    shadow.scale.setScalar(1-limit(h-y(z),0,4)*.102);
    shadow.material.opacity=wet?.14:.26-limit(h-y(z),0,4)*.043;
    if(e===player){
      for (const m of [ring,inside]){
        m.position.set(x,y(z)+.049,z);
        m.rotation.copy(shadow.rotation);
        m.scale.setScalar(e.boost?1.1+.073*sin(anim*18):1);
      }
      pointer.position.set(x,h+1.825+sin(anim*4)*.064,z);
      pointer.rotation.y=anim*1.6;
      edge.position.copy(pointer.position);
      edge.rotation.copy(pointer.rotation);
      if(e.boost){
        for(let k=0;k<24;k++){
          const t=(anim*1.51+k*.043)%1,s=k%2?1:-1;
          particle(x+s*(.35+t*.44+.11*sin(t*12)),h+.23+(k%7)*.172,z+.17-2*t,
            .082*(1-t),k%4?gold:ivory,1.54,s*t*.56);
        }
      }
    }
  }

  function frameCamera(){
    const portrait=limit((1.2-camera.aspect)/.68);
    const fov=mix(44,51,portrait);
    if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
    const launch=limit((time+3)/3);
    const ease=launch*launch*(3-2*launch);
    const z=player.z, x=player.x;
    const center=mix(x*.84,-.16,ease);
    const raised=max(0,player.rig.position.y-y(z));
    const gliding=id===2 && z>=23 && z<35;
    const aimHeight=.945+y(z)+raised*(gliding?.95:.275);
    const near=mix(3.72,5.65,ease);
    const width=mix(1.75,3.32,ease)-.59*portrait*sin(PI*z/L)**2;
    const distance=max(near,width/(tan(fov/2)*camera.aspect));
    const pan=1.9*cos(time*.51+.87)*ease-.24;
    // Raise the viewing angle on the approach to a climb, before the hill
    // has a chance to obscure the runners. Stay between the side pylons.
    const climb=id===2 ? ramp(z+distance,10,19)*(1-ramp(z,12,20)) : 0;
    const lift=distance*(mix(.106,.305+.098*sin(time*.61),ease)+climb*.33);
    camera.position.set(center+pan,aimHeight+lift,z+distance);
    camera.lookAt(center,aimHeight,z);
  }

  function update(dt){
    if(disposed||state.done)return state;
    anim+=dt;
    let remaining=dt;
    // The audience sees a short celebration while slower entrants finish.
    while(remaining>0 && !entrants.every(e=>e.time)){
      const scale=player.time?10:1;
      const step=min(remaining,1/90/scale);
      advance(step*scale);
      remaining-=step;
    }
    const list=[...entrants].sort(order);
    state.countdown=max(0,Math.ceil(-time));
    state.rank=list.indexOf(player)+1;
    state.time=player.time||max(0,time);
    state.progress=player.z/L;
    state.section=time<0?'Ready':section(player.z);
    state.boosting=player.boost>0;
    fx.count=0;
    for(const e of entrants)pose(e,dt);
    if(player.time){
      finishAnim+=dt;
      for(let i=0;i<74;i++){
        const t=(finishAnim*.75+i*.173)%1;
        particle(3.72*cos(i*13.79)+.29*sin(t*PI*4),4.9*(1-t),L+1.6*sin(i*8.21),
          .062,palette[i%4],1.96,anim*6+i);
      }
      if(finishAnim>.85 && list.every(e=>e.time)){
        state.done=true;
        state.results=list.map(e=>({name:e.pet.name,time:e.time,player:e===player}));
      }
    }
    fx.instanceMatrix.needsUpdate=true;
    if(fx.instanceColor)fx.instanceColor.needsUpdate=true;
    frameCamera();
    return state;
  }
  function cheer(){
    if(disposed||time<0||player.time||player.boost>0||state.cheers<1)return false;
    state.cheers--;
    player.boost=1.15+.0065*p.bond;
    state.boosting=true;
    return true;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;
    for(const e of entrants){
      e.rig.remove(e.bud.root);
      e.bud.dispose();
    }
    const resources=new Set();
    scene.traverse(o=>{
      if(o.geometry)resources.add(o.geometry);
      if(o.material)resources.add(o.material);
      if(o.isInstancedMesh)resources.add(o);
    });
    resources.forEach(resource=>resource.dispose());
    scene.clear();
    Object.assign(scene,defaultScene);
    camera.fov=originalFov;camera.updateProjectionMatrix();
  }
  update(0);
  return {update,cheer,dispose};
}

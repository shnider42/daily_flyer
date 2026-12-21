import * as T from './three.module.min.js';
const V=T.Vector3,{min,max,sin,cos,PI,exp,abs}=Math;
const {smoothstep,clamp}=T.MathUtils;
const ice=0xc8fcff;
const random=i=>{const f=sin(i*739.3)*179.65;return f-Math.floor(f)};

// Blast plumes share one dynamic vertex buffer for the entire field.
// Fragment trajectories start at the deck, distinct from the rider's
// momentum. Heavy fragments fly ballistically while smoke loses speed.
export class Blast{
  constructor(scene,course){
    this.scene=scene;
    this.space=course.id==='prism';
    this.bursts=[];
  }
  emit(f,start,origin,motion){
    const splash=!!f.splashPoint;
    const p=splash?f.splashPoint:f.blastOrigin;
    const anchor=p.clone().applyQuaternion(start.orient).add(origin);
    const item={anchor,orient:start.orient.clone(),age:splash?0:.035,splash,pieces:[]};
    const n=splash?64:102;
    for(let i=0;i<n;i++){
      const r=Math.random,a=r()*PI*2,ember=!splash&&i>=40,wood=ember&&i>=78;
      const force=splash?2+r()*4:ember?2+r()*14:.7+r()*3;
      const speed=new V(cos(a)*force,splash?1+r()*5:wood?2+r()*5:ember?1+r()*7:.2+r()*4,sin(a)*force);
      if(!splash)speed.z-=min(9,f.speed*.22)*(wood?1:.26);
      const color=splash?ice:wood?[0x964a23,0xf4ac51,0xffdf88,0x22202c][i%4]:
        ember?0xffcd54:i<13?0x564158:i<25?0xff4820:i<35?0xffbe27:0xfffee1;
      const size=splash?.09+r()*.15:wood?.038+r()*.081:ember?.013+r()*.034:.42+r()*.44;
      const life=splash?.27+r()*.59:wood?1+r()*.71:ember?.19+r()*.54:i<13?.64+r()*.59:.31+r()*.32;
      item.pieces.push({speed,tint:new T.Color(color),wood,ember,size:size*(.78+.22*motion),life,a});
    }
    if(this.bursts.length>=7)this.bursts.shift();
    this.bursts.push(item);
  }
  draw(camera,dt,clear){
    if(clear)this.bursts.length=0;
    if(!this.bursts.length){
      if(this.mesh)this.mesh.visible=false;
      return;
    }
    if(!this.mesh){
      const geo=new T.BufferGeometry(),cap=7*102*12;
      const attr=n=>new T.BufferAttribute(new Float32Array(cap*n),n).setUsage(T.DynamicDrawUsage);
      this.pos=attr(3);this.rgb=attr(4);
      geo.setAttribute('position',this.pos);geo.setAttribute('color',this.rgb);
      this.mesh=new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,vertexColors:true}));
      this.mesh.frustumCulled=false;this.mesh.renderOrder=3;this.scene.add(this.mesh);
    }
    const right=new V(1,0,0).applyQuaternion(camera.quaternion);
    const high=new V(0,1,0).applyQuaternion(camera.quaternion);
    const p=new V(),u=new V(),v=new V();
    let n=0;
    const vertex=(x,y,c,a)=>{
      this.pos.setXYZ(n,p.x+u.x*x+v.x*y,p.y+u.y*x+v.y*y,p.z+u.z*x+v.z*y);
      this.rgb.setXYZW(n++,c.r,c.g,c.b,a);
    };
    for(const shot of this.bursts){
      const {anchor,orient,age:t,splash}=shot;
      for(const {speed,tint,size,life,a,wood,ember} of shot.pieces){
        const f=t/life;
        if(f>=1)continue;
        const heavy=ember||splash;
        const travel=heavy?t:(1-exp(-3*t))/3;
        p.copy(speed).multiplyScalar(travel);
        if(heavy)p.y-=(this.space?.38:4.9)*t*t;else p.y+=t*1.34;
        if(p.y<-.05)continue;
        p.applyQuaternion(orient).add(anchor);
        const r=size*(heavy?1-f*f:.46+1.37*Math.sqrt(f));
        const angle=a+(wood?12:3)*t;
        u.copy(right).multiplyScalar(cos(angle)*r).addScaledVector(high,sin(angle)*r);
        v.copy(high).multiplyScalar(cos(angle)*r).addScaledVector(right,-sin(angle)*r);
        const alpha=clamp((1-f)*(heavy?3:1.19),0,1);
        if(heavy){
          if(!wood)v.copy(speed).applyQuaternion(orient).multiplyScalar((1-f)*(splash?.048:.024));
          else v.multiplyScalar(2.25);
          vertex(1,0,tint,alpha);vertex(-1,0,tint,alpha);vertex(.24,1,tint,alpha);
          vertex(-1,0,tint,alpha);vertex(1,0,tint,alpha);vertex(-.18,-1,tint,wood?alpha:0);
        }else{
          for(const s of [-1,1])for(const k of [-1,1]){
            vertex(0,0,tint,alpha);vertex(s,0,tint,0);vertex(0,k*1.18,tint,0);
          }
        }
      }
      shot.age+=dt;
    }
    this.bursts=this.bursts.filter(b=>b.age<1.76);
    this.pos.needsUpdate=this.rgb.needsUpdate=true;
    this.mesh.geometry.setDrawRange(0,n);this.mesh.visible=!!n;
  }
}

const shades={
  bazaar:[0x734252,0xbf715f,0xffc586],
  orchard:[0x634444,0xc99461,0xf4d897],
  storm:[0x293048,0x586573,0x9494ac],
  everest:[0x608fb5,0xbbd6ed,0xffffff],
  plunge:[0x596b8c,0xa3b8d4,0xe3edf7],
  vesuvius:[0x34212e,0x663937,0x945845],
  olympus:[0x82676f,0xcfb395,0xffecc8],
  alpine:[0x49612e,0x82993c,0xc7ca73],
  desert:[0x9c432e,0xd9743a,0xffbf79],
  night:[0x242937,0x405266,0x676683],
  forest:[0x743f2c,0xb57333,0xebac47],
  cable:[0x784443,0xb0674d,0xd6986d]
};

// The player can cross either edge of any bend. Extend an impact-local
// surface through the rail and trim streamed terrain at that exact plane.
// A small grid of near samples follows the player as they descend.
export class Runout{
  constructor(scene,course,fade=null){
    this.scene=scene;this.id=course.id;this.fade=fade;
    this.plane=new T.Plane(new V(0,1,0),1e6);
    this.planes=[this.plane];
    this.group=new T.Group();this.group.visible=false;
    scene.add(this.group);
  }
  include(group){
    group.traverse(o=>{if(o.material)o.material.clippingPlanes=this.planes});
  }
  clear(){
    if(!this.fall)return;
    this.fall=null;this.group.visible=false;
    this.plane.constant=1e6;
  }
  build(f){
    if(this.id==='prism'){
      // Slow orbital debris offers parallax even with no ground below.
      const coords=[],colors=[];
      for(let i=0;i<890;i++){
        const x=1+random(i+3)*105,y=-21+random(i+900)*70,z=16-random(i+1800)*230;
        coords.push(x,y,z);
        colors.push(.43+.57*random(i+2700),.82,1);
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(coords,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
      this.stars=new T.Points(g,new T.PointsMaterial({vertexColors:true,size:.075,transparent:true,opacity:.83}));
      this.group.add(this.stars);return;
    }
    if(f.terrain==='water'){
      // Repeat ripples in world metres so they stay sharp at the edges of
      // the adaptive grid, even when seen at a grazing angle.
      const tile=document.createElement('canvas');
      tile.width=tile.height=256;
      const c=tile.getContext('2d');
      const water={tide:'#0bb0ba',dam:'#347b99',glow:'#04506a'};
      c.fillStyle=water[this.id]??'#3683a6';c.fillRect(0,0,256,256);
      for(let i=0;i<410;i++){
        const x=random(102+i)*256,y=random(944+i)*256,r=2+random(i+99)*24;
        c.fillStyle=i%11===0?'#b5fbff88':i%3===0?'#12558338':'#6fe8f42b';
        for(const a of [x-256,x]){
          c.beginPath();c.moveTo(a,y);c.lineTo(a+r*.51,y-1.34);
          c.lineTo(a+r,y);c.lineTo(a+r*.65,y+.84);c.fill();
        }
      }
      const map=new T.CanvasTexture(tile);
      // As the shot levels out, show open water under the bridge all
      // the way to the panorama, including the uphill side of the fall.
      const width=this.fade?560:168,depth=this.fade?620:290;
      map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(width*18/168,depth*28/290);
      this.ground=new T.Mesh(new T.PlaneGeometry(width,depth),new T.MeshBasicMaterial({map,side:T.DoubleSide}));
      this.ground.rotation.x=-PI/2;this.group.add(this.ground);
    }
    if(f.terrain==='slope'){
      const g=new T.BufferGeometry(),count=71;
      const attr=()=>new T.BufferAttribute(new Float32Array(count*count*3),3).setUsage(T.DynamicDrawUsage);
      this.xyz=attr();this.rgb=attr();this.count=count;
      const idx=[];
      for(let i=0;i<count-1;i++)for(let j=0;j<count-1;j++){
        const n=i*count+j;
        idx.push(n,n+1,n+count+1,n,n+count+1,n+count);
      }
      g.setIndex(idx);g.setAttribute('position',this.xyz);g.setAttribute('color',this.rgb);
      this.ground=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
      this.ground.frustumCulled=false;
      this.group.add(this.ground);
      this.palette=shades[this.id].map(s=>new T.Color(s));
    }
    if(this.fade)this.ground.material.onBeforeCompile=this.fade;
    const ring=new T.RingGeometry(.72,1,32);
    this.ripple=new T.Mesh(ring,new T.MeshBasicMaterial({color:0xcfffff,transparent:true,side:T.DoubleSide,opacity:.8,depthWrite:false}));
    this.ripple.rotation.x=-PI/2;
    this.group.add(this.ripple);
    this.shadow=new T.Mesh(new T.CircleGeometry(1,20),new T.MeshBasicMaterial({color:0x172139,transparent:true,opacity:.4,depthWrite:false,side:T.DoubleSide}));
    this.group.add(this.shadow);
  }
  surface(f,p){
    if(f.terrain==='water'){
      this.ground.position.set(this.fade?f.edge:f.edge+f.side*83.75,-7.015,-86);
      return;
    }
    const midX=Math.floor(f.side*(p.x-f.edge)/3)*3,midZ=Math.floor(p.z/3)*3;
    if(midX===this.midX&&midZ===this.midZ)return;
    this.midX=midX;this.midZ=midZ;
    const {count,xyz,rgb,palette}=this,mid=(count-1)/2;
    const delta=n=>.375*n+Math.sign(n)*max(abs(n)-24,0)**2*(this.fade?2.3:.95);
    const c=new T.Color();
    for(let i=0;i<count;i++){
      const z=midZ+delta(i-mid);
      for(let j=0;j<count;j++){
        const gap=midX+delta(j-mid),d=this.fade?gap:max(.001,gap),x=f.edge+f.side*d;
        // The inner flank runs under the road. Keep the exposed face
        // on the exact physics surface, even on a banked hairpin.
        const y=d<0?d*.88:f.ground(x,z);
        const facets=random(Math.round(x*19+z*117));
        const grad=(f.ground(x,z+.1)-y)*6;
        const k=d<0?.12+.17*facets:clamp(.52+.45*(y+.69*d)+.22*grad+.17*(facets-.5),0,1);
        if(k<.5)c.copy(palette[0]).lerp(palette[1],k*2);
        else c.copy(palette[1]).lerp(palette[2],2*k-1);
        if(this.id==='vesuvius'&&k<.16&&d>4)c.set(k<.088?0xffb831:0xec4624);
        const n=i*count+j;
        xyz.setXYZ(n,x,y-.064,z);rgb.setXYZ(n,c.r,c.g,c.b);
      }
    }
    xyz.needsUpdate=rgb.needsUpdate=true;
  }
  draw(f,p,base,orient){
    const terrain=f.terrain;
    if(this.fall!==f){
      this.fall=f;
      this.group.position.copy(base);
      this.group.quaternion.copy(orient);
      this.group.visible=true;
      if(!this.group.children.length)this.build(f);
      this.midX=Infinity;
      if(this.stars)this.stars.scale.x=f.side;
      this.plane.setFromNormalAndCoplanarPoint(new V(-f.side,0,0).applyQuaternion(orient),
        new V(f.edge+f.side*.23,0,0).applyQuaternion(orient).add(base));
    }
    if(terrain==='space')return;
    this.group.position.copy(base);this.group.quaternion.copy(orient);
    this.surface(f,p);
    const ground=f.ground(p.x,p.z);
    const out=(p.x-f.edge)*f.side>.6;
    this.shadow.visible=out&&p.y-ground<5;
    if(this.shadow.visible){
      this.shadow.position.set(p.x,ground+.015,p.z);
      this.shadow.quaternion.setFromUnitVectors(new V(0,0,1),
        new V(ground-f.ground(p.x+.1,p.z),.1,ground-f.ground(p.x,p.z+.1)).normalize());
      this.shadow.scale.set(.52,.88,1);
      this.shadow.material.opacity=.4*clamp(1-(p.y-ground)/5,0,1);
    }
    this.ripple.visible=!!f.splashPoint&&f.age-f.splashAt<1.5;
    if(this.ripple.visible){
      const t=(f.age-f.splashAt)/1.5;
      this.ripple.position.copy(f.splashPoint);this.ripple.position.y=-6.96;
      this.ripple.scale.setScalar(.38+4*Math.sqrt(t));
      this.ripple.material.opacity=.69*(1-t);
    }
  }
}

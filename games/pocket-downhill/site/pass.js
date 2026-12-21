import * as T from './three.module.min.js';
import {brakeStrip,mountainMarker,opening,road} from './physics.js';
import {scenery} from './scenery.js';
import {ribbons} from './ribbon.js';
import {surfaces,paint} from './surfaces.js';
const V=T.Vector3, sin=Math.sin,cos=Math.cos,abs=Math.abs;

// Open the lens and bring the follow camera down closer to the road.
// Both renderers use physical speed, independent of the displayed units.
export function rideLens(v,motion){
  const speed=Math.min(1,Math.max(0,(v-2)/20));
  const amount=speed*(2-speed)*motion;
  return {focal:1-.19*amount,height:1-.17*amount};
}
const palettes={
  everest:['#c9e8f3','#9fc8e3','#fff9f2','#506584','#687a94','#394c6a'],
  vesuvius:['#442e39','#633c3c','#2c2230','#3e2637','#764040','#291e2a'],
  olympus:['#d6c6a1','#ad93a1','#ffebbe','#9383a1','#c6a79e','#776886'],
  plunge:['#cbd6ed','#acbedc','#ffecdf','#566175','#80849b','#434d66'],
  alpine:['#9eb558','#849c41','#c3ca71','#797e6e','#a2ada0','#605f5a'],
  coast:['#d9b365','#b1904e','#efcc84','#ad8869','#d2b693','#826652'],
  forest:['#af8040','#907139','#cf9944','#716452','#93866d','#5c5141'],
  desert:['#dd844d','#c96934','#efae69','#bb5d37','#e58b4e','#a3462c'],
  night:['#364a56','#364252','#4b5e6b','#474858','#575769','#353344']
};

export function survey(course){
  const samples=[];
  let h=0, X=0,Y=0,Z=0;
  for(let s=-128;s<course.length+350;s++){
    const r=road(course,s+.5);
    samples.push({X,Y,Z,h});
    X+=sin(h+r.curve*.5); Z-=cos(h+r.curve*.5); Y-=r.grade; h+=r.curve;
  }
  function axis(s){
    const i=Math.floor(s),a=samples[i+128], b=samples[i+129],t=s-i;
    return {X:a.X+t*(b.X-a.X),Y:a.Y+t*(b.Y-a.Y),Z:a.Z+t*(b.Z-a.Z),h:a.h+t*(b.h-a.h)};
  }
  const cliff=!!course.drops||['alpine','coast','plunge'].includes(course.id);
  function point(s,x,y=0){
    const p=axis(s), d=Math.max(0,abs(x)-course.width/2-1.2);
    // Both decks of a split share the same banked plane, even at offsets
    // beyond the width of the central road.
    if(course.forks)return new V(p.X+x*cos(p.h),p.Y+y-road(course,s).bank*x,p.Z+x*sin(p.h));
    let rim=0;
    if(d>0){
      const mass=sin(s*.081+x*.06)+.37*sin(s*.43+x*.46)+1.1*sin(s*.026);
      if(x<0)rim=.23*d+.37*Math.max(d-5.8,0)+Math.min(.12*d,2.2)*mass;
      else rim=-(cliff?.2:.14)*d-(cliff?.25:.1)*Math.max(d-4.8,0)+Math.min(.06*d,1.8)*mass;
    }
    return new V(p.X+x*cos(p.h),p.Y+y+rim-road(course,s).bank*Math.sign(x)*Math.min(abs(x),course.width/2+1.2),p.Z+x*sin(p.h));
  }
  return {point,axis};
}

class Batch{
  p=[]; c=[]; uv=[]; idx=[];
  quad(a,b,c,d,col,u=0,v=0,w=1,h=1,alt=null){
    const n=this.p.length/3;
    this.p.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,d.x,d.y,d.z);
    const color=new T.Color(col);
    for(let i=0;i<4;i++){
      if(i===2 && alt)color.set(alt);
      this.c.push(color.r,color.g,color.b);
    }
    this.uv.push(u,v,w,v,w,h,u,h);
    this.idx.push(n,n+1,n+2,n,n+2,n+3);
  }
  add(group,mat){
    if(!this.idx.length)return;
    let g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    g.setIndex(this.idx); group.add(new T.Mesh(g,mat));
  }
}

export function roadMaterials(course){
  const map=document.createElement('canvas');map.width=map.height=512;
  const finish=surfaces[course?.id];
  const [r,g,b]=finish?.base??[94,99,104];
  let ctx=map.getContext('2d'),data=ctx.createImageData(512,512);
  let n=98;
  const rng=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296);
  for(let j=0;j<512;j++)for(let i=0;i<512;i++){
    const tone=(rng()+rng()+rng()-1.5)*16+Math.sin(i*.049)*2+Math.cos(i*.098)*1.5+3*sin(j*.01227)*sin(i*.03682)+Math.max(0,22-Math.min(i,511-i))*.7;
    const k=(j*512+i)*4;
    data.data[k]=tone+r;data.data[k+1]=tone+g;data.data[k+2]=tone+b;data.data[k+3]=255;
  }
  ctx.putImageData(data,0,0);
  // Coarser aggregate stays visible between the wheels and the bottom
  // edge of a portrait display, even when the fine grain mipmaps away.
  for(let i=0;i<690;i++){
    ctx.fillStyle=i%2?'#ece6d82b':'#22253340';
    ctx.fillRect(rng()*512,rng()*512,1+3*rng(),1+2*rng());
  }
  ctx.strokeStyle='#32383c33';ctx.lineWidth=1.1;
  for(let i=0;i<7;i++){
    let x=rng()*512,y=rng()*512;ctx.beginPath();ctx.moveTo(x,y);
    for(let j=0;j<20;j++){x+=rng()*10-3;y+=rng()*8-5;ctx.lineTo(x,y)}
    ctx.stroke();
  }
  if(finish)paint(course.id,ctx,rng);
  const tex=new T.CanvasTexture(map);tex.colorSpace=T.SRGBColorSpace;
  tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
  const p={side:T.DoubleSide,vertexColors:true};
  return {solid:new T.MeshBasicMaterial(p),pave:new T.MeshBasicMaterial({...p,map:tex})};
}

export function buildChunk(course,layout,from,to,materials){
  const group=new T.Group(),{point}=layout,w=course.width/2;
  const night=course.id==='night',usa=['coast','forest','desert'].includes(course.id),plunge=course.id==='plunge';
  const {id,drops}=course,ice=id==='everest',lava=id==='vesuvius',marble=id==='olympus';
  const colors=palettes[course.id];
  let seed=175+Math.abs(from*13);
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const solid=new Batch(),surface=new Batch();
  const band=(s,t,a,b,y,color)=>solid.quad(point(s,a,y),point(s,b,y),point(t,b,y),point(t,a,y),color);
  const wall=(s,t,x,y,z,c)=>solid.quad(point(s,x,y),point(t,x,y),point(t,x,z),point(s,x,z),c);
  const flat=(s,x1,x2,y1,y2,c)=>solid.quad(point(s,x1,y1),point(s,x2,y1),point(s,x2,y2),point(s,x1,y2),c);
  const line=night?'#afaebb':marble?'#ffcf64':ice?'#b6f6ff':lava?'#ffcd8b':'#f7f0d9';
  const pavement=night?'#928ea5':id==='desert'?'#ffe6d2':ice?'#d0e8ff':lava?'#c59d96':marble?'#ffe6df':'#ffffff';
  const shoulder=night?'#404252':usa?'#b49771':plunge?'#8891ad':ice?'#5784af':lava?'#652e28':marble?'#253963':'#b3ad96';
  const rail=night?'#72738b':marble?'#e6c898':lava?'#593d46':ice?'#7097b9':'#b2bab9';
  const dark=night?'#343550':marble?'#6a556b':lava?'#2b202e':ice?'#344e73':'#687781';
  const cap=night?'#b0afba':marble?'#fff6d4':lava?'#f68445':'#e8e7de';
  if(course.forks)ribbons(course,layout,from,to,solid,surface);
  else for(let s=from;s<to;s+=2){
    const t=s+2;
    const marker=drops&&mountainMarker(course,s);
    surface.quad(point(s,-w),point(s,w),point(t,w),point(t,-w),pavement,0,s/10,1,t/10);
    if(usa){
      for(const k of [-1,1])band(s,t,.06*k,.17*k,.013,'#f9bd49');
    }else if(!(s%8))band(s,s+3.6,-.076,.076,.017,night||plunge||ice?'#ffbd67':line);
    if(s%8===6){
      band(s,s+.23,-.115,.115,.016,night?'#292936':'#414348');
      band(s+.025,s+.16,-.075,.075,.027,usa||night?'#ffcd60':'#ede5cf');
    }
    for(const k of [-1,1]){
      const x=w*k, post=x+k*.8;
      band(s,t,x-k*.38,x-k*.23,.014,line);
      band(s,t,x,x+k*.55,0,shoulder);
      if(marble){
        // A repeating gold key runs just outside the racing line.
        const key=(a,b,u,v)=>band(s+a,s+b,x+u*k,x+v*k,.018,line);
        key(0,1.1,.07,.15);key(1,1.1,.07,.46);key(.42,1,.38,.46);
        key(.42,.51,.25,.38);key(1.4,2,.07,.15);key(1.4,1.49,.07,.46);
      }else if((ice||lava)&&s%4===0){
        band(s,t,x-.1*k,x+.28*k,.012,ice?'#4bbcdc':'#ec6229');
      }
      band(s,t,x+k*.55,x+k*1.2,0,colors[0]);
      if(s%4===0){
        band(s,s+.26,x-k*.77,x-k*.50,.016,night?'#333244':'#4a4e56');
        band(s+.02,s+.17,x-k*.74,x-k*.53,.026,night?'#fffbd9':'#e7dfb1');
      }
      // A corrugated metal rail has a bright cap and dark fold.
      wall(s,t,post,marble||lava?0:.47,.77,rail);
      wall(s,t,post-k*.04,.53,.61,dark);
      wall(s,t,post-k*.04,.72,.78,cap);
      band(s,t,post-k*.04,post+k*.105,.78,night?'#9296b5':drops?cap:'#e8eadf');
      if(s%4===0){
        flat(s,post-.073,post+.073,0,.77,dark);wall(s,s+.16,post+k*.065,0,.78,rail);
        if(s%8===0){
          flat(s-.025,post-.085,post+.085,.55,.72,night?'#ff875b':'#ff5e1d');
          if(s%16===0){
            flat(s,post-.07,post+.07,.76,1.11,line);
            flat(s-.02,post-.07,post+.07,.88,1.03,'#30343a');
            flat(s-.04,post-.045,post+.045,.91,1,k>0?'#ff6434':'#fff1bc');
          }
        }
      }
      // Short facets run with the shoulder. Broken color along the verge helps convey speed.
      if(s%4===0){
        let a=1.2;
        for(const b of [2,4,7,11,16,23,29]){
          const d=x+a*k,e=x+b*k;
          const idx=(b>=11&&k<0&&course.id!=='forest')?3:0;
          const c1=colors[idx+(rng()<.63?0:rng()<.5?1:2)];
          const c2=colors[idx+(rng()<.53?0:rng()<.5?1:2)];
          solid.quad(point(s,d),point(s,e),point(s+4,e),point(s+4,d),c1,0,0,1,1,c2);
          a=b;
        }
      }
      const section=course.sections.find(q=>s>=q.from&&s<q.to);
      // Warning poles and bars use the same stations as the HUD.
      if(marker||plunge&&brakeStrip(s)){
        const p=s+1, m=x+1.06*k;
        flat(p,m-.069,m+.069,0,3.24,'#ff420a');
        for(const y of [1.65,2.52,3])flat(p-.02,m-.072,m+.072,y,y+.18,'#fff9eb');
        const reach=(marker?drops.some(d=>d.poles===p):p===opening.poles)?2.5:1.55;
        for(const offset of [0,.95]){
          band(p+offset,p+offset+.42,x-k*reach,x-k*.42,.024,'#ff631f');
        }
      }
      const first=!!drops||plunge&&s<opening.exit;
      if(section&&section.curve*k<-.009 && s%(first?10:20)===0 && s>section.from+7 && s<section.to-6){
        const m=x+1.04*k;
        const scale=first?1.7:1;
        const sign=(dx,dy)=>point(s-.05,m+k*dx*scale,1.49+dy*scale);
        flat(s,m-.052,m+.052,0,1.63,dark);
        flat(s-.01,m-.42*scale,m+.42*scale,1.49-.47*scale,1.49+.47*scale,'#242b36');
        flat(s-.03,m-.37*scale,m+.37*scale,1.49-.42*scale,1.49+.42*scale,first?'#ff691d':'#ffbc34');
        for(let l of [-1,1]){
          solid.quad(sign(.11,l*.42),sign(.36,l*.42),sign(-.04,0),sign(-.30,0),'#20262a');
        }
      }
    }
  }
  if(course.length>=from&&course.length<to){
    const end=course.length;
    for(let i=0;i<20;i++)for(let j=0;j<4;j++)band(end-j*.5,end-j*.5-.5,(i-10)*w/10,(i-9)*w/10,.033,(i+j)%2?'#ffffee':'#172431');
    for(let k of [-1,1])flat(end,(w-.38)*k,(w+.13)*k,0,5,'#f55729');
    flat(end,-w,w,3.8,5.15,'#182333');
    for(let i=0;i<32;i++)for(let j=0;j<3;j++)flat(end-.1,(i-16)*w/16,(i-15)*w/16,3.94+.36*j,4.3+.36*j,(i+j)%2?'#fff5de':'#202939');
  }
  surface.add(group,materials.pave);solid.add(group,materials.solid);
  scenery(group,course,from,to,point,Math.abs(678757+from*131));
  return group;
}

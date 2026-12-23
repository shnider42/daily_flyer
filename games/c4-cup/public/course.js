import * as T from './vendor/three.module.js';
import {scenery} from './scenery.js';
import {venueEdges,terrain,hillside,furniture} from './landmarks.js';

export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const xyz=(p,d,y=0)=>[p.x+Math.cos(p.heading)*d,p.y+d*p.bank+y,p.z+Math.sin(p.heading)*d];
const color=x=>new T.Color(x);
function painted(w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;draw(canvas.getContext('2d'),w,h);
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function pavement(){
 let seed=135;const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296);
 return painted(512,1024,(c,w,h)=>{
  const a=c.createImageData(w,h);
  for(let x=0;x<w;x++){
   const lane=x/w, rx=rand()*5-3;
   const rubber=[.2,.31,.56,.68].reduce((n,u)=>n+Math.exp(-((lane-u)**2)/.0019),0);
   for(let y=0;y<h;y++){
    const k=4*(x+y*w),v=98+(rand()-.5)*34+rx-rubber*13+2*Math.sin(18*lane+y*.024)+(x%167<1?-12:0);
    a.data.set([v-4,v-2,v,255],k);
   }
  }c.putImageData(a,0,0);
  for(let j=0;j<35;j++){
   let x=rand()*w,y=rand()*h;c.beginPath();c.moveTo(x,y);
   c.bezierCurveTo(x+60,y+28,x-16,y+85,x+rand()*30,y+177);
   c.lineWidth=rand()*.8+.15;c.strokeStyle='#24252555';c.stroke();
  }
 });
}
function sky(id){
 const top=[0x3d89ce,0x337dc8,0x2079cd,0x506699][id],haze=[0xd1e5f0,0xffedce,0xc4ecfb,0xffd2a6][id];
 const mat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{zenith:{value:color(top)},horizon:{value:color(haze)}},
  vertexShader:`varying vec3 pos;void main(){ pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 pos;
  uniform vec3 horizon,zenith;
  float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float n(vec2 p){
    vec2 i=floor(p),u=fract(p); u=u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1.,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
  }
  void main(){vec3 dir=normalize(pos);float t=clamp(dir.y,0.,1.);
   vec3 col=mix(horizon,zenith,pow(smoothstep(0.,.62,t),.46));
   vec2 st=dir.xz*2.6/(t+.02);
   float noise=n(st)*.53+.28*n(st*2.3)+.13*n(st*4.5)+.06*n(st*10.);
   col=mix(col,vec3(1.,.985,.96),smoothstep(.54,.76,noise)*smoothstep(.03,.18,t)*.86);
   float sun=max(0.,dot(dir,normalize(vec3(-.62,.43,-.6))));
   col+=vec3(1.,.86,.64)*(.36*pow(sun,28.)+.75*pow(sun,700.)+.45*smoothstep(.9991,.9994,sun));
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }`});
 const dome=new T.Mesh(new T.SphereGeometry(2500,28,18),mat);dome.renderOrder=8;return dome;
}

function signage(scene,t,s,d,y,w,h,text,background,foreground){
 const p=t.at(s), tex=painted(w>4?1024:128,128,(c,W,H)=>{
 c.fillStyle=background;c.fillRect(0,0,W,H);c.fillStyle=foreground;c.font='italic 900 '+(W>200?89:66)+'px Arial';c.textAlign='center';c.textBaseline='middle';
 c.fillText(text,W/2,H*.54,W*(W>200?.79:.93));
 if(W>200){for(let i=0;i<3;i++){c.fillStyle='#f2352e';c.fillRect(17+i*22,16,13,96);c.fillRect(W-30-i*22,16,13,96)}}
 });
 const box=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}));box.position.set(...xyz(p,d,y));box.rotation.y=-p.heading;scene.add(box);
}
export function circuit(t,env){
 const scene=new T.Scene(),id=t.id===4?3:t.id,fog=[0xd1e5f0,0xffedce,0xc4ecfb,0xffd2a6][id];
 scene.environment=env;scene.fog=new T.Fog(fog,120,660);scene.background=color(fog);
 const skybox=sky(id);scene.add(skybox,scenery(t));
 const sun=new T.DirectionalLight(id===3?0xffd6ae:0xfff3df,2.28);sun.position.set(-45,65,-30);
 scene.add(sun,new T.HemisphereLight(0xd9ebff,0xd5c8b4,1.92));
 const asphalt=pavement();asphalt.wrapT=T.RepeatWrapping;
 const paint=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),road=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,map:asphalt});
 const W=t.width/2, edge=W+4.5, total=Math.ceil(t.length/3.2), len=t.length/total;
 const blue=id===3,oval=id===2,venue=!!t.turns;
 const colors=new Map(),faces=()=>({p:[],c:[],uv:[]});
 function quad(g,a,b,c,d,col,u=0,v=0){
  g.p.push(...a,...b,...c,...a,...c,...d);
  if(col!=null){
   if(!colors.has(col))colors.set(col,color(col).toArray());
   let m=colors.get(col);for(let k=0;k<6;k++)g.c.push(...m)
  }else g.uv.push(0,u,1,u,1,v,0,u,1,v,0,v);
 }
 function finish(g,mat){
  let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(g.p,3));
  if(g.c.length)geo.setAttribute('color',new T.Float32BufferAttribute(g.c,3));
  if(g.uv.length)geo.setAttribute('uv',new T.Float32BufferAttribute(g.uv,2));
  geo.computeBoundingSphere();
  const part=new T.Mesh(geo,mat);
  part.userData.chunk=true;scene.add(part);
 }
 const texRepeat=Math.round(t.length/29);
 let bends=[];
 for(let start=0;start<total;start+=90){
  let g=faces(),roadway=faces();
  for(let i=start;i<Math.min(start+90,total);i++){
   const s=i*len,p=t.at(s),q=t.at(s+len);
   const strip=(d,e,h,k,c)=>quad(g,xyz(p,d,h),xyz(p,e,k),xyz(q,e,k),xyz(q,d,h),c);
   quad(roadway,xyz(p,-W),xyz(p,W),xyz(q,W),xyz(q,-W),null,i/total*texRepeat,(i+1)/total*texRepeat);
   if(venue){
    venueEdges(t,s,s+len,(a,b,c,d,h,k,tint)=>quad(g,xyz(p,a,h),xyz(p,b,k),xyz(q,d,k),xyz(q,c,h),tint));
    // Carry the slope past the rail. Dropping directly to the base plane
    // makes the high points look like an elevated highway.
    for(const side of [-1,1]){
     hillside(t,s,s+len,side,(a,b,c,d,col)=>quad(g,xyz(p,...a),xyz(p,...b),xyz(q,...c),xyz(q,...d),col));
     const rim=(pt,u)=>{
      const {d,run,rise,grade}=terrain(t,u,side),x=d+side*run,f=x+side*Math.min(16,run*.42);
      return [xyz(pt,x,rise-.09-run*grade),xyz(pt,f,-.27-pt.y-pt.bank*f)];
     };
     const [a,b]=rim(p,s),[d,e]=rim(q,s+len);
     quad(g,a,b,e,d,blue?0x768742:id===1?0xc1a063:t.ground);
    }
    continue;
   }
   for(let side of [-1,1]){
    let w=side*W,e=side*edge;
    let curb=side*p.curve>.0026&&!oval;
    strip(w,e,0,0,oval?0x83868a:t.ground);
    strip(w-side*.23,w,.026,.026,oval&&side<0?0xffd526:0xf5f4e7);
    if(curb){
     strip(w,w+side*1.1,.018,.07,i%2?0xf4f2de:0xdb302f);
     strip(w+side*1.1,w+side*1.35,.07,.02,0xdddccb);
    }
    if(oval)for(let lane of [.33,.67])if(i%6<2)strip(w*lane,w*lane+side*.105,.02,.02,0xe8e3d5);
    strip(e,e,0,.87,oval?0xe4e1dc:0xa7a9a8);
    strip(e,e+side*.3,.87,.87,0xe0e0dc);
    strip(e-side*.7,e,0.012,.012,oval?0x68696f:0x678244);
    if(!oval){
     strip(e-side*.03,e-side*.03,.31,.4,0x757779);
     strip(e-side*.03,e-side*.03,.61,.7,0x797b7d);
    }
    if(Math.abs(p.curve)>.006&&p.curve*side<0&&i%3!==0)strip(e-side*.06,e-side*.06,.06,.83,i%3===1?0xf64431:0xfaf8ef);
    const d=e+side*22;
    quad(g,xyz(p,e),xyz(p,d,-.24-p.y-p.bank*d),xyz(q,d,-.24-q.y-q.bank*d),xyz(q,e),t.ground);
   }
   if(!oval&&Math.abs(p.curve)>.005&&Math.abs(t.at(s-len).curve)<=.005&&(!bends.length||s-bends.at(-1).s>200))
    bends.push({s,side:-Math.sign(p.curve)});
  }finish(g,paint);finish(roadway,road);
 }
 if(venue){
  const posts=faces(),signs=faces(),hex=v=>'#'+v.toString(16).padStart(6,'0');
  const markers=furniture(t).items;
  // Each label has a slot in one atlas, including the repeated brake boards.
  const slots=new Map();
  for(const item of markers)if(!slots.has(item.text))slots.set(item.text,slots.size);
  const H=128*slots.size;
  const atlas=painted(1024,H,c=>{
   for(const m of markers){
    const y=slots.get(m.text)*128;
    c.fillStyle=hex(m.panel);c.fillRect(0,y,1024,128);
    c.fillStyle=hex(m.ink);
    c.textAlign='center';c.textBaseline='middle';
    if(m.bridge||oval){
     c.font='italic 900 88px Arial,sans-serif';
     for(let k=0;k<3;k++)for(const x of [32,936])c.fillRect(x+21*k,y+24,14,80);
     c.fillText(m.text,512,y+67,780);
    }else{
     c.font='900 98px Arial,sans-serif';
     const scale=810/c.measureText(m.text).width;
     c.save();c.scale(scale,1);c.fillText(m.text,512/scale,y+66);c.restore();
    }
   }
  });
  for(const m of markers){
   for(const face of m.faces)quad(posts,...face);
   const y=slots.get(m.text)*128;
   quad(signs,...m.panelPoints,null,1-(y+126)/H,1-(y+2)/H);
  }
  if(markers.length){
   finish(posts,paint);
   finish(signs,new T.MeshBasicMaterial({map:atlas,side:T.DoubleSide}));
  }
 }
 for(let {s,side} of bends)for(let j=1;j<=3;j++){
  const m=j*50;
  signage(scene,t,s-m,side*(W+2.5),1.15,1.55,1.35,String(m),'#fcfbef','#151820');
 }
 const stripes=faces(),tile=t.width/26;
 for(let k=0;k<3;k++){
  let p=t.at(k*tile),q=t.at((k+1)*tile);
  for(let j=0;j<26;j++){const x=-W+tile*j;quad(stripes,xyz(p,x,.031),xyz(p,x+tile,.031),xyz(q,x+tile,.031),xyz(q,x,.031),(j+k)%2?0x1e2023:0xfaf9ee)}
 }
 for(let j=0;j<14;j++){
  const d=(j%2?1:-1)*2.38,s=-3.7-j*3.37,p=t.at(s+2.5),q=t.at(s+2.32),r=t.at(s+1.02);
  quad(stripes,xyz(p,d-1.36,.033),xyz(p,d+1.36,.033),xyz(q,d+1.36,.033),xyz(q,d-1.36,.033),0xf3f4eb);
  for(let side of [-1,1])quad(stripes,xyz(p,d+1.36*side,.033),xyz(p,d+1.22*side,.033),xyz(r,d+1.22*side,.033),xyz(r,d+1.36*side,.033),0xf3f4eb);
 }
 finish(stripes,paint);
 const pole=t.at(0), beam=(d,y,w,h,l)=>{
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,l),new T.MeshBasicMaterial({color:0x282b30}));
  mesh.position.set(...xyz(pole,d,y)); mesh.rotation.y=-pole.heading;scene.add(mesh);
 };
 const span=W+(venue?4.95:2.9);
 for(let side of [-1,1]){
  const h=7.6-side*span*pole.bank;
  beam(side*span,h*.5,.45,h,.45);
 }
 beam(0,6.8,span*2+.6,1.85,.5);
 signage(scene,t,-.3,0,6.8,span*2+.2,1.8,'DFE    /    C4 CUP     '+t.name.toUpperCase(),'#151a21','#fffaf2');
 return {scene,skybox};
}

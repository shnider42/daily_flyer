// All five horizons use the same low-poly primitives. Bake facade light into
// vertex colors once, so the skyline, trees and railings share a draw call.
import * as T from './three.module.js';

export const themes = [
  {sky:'#248adf',horizon:'#ffefd4',fog:'#c2e4f0',sun:'#fff1d1',ambient:'#e5f1ff',pavement:'#d7c9b9',concrete:'#efded1',accent:'#137d90',accent2:'#ff5c43',rail:'#ffa122'},
  {sky:'#6562a3',horizon:'#ffbf76',fog:'#e5a387',sun:'#ffdbb1',ambient:'#eedafa',pavement:'#baa499',concrete:'#d9bbab',accent:'#8e3940',accent2:'#f6bd30',rail:'#37adab'},
  {sky:'#14103d',horizon:'#e24898',fog:'#5c4182',sun:'#e7d3ff',ambient:'#b5c6ff',pavement:'#686783',concrete:'#9794b1',accent:'#10dce4',accent2:'#fc4789',rail:'#fef443'},
  {sky:'#458bc7',horizon:'#fff2cd',fog:'#c6d7d7',sun:'#fff0c8',ambient:'#e8f0ff',pavement:'#cdc6b0',concrete:'#eadcc6',accent:'#367f76',accent2:'#ec8744',rail:'#df3936'},
  {sky:'#974ca1',horizon:'#ffad47',fog:'#f5a788',sun:'#ffdaab',ambient:'#ffdcfc',pavement:'#e2b69c',concrete:'#f5caaa',accent:'#d43c6c',accent2:'#27bdbc',rail:'#ffdf48'}
];
const {sin,cos,PI,sqrt,abs,hypot}=Math, TAU=PI*2;
const up=[0,1,0];
const add=(a,b,s=1)=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
const sub=(a,b)=>add(a,b,-1);
const unit=a=>a.map(v=>v/Math.max(.001,hypot(...a)));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const planar=a=>[cos(a),0,-sin(a)];
const at=(p,a,d,h=0)=>[p[0]+cos(a)*d,p[1]+h,p[2]-sin(a)*d];

export function addScenery(scene,map) {
  const theme=themes[map], night=map===2, beach=map===0||map===4;
  const frames=[];
  let seed=7447+map;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296}
  const rand=(a,b)=>a+(b-a)*random(), pick=a=>a[Math.floor(rand(0,a.length))];

  // Infinite sky. The disk & glow are analytical so they stay circular while turning.
  const su=[[-.58,.246,-1],[-.12,.19,-1],[-.28,.28,-1],[.5,.48,-1],[.02,.145,-1]][map];
  const sky=new T.Mesh(new T.SphereGeometry(1,24,14),new T.ShaderMaterial({
    depthWrite:false, side:T.BackSide,
    uniforms:{
      top:{value:new T.Color(theme.sky)}, horizon:{value:new T.Color(theme.horizon)},
      mid:{value:new T.Color(['#64ceff','#f38471','#493080','#93ddeb','#ff656a'][map])},
      sun:{value:new T.Vector3(...su).normalize()}, disk:{value:[.034,.06,.036,.045,.111][map]},
      glow:{value:new T.Color(['#ffffec','#fff3bf','#bcddff','#fffad4','#fff79f'][map])}
    },
    vertexShader:`
      varying vec3 ray;
      void main(){ ray=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }
    `,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 top,mid,horizon,sun,glow;
      uniform float disk;
      void main(){
        vec3 d=normalize(ray);
        vec3 c=mix(horizon,mid,smoothstep(-.05,.19,d.y));
        c=mix(c,top,smoothstep(.05,.54,d.y));
        c*=1.-smoothstep(.54,1.,d.y)*.24;
        float r=distance(d,sun);
        c+=glow*(.36*exp(-5.*r)+.33*exp(-18.*abs(r-disk)));
        gl_FragColor=vec4(mix(c,glow,1.-smoothstep(disk-.001,disk+.001,r)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  sky.renderOrder=-100;
  sky.frustumCulled=false;
  scene.add(sky);

  const palette=new Map();
  function clr(c){
    if(!palette.has(c)) palette.set(c,new T.Color(c));
    return palette.get(c);
  }
  const fresh=()=>({p:[],c:[],i:[]});
  let batch=fresh();
  function poly(points,color,value=1){
    let base=batch.p.length/3;
    let {r,g,b}=clr(color);
    for(const p of points) {
      batch.p.push(p[0],p[1],p[2]);
      batch.c.push(r*value,g*value,b*value);
    }
    for(let i=2; i<points.length; i++)batch.i.push(base,base+i-1,base+i);
  }
  function mesh(data,fog=true){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(data.p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(data.c,3));
    geo.setIndex(data.i);
    const m=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog}));
    scene.add(m); return m;
  }
  function separate(draw,fog=true){
    const old=batch; batch=fresh(); draw(); const m=mesh(batch,fog); batch=old; return m;
  }
  function box(x,y,z,w,h,d,c,a=0){
    const p=[x,y-h/2,z], u=planar(a), v=planar(a-PI/2);
    const pts=[add(add(p,u,-w/2),v,d/2),add(add(p,u,w/2),v,d/2),add(add(p,u,w/2),v,-d/2),add(add(p,u,-w/2),v,-d/2)];
    const top=pts.map(p=>add(p,up,h));
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      const lit=.71+.26*cos(a+i*PI/2+.52);
      poly([pts[i],pts[j],top[j],top[i]],c,lit);
    }
    poly(top,c,1.14); if(y>h/2)poly(pts,c,.4);
  }
  function rod(p,q,r,c,n=5,end=r){
    const axis=unit(sub(q,p));
    const u=unit(cross(axis,abs(axis[1])<.98?up:[1,0,0])),v=cross(axis,u);
    const base=[],top=[];
    for(let i=0;i<n;i++){
      const d=add(add([0,0,0],u,cos(i*TAU/n)),v,sin(i*TAU/n));
      base.push(add(p,d,r)); top.push(add(q,d,end));
    }
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      poly(end?[base[i],base[j],top[j],top[i]]:[base[i],base[j],q],c,.83+.24*sin(TAU*i/n+.5));
    }
    if(end>.08)poly(top,c,1.05);
  }
  function pole(x,z,y,h,r,c,n=6,end=r){rod([x,y,z],[x,y+h,z],r,c,n,end)}
  function plane(p,a,w,h,c,tone=1){
    const l=at(p,a,-w/2),r=at(p,a,w/2);
    poly([l,r,add(r,up,h),add(l,up,h)],c,tone);
  }
  // Face a vertical placard inward. All lettering lives on one local texture.
  const signPos=[],signUV=[],signIds=new Map();
  const atlas=typeof document!=='undefined'?document.createElement('canvas'):null;
  if(atlas)atlas.width=atlas.height=1024;
  const ctx=atlas?.getContext('2d');
  function sign(p,a,w,h,label,bg,ink,vertical=false){
    const key=[label,bg,ink].join('|');
    if(!ctx||(!signIds.has(key)&&signIds.size>=32)){plane(p,a,w,h,bg);return}
    if(!signIds.has(key)){
      let k=signIds.size; signIds.set(key,k);
      ctx.save();ctx.translate((k%4)*256,Math.floor(k/4)*128);
      ctx.fillStyle=bg;ctx.fillRect(0,0,256,128);
      ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.strokeRect(7,7,242,114);
      ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='italic 1000 84px Arial, sans-serif';
      ctx.translate(128,66);
      ctx.scale(212/ctx.measureText(label).width,.99);
      ctx.fillText(label,0,2);ctx.restore();
    }
    const k=signIds.get(key),s=(k%4)*.25,t=1-(Math.floor(k/4)+1)*.125;
    const uvs=[[s+.002,t+.002],[s+.248,t+.002],[s+.248,t+.123],[s+.002,t+.123]];
    let l=at(p,a,-w/2),r=at(p,a,w/2),pts=[l,r,add(r,up,h),add(l,up,h)];
    for(const i of [0,1,2,0,2,3]){
      signPos.push(...pts[i]);signUV.push(...uvs[(i+(vertical?3:0))%4]);
    }
  }
  function finishSigns(){
    if(!signPos.length)return;
    const tex=new T.CanvasTexture(atlas);tex.colorSpace=T.SRGBColorSpace;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(signPos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(signUV,2));
    scene.add(new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,map:tex})));
  }

  // Layered, faceted clouds, with a level underside and a backlit rim.
  separate(()=>{
    if(night){
      for(let j=0;j<330;j++){
        const a=rand(0,TAU), p=at([0,0,0],a,177,rand(16,144));
        plane(p,a+PI/2,rand(.09,.29),.19,'#fff6e5',rand(.3,1.2));
      }
      return;
    }
    let tone=['#fffefd','#ffceae',null,'#fbfffd','#ffcc9e'][map];
    let low=['#d5f0fc','#c8869c',null,'#cee1ea','#dd7987'][map];
    for(let k=0;k<29;k++){
      let a=(k+rand(-.32,.32))*TAU/29;
      let p=at([0,0,0],a,rand(142,164),k%3?rand(9,29):rand(42,68));
      const w=rand(11,29),h=w*rand(.12,.36);
      const path=[[-1,0],[-.91,.18],[-.63,.24],[-.51,.55],[-.27,.59],[-.12,.94],[.09,1],[.27,.86],[.42,.46],[.69,.41],[.81,.2],[1,.05],[.75,-.02]];
      const pt=([x,y])=>at(p,a+PI/2,x*w,y*h);
      const mid=pt([.11,.08]);
      for(let i=1;i<path.length;i++){
        poly([mid,pt(path[i-1]),pt(path[i])],tone,i<7?1:.96);
      }
      poly([mid,pt(path[0]),pt([-.49,-.17]),pt([.42,-.16]),pt([.9,.025])],low);
      if(k%2===0)poly([pt([-.23,-.26]),pt([.93,-.26]),pt([.35,-.37])],tone);
    }
  },false);
  function peaks(count,rad,base,height,c1,c2,snow=false){
    for(let i=0;i<count;i++){
      const a=(i+rand(-.33,.33))*TAU/count, w=rand(.68,1.95)*rad*TAU/count;
      const p=at([0,-2,0],a,rad+rand(-6,6)), left=at(p,a+PI/2,-w),right=at(p,a+PI/2,w);
      const tip=at(p,a+PI/2,rand(-.36,.36)*w,base+rand(0,height));
      const foot=at(p,a,-rand(6,14)),ridge=at(tip,a,-5,-(tip[1]+2)*.48);
      poly([left,tip,ridge,foot],c1,rand(.77,1));poly([right,tip,ridge,foot],c2,rand(.72,1));
      if(snow){
        const edge=(q,f)=>add(add(tip,sub(q,tip),f),unit(p),-.19);
        const t=edge(tip,0),m=edge(ridge,.59),l=edge(left,.3),r=edge(right,.26);
        poly([t,l,m],'#fffdf3');poly([t,r,m],'#bddce8');
        poly([l,m,edge(add(left,sub(foot,left),.38),.45)],'#f6f8f3');
        poly([r,m,edge(add(right,sub(foot,right),.59),.36)],'#bfdbed');
      }
    }
  }
  function city(a,distance,num,maxHeight,colors,windows){
    const width=7.3;
    for(let j=0;j<num;j++){
      const pos=(j-num/2)*width, w=rand(5,10);
      const p=at(at([0,0,0],a+PI/2,distance+rand(-5,7)),a,pos),[x,,z]=p;
      const h=rand(.16,1)*maxHeight, d=rand(5,10);
      const c=pick(colors);
      box(x,h/2-1,z,w,h+2,d,c,a);
      if(j%3!==1){
        box(x,h,z,w*.61,rand(1,5),d*.6,c,a);
        if(j%4===0)pole(x,z,h,rand(4,10),.17,c,4,.09);
      }
      if(windows){
        const front=at(p,a-PI/2,d/2+.025);
        for(let i=6;i<h-2;i+=2.1){
          if(night){
            for(let n=-2;n<3;n++){
              if(random()>.52)plane(at(front,a,n*w*.183,i),a,w*.119,.86,pick(['#75cbdc','#f2d19c','#c5ace8']),rand(.36,1));
            }
          }else plane(add(front,up,i),a,w*.83,.64,'#c7e8ee',rand(.56,.91));
        }
      }
    }
  }
  const dark=night?'#282041':map===4?'#583850':'#344658';
  function palm(x,z,h,s=1){
    const a=rand(0,TAU),dx=rand(-.19,.19)*h;
    let last=[x,-.6,z];
    for(let i=1;i<=8;i++){
      const t=i/8,p=[x+dx*t*t,h*t,z+sin(a)*t*t*1.1];
      rod(last,p,(.25-.082*t)*s,map===4?'#6c3b42':'#97634a',6,(.21-.09*t)*s);
      last=p;
    }
    const colors=map===4?['#3d3550','#5e3950','#773f54','#472e48']:['#157567','#178861','#3e9e54','#6fb742','#187654'];
    for(let j=0;j<12;j++){
      const angle=a+j*2.4,len=s*rand(2.8,4.5),lift=s*(j%3===0?rand(1.8,3.1):rand(.53,1.55));
      const f=rand(1.15,2.94)*s;
      let p=last,l0=p,r0=p;
      const c=pick(colors);
      for(let i=1;i<=5;i++){
        const t=i*.2,q=at(last,angle,t*len*.87,lift*sin(t*PI*.69)-f*t*t);
        const w=sin(PI*t)*.53*s;
        const l=at(q,angle+PI/2,w,-w*.45),r=at(q,angle-PI/2,w,-w*.42);
        poly([p,q,l,l0],c,1.12);poly([p,q,r,r0],c,.68);
        if(i>1&&i<5){
          // Notches between pairs of fronds.
          poly([q,l,at(l,angle,.47,-.21)],c,.94);poly([q,r,at(r,angle,.45,-.24)],c,.57);
        }
        p=q;l0=l;r0=r;
      }
    }
  }
  function pine(x,z,h,c){
    pole(x,z,-.4,h*.54,h*.025,'#634d41',5,.08);
    for(let i=0;i<3;i++)pole(x,z,h*(.14+i*.205),h*.48,h*(.225-i*.041),c,7,0);
  }
  function lamp(x,z,a){
    const h=5.55,p=[x,h,z],q=at(p,a,1.27,.56);
    pole(x,z,-.22,h+.3,.088,dark,6,.064);
    pole(x,z,0,.56,.165,dark);
    rod(p,q,.067,dark);
    const r=at(q,a,.48);
    box(r[0],r[1],r[2],1.35,.22,.59,dark,a);
    box(r[0],r[1]-.15,r[2],1.22,.095,.48,night?'#ffdaed':'#fff4cb',a);
  }
  function fence(x,z,w,a,h,metal){
    const p=[x,0,z],count=Math.ceil(w/3.6);
    let c=metal?dark:'#815039';
    for(let i=0;i<=count;i++){
      const post=at(p,a,w*(i/count-.5));
      box(post[0],h*.42,post[2],.13,h*1.24,.13,c);
    }
    for(const y of [.47,.92])box(x,h*y,z,w,.092,.092,c,a);
  }
  function streamers(x,z,a,length,h,count,colors){
    const p=[x,h,z];
    pole(x,z,0,h+.15,.073,dark);
    const b=at(p,a,length);
    pole(b[0],b[2],0,h+.15,.073,dark);
    for(let i=0;i<count;i++){
      const sag=t=>at(p,a,t*length,-sin(t*PI)*.92);
      const start=sag(i/count),end=sag((i+1)/count);
      rod(start,end,.019,dark,3);
      const q=sag((i+.57)/count);
      poly([sag((i+.16)/count),sag((i+.91)/count),at(q,a+.9,.29,-.67)],colors[i%colors.length]);
    }
  }
  function shop(x,z,a,w,h,wall,trim,awning,label,window='#345367'){
    const base=[x,0,z],pt=(dx,y,dz)=>at(at(base,a,dx,y),a-PI/2,dz);
    const depth=6;
    box(x,h*.5-.2,z,w,h+.4,depth,wall,a);
    box(x,h+.12,z,w+.38,.25,depth+.3,trim,a);
    for(let i=-1;i<=1;i++){
      const b=pt(w*i*.293,1.48,3.035);
      box(...b,w*.23,2.64,.11,trim,a);
      plane(pt(w*i*.293,i===0?.19:.74,3.1),a,w*.21,i===0?2.38:1.86,window);
      plane(pt(w*i*.293,2.12,3.12),a,w*.21,.088,trim);
    }
    for(let j=0;j<12;j++){
      let l=(j/12-.5)*w,r=((j+1)/12-.5)*w,c=j%2?awning:'#fff1ce';
      poly([pt(l,3.21,3),pt(r,3.21,3),pt(r,2.87,4.37),pt(l,2.87,4.37)],c);
      poly([pt(l,2.87,4.37),pt(r,2.87,4.37),pt(r,2.63,4.37),pt(l,2.63,4.37)],c,.68);
    }
    sign(pt(0,3.42,3.04),a,w*.73,Math.max(h-3.6,1.24),label,awning,'#fffad7');
  }
  function waves(){
    const warm=map===4;
    const sea=warm?'#96729f':'#1eb6bc';
    poly([[-180,-1,-180],[180,-1,-180],[180,-1,180],[-180,-1,180]],sea);
    for(let i=0;i<440;i++){
      const a=rand(0,TAU),p=at([0,-.96,0],a,rand(42,123));
      const w=rand(.45,3.6),c=warm?(abs(p[0])<12?'#ffd38c':'#ef97a8'):pick(['#a3f0dd','#4bced9','#2d9eaf']);
      poly([at(p,a+1.55,-w),at(p,a,.37),at(p,a+1.55,w*.7),at(p,a,-.21)],c);
    }
  }
  function sailboat(x,z,s,c,drift){
    const boat=separate(()=>{
      const p=[0,0,0],q=[0,5.7*s,0];
      rod(p,q,.051*s,dark,4);
      poly([[.13*s,.69*s,0],q,[2.76*s,.69*s,0]],'#fff5d8');
      poly([[-.11*s,.69*s,0],[0,5.1*s,0],[-1.84*s,.83*s,0]],c);
      poly([[-2.45*s,.56*s,0],[2.51*s,.56*s,0],[1.9*s,-.13*s,0],[-1.9*s,-.13*s,0]],dark);
    });
    frames.push(t=>{
      boat.position.set(x+drift*sin(t*.062+x),-.91+.09*cos(t+x),z);
      boat.rotation.z=.031*sin(t*1.72+x);
    });
  }
  function gulls(){
    for(let j=0;j<3;j++){
      const flock=separate(()=>{
        for(let k=0;k<5;k++){
          const p=[k*rand(3,5),rand(-1.4,1.6),rand(-7,7)];
          const v=rand(.36,.94);
          for(const sign of [-1,1]){
            const joint=add(p,[sign*.78,v*.61,0]);
            poly([p,joint,add(p,[sign*.75,v*.28,.28])],dark);
            poly([joint,add(p,[sign*1.72,v*.22,.27]),add(p,[sign*.75,v*.28,.28])],dark);
          }
        }
      });
      frames.push(t=>{
        const a=t*.048+j*TAU/3+.29;
        flock.position.set(73*sin(a)-10,14+2.5*sin(a*3),-76*cos(a));
        flock.rotation.set(0,-a,.11*cos(.74*t+j));
      });
    }
  }
  function bridge(){
    // Two towers, four portal cross-members, catenary hangers, anchored main cables.
    const red='#ed3f23',lit='#ff5b31',rust='#962939',base=[-1,0,-68],a=-.21;
    const pt=(x,y,z=0)=>at(at(base,a,x,y),a-PI/2,z);
    const beam=(x,y,z,w,h,d,c)=>box(...pt(x,y,z),w,h,d,c,a);
    const span=48;
    beam(-25,5.39,0,176,.82,5.3,rust);
    beam(-25,5.94,0,176,.35,5.48,red);
    for(let i=-106;i<=62;i+=11)if(i<-61||i>8){
      beam(i,2,0,1.56,6.6,3.58,rust);
    }
    for(const x of [-span,0]){
      beam(x,-.08,0,4.5,3.2,10,'#82706b');
      beam(x,1.58,0,4.31,.51,9.8,'#ffb064');
      for(const side of [-1,1]){
        const z=side*3.15;
        beam(x,10.76,z,1.99,19.2,1.49,red);
        beam(x,20.76,z,1.6,3.3,1.36,red);
        beam(x,22.55,z,1.19,.54,.94,lit);
        beam(x-.79,11.77,z+side*.75,.245,17.02,.21,lit);
        beam(x+.83,11.77,z+side*.75,.17,17.02,.19,rust);
        beam(x,2.25,z,2.65,1.01,2.42,rust);
      }
      for(const y of [4.32,9.3,13.38,17.48,20.88]){
        beam(x,y,0,1.27,.88,6.16,red);
        beam(x,y-.39,0,1.39,.19,6.16,rust);
      }
    }
    for(const side of [-1,1]){
      const z=side*2.67;
      beam(-25,6.36,z,176,.11,.13,red);
      for(let i=-96;i<40;i+=2){
        const curve=x=>{
          const f=Math.min(abs(x),abs(x+span));
          return 7.68+14.61*Math.pow(Math.max(0,1-f/(span/2)),2);
        };
        const y=curve(i);
        rod(pt(i,y,z),pt(i+2,curve(i+2),z),.169,red,5);
        if(i%span!==0)rod(pt(i,6,z),pt(i,y,z),.061,rust,4);
      }
    }
  }
  function harbor(){
    waves();
    peaks(28,136,7,18,'#8eada5','#89a3b3');
    city(0,114,25,24,['#628ead','#78a1c1','#7199b0'],false);
    city(-PI/2,98,22,18,['#577b9b','#d0ab86','#6d9ca7'],true);
    city(0,99,20,14,['#549cb2','#669baf','#c09077','#6989a5'],true);
    pole(-28,-109,-1,26,5.1,'#7596bb',4,.36);
    pole(-28,-109,24,5,.18,'#49617a',4,.11);
    bridge();
    for(let i=0;i<4;i++)sailboat(-54+i*29,-55-(i%2)*4,.71+i*.085,i%2?'#fe7558':'#fff4df',6);
    for(let i=0;i<3;i++)sailboat(-55,-30+i*28,1.84,'#ffc647',9);
    for(let k=0;k<2;k++){
      const a=k?PI: -PI/2, base=k?[0,0,53]:[42,0,0];
      const palette=['#eba866','#6bc7c1','#ed7166','#ffc56c','#98cf97','#f6b7ac','#f6c788','#7cbedd'];
      for(let i=-3;i<=3;i++){
        const [x,,z]=at(base,a,i*12);
        shop(x,z,a,11.9,rand(5.33,6.4),palette[i+3],'#fff1da',pick(['#d9414c','#146e7e','#f96e4a','#297b61']),['SUNNY','BAYSIDE','SURF','PIZZA','DECKS','WAVES','TACOS'][i+3]);
        for(let j=1;j<4;j++){
          const q=at([x,0,z],a+PI/2,j*10);
          box(q[0],j*1.8,q[2],rand(9,14),4+j*4.2,9,pick(palette),a);
          const front=at(q,a-PI/2,4.53);
          for(let n=-2;n<=2;n++)plane(at(front,a,n*1.8,j*3.9),a,1.25,2.16,'#4a7082');
        }
      }
    }
    for(const [x,z,h,s] of [
      [-33.3,-32,11,1],[-37,-24,8,1],[-33,-13,12,1.1],[-34,-8,8.4,.86],[-34,21,9,1.15],[-34,40,11,1],
      [11,-46,10,1.14],[15,-45.6,7.6,.86],[30,-47,9,1],[34,-37,9.5,.84],[34,-12,12,1.27],[34,5,9.4,.97],
      [35,26,11,1.19],[31,46,10,1.2],[6,46,9.6,1],[-14,47,12,1.22],[-19,46,9,.91]
    ])palm(x,z,h,s);
    for(let i=-1;i<2;i++){
      lamp(33,i*26,-PI);
      lamp(i*21,45.4,PI/2);
    }
    streamers(34,-34,-PI/2,26,5.41,23,['#ffb335','#f9524e','#0f9e9e','#f8fadf']);
    streamers(-29,46,0,27,5,23,['#0f9e9e','#f64139','#ffc638','#fbf7de']);
    gulls();
  }


  function viaduct(z,h){
    const stone=night?'#393358':'#625364';
    box(0,h-.46,z,144,.9,5,stone);
    box(0,h-.19,z+2.54,144,.24,.13,night?'#21d2db':'#e08344');
    for(let i=-6;i<=6;i++) {
      const x=i*12+6;
      box(x,h*.5,z,1.33,h,3,stone);
      box(x,h-1.44,z,2.68,.64,3.6,stone);
      if(!night)for(const d of [-1,1])rod([x,h-4,z+1],[x+4*d,h-.7,z+1],.26,stone,4);
    }
    const cars=separate(()=>{
      for(let i=-2;i<=2;i++){
        const x=i*13.7;
        const body=night?'#b4b3e8':'#ccb9ac',stripe=night?'#f543be':'#ca3f32';
        box(x,1.72,0,13.2,3.17,3.42,body);
        box(x,1.27,0,13.23,.36,3.51,stripe);
        box(x,.39,0,13.1,.45,3.5,dark);
        box(x,3.36,0,8.61,.34,2.46,dark);
        for(let j=-3;j<=3;j++){
          const door=abs(j)===2;
          if(door)box(x+j*1.78,1.68,0,1.32,2.7,3.63,night?'#645aa5':'#5a5767');
          box(x+j*1.78,2.2,0,door?.93:1.43,1.09,3.71,night?'#ffefb0':'#ffda84');
        }
      }
    });
    frames.push(t=>cars.position.set(((t*(night?12:8)+97)%260)-130,h,z));
  }
  function waterTower(x,y,z){
    const c='#4d3844';
    for(let i=0;i<4;i++){
      const p=at([x,y,z],i*PI/2,2.56),b=at([x,y,z],i*PI/2,1.89,4.5);
      rod(p,b,.18,c); rod(p,at([x,y,z],(i+1)*PI/2,1.89,4.5),.088,c,4);
    }
    pole(x,z,y+4.42,5.3,2.68,'#9b5a41',10);
    for(let i=0;i<4;i++)pole(x,z,y+4.55+i*1.6,.17,2.75,c,10);
    pole(x,z,y+9.74,1.55,2.96,c,10,0);
  }
  function factory(x,z,a,h,label,tank){
    const p=[x,0,z],wall=pick(['#ab5144','#884143','#a76448','#813b37']),c='#513444';
    box(x,h/2,z,24,h,12,wall,a);
    box(x,h+.18,z,24.42,.35,12.33,c,a);
    box(x,1,z,24,2,12.44,'#5d5056',a);
    if(tank)waterTower(x,h,z);
    const facade=at(p,a-PI/2,6.02);
    for(let j=-2;j<=2;j++){
      const b=at(facade,a,j*4.42);
      box(b[0],h/2,b[2],.36,h,.5,c,a);
      if(j===2)continue;
      const bay=at(b,a,2.21);
      for(let k=2.8;k<h-1.69;k+=3.2){
        plane(add(bay,up,k),a,3.43,2.21,c);
        for(let i=0;i<3;i++){
          let q=at(at(bay,a-PI/2,.025),a,(i-1)*1.06,k+.19);
          plane(q,a,.96,1.86,pick(['#59485d','#7b6376','#543844','#fb9765','#ffce74']));
        }
        const sill=at(bay,a-PI/2,.064,k);
        box(...sill,3.72,.14,.28,'#c88462',a);
      }
    }
    if(label)sign(add(facade,up,h+.52),a,13,3.53,label,'#94322e','#ffdda7');
  }
  function brickworks(){
    city(0,112,26,31,['#786181','#98657b','#685774'],true);
    city(PI/2,107,26,23,['#735979','#95667e'],false);
    city(-PI/2,103,26,23,['#765076','#80526f'],false);
    for(let i=0;i<3;i++){
      const x=15+5*i,z=-79,h=23+i*3;
      pole(x,z,0,h,1.84,'#a74f47',9,1.19);
      for(let j=0;j<3;j++)pole(x,z,h-2-3*j,1.47,1.37,'#f8b685',9);
      pole(x,z,h,.42,1.48,dark,9);
    }
    factory(-33,-72,0,16.5,'EAST END',true);
    factory(-9,-76,0,6,null,false);
    factory(18,-71,0,10,null,false);
    factory(40,-72,0,15,'FOUNDRY',false);
    viaduct(-56,7.42);
    for(let side of [-1,1]){
      for(let i=-1;i<=1;i++){
        factory(side*47,i*26,-side*PI/2,rand(8,17),i===0?(side===1?'DOCK 7':'BOSTON'):null,i===side);
        lamp(side*33.6,i*30,side>0?PI:0);
      }
      for(let i=0;i<3;i++){
        // Stacks of corrugated shipping containers.
        const z=-39+i*11,c=pick(['#e26238','#1a7777','#d89d34']);
        box(side*36,1.43,z,2.82,2.97,9.8,c);
        for(let j=-7;j<=7;j++)box(side*36,1.47,z+j*.6,2.98,2.7,.13,c);
        if(i%2===0)box(side*36,4.32,z,2.82,2.82,9.8,'#586883');
      }
    }
    for(let i=-1;i<=1;i++)factory(i*25,57,PI,rand(9,15),!i?'RAILWORKS':null,i===1);
    for(let i=-1;i<=1;i++){
      const x=i*21+1; lamp(x,-45,-PI/2);lamp(x,45,PI/2);
      if(i!==1)for(let j=0;j<8;j++) {
        const z=-47;
        rod([x+j*2.625,7-.63*sin(j*PI/8),z],[x+(j+1)*2.625,7-.63*sin((j+1)*PI/8),z],.028,dark,3);
      }
      pole(x,-47,0,7.4,.13,dark);
    }
    gulls();
  }
  function antenna(x,z){
    function leg(k,i){return at([x,0,z],PI/4+k*PI/2,2.1+9.2*Math.pow(1-i/7,2),i*4.2)}
    for(let i=0;i<7;i++){
      const c=(i===2||i===5)?'#ffe5ac':'#ff4133';
      for(let j=0;j<4;j++){
        const l=leg(j,i),r=leg(j+1,i),ll=leg(j,i+1),rr=leg(j+1,i+1);
        rod(l,ll,.51-i*.04,c,4);
        rod(l,r,.27,c,4);rod(l,rr,.17,c,4);rod(r,ll,.15,c,4);
      }
    }
    box(x,18,z,10,2,10,'#ff6842');
    box(x,18.3,z,10.17,.43,10.16,'#ffdb79');
    box(x,30,z,5,1.68,5,'#ffc19a');
    pole(x,z,30,12,1.12,'#f13b60',6,.23);
    for(let i=0;i<3;i++)pole(x,z,33+i*2.8,.93,.93-i*.25,'#ffe9bd');
    pole(x,z,42,.63,.38,'#fff654');
  }
  function neon(){
    const buildings=['#272347','#25284d','#38356e','#402e65'];
    for(let j=0;j<4;j++)city(j*PI/2,99,24,rand(33,53),buildings,true);
    antenna(-7,-77);
    const labels=['PIXEL','夜市','KARAOKE','24H','レコード','VINYL','DISCO','東京','PULSE','ゲーム','CLUB','音楽','METRO','RAMEN','ネオン','SODA'];
    const lights=['#06e3fa','#ff2494','#d34dff','#ff864a','#7050ff','#2bbfa4'];
    function block(x,z,a,id){
      const p=[x,0,z], h=rand(11,29),c=pick(buildings),trim=pick(lights);
      box(x,h/2,z,12,h,10,c,a);
      box(x,h,z,12.14,.27,10.12,trim,a);
      box(x,h+1,z,7,2.15,7,c,a);
      const face=at(p,a-PI/2,5.09);
      for(let j=1;j<h-2;j+=2.69)for(let n=-3;n<=3;n++){
        plane(at(face,a,n*1.51,j),a,1.14,1.59,pick(['#665a9e','#a94faf','#ffde99','#39406c','#51b2cf']),rand(.32,.91));
      }
      const q=at(face,a-PI/2,.58,4.27);
      box(...q,12.18,.36,1.26,trim,a);
      const front=at(q,a-PI/2,.67);
      sign(front,a,10.66,3.29,labels[id%16],trim,'#fffce9');
      const post=at(front,a,id%2?4:-4,4.5);
      const neon=lights[id%6];
      sign(post,a,2.92,7.12,labels[(id+6)%16],neon,'#fdf7ff',true);
      const side=at(post,a,1.61,3.57);
      box(...side,.16,7.18,.21,neon,a);
      if(id%3===0)sign(at(face,a,0,h+.33),a,11,4.12,labels[(id+9)%16],'#241537','#30f9ff');
    }
    for(let i=-3;i<=3;i++){
      block(46,i*12,-PI/2,i+3);block(-46,i*12,PI/2,i+10);
      if(abs(i)>1)block(i*12,-63,0,i+17);
      block(i*12,59,PI,i+16);
    }
    viaduct(-52,6.36);
    for(let side of [-1,1]){
      for(let i=-1;i<=1;i++){
        lamp(33*side,i*29,side===1?PI:0);lamp(i*22,45*side,side*PI/2);
      }
      for(let j=-2;j<=2;j++){
        const z=j*16,x=side*34;
        pole(x,z,0,7.67,.11,dark);
        if(j===2)continue;
        const line=t=>[x,7.13-1.31*sin(t*PI),z+t*16];
        for(let k=0;k<10;k++){
          rod(line(k*.1),line((k+1)*.1),.031,dark,3);
          const [lx,y,lz]=line(k*.1+.05);
          pole(lx,lz,y-.79,.82,.36,k%2?'#ff5760':'#ffbf6c',7);
          pole(lx,lz,y-.86,.1,.28,dark);
        }
      }
      for(let j=-3;j<=3;j++){
        const x=j*8;
        box(x,.62,side*45.46,6.3,.13,.19,j%2?'#ff36a3':'#55fdec');
      }
    }
  }



  function cabin(x,z,a,w){
    const p=[x,0,z],wall='#a66941',tile='#365056';
    box(x,1.83,z,w,3.92,w,wall,a);
    const pt=(s,y,d)=>at(at(p,a,w*s,y),a-PI/2,w*d);
    for(const side of [-1,1]){
      const l=pt(-.5,3.73,.5*side),r=pt(.5,3.73,.5*side),top=pt(0,7.87,.5*side);
      poly([l,r,top],wall);
      poly([pt(side*.62,2.97,-.61),pt(side*.62,2.97,.61),pt(0,7.96,.61),pt(0,7.96,-.61)],tile);
      rod(pt(side*.62,2.97,.61),pt(0,7.96,.61),.17,'#f6cf81',4);
      plane(pt(side*.29,1.32,.501),a,w*.21,1.52,'#f9c467');
      rod(pt(side*.29,1.32,.503),pt(side*.29,2.84,.503),.056,tile,4);
    }
    plane(pt(0,0,.502),a,1.76,2.66,'#4d3431');
    plane(pt(0,4.43,.502),a,2.21,1.84,'#fbe69f');
    const chimney=pt(.26,5.46,0);
    box(...chimney,1.12,5.76,1.12,'#93573e');
  }
  function highCountry(){
    peaks(19,132,21,35,'#91a9b3','#6586a0',true);
    peaks(24,104,8,15,'#58867a','#446d71');
    const forest=['#31675a','#2b6357','#386850','#447348','#31605a'];
    for(let i=0;i<222;i++){
      const a=i*2.4,r=rand(59,99);
      pine(r*cos(a),r*sin(a),rand(7,18),pick(forest));
    }
    for(let i=-2;i<=2;i++){
      cabin(44,i*16,-PI/2,rand(8.5,11.5));
      if(i!==0)cabin(i*16,55,PI,9);
      for(let side of [-1,1]){
        if(i!==0)pine(i*14+side*2,rand(-52,-47),rand(6,11),pick(forest));
        pine(side*rand(34,36),i*19-3,rand(6,13),pick(forest));
        pine(side*rand(34,36),i*19+1,rand(7,12),pick(forest));
      }
    }
    // Gondolas tracing an alpine cable. Each cabin stays upright as grades change.
    const line=x=>[x,18+.066*x+2.4*cos((x-18)*TAU/44),-58];
    for(let i=-26;i<18;i++){
      const x=i*4+2;rod(line(x),line(x+4),.079,dark,4);
      if((x-18)%44===0){
        const y=line(x)[1];pole(x,-58,0,y,.72,dark,7,.29);
        box(x,y-.31,-58,4,.6,2,dark);
      }
    }
    for(let j=0;j<6;j++){
      const cabin=separate(()=>{
        pole(0,0,-2,2,.084,dark,4);
        box(0,-2.5,0,3.06,2.39,2.14,'#e84a37');
        box(0,-2.17,0,3.15,1.17,2.22,'#466578');
        box(0,-1.32,0,3.27,.19,2.37,'#ffdb88');
        box(0,-2.17,0,.13,1.37,2.26,'#e84a37');
      });
      frames.push(t=>cabin.position.set(...line((j*28+4*t)%168-96)));
    }
    for(let i=-1;i<=1;i++)streamers(-36,i*25-12,-PI/2,24,4.64,21,['#fa7746','#ffc93f','#40a98c']);
    const signA=[-36,1.6,-17];
    sign(signA,PI/2,9,2.95,'SUMMIT','#23534c','#f0dda1');
    for(const side of [-1,1])pole(-36.12,-17+side*3.65,0,4.44,.16,'#604939');
    gulls();
  }
  function ferris(x,z,r){
    const h=r+3.5,n=16;
    const wheelPoint=(a,r,depth=0)=>[x+r*cos(a),h+r*sin(a),z+depth];
    const ivory='#ffe6b7',coral='#da4053',strut='#884865';
    box(x,.76,z,18,2,10,strut);
    for(const side of [-1,1]){
      for(const k of [-1,1]){
        rod([x+side*6,0,z+k*4.3],[x,h,z+k*1.36],.55,coral,6);
      }
      rod([x+side*4,h*.36,z-3],[x-side*4,h*.36,z-3],.51,strut);
    }
    rod([x,h,z-2.69],[x,h,z+2.69],1.76,ivory,12);
    rod([x,h,z+2.62],[x,h,z+2.94],1.23,coral,10);
    const wheel=separate(()=>{
      for(let i=0;i<n;i++){
        const a=i*TAU/n,b=(i+1)*TAU/n;
        for(let k of [-1,1]){
          const p=wheelPoint(a,r,k),q=wheelPoint(b,r,k);
          rod(p,q,.21,coral,5);
          rod(wheelPoint(a,r-1,k),wheelPoint(b,r-1,k),.15,ivory,4);
          rod(p,wheelPoint(b,r-1,k),.095,ivory,4);
          rod(p,wheelPoint(0,0,k),.084,ivory,4);
        }
        rod(wheelPoint(a,r,-1.23),wheelPoint(a,r,1.23),.17,strut,4);
      }
    });
    wheel.geometry.translate(-x,-h,-z);wheel.position.set(x,h,z);
    frames.push(t=>wheel.rotation.z=t*.091);
    // Every bucket shares one dynamic buffer. Keep buckets vertical while the rim turns.
    const spans=[];
    const cars=separate(()=>{
      for(let i=0;i<n;i++){
        const start=batch.p.length;
        const c=['#00a7b8','#f94a56','#ffd34e','#a0468f'][i%4];
        box(0,-1.83,0,2.42,1.16,2.82,c);
        box(0,-.46,0,2.46,.24,2.8,c);
        for(let d of [-1,1])rod([0,0,d*1.31],[0,-1.47,d*1.31],.077,strut,4);
        spans.push([start,batch.p.length]);
      }
    });
    const attr=cars.geometry.attributes.position, rest=attr.array.slice();
    attr.setUsage(T.DynamicDrawUsage);cars.frustumCulled=false;
    frames.push(t=>{
      for(let i=0;i<n;i++){
        const [start,end]=spans[i],p=wheelPoint(i*TAU/n+t*.091,r);
        for(let j=start;j<end;j+=3){
          attr.array[j]=rest[j]+p[0];attr.array[j+1]=rest[j+1]+p[1];attr.array[j+2]=rest[j+2]+p[2];
        }
      }
      attr.needsUpdate=true;
    });
  }
  function sunset(){
    waves();
    box(1,-.61,-64,121,1.74,19,'#743554');
    box(-57,-.51,-6,9,1.32,108,'#743554');
    city(PI,114,25,21,['#905979','#a35773','#61426d'],false);
    city(-PI/2,112,26,27,['#995778','#a24f66','#67365f'],false);
    ferris(-18,-63,14.86);
    // Roller coaster along the pier, with timber braces and continuous handrails.
    const track=t=>[-57+Math.max(0,t-103)*1.74,7+2.86*sin(t*.22)+3.21*cos(.071*t)+9.6*Math.pow(Math.max(0,cos(.126*t+.68)),4),43-Math.min(103,t)];
    for(let i=0;i<79;i++){
      const a=track(i*2),b=track(i*2+2);
      const normal=i<51?[1,0,0]:[0,0,1];
      for(const d of [-1,1]){
        const p=add(a,normal,d*1.6),q=add(b,normal,d*1.6);
        rod(p,q,.18,'#ec5263',5);
        rod(add(p,up,.96),add(q,up,.96),.085,'#ffe89e',4);
        rod(p,add(p,up,.96),.063,'#ffcc61',4);
        if(i%2===0){
          rod([p[0],0,p[2]],p,.17,'#734256',5);
          rod([q[0],0,q[2]],p,.097,'#734256',4);
        }
      }
      rod(add(a,normal,-1.7),add(a,normal,1.7),.15,'#894054',5);
    }
    for(let i=-3;i<=3;i++){
      const c=pick(['#d04561','#148d96','#be3a43','#ca3865']);
      shop(42,i*12,-PI/2,11.7,5.88,'#f9a553','#fcd57a',c,['COASTER','COINS','ICE','ARCADE','RIDES','TICKETS','POPCORN'][i+3]);
      shop(i*12,52,PI,11.7,5.16,'#f69375','#ffdd7c',c,['FUN','PIER','SURF','SODA','PIZZA','SALT','SUN'][i+3]);
      if(i%2===0){
        palm(34,i*11,rand(7,11));palm(-34,i*11,rand(8,13));palm(i*11,46,rand(8,11));
      }
      if(i>=0){
        const x=-36+24*i;
        streamers(x,45.1,0,24,4.76,24,['#ffce39','#f34061','#2fadb8','#fff6d5']);
      }
    }
    palm(-29,-46,10.5);palm(-24,-45,8.21);palm(27,-46,9.75);
    sailboat(-4,-50,.88,'#f65554',9);sailboat(19,-51,.92,'#ffcb44',6);
    gulls();
  }

  // Public promenade and coping just beyond the playable slab.
  const border=night?'#403959':map===3?'#8e765b':map===1?'#735651':map===4?'#864659':'#e4d0b7';
  box(0,-.88,0,beach?73:280,1.64,beach?96:280,border);
  if(map===0||map===4){
    box(43,-.95,0,20,1.68,98,border);
    box(0,-.95,51,105,1.68,11,border);
  }
  for(let side of [-1,1]){
    fence(side*32.45,0,88,PI/2,.96,map!==3);
    fence(0,side*44.45,64,0,.96,map!==3);
    box(side*32.18,.036,0,.32,.15,88,dark);
    box(0,.036,side*44.18,64,.15,.32,dark);
  }
  // Park-specific features.
  if(map===0)harbor();
  if(map===1)brickworks();
  if(map===2)neon();
  if(map===3)highCountry();
  if(map===4)sunset();
  finishSigns();
  mesh(batch);
  const update=t=>{for(const step of frames)step(t)};
  update(0);
  return update;
}

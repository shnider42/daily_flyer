// Street furniture for the split courses. Coordinates are surveyed
// at each station, so wires, island edges and gates follow the moving lanes.
import {lanes,road} from './physics.js';
import {beyond} from './beyond.js';
const {PI,sin,cos,abs,min,max,ceil,atan}=Math;
const tau=2*PI;
const ultraviolet=[0xff6296,0xff9148,0xffda56,0x71ffbb,0x75f5ff,0x8597ff,0xf971fc];
const painted=[0xef8582,0x79baac,0xb59cca,0xf6bd71,0x8fafd2,0xda8679];
const indigo=0x25243d,cream=0xffe2b9,gold=0xf8b236;
// Five-row stencils keep the directional boards in the existing light batch.
const letters={
  A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34553',
  H:'55755',I:'72227',K:'55655',L:'44447',N:'57775',O:'25552',P:'65644',
  S:'34216',T:'72222',U:'55552',W:[17,17,21,21,10],Y:'55222'
};
function stencil(name,pixel,draw){
  let x=-2*name.length+1-(name.includes('W')?1:0);
  for(let i=0;i<name.length;i++){
    const rows=letters[name[i]],width=name[i]==='W'?5:3;
    for(let j=0;j<5;j++)for(let k=0;k<width;k++){
      if(+rows[j] & (1<<(width-1-k)))draw((x+k)*pixel,(2-j)*pixel);
    }
    x+=width+1;
  }
}

export function raceScenery(course,from,to,tools){
  const {id,forks}=course;
  const {point,place,v,rand,range,pick,box,beam,taper,tuft,palm,solid,glow,shade}=tools;
  function each(first,step,fn){
    for(let s=first+ceil((from-first)/step)*step;s<to;s+=step)fn(s);
  }
  function outer(s,k){
    const list=lanes(course,s);
    return list[k>0?list.length-1:0];
  }
  function margin(s,k,d=0){
    const lane=outer(s,k);
    return lane.center+k*(lane.width/2+d);
  }
  function location(s,k,d,yaw=0,scale=1){
    const x=margin(s,k,d);
    place(s,x,yaw-atan(outer(s,k).slope),scale);
  }
  function at(batch,s,x,y,col,alpha=1){
    const p=point(s,x,y);
    return batch.vertex(p.x,p.y,p.z,col,1,alpha);
  }
  function panel(batch,x,y,z,w,h,col) {
    const p=(a,b)=>v(x+a*w/2,y+b*h/2,z,col,1,batch);
    batch.quad(p(-1,-1),p(-1,1),p(1,1),p(1,-1));
  }
  function halo(x,y,z,r,color,alpha){
    // Use a single fan with fading vertex alpha. Origin follows local placement.
    const start=v(x,y,z,color,1,shade,alpha);
    for(let i=0;i<=12;i++){
      const f=i*tau/12;
      const n=v(x+r*cos(f),y+r*sin(f),z,color,1,shade,0);
      if(i)shade.tri(start,n-1,n);
    }
  }
  function star(x,y,z,r,col) {
    const p=(i,scale,color)=>{
      const phi=i*tau/8,rad=r*(i%2?.27:1)*scale;
      return v(x+cos(phi)*rad,y+sin(phi)*rad,z+scale*.025,color,1,glow);
    };
    const center=v(x,y,z+r*.43,0xffffff,1,glow);
    for(let i=0;i<8;i++){
      const tone=i%2?col:0xfffadb;
      glow.tri(center,p(i,1,tone),p(i+1,1,tone));
    }
    halo(x,y,z+.03,r*1.7,col,.46);
  }
  for(const f of forks){
    const s=f.from-20;
    if(s<from||s>=to)continue;
    for(const k of [-1,1]){
      const cut=f.cut===k;
      stencil(cut?'CUT':'WIDE',.183,(x,y)=>{
        const p=(dx,dy)=>at(glow,s-.053,k*course.width*.18+x+dx,5.62+y+dy,cut?0x5bffae:0x8adeff);
        glow.quad(p(-.094,-.094),p(.094,-.094),p(.094,.094),p(-.094,.094));
      });
    }
  }
  if(course.series==='beyond')return beyond(course,from,to,{...tools,outer,location,margin,each,at,panel,halo});
  function orbitGate(s,center,width){
    place(s,center);
    const R=width/2+1.8,h=1.42;
    // Cant the two hoops in opposite directions and break the arc into
    // spectral tiles. Leave an uninterrupted arc around the riding line.
    for(const layer of [-1,1]){
      const n=32;
      for(let i=0;i<n;i++){
        const color=ultraviolet[Math.floor(i*7/n)];
        const arm=(theta,d,c)=>{
          const a=(theta/n-.5)*PI*1.2,r=R+d+.42*layer;
          const X=r*sin(a),Y=h+r*cos(a),Z=.21*layer*X;
          return v(X,Y,Z,c,1,glow);
        };
        const strip=(low,high,c,space=0)=>glow.quad(
          arm(i+space,low,c),arm(i+space,high,c),
          arm(i+1-space,high,c),arm(i+1-space,low,c));
        strip(-.21,.24,0x372366);
        strip(-.23,-.167,0xffeeff);
        strip(.185,.28,color);
        if(i%2===0)strip(.14,.32,color,.1);
        if(i%4===2){
          const a=((i+.5)/n-.5)*PI*1.2,x=(R+.42*layer)*sin(a);
          box(x,h+(R+.42*layer)*cos(a),x*.21*layer,.28,.28,.48,color,glow);
        }
      }
    }
    const y=R+h;
    for(let j=0;j<12;j++){
      const a=j*tau/12,b=(j+1)*tau/12;
      const p=(a,r,c)=>v(r*sin(a),y+r*cos(a),2.1,c,1,glow);
      glow.quad(p(a,.52,0x3c2186),p(a,1.35,indigo),p(b,1.35,indigo),p(b,.52,0x3c2186));
      glow.quad(p(a,1.35,0xffdfa2),p(a,1.45,0xf469ff),p(b,1.45,0xf469ff),p(b,1.35,0xffdfa2));
    }
    star(0,y,2.13,1.16,0xffb63d);
  }
  function satellite(s,k) {
    location(s,k,range(11,16),k*.62,range(.7,1.05));
    const h=range(3,9);
    box(0,h,0,2.9,2.2,2.5,0xf2bf66);
    box(0,h,1.25,2.3,1.7,.11,0x61456d);
    for(const sign of [-1,1]){
      box(sign*2,h,0,2.6,.24,.24,0xcab6ff);
      box(sign*5.45,h,0,6.2,2.68,.25,0xa0b3f4);
      for(let i=0;i<5;i++)for(let j=0;j<2;j++){
        panel(glow,sign*(3.06+i*1.2),h+j*1.2-.6,.134,1.1,1.12,[0x4f48ac,0x342c94,0x494190][i%3]);
      }
    }
    taper(0,h+1,0,.27,1.1,.23,0x827393);
    taper(0,h+1.45,0,.3,.84,1.37,0xf6eaff,10);
    taper(0,h+2,0,.09,.94,.065,0xfaffff,5);
    star(0,h+2.95,0,.29,0xff6991);
    for(let i=-1;i<=1;i++)panel(glow,i*.58,h,1.32,.28,.19,i?0x41f4fc:0xff7d47);
  }
  if(id==='prism'){
    each(26,138,s=>{
      if(forks.some(f=>abs(s-f.from)<54||abs(s-f.to)<32))return;
      for(const l of lanes(course,s))orbitGate(s,l.center,l.width);
    });
    each(42,254,s=>satellite(s,s%4===2?-1:1));
    for(const k of [-1,1]){
      each(k===1?13:29,70,s=>{
        location(s,k,range(7,15),range(-.25,.25));
        const h=range(-2,3),r=range(1.6,3.1);
        const color=pick(ultraviolet);
        for(let j=0;j<6;j++){
          const a=j*tau/6,b=(j+1)*tau/6;
          const p=(p,f,y,n)=>v(r*cos(p)*f,h+r*y,r*sin(p)*f,color,n,glow);
          const bright=.37+.1*sin(4*j);
          glow.quad(p(a,.55,.33,.55),p(a,.72,0,bright),p(b,.72,0,bright),p(b,.55,.33,.55));
          glow.tri(p(a,.72,0,bright),p(b,.72,0,bright),p(0,0,-1,.032));
          glow.tri(p(a,.55,.33,.66),p(b,.55,.33,.66),p(0,0,1.48,1.8));
        }
        star(0,h+r*1.48,0,.42,color);
      });
      each(11,11,s=>{
        for(let i=0;i<3;i++){
          location(s,k,range(4,19));
          star(0,range(-6,7),0,range(.07,.27),pick(ultraviolet));
        }
      });
    }
    return;
  }

  function townhouse(s,k) {
    // Turn the front towards the road. A tall foundation buries the lower
    // corners down the hill, leaving a stepped terrace on the uphill side.
    location(s,k,9.55,-k*PI/2);
    const wall=pick(painted),roof=pick([0x48324e,0x234263,0x4d536b]),trim=0xfbe4ba;
    const floors=rand()<.51?2:3,h=3.1*floors+1.8;
    const w=range(4.6,5.44),d=3.64;
    box(0,(h-4)/2,0,w*2,h+4,d*2,wall);
    box(0,-1.26,0,2*w+.18,5,d*2+.22,0x645568);
    // Stone steps, a front door, and a deep front porch under the bay.
    for(let j=0;j<4;j++)box(-w*.55,-1.28+.11*j,d+1.52-.34*j,1.96,2.9+.22*j,.4,0xf6bc86);
    panel(glow,-w*.55,2.2,d+.15,1.65,2.65,roof);
    panel(glow,-w*.55,2.6,d+.17,1.1,1.2,0xffcf87);
    for(let j=-2;j<=2;j+=4)box(w*.55+j*.84,2.23,d+.7,.19,2.84,.18,trim);
    box(0,3.65,d+.35,w*2+.24,.33,1.81,roof);
    for(let j=0;j<floors;j++){
      const Y=2.6+j*3.1;
      if(j)box(0,Y-1.34,d+.12,2*w+.3,.15,.36,trim);
      for(let i=0;i<4;i++){
        if(!j&&i<2)continue;
        const X=w*(i-.5*3)*.48,deep=i>1?.65:.08;
        if(i>1)box(X,Y,d+.22,w*.48,2.92,.82,wall);
        const Z=d+deep;
        panel(glow,X,Y,Z+.05,1.6,2.32,trim);
        panel(glow,X,Y,Z+.06,1.29,2.07,rand()<.59?pick([0xffd579,0xffb45b,0xffe2b0]):0x433d61);
        panel(glow,X,Y+.38,Z+.08,1.32,.11,roof);
        panel(glow,X,Y,Z+.09,.08,2.08,roof);
        panel(glow,X,Y-1.13,Z+.09,1.78,.13,trim);
        if(j&&i>1){
          panel(glow,X,Y+1.24,Z+.07,1.86,.2,trim);
          panel(glow,X,Y+1.22,Z+.09,1.24,.09,wall);
        }
        // Side windows catch the amber light along the downhill sightline.
        for(const side of [-1,1]){
          const z=(i-1.5)*1.68;
          const color=rand()<.38?0xffc16b:0x52455f;
          const a=(u,y)=>v(side*(w+.035),Y+y,z+u,color,1,glow);
          glow.quad(a(-.42,-.89),a(.42,-.89),a(.42,.89),a(-.42,.89));
        }
      }
    }
    const gable=(x,y,z,a,b,c)=>{
      solid.tri(v(x-a,y,z,wall),v(x+a,y,z,wall),v(x,y+c,z,wall));
      for(const side of [-1,1]){
        const X=x+side*(a+.3);
        solid.quad(v(x,y+c,z+.25,roof),v(x,y+c,z-b,roof),v(X,y,z-b,roof),v(X,y,z+.25,roof));
        beam(x,y+c,z+.25,X,y,z+.25,.12,trim);
      }
      panel(glow,x,y+c*.36,z+.04,.68,.72,trim);
      panel(glow,x,y+c*.36,z+.05,.5,.54,roof);
    };
    box(0,h-.05,0,2*w+.4,.33,d*2+.77,trim);
    box(0,h+.21,0,2*w+.5,.21,d*2+1,roof);
    if(rand()<.66){
      gable(w*.49,h+.28,d+.96,w*.49,d*2,2.2);
      gable(-w*.51,h+.28,d+.51,w*.47,d*2,1.72);
    }else{
      gable(-w*.34,h+.28,d+.63,w*.66,d*2,2.76);
      taper(w*.61,h-.2,d-.34,1.92,1.2,1.92,wall,8);
      taper(w*.61,h+.91,d-.34,2.24,3.45,.16,roof,8);
      taper(w*.61,h+4.24,d-.34,.14,.8,.01,trim,6);
    }
    box(-w*.72,h+.94,-1.8,.78,2,.83,0x883e46);
  }
  function streetcar(s,k){
    location(s,k,3.32);
    const red=0x9e2536,trim=0xf9ce79,black=0x261f3a;
    // Project onto the slope to make the trolley follow the grade.
    const g=road(course,s).grade;
    const plank=(x,y,w,h,col,batch=solid)=>{
      const p=(u,l,z)=>v(x+u*w*.5,y+l*h*.5+z*g,z,col,1,batch);
      for(const d of [-1,1]){
        batch.quad(p(d,1,-4),p(d,1,4),p(d,-1,4),p(d,-1,-4));
        batch.quad(p(-1,1,d*4),p(1,1,d*4),p(1,-1,d*4),p(-1,-1,d*4));
        batch.quad(p(-1,d,-4),p(-1,d,4),p(1,d,4),p(1,d,-4));
      }
    };
    plank(0,.69,2.34,.98,red);
    plank(0,1.19,2.38,.13,trim,glow);
    plank(0,2.8,2.74,.15,black);
    plank(0,2.64,2.46,.23,cream);
    plank(0,3.02,1.64,.36,red);
    plank(0,3.23,1.82,.1,black);
    for(const d of [-1,1]){
      plank(d*1.21,.38,.43,.1,black);
      plank(d*.92,1.8,.07,1.42,0xffbb57,glow);
      plank(d*1.12,.7,.08,.074,0xffda7c,glow);
    }
    for(let j=0;j<8;j++){
      const z=j-3.5,y=z*g;
      for(const d of [-1,1]){
        box(d*1.11,y+1.93+.43*g,z+.43,.13,1.65,.16,trim);
      }
    }
    const y=g*4;
    box(0,y+.38,4.13,2.44,.27,.35,black);
    panel(glow,0,y+1.95,4.03,2.32,1.47,cream);
    for(let j=-1;j<2;j++)panel(glow,.72*j,y+1.92,4.05,.57,1.11,0x343059);
    panel(glow,0,y+2.88,4.07,1.56,.32,0xffcd6e);
    panel(glow,0,y+.92,4.08,.51,.51,black);
    panel(glow,0,y+.92,4.09,.33,.33,0xfff4c4);
    halo(0,y+.92,4.12,.79,0xffc654,.34);
    beam(0,3,0,0,6,1.84,.05,black);
  }
  function utilities(s){
    const l=margin(s,-1,1.84),r=margin(s,1,1.84);
    for(const x of [l,r]){
      place(s,x);
      taper(0,0,0,.15,7.1,.087,indigo);
      taper(0,0,0,.25,.87,.19,indigo);
      const k=x<0?1:-1;
      beam(0,5.38,0,1.13*k,5.46,0,.086,indigo);
      box(1.08*k,5.4,0,.64,.21,.43,indigo);
      box(1.08*k,5.17,0,.45,.31,.34,0xffd18c,glow);
      halo(1.08*k,5.17,.21,.88,0xffd283,.42);
    }
    const cable=(s,t,x,z,y,h,w)=>{
      glow.quad(at(glow,s,x,y,indigo),at(glow,s,x,y+w,indigo),
        at(glow,t,z,h+w,indigo),at(glow,t,z,h,indigo));
    };
    cable(s,s,l,r,6.34,6.34,.044);
    for(const k of [-1,1]){
      for(let i=0;i<5;i++){
        const a=s+i*4,b=s+(i+1)*4,y=u=>6.34-.36*sin(PI*u/5);
        const x=u=>outer(u,k).center+k*.45;
        cable(a,b,x(a),x(b),y(i),y(i+1),.043);
      }
    }
  }
  if(id==='cable'){
    each(8,20,utilities);
    each(19,240,s=>streetcar(s,s%480===19?1:-1));
    each(4,8,s=>{
      const [a,b]=lanes(course,s);
      if(!b)return;
      const lo=a.center+a.width*.5,hi=b.center-b.width*.5;
      if(hi-lo<6)return;
      place(s,(lo+hi)*.5);
      const h=range(2,5);
      taper(0,-.55,0,.25,h,.15,0x503742,6);
      tuft(0,h-.16,0,2.14,1.89,0x236460);
      tuft(-.74,h+.55,0,1.55,1.62,0x4e936f);
      for(let i=0;i<3;i++)tuft(-1.1+i,.04,-2,.91,.92,pick([0xab5357,0x638449,0x487263]));
    });
    for(const k of [-1,1]){
      each(k===-1?11:16,12,s=>{
        if((s+6)%108<21&&s>30)return;
        if((s+12)%168>135){
          location(s,k,6.17);
          const h=range(4.8,6.44);
          taper(0,-.8,0,.4,h,.2,0x61424d,6);
          tuft(0,h-.26,0,3,2.73,0x265159);
          tuft(-k,h+.63,.2,2,2.12,0x497663);
        }else townhouse(s,k);
      });
      each(k===1?40:56,72,s=>{
        location(s,k,1.95,-k*.57);
        taper(0,0,0,.076,3.9,.065,indigo,5);
        panel(glow,0,3.62,.09,2.36,.55,cream);
        panel(glow,0,3.62,.104,2.24,.47,0x2f6d79);
        const name=['HYDE','PINE','POLK','BUSH','POST','LAKE','FELL','KING'][Math.floor(s/72+(k>0?0:3))%8];
        stencil(name,.074,(x,y)=>panel(glow,x,y+3.62,.119,.077,.077,cream));
      });
    }
    return;
  }

  // A deep channel beneath the piers. The stream follows the vertical
  // profile, with bright sand bars and whitecaps on the inside of bends.
  function lagoon(){
    for(let s=from;s<to;s+=4){
      const end=s+4;
      for(let i=-4;i<4;i++){
        const x=i*7;
        const a=(s,x)=>at(glow,s,x,-4.25,0x018f9e);
        glow.quad(a(s,x),a(s,x+7),a(end,x+7),a(end,x));
        const b=(s,x)=>at(shade,s,x,-4.2,0x24e9c6,abs(x)<18?.57:0);
        shade.quad(b(s,x),b(s,x+7),b(end,x+7),b(end,x));
        for(let n=0;n<3;n++){
          const u=s+range(.5,3.8),d=range(.11,1.47),z=x+range(.2,6.8);
          const p=(dx,ds)=>at(glow,u+ds,z+dx,-4.12,rand()<.7?0x49e7d3:0xc4f5f1);
          glow.quad(p(0,0),p(d,0),p(d+.21,.08),p(.09,.12));
        }
      }
    }
  }
  function palms(s,k){
    location(s,k,range(5.2,7.6),range(-.22,.22));
    const r=range(2.8,4.4);
    taper(0,-5.76,0,r*1.16,5.76,r,0x8a795d,9,.14);
    taper(0,-.8,0,r*1.03,.81,r*.94,0xedd494,9,.08);
    taper(0,-.38,0,r*.8,.66,r*.72,0x90bc54,10,.07);
    palm(range(5.6,9.15));
    for(let i=0;i<4;i++){
      const t=i*2.17;
      const x=r*.51*cos(t),z=r*.51*sin(t);
      tuft(x,.47,z,range(.89,1.48),range(.86,1.43),pick([0x1b8558,0x579b44,0x88ab2c]));
      tuft(x*.66,.64,z+1,.32,.21,rand()<.37?0xff7191:0xffc128,5);
    }
  }
  function falls(s,k){
    location(s,k,13,-k*.94);
    const height=range(11,19);
    for(let i=-2;i<=2;i++){
      const h=height+range(.4,3);
      const x=i*3;
      const z=i===0?-1.6:range(-1,1);
      taper(x,-6,z,4.46,h+5.3,2.48,0x23535e,7,.11);
      taper(x,h*.48,z,2.93,h*.52,2.36,0x3f7168,8,.17);
      taper(x,h-.12,z,2.82,.96,2.31,0x479747,7,.21);
      for(let j=0;j<3;j++)tuft(x+range(-1.2,1.2),h+1,z+1,1.4,range(.8,2.3),pick([0x2c8051,0x62a94c,0x79b847]));
    }
    // Staggered intermediate ledges, spray and cascading water.
    for(let i=-6;i<7;i++){
      const x=i*.42,h=height+range(-.42,.56),z=4.47+range(-.27,.35);
      const top=v(x,h,z,0xcfffff,1,glow);
      const base=v(x-.65,-4,z+.89,0x25cfdf,1,glow);
      glow.quad(top,v(x+.62,h,z,0x97f6fc,1,glow),v(x+.4,-4,z+.89,0x42dcff,1,glow),base);
      const y=h*rand();
      panel(glow,x,y,z+.92,.095,range(1.4,h*.51),0xf6fcff);
      tuft(x,range(-3.6,-2.44),z+1.18,1.62,range(1,1.9),0xcbfdfd);
    }
    for(let i=0;i<5;i++){
      const x=i*1.47-3;
      const h=2.56+rand()*2.4;
      taper(x-1,-5,1,2.67,h*2,2.32,0x358389,7,.13);
    }
  }
  function hut(s,k){
    location(s,k,8.4,-k*1.24);
    const roof=0xbb7027,wood=0x6f4330;
    box(0,.06,0,7.65,.4,6.68,wood);
    for(const d of [-1,1])for(const j of [-1,1]){
      taper(d*3,-6,j*2.56,.24,9.3,.17,wood,6);
      taper(d*3,1.6,j*2.56,.19,.27,.19,cream,6);
    }
    box(0,1.65,-1,5.65,3,3.9,0xe3a14f);
    for(const d of [-1,1]){
      panel(glow,1.76*d,1.83,1.005,1.34,1.19,cream);
      panel(glow,1.76*d,1.83,1.016,1.21,1.09,0x265c68);
      panel(glow,1.76*d,1.83,1.027,.08,1.09,cream);
      beam(d*3,1.24,2.74,d*3,1.24,-2.7,.117,wood);
      beam(d*3,1.24,2.74,d*.77,1.24,2.74,.117,wood);
    }
    panel(glow,0,1.51,1.016,1.21,2.57,0x3d3532);
    taper(0,2.98,0,5.02,2.08,1.32,roof,8,.05,.9);
    taper(0,3.26,0,4.93,2.28,1.14,0xe7a336,8,.05,.9);
    taper(0,4.24,0,3.68,2.04,.51,0xf8c459,8,.07,.9);
    taper(0,5.39,0,.17,1.84,.06,wood,6);
    solid.tri(v(0,7.23,0,0xff5436),v(1.73,6.72,.12,0xff8845),v(0,6.39,0,0xf1455c));
  }
  function sail(s,k){
    location(s,k,range(12,20),range(-.37,.37));
    taper(0,-4.45,0,1.46,1.02,2.66,0xf6f1cd,9,0,.44);
    taper(0,-3.5,0,2.74,.23,2.78,0xc5562c,9,0,.44);
    taper(0,-3.31,0,.09,7.01,.037,0x4d3238);
    for(const d of [-1,1]){
      const h=d<0?3.4:2.5;
      for(let i=0;i<4;i++){
        const color=i===1?0xf2493f:i===2?gold:0xfff4dc;
        const p=(u,w)=>v((.15+2.42*u*w)*d,h-(h+2.86)*u,w*.1+.36*sin(u*PI),color,1,glow);
        glow.quad(p(i/4,0),p(i/4,1),p(i/4+.25,1),p(i/4+.25,0));
      }
    }
  }
  function pennants(s){
    for(const lane of lanes(course,s)){
      if(lane.side)continue;
      for(const k of [-1,1]){
        const x=k*(lane.width/2+1.2);
        place(s,x);
        taper(0,-5,0,.19,10.6,.11,0x664033,6);
        taper(0,4.3,0,.16,1.3,.15,0xfff1a6,6);
        taper(0,5.61,0,.17,.44,.04,0xff6744,6);
      }
      const W=lane.width/2+1.2;
      const pennant=[0xffbd32,0xff6752,0x38dfca,0xffefe0,0xff748d];
      for(let i=0;i<20;i++){
        const P=(q,y,color)=>at(glow,s,(q/10-1)*W,5.48+y-.82*sin(q*PI/20),color);
        const col=pennant[i%pennant.length];
        glow.tri(P(i,0,col),P(i+.94,0,col),P(i+.5,-.92,col));
        glow.quad(P(i,.04,cream),P(i,0,cream),P(i+1,0,cream),P(i+1,.04,cream));
      }
    }
  }
  lagoon();
  each(0,8,s=>{
    for(const lane of lanes(course,s)){
      for(const d of [-1,1]){
        if(d===-lane.side&&abs(lane.center)<lane.width*.5+1)continue;
        place(s,lane.center+d*(lane.width*.5+.35));
        taper(0,-6,0,.26,6.65,.22,0x603e32,6);
        taper(0,.1,0,.27,.24,.27,cream,6);
        taper(0,-3.92,0,.6,.07,.46,0x79ede4,7,.16,1,glow);
      }
    }
  });
  // Small islands punctuate the open lagoon, leaving room to see the
  // distant course through the palms and between the limestone pillars.
  each(18,178,pennants);
  each(46,304,s=>falls(s,-1));
  each(44,148,s=>sail(s,1));
  each(80,204,s=>hut(s,1));
  for(const k of [-1,1]){
    each(k===-1?8:10,24,s=>{
      if(k===-1&&abs(s-46-Math.round((s-46)/304)*304)<13)return;
      if(k===1&&abs(s-80-Math.round((s-80)/204)*204)<11)return;
      if(k===1&&s%96>70)return;
      palms(s,k);
    });
  }
}

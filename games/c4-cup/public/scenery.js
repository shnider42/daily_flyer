import * as THREE from './vendor/three.module.js';
import {wallDistance,venuePlan,terrain,groundHeight,setting} from './landmarks.js';

// Build a fixed, seeded landscape in spatial batches. All lighting and contact
// shadows are baked into vertex colors so crowds and trees need no per-frame work.
export function scenery(track) {
  const root = new THREE.Group(), i = track.id===4?3:track.id;
  root.name = 'Circuit grounds';
  const TAU = Math.PI*2, {sin, cos, abs, min, max, floor} = Math;
  let seed = 77553 + i*317;
  const rand = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0)/4294967296);
  const range = (a,b) => a+(b-a)*rand(), pick = a => a[floor(rand()*a.length)];
  const grass = [0x80a44f,0xcbac70,0x65a353,0x839749][i];
  const inside = [1,-1,-1,1][i], verge = track.width/2 + 4.5, dry = i===1, oval = i===2;
  const venue=!!track.turns, turns=venue?venuePlan(track).stations:{};
  const accent = [0xbc3829,0x11639d,0x1b4a8a,0x246caf][i];
  const names = ['LIME ROCK PARK','LAGUNA SECA','DAYTONA','WATKINS GLEN'];
  const leaves = [
    [0x436b31,0x577e36,0x678239,0x63862e,0x4d7127,0xa8a039,0xd9922e,0xc85524,0x939532],
    [0x68733d,0x586638,0x475a34,0x79753e,0x88934f],
    [0x628739,0x41803e,0x4c792b,0x4d8137],
    [0xda752a,0x6b772e,0x9d952b,0xcf4821,0x9b3522,0xe5a039,0x446030,0x315532,0xa26a22]
  ][i];

  const chunks = new Map(), colors = new Map();
  function batch(key) {
    if (!chunks.has(key)) chunks.set(key,{ p:[], c:[] });
    return chunks.get(key);
  }
  function zone(x,z) { return batch(floor(x/175)*103+floor(z/175)); }
  const hills = batch('horizon'), ground = batch('ground'), boards = batch('signage');
  boards.uv=[];
  function rgb(color) {
    if(!colors.has(color)) colors.set(color,new THREE.Color(color));
    return colors.get(color);
  }
  function tri(b,a,d,e,tint,k=1) {
    b.p.push(a[0],a[1],a[2],d[0],d[1],d[2],e[0],e[1],e[2]);
    let c=rgb(tint), r=min(255,255*c.r*k+.5)|0, g=min(255,255*c.g*k+.5)|0, t=min(255,255*c.b*k+.5)|0;
    b.c.push(r,g,t,r,g,t,r,g,t);
  }
  function quad(b,a,d,e,f,c,k=1) {tri(b,a,d,e,c,k);tri(b,a,e,f,c,k);}
  // Local X points away from the asphalt, local Z runs along the fence.
  function frame(x,z,h=0,y=0,slope=0){
    const cs=cos(h), sn=sin(h);
    const F = (u,v,w) => [x+cs*u+sn*w,y+v+slope*w,z+sn*u-cs*w];
    F.b=zone(x,z); F.h=h; F.y=y;
    return F;
  }
  function trackside(s,side,offset=0,follow=false){
    const p=track.at(s),wall=wallDistance(track,s,side);
    if(venue)offset+=wall-verge;
    const slope=follow&&venue&&!oval?side*(track.at(s+6).y-track.at(s-6).y)/12:0;
    return frame(p.x+side*offset*cos(p.heading),p.z+side*offset*sin(p.heading),
                 p.heading+(side<0?Math.PI:0),(p.y||0)+(p.bank||0)*side*wall,slope);
  }
  function block(F,x,y,z,w,h,l,c,k=1){
    const a=x-w/2,b=x+w/2,r=z-l/2,s=z+l/2,t=y+h;
    const A=F(a,y,r),B=F(b,y,r),C=F(b,y,s),D=F(a,y,s),
          E=F(a,t,r),G=F(b,t,r),H=F(b,t,s),J=F(a,t,s);
    const xlight=.75+.23*cos(F.h-.6), zlight=.75+.23*sin(F.h-.6);
    quad(F.b,A,D,J,E,c,k*xlight); quad(F.b,B,C,H,G,c,k*(1.5-xlight));
    quad(F.b,A,B,G,E,c,k*(1.5-zlight));quad(F.b,C,D,J,H,c,k*zlight);
    quad(F.b,E,G,H,J,c,k*1.13);
  }
  function ovalPatch(F,x,y,z,w,l,c,k,n=9) {
    let prev=F(x+w,y,z),a=F(x,y,z);
    for (let j=1;j<=n;j++) {
      const t=j*TAU/n,next=F(x+cos(t)*w,y,z+sin(t)*l);
      tri(F.b,a,prev,next,c,k); prev=next;
    }
  }
  function ring(F,x,y,z,rx,rz,n,skew=0,roughness=0) {
    return Array.from({length:n},(_,j)=>{
      const a=skew+TAU*j/n, scale=1+range(-roughness,roughness);
      return F(x+rx*cos(a)*scale,y,z+rz*sin(a)*scale);
    });
  }
  function band(b,low,high,c,k=1) {
    for(let j=0;j<low.length;j++) {
      const m=(j+1)%low.length;
      const a=low[j], d=low[m], dx=d[0]-a[0], dz=d[2]-a[2];
      const shade=k*(.82+(.28*dz-.17*dx)/max(.01,Math.hypot(dx,dz)));
      tri(b,a,d,high[m],c,shade*.95); tri(b,a,high[m],high[j],c,shade*1.05);
    }
  }
  const W=frame(0,0);
  const basePoints=[];
  let x1=Infinity,z1=Infinity,x2=-Infinity,z2=-Infinity;
  for(let s=0;s<track.length;s+=4) {
    const p=track.at(s);
    x1=min(x1,p.x); z1=min(z1,p.z); x2=max(x2,p.x); z2=max(z2,p.z);
    basePoints.push(p);
  }
  const cx=(x1+x2)*.5, cz=(z1+z2)*.5;
  const radius = basePoints.reduce((r,p)=>max(r,Math.hypot(p.x-cx,p.z-cz)),0);
  quad(ground,[x1-1400,-.3,z1-1400],[x2+1400,-.3,z1-1400],[x2+1400,-.3,z2+1400],[x1-1400,-.3,z2+1400],grass);
  // Check footprints against all sections of the course, including parallel straights.
  const footprints=new Map();
  function insert(x,z,r){
    const k=floor(x/48)*137+floor(z/48);
    if(!footprints.has(k)) footprints.set(k,[]);
    footprints.get(k).push({x,z,r});
  }
  basePoints.forEach((p,i)=>{
    insert(p.x,p.z,verge+1.2);
    if(venue)for(const k of [-1,1]){
      const w=wallDistance(track,4*i,k);
      if(w<=verge+.02)continue;
      // A chain of overlapping discs fills even the broadest gravel trap.
      for(let x=verge;x<w+7;x+=7){
        const d=k*(Math.min(w,x)-4);
        insert(p.x+cos(p.heading)*d,p.z+sin(p.heading)*d,5.45);
      }
    }
  });
  function clear(a,r) {
    const x=a[0],z=a[2],d=r+verge+1.2;
    for(let u=floor((x-d)/48);u<=floor((x+d)/48);u++){
      for(let v=floor((z-d)/48);v<=floor((z+d)/48);v++){
        const cell=footprints.get(u*137+v);
        if(!cell) continue;
        for(const p of cell) if((x-p.x)**2+(z-p.z)**2<(p.r+r)**2) return false;
      }
    }
    return true;
  }
  function reserve(a,r){insert(a[0],a[2],r);}
  function site(F,x0,xEnd,l){
    const centers=[];
    for(let z=-l/2+2;z<l/2;z+=4) for(let x=x0+2;x<xEnd;x+=4){
      const a=F(x,0,z); if(!clear(a,2)) return false;
      centers.push(a);
    }
    centers.forEach(a=>reserve(a,2.3)); return true;
  }

  // A hazy, layered skyline stays visible behind the fog on the driving surface.
  const farColors=[ [0x95b3b2,0x688d80,0x547763], [0xbcb4a0,0xb39d78,0x987e54],
    [0x99bcc1,0x80ac9b,0x64977b], [0xb2a299,0x937b68,0x79664a] ][i];
  for(let q=0;q<3;q++){
    const N=96, r=radius+710-235*q, scale=(oval?.026:dry?.22:.17)*(1-.21*q)*r;
    const low=[],mid=[],high=[];
    for(let j=0;j<N;j++){
      const a=j*TAU/N, height=scale*(.83+.22*sin(a*4+q)+.13*cos(a*9+2*q)+range(-.09,.10));
      const pt=(R,y,ang=a)=>[cx+cos(ang)*R,y,cz+sin(ang)*R];
      low.push(pt(r-130,-3));mid.push(pt(r-range(60,95),height*range(.33,.6),a+.024));
      high.push(pt(r,height));
    }
    for(let j=0;j<N;j++) {
      const m=(j+1)%N,k=1+.07*sin(j*1.5);
      quad(hills,low[j],low[m],mid[m],mid[j],farColors[q],.91*k);
      tri(hills,mid[j],mid[m],high[m],farColors[q],.99*k);
      tri(hills,mid[j],high[m],high[j],farColors[q],1.03*k);
    }
  }

  // Track-specific sign atlas. UVs face the approaching driver from either side.
  const signs=[[names[i],0x173654,0xffffff],['C4 CORVETTE CUP',0xea4028,0xffffff],
    ['APEX   RADIALS',0xf4c938,0x182b46],['REDLINE   OIL',0xc12c22,0xffffff],
    ['DFE  MOTORSPORT',0x12477f,0xffffff],['PIT  LANE',0x242d38,0xffffff],
    ['RACE  CONTROL',0xedece5,0x203453],['V8   PERFORMANCE',0x163047,0xffc35a]];
  function atlas(){
    const can=document.createElement('canvas');can.width=1024;can.height=1024;
    const ctx=can.getContext('2d'), hex=c=>'#'+c.toString(16).padStart(6,'0');
    signs.forEach(([text,bg,fg],j)=>{
      const y=j*128;
      ctx.fillStyle=hex(bg);ctx.fillRect(0,y,1024,128);
      ctx.fillStyle=hex(fg);ctx.textBaseline='middle';ctx.textAlign='center';
      ctx.font='italic 900 88px Arial, sans-serif';
      ctx.fillText(text,512,y+68,848);
      for(let m=0;m<3;m++) for(const x of [27,944]) {
        ctx.beginPath();ctx.moveTo(x+m*19,y+96);ctx.lineTo(x+13+m*19,y+96);
        ctx.lineTo(x+27+m*19,y+32);ctx.lineTo(x+14+m*19,y+32);ctx.fill();
      }
    });
    const tex=new THREE.CanvasTexture(can);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
  }
  function sign(F,x,y,z,l,h,n){
    quad(boards,F(x,y,z+l/2),F(x,y,z-l/2),F(x,y+h,z-l/2),F(x,y+h,z+l/2),0xffffff);
    const v=1-(n+1)/8+.002,u=v+1/8-.004;
    boards.uv.push(0,v,1,v,1,u,0,v,1,u,0,u);
  }

  // Pit garages, glazed race control, and a gable-roofed New England clubhouse.
  const pit=trackside(0,inside,verge+2.55,true);
  if(site(pit,1,19,108)) {
    block(pit,9.7,-.34-pit.y,0,19,.39+pit.y,108,0x818582);
    block(pit,12.4,0,0,10,4.5,104,0xe5e3d9);
    block(pit,11.8,4.42,0,12.6,.28,105,0xf5f1e6);
    block(pit,5.55,3.72,0,.22,.82,105,accent);
    for(let j=-6;j<=6;j++){
      const z=j*7.92;
      block(pit,7.31,.05,z,.18,3.65,7.25,0x303b46);
      if(j%3===0) for(let p=0;p<4;p++) block(pit,7.19,.15+p*.8,z,.12,.74,7.15,0x9a9fa1);
      else {
        block(pit,6.94,2.94,z,.15,.46,6.8,0xf4efdf,.78);
        block(pit,6.2,.05,z+2.1,1,1.26,1.52,j%2?0xdc3024:0x174584);
        block(pit,6.2,1.31,z+2.1,1.1,.12,1.6,0x292f38);
      }
      block(pit,5.62,.04,z-3.77,.2,3.9,.2,0xe8e6dc);
      if(j%3===0) sign(pit,5.42,3.76,z,6,.71,j===0?5:4);
    }
    const len=i===0?24:36;
    block(pit,11.6,4.7,0,9.8,4.4,len,0xe9e5da);
    block(pit,11.6,5.24,0,10.1,2.25,len+.24,0x29465c);
    for(let z=-len/2;z<=len/2;z+=3) block(pit,6.48,5.2,z,.2,2.43,.19,0xb0bfbe);
    block(pit,11.5,9,0,11.8,.26,len+1,accent);
    sign(pit,6.64,7.62,0,11.6,1.3,6);
    if(i===0) {
      const A=pit(5.6,9.23,-13), B=pit(5.6,9.23,13), C=pit(17.4,9.23,-13), D=pit(17.4,9.23,13),
        E=pit(11.5,12,-13), G=pit(11.5,12,13);
      quad(pit.b,A,B,G,E,0xaa3329);quad(pit.b,C,D,G,E,0x842a29);
      tri(pit.b,A,C,E,0xece8de); tri(pit.b,B,D,G,0xece8de);
      block(pit,11.5,11,0,3.3,3.2,3.3,0xf3efe2);
      block(pit,11.5,12.6,0,3.4,1.14,3.4,0x324552);
      block(pit,11.5,14.19,0,4,.25,4,accent);
    } else {
      block(pit,12,9.25,0,7.5,1.1,15,0xf2efe6);
      block(pit,12,10.35,0,7.7,2.9,15.3,0x375168);
      block(pit,12,13.25,0,9,.43,16,0xece9df);
    }
    block(pit,11.5,13.6,0,.12,6,.12,0x596978);
    for(let p=0;p<3;p++) block(pit,11.45,18.28-.43*p,1.18,.09,.44,2.36,[0xde3725,0xfff7e7,0x215093][p]);
  }

  // Spectators at Lime Rock sit on the grass under striped sunshades.
  if(i===0)for(const side of [-1,1])for(let s=0;s<track.length;s+=8){
    if(!setting(track,s,side).picnic)continue;
    for(let row=0;row<2;row++){
      const d=7+row*7+rand()*3,rim=terrain(track,s,side);
      if(rim.run<d)continue;
      const F=trackside(s+row*3,side,verge+d),y=groundHeight(rim,d);
      if(!clear(F(0,0,0),2.4))continue;
      reserve(F(0,0,0),2.4);
      const shade=pick([0xe9af2e,0xbc3831,0x267b96,0x26715b]);
      if(rand()<.46){
        block(F,0,y-.6,0,.065,2.7,.065,0xf2ece0);
        const rim=ring(F,0,y+1.85,0,1.65,1.65,8);
        for(let j=0;j<8;j++)tri(F.b,rim[j],rim[(j+1)%8],F(0,y+2.6,0),j%2?shade:0xf1e9db);
      }
      for(let j=-1;j<=1;j++){
        const x=-.83,z=j*.85,top=y+range(.73,1.3);
        block(F,x,y-.43,z,.39,top-y+.43,.48,j?shade:0xbbcbc2);
        block(F,x,top,z,.29,.25,.27,0xe0a56b);
      }
    }
  }
  const fans=[0xef4436,0x283f67,0xf4f2dc,0xddb262,0x52a6c8,0xfdf9e3,0x314352,0xb84236,0x293a48];
  function stand(s,side,n,rows,len=32,roof=true){
    const F=trackside(s,side,verge+2.5,true), depth=rows*.97, h=rows*.54+1.12;
    if(!site(F,1,depth+5,len)) return;
    block(F,depth*.5+2,-.35-F.y,0,depth+1,1.54+F.y,len,0xb5b8b8);
    for(let row=0;row<rows;row++){
      const x=2+row*.97, y=1.12+row*.54;
      block(F,x,.86,0,1,y-.86+.08,len,row%3?0x657587:0x445667);
      // Staggered heads and contrasting shirts, with aisles down the bleachers.
      for(let z=-len/2+.68;z<len/2-.5;z+=.71){
        if(abs(z)<.62 || (rand()<(oval?.09:.24))) continue;
        const t=z+range(-.07,.07), top=y+range(.72,1.06), color=pick(fans);
        quad(F.b,F(x-.25,y+.07,t-.29),F(x-.25,y+.07,t+.29),
          F(x,top-.2,t+.22),F(x,top-.2,t-.22),color,range(.58,1));
        quad(F.b,F(x,top-.2,t-.115),F(x,top-.2,t+.115),F(x+.015,top,t+.12),
          F(x+.015,top,t-.12),pick([0xf3be8a,0x975133,0x39444b,0xe6a06f]));
      }
    }
    if(oval){
      // Second tier and long glass-fronted club level. Use only a few
      // large surfaces at this range instead of individual spectators.
      block(F,depth+4,h-1.4,0,6,4,len,0xa7b2be);
      block(F,depth+.9,h+.23,0,.28,1.88,len,0x233b54);
      quad(F.b,F(depth,h+2.65,-len/2),F(depth,h+2.65,len/2),
       F(depth+22,h+18,len/2),F(depth+22,h+18,-len/2),0x3c526b);
      for(let j=0;j<15;j++){
        const x=depth+j*1.455,y=h+2.74+j;
        for(let k=-4;k<4;k++){
          const z=k*len/8;
          quad(F.b,F(x,y,z),F(x,y,z+len/8-.09),F(x+1,y+.69,z+len/8-.09),F(x+1,y+.69,z),pick(fans),.66);
        }
      }
      block(F,depth+22,h+17,0,1,2,len,0xe1e6e8);
      for(const side of [-1,1])block(F,depth+22,h+18,side*9,.13,3,.13,0xcacfd2);
      block(F,depth+22,h+20,9.94,.16,.98,1.85,pick([0x1e4791,0xcd2925,0xe3e4d0]));
    }
    if(roof) {
      for(let z=-len*.47;z<=len*.48;z+=len*.47) {
        block(F,depth+1.5,0,z,.35,h+3.5,.35,0xc8cfce);
        block(F,2.34,0,z,.14,h+3.5,.14,0x9ba3a6);
      }
      block(F,depth*.5+1.2,h+3.32,0,depth+2,.34,len+.4,0xa3b1ba);
      block(F,.17,h+2.2,0,.2,1.42,len+.55,accent);
      sign(F,.052,h+2.24,0,11.3,1.31,n);
    } else {
      block(F,depth+1.55,h-.32,0,.28,1.9,len,0xc9cacc);
      sign(F,depth+1.39,h+.04,0,11.2,1.45,n);
    }
    block(F,1.46,.57,0,.18,.78,len,accent);
  }
  const standCount=oval?13:dry?2:i===0?-1:3;
  for(let q=-standCount;q<=standCount;q++)
    stand(q*35,-inside,q===0?0:q%2===0?2:4,10,33,!oval&&q===0);
  if(venue){
    const viewing=dry?[[2,1],[5,1],[11,1]]:i!==3?[]:track.id===4?[[1,-1],[10,1],[11,-1]]:[[1,-1],[6,1],[7,-1]];
    for(const [key,side] of viewing){
      if(!Number.isFinite(turns[key]))continue;
      const s=turns[key];
      stand(s,side,0,dry?7:10,30,false);
      for(const k of [-1,1])stand(s+k*35,side,4,dry?6:8,27,false);
      if(!dry&&key===1)for(const k of [-1,1])stand(s+k*68,side,1,10,28,false);
    }
    // An analog scoring pylon by the pit exit. Simple enamel strips and
    // numbered slats sit above the two-tone blue race-control fascia.
    const F=trackside(dry?78:107,inside,verge+4.8);
    if(site(F,-1.8,2,5)){
      block(F,0,-F.y-.4,0,1.15,17+F.y,1.65,0x646e73);
      block(F,0,5.2,0,2.75,11.85,2.75,0x1e2c35);
      block(F,0,16.75,0,2.86,.47,2.86,0xe23c27);
      block(F,0,17.2,0,3.08,.46,3.08,0xf4efe1);
      for(const side of [-1,1])for(let row=0;row<9;row++){
        const y=5.3+row*1.27;
        block(F,0,y,side*1.395,2.7,.065,.05,0x8a9998);
        block(F,-.8,y+.31,side*1.415,.31,.57,.07,0xe8a03d);
        for(const n of [0,1])block(F,.13+n*.54,y+.28,side*1.415,.36,.66,.06,0xf3ebb9);
      }
    }
  }else for(const t of [.28,.66]) stand(track.length*t,-inside,t>.5?3:1,oval?11:6,27,false);

  // Catch fences follow elevation and banking. Each wire is a thin ribbon,
  // avoiding the extra render passes of a transparent chain-link texture.
  for(const side of [-1,1]){
    const n=Math.ceil(track.length/6.5);
    for(let j=0;j<n;j++){
      const s=j*track.length/n;
      if(venue?!setting(track,s,side).fence:!oval && min(s,track.length-s)>112 && (side!==-inside || sin(s*.023)<.1)) continue;
      const F=trackside(s,side,verge+.45),G=trackside(s+track.length/n,side,verge+.45);
      const H=oval?4.6:3.1;
      quad(F.b,F(-.05,-.32,0),F(.05,-.32,0),F(.05,H,0),F(-.05,H,0),0x65717a);
      quad(F.b,F(0,-.32,-.05),F(0,-.32,.05),F(0,H,.05),F(0,H,-.05),0x75828d);
      for(let h=H;h>1;h-=.72)
        quad(F.b,F(0,h,0),G(0,h,0),G(0,h+.028,0),F(0,h+.028,0),0x6f7679);
    }
  }
  if(!venue)for(let s=78;s<track.length-85;s+=range(74,142)){
    const side=track.at(s).curve>.002?-1:1;
    const T=trackside(s,side,verge+4.7), a=T(0,0,0), F=frame(a[0],a[2],T.h-side*.49,T.y);
    if(![-5,0,5].every(z=>clear(F(0,0,z),.95))) continue;
    for(const z of [-5,-2.5,0,2.5,5]) reserve(F(0,0,z),1.1);
    block(F,.18,1.13,0,.35,1.64,12.4,0x3c4047);
    sign(F,-.012,1.16,0,12.3,1.58,pick([0,1,2,3,4,7]));
    for(const z of [-4.6,4.6]) block(F,0,-.32-F.y,z,.22,1.54+F.y,.22,0x6b716d);
  }

  // Motorhomes, hospitality awnings and adjacent track marshals.
  for(let s=105;s<track.length-78;s+=venue?57:range(80,188)){
    const side=oval?-1:venue?1:rand()>.5?1:-1;
    if(venue&&!setting(track,s,side).camp)continue;
    for(let j=0;j<range(2,5);j++){
      const F=trackside(s+j*13,side,verge+range(7,venue?12:16),true);
      if((!venue&&F.y>4)||!site(F,-3,5,11.5)) continue;
      block(F,1,-.35-F.y,0,3.75,.77+F.y,9.2,0x404649);
      block(F,1,.42,0,3.6,3.13,9.62,0xf1ede0);
      block(F,1,1.22,0,3.68,.41,9.68,pick([accent,0x137282,0xa5512e]));
      block(F,1,3.56,.57,2,.38,3.8,0xdbd7ca);
      for(let k=-1;k<=1;k++) block(F,-.84,2,k*3,.12,1,2.4,0x324657);
      const fabric=pick([0xcc3930,0x236bb4,0xe0a928,0xece6d4]);
      quad(F.b,F(-.9,3,-3),F(-.9,3,3),F(-3.5,2.4,3),F(-3.5,2.4,-3),fabric);
      for(const z of [-3,3]) block(F,-3.5,-.3-F.y,z,.08,2.71+F.y,.08,0xe4e1d5);
      for(let k=0;k<3;k++) {
        const z=range(-2,2);
        block(F,-2.8,-.25-F.y,z,.29,1.04+F.y,.4,0x39465b);
        block(F,-2.8,.77,z,.38,.67,.47,pick(fans));
        block(F,-2.8,1.44,z,.27,.25,.26,0xdc956e);
      }
    }
  }
  if(oval) {
    // Infield lake, floodlights, and the beachfront skyline beyond the speedway.
    ovalPatch(W,-95,-.261,-135,407,118,0xd8cc9f,1,32);
    ovalPatch(W,-95,-.25,-135,400,112,0x4797ac,1,32);
    for(let j=0;j<35;j++){
      const F=frame(range(-990,990),range(-740,-545));
      const height=range(18,65);
      block(F,0,-.4,0,range(14,29),height,18,pick([0xdadeda,0xd6b59b,0xc0dadb,0xd1d0bf]));
      for(let y=4;y<height-3;y+=5) block(F,0,y,-9.1,12,2,.27,0x43677f);
    }
    for(let s=0;s<track.length;s+=85){
      const F=trackside(s,1,verge+1.3);
      block(F,0,-.32,0,.28,20,.28,0x697785);
      block(F,0,18,0,.56,2.1,6.45,0x39444f);
      for(let l=-3;l<=3;l++) block(F,-.295,18.18,.84*l,.11,1.76,.72,0xf5f3de);
    }
    // Open spoked observation wheel and red gondolas.
    const F=trackside(230,-1,verge+55);
    if(site(F,-6,6,62)){
      for(const dir of [-1,1]){
        quad(F.b,F(0,-.4,dir*15),F(0,34,0),F(0,34,2),F(0,-.4,dir*15+2),0xe4dfd5);
        block(F,0,-.35,dir*15,4,2.4,6,accent);
      }
      const pt=(j,r)=>F(0,34+sin(j*TAU/28)*r,cos(j*TAU/28)*r);
      for(let j=0;j<28;j++){
        quad(F.b,pt(j,26),pt(j,27),pt(j+1,27),pt(j+1,26),0xe9e7df);
        tri(F.b,F(0,34,0),pt(j,26),pt(j+.078,26),0xc3c4ba);
        block(F,0,32.5+sin(j*TAU/28)*26,cos(j*TAU/28)*26,2.2,2.3,2.6,j%2?0xe14a2c:0x075080);
      }
    }
  } else {
    // Nearby hills vary in height and silhouette without encroaching on the road.
    for(let s=0;s<track.length;s+=33){
      for(const side of [-1,1]){
        const radius=range(32,dry?100:78),T=trackside(s,side,verge+radius+range(10,62)),p=T(0,0,0);
        if(!clear(p,radius)) continue;
        const F=frame(p[0],p[2]),h=range(.18,.55)*radius+T.y*.64,c=dry?pick([0xbb965b,0xc4a267,0xbda069]):i===0?0x648442:0x7a7c38;
        const bottom=ring(F,0,-.7,0,radius,radius,11,0,.04);
        const middle=ring(F,0,h*.52,0,radius*.64,radius*.7,11,.2,.15);
        const top=ring(F,0,h,0,radius*.25,radius*.23,11,.1,.2);
        band(F.b,bottom,middle,c);band(F.b,middle,top,c,1.17);
        for(let k=0;k<11;k++) tri(F.b,top[k],top[(k+1)%11],F(0,h*1.08,0),c,1.23);
      }
    }
  }

  function palm(F,h){
    const dx=range(-1.3,1.3);
    band(F.b,ring(F,0,-.4-F.y,0,.42,.42,5),ring(F,dx,h,0,.19,.19,5),0x8d7252);
    for(let q=0;q<12;q++){
      const t=q*2.4, len=range(3.1,5),rise=range(.35,2.8),c=pick(leaves);
      const p=(l,y,o)=>F(dx+cos(t)*l-sin(t)*o,h+y,sin(t)*l+cos(t)*o);
      const a=p(0,-.35,0),b=p(len*.46,rise,0),d=p(len,rise-2.8,0);
      for(const w of [-.77,.77]){
        const m=p(len*.48,rise-.34,w);
        tri(F.b,a,b,m,c,1+w*.43);tri(F.b,b,m,d,c,.8+w*.32);
      }
    }
  }
  function tree(F,h,r,close) {
    const pine=!dry&&rand()<.29;
    const tint=pine?pick([0x345b35,0x264d36,0x3b6935]):pick(leaves);
    if(close) block(F,0,-F.y-.4,0,h*.053,h*.68+.4+F.y,h*.053,0x654a34);
    if(pine) {
      for(let k=0;k<3;k++){
        const radius=r*(.83-.168*k),y=h*(.18+k*.2),p=F(0,y+h*.42,0),edges=ring(F,0,y,0,radius,radius,6,k,.18);
        for(let j=0;j<6;j++)tri(F.b,p,edges[j],edges[(j+1)%6],tint,.68+.4*sin(j+k)+.11*k);
      }
    } else {
      const n=close?6:5,low=ring(F,0,close?h*(dry?.42:.27):0,0,r*.69,r*.7,n,.4,.17);
      const mid=ring(F,0,h*.66,0,r,r,n,0,.14),a=F(r*.1,h*1.03,-r*.05);
      band(F.b,low,mid,tint,.81);
      for(let k=0;k<n;k++) {
        const j=(k+1)%n;
        tri(F.b,mid[k],mid[j],a,tint,1.15+.25*sin(k));
        if(close)tri(F.b,low[k],low[j],F(0,h*.24,0),tint,.53);
      }
      if(dry&&close) {
        const b=F(r*.47,h*.91,r*.3),edges=ring(F,r*.45,h*.55,r*.31,r*.86,r*.79,6,.2,.17);
        for(let j=0;j<6;j++)tri(F.b,b,edges[j],edges[(j+1)%6],tint,.82+.35*cos(j));
      }
    }
  }
  // A low, split-crowned oak just outside 8A is visible as the driver
  // aims over the crest. Leave the first part of the drop unobstructed.
  if(dry&&turns['8A']){
    const s=turns['8A'],F=trackside(s,-1,verge+6);
    if(clear(F(0,0,0),4)){
      const rim=terrain(track,s,-1),base=groundHeight(rim,6);
      reserve(F(0,0,0),4.7);
      band(F.b,ring(F,0,base-.65,0,.61,.57,6),ring(F,.28,base+4.2,0,.46,.46,6),0x675338);
      for(let j=-1;j<=1;j++){
        const y=base+8.2+(j===0?1.6:0),tint=pick(leaves),z=j*3.6;
        band(F.b,ring(F,.3,base+3.9,0,.32,.32,5),ring(F,j*1.7,y,z,.22,.24,5),0x675338);
        const lower=ring(F,j*1.7,y-2,z,3.2,2.8,8,.06,.21),upper=ring(F,j*1.7,y,z,4.9,3.75,8,.21,.24);
        band(F.b,lower,upper,tint,.8);
        for(let n=0;n<8;n++)tri(F.b,upper[n],upper[(n+1)%8],F(j*1.7,y+2.5,z),tint,.97+.26*cos(n));
      }
    }
  }
  // Dense deciduous woodland, sparse sprawling California oaks or rows of palms.
  for(const side of [-1,1]) {
    const rows=oval?1:venue?2:3;
    for(let row=0;row<rows;row++){
      const stride=oval?17:dry?14:row===0?9:7;
      for(let s=0;s<track.length;s+=stride*range(.75,1.45)){
        const where=venue?setting(track,s,side):null;
        if(venue){
          if(where.pits||where.terrace||where.camp||where.picnic||oval&&side===1)continue;
          if(!oval&&!where.grove&&rand()<(where.open?(dry?.8:.38):dry?.43:.12))continue;
        }else if(row===0&&sin(.042*s+side)<-.59&&!oval)continue;
        const d=verge+(venue?(row===0?range(7,14):range(16,22)):
                       row===0?range(7,24):row===1?range(28,55):range(55,108));
        const T=trackside(s,side,d),p=T(0,0,0);
        const h=oval?range(7,14):dry?range(5.5,11):range(8,19), r=dry?h*.67:h*.35;
        if(!clear(p,r*.85)) continue;
        const rim=venue?terrain(track,s,side):null;
        if(rim&&d-verge>rim.run)continue;
        const y=venue?T.y+groundHeight(rim,d-verge):max(0,(T.y+.24)*(1-(d-verge)/22)-.24);
        const F=frame(p[0],p[2],rand()*TAU,y);
        if(oval)palm(F,h);else tree(F,h,r,row===0||y>0);
        if(row===0 && y<.1) ovalPatch(F,1,-.235-y,-1,r*1.22,r*.93,grass,.58,7);
      }
    }
  }

  const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
  const skyline=material.clone();skyline.fog=false;
  for(const [key,b] of chunks) {
    if(!b.p.length) continue;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));
    g.setAttribute('color',new THREE.Uint8BufferAttribute(b.c,3,true));
    let m=b===hills?skyline:material;
    if(b.uv) {
      m=material.clone();
      g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));
      if(typeof document!=='undefined') m.map=atlas();
    }
    const mesh=new THREE.Mesh(g,m);
    mesh.name=String(key); root.add(mesh);
  }
  return root;
}

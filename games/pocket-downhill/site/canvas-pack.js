// All close riders use the articulated race rig. Keep meshes by jersey number
// between runs. Sort by road station to composite over the proper road strip.
import {splash} from './canvas-wreck.js';
import {launch} from './rider.js';
import {laneAt} from './physics.js';
const {abs,sin,cos,max,min,floor}=Math;
const clamp=(x,a,b)=>min(b,max(a,x));
const noise=n=>{const t=sin(n*71.231+72.91)*12394.268;return t-floor(t)};
export function fallingPosition(r,body,course){
  const s=clamp(r.s-body.z,-10,course.length+80);
  const next=laneAt(course,s,r.lane);
  // Carry the final offset past a merge, so a long tumble stays continuous.
  const shift=r.lane?(next.side?next.center:r.lane*course.width*.25)-laneAt(course,r.s,r.lane).center:0;
  return {s,x:r.x+body.x+shift,heading:0,lane:next.side};
}
export function competitors(view,riders,origin,dt,Sprite){
  const list=[];
  if(!riders?.length)return list;
  for(const n of riders){
    if(n.finished||n.s-origin.s>140||n.s-origin.s<(n.crashed?-65:-4))continue;
    const key=n.number??n.id;
    let rig=view.rigs.get(key);
    if(!rig){
      rig=new Sprite(key);
      view.rigs.set(key,rig);
    }
    const rider=rig.rider;
    if(rig.source!==n||n.time<rig.time){
      rider.reset();rig.source=n;rig.memo=null;
    }
    rig.time=n.time;
    let pose=n,focus=null;
    if(!n.crashed){
      if(rider.fall)rider.reset();
      rider.update(dt,{...n,speed:n.v});
    }else{
      rig.memo=null;
      if(!rider.fall){
        rider.update(0,{...n,speed:n.v});
        rider.crash(launch(n,view.course));
        rig.sparks=[];
      }
      focus=rider.tumble(dt);
      pose=fallingPosition(n,focus,view.course);
    }
    const z=pose.s-origin.s;
    if(z>=-3.9)list.push({rig,n,focus,s:pose.s,u:pose.x,z,dt});
  }
  return list.sort((a,b)=>a.s-b.s);
}
export function drawRival(c,view,item,near,far,behind){
  const {rig,focus,n,s,u,z}=item;
  const t=(s-near.s)/(far.s-near.s),b=1-t;
  const x=b*(near.x+near.k*u)+t*(far.x+far.k*u);
  const y=b*(near.y+near.k*near.bank*u)+t*(far.y+far.k*far.bank*u);
  const d=behind/max(behind*.63,z+behind);
  const a=view.size*d;
  if(x<-a||x>view.w+a||y>view.h+1.6*a||y<0)return;
  const alpha=c.globalAlpha;
  c.globalAlpha*=clamp((3.4+z)*.52,0,1)*clamp((133-z)/60,0,1);
  const yaw=n.heading*.68+(n.stance==='goofy'?.19:-.19);
  const pitch=view.pitch*min(1,d);
  if(abs(n.slide)>.23&&!focus){
    c.fillStyle='#fff6ee6b';
    for(let i=0;i<9;i++){
      const p=(n.time*2.6+noise(i+1))%1;
      c.beginPath();c.arc(x+a*(noise(i+6)-.52)*.86,y+a*p*.21,a*(.016+p*.067),0,Math.PI*2);c.fill();
    }
  }
  if(a<11&&!focus){
    // Keep a subpixel rider legible as a helmet, suit and shadow.
    c.fillStyle='#1b2235';c.fillRect(x-a*.15,y-a*.84,a*.3,a*.84);
    c.fillStyle=n.suit;c.fillRect(x-a*.24,y-a*1.14,a*.48,a*.58);
    c.fillStyle='#fffbf0';c.fillRect(x-a*.16,y-a*1.4,a*.32,a*.31);
  }else{
    // Reproject every racer every frame. Reuse just the rasterized layer
    // when the pose changes by less than a screen pixel at this distance.
    const p=rig.memo;
    if(p&&!focus&&n.time-p.time<.12&&abs(a-p.size)<a*.2&&
        max(abs(yaw-p.yaw),abs(pitch-p.pitch),abs(n.lean-p.lean),
          abs(n.tuck-p.tuck),abs(n.brake-p.brake),abs(n.slide-p.slide),
          abs(n.push-p.push))<1.15/a){
      rig.place(c,x,y,a,yaw);
    }else{
      rig.render(c,x,y,a*(focus?.71:1),focus?0:yaw,
        focus?.56:pitch,focus,!!focus,false,view.ratio);
      if(focus){
        debris(rig,c,item.dt,focus,a*.71,rig.rider.fall,{x,y});
        splash(c,x,y-focus.y*a*.71*cos(.56),a*.71,focus,.56,rig.rider.fall);
      }else{
        const {time,lean,tuck,brake,slide,push}=n;
        rig.memo={time,lean,tuck,brake,slide,push,pitch,yaw,size:a};
      }
    }
  }
  c.globalAlpha=alpha;
}

// Follow the first impact, rebounds and later road contacts independently.
// Lateral kick and roll respect the motion preference, including zero.
export function impactCamera(view,c,dt,motion,fall){
  const {w,h}=view;
  if(view.impact!==fall){
    view.impact=fall;
    view.pulse=fall.heat*(fall.kind==='bail'&&!fall.events.blast?.28:1);
    view.sparks=[];
  }
  const power=view.pulse=max(view.pulse*Math.exp(-dt*10),fall.strike*.77);
  const t=fall.age,d=fall.side;
  const jolt=motion*power;
  if(jolt>0){
    c.translate(w*.5+d*sin(t*103)*h*.018*jolt,h*(.5+cos(t*87)*.017*jolt));
    c.rotate(d*(.031*cos(t*43)+.021*sin(t*68))*jolt);
    const scale=1+jolt*(.054+.034*max(w/h,h/w));
    c.scale(scale,scale);c.translate(-w*.5,-h*.5);
  }
}
export function debris(view,c,dt,body,scale,fall,anchor){
  const {w,h,sparks}=view;
  const left=anchor?.x??w*.5,ground=anchor?.y??view.flight?.baseY??view.feet,opacity=c.globalAlpha;
  const sp=view.flight?.sp??.531,cp=view.flight?.cp??.847;
  const pulse=fall.strike,side=fall.side;
  const first=sparks.length===0&&fall.age<.12&&fall.kind!=='bail';
  const scrape=fall.scrape>.23;
  const spark=first||fall.strikeKind==='rail'||fall.strikeKind==='board';
  const contact=fall.strikePoint;
  if(dt>0&&(first||pulse>.24||scrape)){
    const seed=floor(fall.age*120);
    const force=first?fall.heat:pulse;
    const burst=first?8+force*32:pulse>.24?5+force*17:3;
    const count=anchor?min(24-sparks.length,burst*.41):min(80-sparks.length,burst);
    for(let i=0;i<count;i++){
      const j=seed+i+211,hot=spark&&noise(j+6)>.32;
      const kick=first?side:Math.sign(body.x-contact.x)||side;
      const speed=(.43+force)*(.81+noise(j+3)*2.3);
      sparks.push({
        x:first?body.x+side*.23:contact.x,y:first?.48:contact.y,z:first?body.z:contact.z,
        vx:speed*(.71*noise(j)-1.12)*kick,vy:(1.65*noise(j+8)+.16)*speed,vz:noise(j-12)*speed,
        life:.13+.57*noise(j+93),age:0,
        size:.01+.026*noise(j+51),
        hot,color:hot?i%3?'#ffb040':'#fff7cd':i%3?'#e2d1b8':'#3f3741'
      });
    }
  }
  for(let i=sparks.length-1;i>=0;i--){
    const p=sparks[i];
    p.age+=dt;
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.vy-=dt*9.8;
    const groundY=fall.ground(p.x,p.z);
    if(p.y<groundY){p.y=groundY;p.vy=abs(p.vy)*.44}
    if(p.age>=p.life){sparks.splice(i,1);continue}
    const x=left+(p.x-body.x)*scale,y=ground+(p.z-body.z)*scale*sp-p.y*scale*cp;
    const a=(1-p.age/p.life);
    c.globalAlpha=opacity*a*(p.hot?1:.76);
    if(p.hot){
      c.strokeStyle=p.color;c.lineWidth=max(1,p.size*scale*.5);
      c.beginPath();c.moveTo(x,y);c.lineTo(x-p.vx*.062*scale,y+p.vy*.062*scale);c.stroke();
    }else{
      c.fillStyle=p.color;c.beginPath();c.arc(x,y,max(.3,p.size*scale*(1+4*p.age)),0,2*Math.PI);c.fill();
    }
  }
  c.globalAlpha=opacity;
  if(!anchor&&view.pulse>.08){
    const g=c.createRadialGradient(w*.5,h*.55,min(w,h)*.23,w*.5,h*.55,max(w,h)*.59);
    g.addColorStop(0,'#7a1b1600');g.addColorStop(1,'#bf390ce0');
    c.globalAlpha=view.pulse*.78;c.fillStyle=g;c.fillRect(-w,-h,w*3,h*3);c.globalAlpha=1;
  }
}

// Canvas fallback. Use the same course coordinates, riders, and race clock as
// the WebGL renderer. The road follows the projected centreline, while scenery
// and the points of the rider skeletons project individually in camera space.
import {ragdoll,bikePose} from './ragdoll.js';

const {sin,cos,abs,max,min,PI}=Math;
const ink='#15243b', ice='#fffdf0', red='#f44937', gold='#ffcf19', blue='#2464ba';
const kits=[red,blue,gold,ice,'#33bca1','#ff8053'];
const palettes={
  coast:    ['#86d5f2','#fff1cd','#70adb1','#9eb769','#b5bf71'],
  vineyard: ['#7ec9ea','#ffedc7','#719d86','#a1b347','#94aa44'],
  summit:   ['#67bbe9','#e1f7ff','#749bb0','#89a38d','#8aab82'],
  alpine:   ['#77c8f3','#fff1d9','#668e9b','#89ac55','#91b45b'],
  lavender: ['#99c5ed','#fff0d1','#8677a4','#8973b1','#9c7bbb'],
  paris:    ['#80cbf2','#fff4d2','#96a6ae','#c3bda8','#ccc8b3'],
};
const fill=(c,color,...points)=>{
  c.fillStyle=color;c.beginPath();
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
  c.closePath();c.fill();
};
const oval=(c,color,x,y,w,h,angle=0)=>{
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,angle,0,2*PI);c.fill();
};
const block=(c,color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
const stroke=(c,color,width,a,b)=>{
  c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();
};
const skyFeatures=(c,w,h,stage,horizon,yaw,pal)=>{
  const alpine=stage==='summit'||stage==='alpine',coast=stage==='coast';
  const y=horizon+.04*h;
  const sky=c.createLinearGradient(0,0,0,y);
  sky.addColorStop(0,pal[0]);sky.addColorStop(1,pal[1]);block(c,sky,0,0,w,h);
  const unit=h*.21;
  const shift=2*unit*(yaw>PI/2?yaw-PI:yaw);
  const sunX=w*.77-shift*.32;
  oval(c,'#fffcd7',sunX,y*.42,h*.073,h*.073);
  for(let j=-7;j<w/unit+8;j++){
    const x=j*unit-shift,cy=y*(.19+.23*abs(sin(j*2.4)));
    if(x<-unit||x>w+unit)continue;
    if(j%2===0){
      oval(c,'#fffdf0ac',x,cy,unit*.7,unit*.066);
      oval(c,'#fffdf0cd',x+unit*.2,cy-unit*.05,unit*.21,unit*.115);
      oval(c,'#fffdf0',x+.03*unit,cy-unit*.065,unit*.145,unit*.092);
    }
    const k=unit*(alpine?1.4:coast?.47:.73)*(.64+.36*cos(j*7.3));
    fill(c,'#9ab8c4',x-1.5*unit,y,x-.46*unit,y-k*.77,x,y-k,x+unit,y);
    fill(c,'#b4cdda',x-.4*unit,y,x,y-k,x+.5*unit,y-k*.38,x+unit,y);
    if(alpine)fill(c,ice,x-.46*unit,y-k*.77,x,y-k,x+.26*unit,y-k*.7,x-.03*unit,y-k*.81,x-.09*unit,y-k*.7,x-.2*unit,y-k*.82);
  }
  for(let i=-9;i<w/unit+10;i++){
    const x=i*unit-shift*1.3,hy=y-unit*(.28+.19*sin(i*4.9));
    fill(c,pal[2],x-unit,y,x-.34*unit,hy+unit*.06,x,hy,x+unit,y-unit*.2,x+unit,y);
  }
  block(c,coast?'#43b8ca':pal[3],0,y,w,h-y);
  if(coast){
    for(let i=-8;i<w/unit+9;i++){
      const x=unit*(i*2+.46)-shift,cy=y+.046*h;
      fill(c,'#fffeeb',x,cy,x,cy-.071*h,x-.036*h,cy);
      fill(c,'#fa6448',x+.004*h,cy,x+.004*h,cy-.053*h,x+.024*h,cy);
      fill(c,ink,x-.041*h,cy,x+.032*h,cy,x+.022*h,cy+.008*h,x-.033*h,cy+.008*h);
      block(c,'#fffde68f',x-.07*h,cy+.01*h,.12*h,.002*h);
    }
  }
  if(stage==='paris'){
    c.save();c.translate(w*.69-shift*.48,y);c.scale(h*.28,h*.28);
    for(const m of [-1,1]){
      c.scale(m,1);
      fill(c,'#47586b',0,-1,.014,-1,.04,-.57,.12,-.21,.23,0,.13,0,.08,-.17,0,-.32);
      c.scale(m,1);
    }
    block(c,'#32475e',-.15,-.24,.30,.035);block(c,'#32475e',-.084,-.49,.168,.028);
    c.restore();
  }
};

function prop(c,item,time,stage){
  const {type,side,n,s}=item;
  const alpine=stage==='alpine'||stage==='summit';
  const snow=stage==='summit'&&s>stage.length*.6;
  switch(type){
    case 'tree': {
      c.scale(.69+.2*sin(n),.81+.15*cos(n));
      oval(c,'#26462e40',.55,0,1.6,.17);
      block(c,'#835338',-.16,-2.6,.32,2.6);
      if(alpine){
        for(let i=0;i<3;i++){
          const y=-1-i*1.18,w=1.72-.29*i;
          fill(c,'#1d5b53',-w,y,w,y,0,y-3.4);
          fill(c,'#408362',-w,y,0,y-3.4,-w*.08,y-.25);
          if(snow)fill(c,ice,-w*.6,y-1.36,w*.6,y-1.36,0,y-3.4);
        }
      }else if(stage==='coast'||stage==='lavender'){
        fill(c,'#226651',-.97,-1.18,-.83,-4.7,0,-7.7,.73,-4.9,.92,-1.15,0,-.69);
        fill(c,'#44824c',-.97,-1.18,-.83,-4.7,0,-7.7,-.17,-1.92);
      }else{
        fill(c,'#36724c',-2,-1.95,-2.11,-3.86,-.68,-5.83,1.33,-5.21,2.05,-3.32,1.6,-1.93,0,-1.4);
        fill(c,'#67a349',-2.11,-3.86,-.68,-5.83,1.33,-5.21,.21,-3.49,-1.43,-2.93);
      }
      break;
    }
    case 'house': {
      const rows=stage==='paris'?4:2,height=rows*2.15;
      block(c,['#ffdfb5','#feecc4','#efb58a'][n%3],-3.7,-height,7.4,height);
      block(c,'#80533846',1.9,-height,1.8,height);
      fill(c,stage==='paris'?'#516276':snow?'#eee9db':'#c05c43',-4,-height,-2.4,-height-2,2.6,-height-2,4,-height);
      for(let r=0;r<rows;r++)for(let k=-1;k<=1;k++){
        block(c,'#385967',k*2.04-.44,-r*2.15-1.71,.88,1.25);
        block(c,ice,k*2.04-.55,-r*2.15-.48,1.1,.09);
      }
      break;
    }
    case 'post':
      block(c,ice,-.11,-.84,.22,.84);
      block(c,red,-.115,-.73,.23,.22);
      break;
    case 'flag': {
      block(c,'#4c5962',-.026,-3.94,.052,3.94);
      const dy=.14*sin(n+time*3.6);
      for(let j=0;j<3;j++){
        const x=side*.47*j,d=side*.48,y=-3.94+j*dy;
        fill(c,[blue,ice,red][j],x,y,x+d,y+dy,x+d,y+.89+dy,x,y+.89);
      }
      break;
    }
    case 'fan': {
      const skin=['#d98957','#f4b884','#985c42'][n%3];
      c.lineCap='round';
      stroke(c,ink,.17,[-.18,0],[-.09,-.73]);stroke(c,ink,.17,[.17,0],[.09,-.73]);
      block(c,kits[n%6],-.23,-1.37,.46,.72);
      stroke(c,skin,.12,[.21,-1.28],[.43+.17*sin(time*5+n),-1.72]);
      oval(c,skin,0,-1.55,.175,.21);
      block(c,n%2?ink:ice,-.19,-1.79,.38,.14);
      break;
    }
    case 'gate': {
      const color=item.label==='SPRINT'?'#147148':item.label==='SOMMET'?red:ink;
      for(const m of [-1,1]){
        block(c,color,5.78*m-.31,-4.94,.62,4.94);
        for(let i=0;i<3;i++)block(c,[blue,ice,red][i],5.78*m-.31,-1.48+i*.27,.62,.27);
      }
      block(c,color,-6.12,-5.61,12.24,1.24);
      block(c,gold,-6.12,-4.43,12.24,.09);
      c.fillStyle=ice;c.font='900 80px sans-serif';c.textAlign='center';c.scale(.01,.01);
      c.fillText(item.label,0,-469);
      break;
    }
  }
}

// A wreck uses the same 3D joints and rigid bike as WebGL. Each has its own
// camera-space origin, because they can fly in opposite directions. Unlike the
// ordinary cyclist below, the shared poses specify positive z toward the rear.
function wreckProjection(p,yaw){
  const {d,u,v,heading,grade}=p;
  const sn=sin(heading-yaw),cs=cos(heading-yaw);
  const depth=({x,z})=>d-cs*z-sn*x;
  const pt=({x,y,z})=>{
    const k=d/max(.43,d-cs*z-sn*x);
    return [(u+cs*x-sn*z)*k-u,v-(v+y-grade*z)*k];
  };
  pt.shadow=({x,y,z})=>pt({x:x+y*.16,y:0,z});
  pt.depth=depth;
  return pt;
}

function fallenRider(c,r,q,pt,detail){
  const {kit,accent,skin}=r;
  const hip=pt(q.hip),chest=pt(q.chest),head=pt(q.head);
  const limbs=q.limbs;
  const back=pt.depth(limbs[0].shoulder)>pt.depth(limbs[1].shoulder)?0:1;
  const shadow='#1017253b';
  c.lineCap='round';
  stroke(c,shadow,.35,pt.shadow(q.hip),pt.shadow(q.chest));
  for(const limb of limbs){
    stroke(c,shadow,.13,pt.shadow(limb.hip),pt.shadow(limb.ankle));
    if(detail)stroke(c,shadow,.085,pt.shadow(limb.shoulder),pt.shadow(limb.hand));
  }
  const arm=l=>{
    const shoulder=pt(l.shoulder),elbow=pt(l.elbow),hand=pt(l.hand);
    stroke(c,skin,.083,elbow,hand);
    stroke(c,kit,.116,shoulder,elbow);
    if(detail)oval(c,accent,...elbow,.055,.051);
    oval(c,ink,...hand,.059,.06);
  };
  const leg=l=>{
    const knee=pt(l.knee),foot=pt(l.ankle),start=pt(l.hip);
    stroke(c,skin,.093,knee,foot);
    stroke(c,ice,.078,foot,pt(l.toe));
    stroke(c,skin,.117,start,knee);
    stroke(c,ink,.147,start,[start[0]*.29+knee[0]*.71,start[1]*.29+knee[1]*.71]);
  };
  leg(limbs[back]);arm(limbs[back]);
  stroke(c,skin,.117,chest,head);
  stroke(c,kit,.32,hip,chest);
  stroke(c,ink,.181,pt(limbs[0].hip),pt(limbs[1].hip));
  stroke(c,accent,.069,pt(limbs[0].shoulder),pt(limbs[1].shoulder));
  leg(limbs[1-back]);arm(limbs[1-back]);
  const angle=Math.atan2(head[0]-chest[0],chest[1]-head[1]);
  oval(c,skin,...head,.115,.139,angle);
  const hx=head[0]+.055*sin(angle),hy=head[1]-.055*cos(angle);
  oval(c,accent,hx,hy,.147,.119,angle);
  oval(c,kit,hx,hy,.106,.115,angle);
  if(detail)oval(c,ice,hx,hy,.021,.108,angle);
}

function fallenBike(c,r,pt,detail){
  const {bike,age}=r.wreck,pose=bikePose(bike);
  const point=(x,y,z)=>pt(pose.point(x,y,z));
  const hub=z=>pose.point(0,.34,z);
  const front=hub(-.525),rear=hub(.525);
  const tail=pt(rear),nose=pt(front),seat=point(0,.87,.21);
  const crank=point(0,.31,.04),stem=point(0,.85,-.40);
  c.lineCap='round';
  stroke(c,'#10172540',.21,pt.shadow(front),pt.shadow(rear));
  stroke(c,'#10172535',.14,pt.shadow(pose.point(0,.87,.21)),pt.shadow(pose.point(0,.31,.04)));
  // An explicit rim avoids singular canvas transforms at grazing angles.
  const wheel=z=>{
    const steps=detail?20:10;
    c.beginPath();
    for(let i=0;i<steps;i++){
      const a=i*2*PI/steps;
      c.lineTo(...point(0,.34+.329*cos(a),z+.329*sin(a)));
    }
    c.closePath();c.lineWidth=.049;c.strokeStyle='#0c1421';c.stroke();
    if(!detail)return;
    c.lineWidth=.009;c.strokeStyle='#a4b5ca';c.stroke();
    const spin=39*(1-Math.exp(-age));
    c.beginPath();
    for(let i=0;i<4;i++){
      const a=spin+i*PI/4,y=.31*cos(a),dz=.31*sin(a);
      c.moveTo(...point(0,.34+y,z+dz));c.lineTo(...point(0,.34-y,z-dz));
    }
    c.strokeStyle='#dae2e9a4';c.lineWidth=.008;c.stroke();
  };
  const far=pt.depth(front)>pt.depth(rear)?-.525:.525;
  wheel(far);
  stroke(c,ink,.031,tail,crank);stroke(c,r.accent,.04,tail,seat);
  stroke(c,ink,.043,seat,crank);stroke(c,r.kit,.047,seat,stem);
  stroke(c,r.kit,.054,stem,crank);stroke(c,ink,.051,nose,stem);
  stroke(c,ink,.061,point(0,.91,.31),point(0,.91,.12));
  stroke(c,ink,.044,point(-.23,.90,-.46),point(.23,.90,-.46));
  if(detail){
    oval(c,ink,...crank,.076,.076);
    for(const m of [-1,1])stroke(c,ink,.036,crank,point(.115*m,.31+.15*m,.04));
  }
  wheel(-far);
}

// Marks are sampled by displacement, not frame count. Bursts use the wreck
// clock so they freeze during pause and disappear when the wreck settles.
function scrape(c,r,part,pt,cache){
  const {age,severity}=r.wreck,piece=r.wreck[part],metal=part==='bike';
  const {s,x,y,v,vx,hits,impulse}=piece;
  let fx=cache.get(piece);
  if(!fx){
    fx={hits:0,path:[],burst:null};cache.set(piece,fx);
  }
  const contact=y<.085;
  if(hits>fx.hits){
    fx.hits=hits;
    if(age-piece.lastHit<.16)fx.burst={age,s,x,v,vx,power:.32+.35*severity+.52*(impulse||0)};
  }
  const path=fx.path;
  if(path.length&&age-path[path.length-1].age>.25&&(abs(v)+abs(vx)>1))path.length=0;
  const last=path[path.length-1];
  if((!last||abs(s-last.s)+abs(x-last.x)>.31||last.contact!==contact)&&(contact||last?.contact)){
    path.push({s,x,contact,age});
    if(path.length>11)path.shift();
  }
  c.lineCap='round';
  c.strokeStyle=metal?'#20263683':'#36364350';c.lineWidth=metal?.056:.155;
  c.beginPath();
  let touching=false;
  for(const a of path){
    if(a.contact){
      const ground=pt({x:a.x-x,y:0,z:s-a.s});
      if(touching)c.lineTo(...ground);else c.moveTo(...ground);
    }
    touching=a.contact;
  }
  if(touching)c.lineTo(0,0);
  c.stroke();
  for(const a of path){
    const t=age-a.age;
    if(!a.contact||t>.34||t<=0)continue;
    const dust=pt({x:a.x-x+t*.38*sin(a.s*6),y:t*.48,z:s-a.s});
    oval(c,'#f7e3b72b',...dust,.055+.55*t,.042+.32*t);
    if(metal&&t<.16){
      const ground=pt({x:a.x-x,y:0,z:s-a.s});
      const spark=pt({x:a.x-x+t*1.5*cos(a.s*5),y:t*1.27,z:s-a.s+t*.83});
      stroke(c,t<.07?'#fff4b0':'#ffac46',.038,ground,spark);
    }
  }
  const burst=fx.burst;
  if(!burst)return;
  const t=age-burst.age;
  if(t>.76){fx.burst=null;return}
  const power=burst.power;
  for(let i=0;i<6+6*severity;i++){
    const phi=i*2.4+r.id,vy=power*(2.6+1.46*sin(phi*4.3));
    const h=vy*t-5.6*t*t;
    if(h<0)continue;
    const dx=burst.x-x+(.42*burst.vx+2.37*power*sin(phi))*t;
    const dz=s-burst.s-(.49*burst.v+2.81*power*cos(phi))*t;
    const chip=pt({x:dx,y:h+.035,z:dz});
    if(metal&&i%2===0)stroke(c,t<.18?'#fff19e':'#fa993d',.034,chip,
      pt({x:dx-.11*sin(phi),y:h+.035-.036*(vy-11.2*t),z:dz-.16}));
    else oval(c,i%3?ink:r.kit,...chip,.033,.017,phi+t*18);
  }
}

// Local points are (across, height, forward). Projecting each point gives the
// wheels and the rider the same vanishing point even on steep bends.
function cyclist(c,r,p,cam,spin,time,menu){
  const {d,u,v,heading,grade,k}=p;
  const {kit,accent,skin}=r;
  const angle=heading-cam.yaw+(r.lean||0)*.24;
  const sn=sin(angle),cs=cos(angle);
  const lean=(r.lean||0)+sin(spin)*(r.sprinting?.065:.016);
  const a=cos(lean),b=sin(lean);
  const point=(x,y,z)=>{
    const lateral=x*a+y*b,vertical=y*a-x*b;
    const depth=max(.43,d+cs*z-sn*lateral);
    return [(u+cs*lateral+sn*z)*d/depth-u,v-(v+vertical+grade*z)*d/depth];
  };
  c.lineCap='round';
  const near=k>29||r.id===0||menu&&k>18;
  const from=point(.08,0,-.6),to=point(.08,0,.6);
  const dx=to[0]-from[0],dy=to[1]-from[1];
  oval(c,'#10172550',from[0]+dx/2,from[1]+dy/2,.16,.12+.6*Math.hypot(dx,dy),Math.atan2(dx,-dy));
  if(!near){
    stroke(c,ink,.092,point(0,0,-.45),point(0,.9,-.16));
    stroke(c,ink,.092,point(0,0,.45),point(0,.9,.38));
    for(const m of [-1,1]){
      stroke(c,skin,.124,point(m*.13,.93,-.15),point(m*.12,.27+m*sin(spin)*.14,0));
      stroke(c,kit,.119,point(m*.12,1.3,.22),point(m*.23,.93,.50));
    }
    stroke(c,ink,.28,point(0,.84,-.18),point(0,1.05,-.10));
    stroke(c,kit,.398,point(0,1.09,-.07),point(0,1.29,.24));
    stroke(c,accent,.079,point(-.18,1.25,.16),point(.18,1.25,.16));
    oval(c,ink,...point(0,1.49,.34),.123,.13);
    oval(c,kit,...point(0,1.59,.34),.139,.103);
    return;
  }
  const wheel=(z)=>{
    const center=point(0,.34,z),edge=point(0,.34,z+.34),top=point(0,.68,z);
    const [x,y]=center;
    c.save();c.transform(edge[0]-x,edge[1]-y,top[0]-x,top[1]-y,x,y);
    c.beginPath();c.arc(0,0,1,0,2*PI);
    c.strokeStyle='#111927';c.lineWidth=.19;c.stroke();
    if(k>62||menu){
      c.strokeStyle='#8499ad';c.lineWidth=.025;c.stroke();
      c.rotate(time*r.v/.34);
      c.beginPath();
      for(let i=0;i<5;i++){c.moveTo(cos(i*PI/5),sin(i*PI/5));c.lineTo(-cos(i*PI/5),-sin(i*PI/5));}
      c.lineWidth=.018;c.strokeStyle='#adc4d6a8';c.stroke();
    }
    c.restore();
    if(abs(edge[0]-x)<.06)stroke(c,ink,.045,point(0,.02,z),point(0,.66,z));
  };
  const tail=point(0,.34,-.55),nose=point(0,.34,.55);
  const seat=point(0,.87,-.21),crank=point(0,.31,-.04),stem=point(0,.85,.40);
  wheel(cs>0?.55:-.55);
  if(near){
    stroke(c,ink,.024,crank,tail);stroke(c,ink,.04,seat,crank);
    stroke(c,kit,.046,seat,stem);stroke(c,kit,.053,stem,crank);
    stroke(c,ink,.053,stem,nose);stroke(c,accent,.031,seat,tail);
    stroke(c,ink,.04,point(-.23,.9,.46),point(.23,.9,.46));
  }else stroke(c,ink,.096,seat,crank);
  const tuck=r.tuck||0, rise=r.sprinting?.082:0;
  const body=point;
  const hip=body(0,.96+rise,-.20+rise);
  const shoulder=body(0,1.33-.15*tuck+rise,.23+.13*tuck);
  const head=body(0,1.51-.17*tuck+rise,.35+.1*tuck);
  for(const m of [-1,1]){
    const knee=body(m*.146,.627+m*sin(spin)*.132,.118+m*cos(spin)*.086);
    const foot=body(m*.111,.29+m*sin(spin)*.166,-.063+m*cos(spin)*.166);
    stroke(c,ink,.021,crank,foot);
    stroke(c,skin,.09,knee,foot);
    stroke(c,skin,.108,knee,hip);
    stroke(c,ink,.149,hip,[hip[0]*.32+knee[0]*.68,hip[1]*.32+knee[1]*.68]);
    stroke(c,ice,.07,foot,body(m*.111,.28+m*sin(spin)*.166,.068+m*cos(spin)*.166));
  }
  const arm=m=>{
    const elbow=body(m*.26,1.03-.104*tuck+rise,.31);
    const hand=body(m*.21,.89-.05*tuck,.52);
    stroke(c,skin,.077,elbow,hand);
    stroke(c,kit,.105,elbow,body(m*.17,1.31-.14*tuck+rise,.23+.13*tuck));
    oval(c,ink,...hand,.046,.051);oval(c,accent,...elbow,.054,.044);
  };
  const closeArm=sn>0?1:-1;
  arm(-closeArm);
  if(cs>0)arm(closeArm);
  stroke(c,kit,.35,body(0,1.07+rise,-.12),shoulder);
  if(cs<0)stroke(c,skin,.126,body(0,1.39-.15*tuck+rise,.32),head);
  stroke(c,'#ffffff3b',.045,body(-.122,1.10-.04*tuck+rise,-.11),body(-.133,1.33-.13*tuck+rise,.23));
  stroke(c,accent,.068,body(-.16,1.29-.12*tuck+rise,.13),body(.16,1.29-.12*tuck+rise,.13));
  if(cs>0)stroke(c,ink,.212,body(-.064,.953+rise,-.21+rise),body(.064,.953+rise,-.21+rise));
  if(near&&cs>0){
    const [x,y]=body(0,1.142-.048*tuck+rise,-.068);
    c.save();c.translate(x,y);c.rotate(lean);c.scale(.001,.001);
    block(c,ice,-89,-51,178,111);
    c.fillStyle=ink;c.font='900 88px sans-serif';c.textAlign='center';c.fillText(String(r.id+1).padStart(2,'0'),0,37);
    c.restore();
  }
  if(cs<=0)arm(closeArm);
  oval(c,skin,...head,.108,.135,lean);
  const helmet=body(0,1.59-.17*tuck+rise,.35+.1*tuck);
  oval(c,accent,...helmet,.139,.104,lean);
  oval(c,kit,...helmet,.101,.105,lean);
  if(near)oval(c,ice,...helmet,.027,.103,lean);
  if(cs<0){
    oval(c,ink,head[0]+.018*sn,head[1]+.017,.117,.041,lean);
    oval(c,'#5facc1',head[0]-.029+.018*sn,head[1]+.012,.06,.016,lean);
  }
  wheel(cs>0?-.55:.55);
}

export class Compat {
  constructor(canvas){
    this.canvas=canvas;
    this.c=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    this.spin=[];
  }
  load(stage,road){
    this.stage=stage;this.road=road;
    this.marks=new WeakMap();
    this.last=undefined;
    const props=this.props=[];
    const add=(type,s,x,n,label='')=>props.push({...road.at(s,x),s,type,side:Math.sign(x),n,label});
    const {theme,length,kom}=stage;
    for(let s=-100,n=stage.seed;s<length+170;s+=8,n++){
      for(const side of [-1,1]){
        const i=side===1?n:n+9;
        if(theme!=='coast'||side>0){
          if(i%7===0||theme==='paris')add('house',s,side*(15+2*sin(i)),i);
          if(i%4!==0)add('tree',s,side*(9.8+1.3*cos(i)),i);
        }
        if(n%2===0)add('post',s,side*6.25,i);
        if(i%9===0)add('flag',s,side*6.78,i);
        const nearGate=s>length-135||abs(s-length*.4)<56||(kom&&abs(s-kom)<68);
        if((nearGate||i%12===3||i%12===4||theme==='paris'&&n%4===1)&&s<length+30){
          for(let j=0;j<(nearGate?5:3);j++) add('fan',s+j*1.27,side*(6.6+.18*sin(i+j)),i+j);
        }
      }
    }
    add('gate',length*.4,0,0,'SPRINT');
    if(kom)add('gate',kom,0,0,'SOMMET');
    add('gate',length,0,0,'ARRIVÉE');
    props.sort((a,b)=>a.s-b.s);
  }
  render(race,time,view){
    const {c,stage,road,canvas:{width:w,height:h}}=this;
    const player=race.player,menu=view==='menu',portrait=w/h<1;
    const dir=view==='rear'||menu?-1:1,wide=view==='wide',low=view==='low';
    const dt=max(0,min(.15,time-(this.last??time)));this.last=time;
    const wreck=view==='crash'&&player.wreck;
    const pull=wreck?1-Math.exp(-5.7*wreck.age):0;
    const f=h*(menu?(portrait?.78:1.08):(portrait?.69:.90));
    let centerS=player.s,centerX=player.x;
    let back=menu?(portrait?3.06:2.44):wide?7.35:low?4:5.4;
    let height=menu?(portrait?.97:1.12):wide?4.12:low?1.94:2.84;
    let side=menu?(portrait?2.78:2.29)+.11*sin(time*.4):0;
    if(wreck){
      // Ease up above the second row. The body leads the framing, with room
      // for the loose bike and a few metres of road for a following pile-up.
      const {bike,body}=wreck;
      const settle=min(1,max(0,wreck.age-1.35)*.75);
      const share=(delta,limit)=>max(-limit,min(limit,delta*.28))*pull*(1-.54*settle);
      centerX+=share(bike.x-body.x,portrait?1.05:1.95);
      centerS+=share(bike.s-body.s,1.30);
      const spread=min(3.1,.37*abs(bike.s-body.s)+.32*abs(bike.x-body.x));
      back+=pull*(3.15+spread)*(1-.48*settle);
      height+=pull*(1.62+.38*spread+.24*body.y)*(1-.58*settle);
      side=pull*wreck.side*(portrait?.42:1.23);
    }
    const track=road.at(centerS,centerX);
    const drift=wreck?max(-.34,min(.34,wreck.body.turn))*pull*(1-.84*min(1,max(0,wreck.age-1.45)*.72)):0;
    const heading=track.heading-drift;
    const yaw=heading+(dir<0?PI:0)+(menu?(portrait?.70:max(.22,.76-.16*w/h)):-Math.atan2(side,back));
    const ox=track.x-dir*back*sin(heading)+side*cos(heading);
    const oz=track.z+dir*back*cos(heading)+side*sin(heading);
    const oy=track.y+height-dir*back*track.grade;
    const horizon=h*(menu?.414:.31-pull*(portrait?.069:.16))+f*dir*(track.grade*.75+road.at(centerS+dir*18).grade*.25);
    const sn=sin(yaw),cs=cos(yaw);
    const project=point=>{
      const dx=point.x-ox,dz=point.z-oz;
      const d=dx*sn-dz*cs,u=dx*cs+dz*sn,v=point.y-oy,k=f/max(.3,d);
      return {u,v,d,k,x:w*.5+u*k,y:horizon-v*k,heading:point.heading,grade:point.grade};
    };
    const pal=palettes[stage.theme];
    skyFeatures(c,w,h,stage.theme,horizon,yaw,pal);
    const rows=[];
    const start=dir*2*Math.floor((centerS*dir-back)/2);
    const coast=stage.theme==='coast';
    let highest=h+1;
    for(let i=0;i<204;i+=i<4?1:i<48?2:i<100?4:8){
      const s=start+dir*i,pt=project(road.at(s));
      if(pt.d<.08)continue;
      const foreshorten=cos(pt.heading-yaw)*dir;
      if(foreshorten<.18)break;
      rows.push({...pt,s,width:pt.k/foreshorten,crest:highest});
      highest=min(highest,pt.y);
    }
    if(!coast)block(c,pal[3],0,highest-1,w,h-highest+1);
    // Nearer rows overwrite the road beyond a crest. Extra coverage along the
    // strip joins prevents the sky showing through subpixel antialiasing.
    for(let i=rows.length-1;i>0;i--){
      const a=rows[i],b=rows[i-1];
      if(b.y<a.y||a.y>h)continue;
      const y0=Math.floor(a.y),y1=i===1?max(b.y,h+1):Math.ceil(b.y);
      const ribbon=(color,left,right)=>fill(c,color,
        a.x+a.width*left,y0,a.x+a.width*right,y0,b.x+b.width*right,y1,b.x+b.width*left,y1);
      const snow=stage.theme==='summit'&&a.s>stage.length*.60;
      const turf=snow?'#e0edee':pal[3+(Math.floor(a.s/12)&1)];
      if(coast)fill(c,turf,a.x-dir*a.width*9,y0,dir>0?w:0,y0,dir>0?w:0,y1,b.x-dir*b.width*9,y1);
      else block(c,turf,0,y0,w,y1-y0);
      ribbon(snow?ice:'#e2c18e',-6.32,6.32);
      ribbon('#535b68',-5.4,5.4);
      ribbon('#676e7e',-4.96,4.96);
      if(a.d<22){
        for(let j=0;j<6;j++){
          const t=abs(sin(a.s*.730+j*1.35))*.96,m=(a.width+(b.width-a.width)*t);
          const x=a.x+(b.x-a.x)*t+4.9*cos(a.s*.17+j*3.8)*m;
          block(c,j%2?'#ffffff15':'#00000019',x,y0+(y1-y0)*t,.036*m,.017*m);
        }
      }
      ribbon(ice,-5.18,-5);ribbon(ice,5,5.18);
      if((Math.floor(a.s/4)&1)===0)ribbon('#f2ebdc',-.08,.08);
      if(a.s>stage.length-3&&b.s<stage.length+3&&abs(a.s-b.s)<=4){
        const ratio=(stage.length-a.s)/(b.s-a.s);
        if(ratio>=0&&ratio<1){
          const k=a.width+(b.width-a.width)*ratio;
          block(c,ice,a.x+(b.x-a.x)*ratio-5.4*k,y0+(y1-y0)*ratio,10.8*k,max(1,k*.08));
        }
      }
    }
    // Guardrails match the edge contacts in the shared simulation.
    for(let i=rows.length-1;i>0;i--){
      const a=rows[i],b=rows[i-1];
      if(a.d>78||b.d<1.3||a.y>h+8||b.y<a.y)continue;
      for(const side of [-1,1]){
        if(!road.railAt((a.s+b.s)*.5,side))continue;
        const x0=a.x+side*dir*6.04*a.width,x1=b.x+side*dir*6.04*b.width;
        const y0=a.y-.80*a.k,y1=b.y-.80*b.k;
        if(Math.floor(a.s/4)!==Math.floor(b.s/4))
          block(c,'#556276',x0,y0,.1*a.k,.80*a.k);
        fill(c,'#a5b1c1',x0,y0,x1,y1,x1,y1+.24*b.k,x0,y0+.24*a.k);
        stroke(c,ice,max(1,.045*a.k),[x0,y0],[x1,y1]);
      }
    }
    const visible=[];
    const enqueue=(p,obj,r,part)=>{
      const tail=rows[rows.length-1];
      if(!tail||p.d>tail.d+4)return;
      // If the road drops away behind a crest, draw only the portion still
      // visible over the ridge. This applies to other riders and gates too.
      const row=rows.find(row=>row.d>p.d);
      const cutoff=row?.crest??tail.crest;
      if(p.y-p.k*(obj?12:part?2.25+r.wreck[part].y:2.25)>cutoff)return;
      if(obj&&p.y<highest-1)return;
      visible.push({p,obj,r,cutoff,part});
    };
    for(const obj of this.props){
      if(obj.s>player.s+174)break;
      const delta=dir*(obj.s-player.s);
      if(delta>174||delta< -max(back+2,10))continue;
      const p=project(obj),margin=p.k*(obj.type==='gate'?7:obj.type==='fan'?1:4);
      if(p.d>1.3&&p.x>=-margin&&p.x<w+margin){
        enqueue(p,obj);
      }
    }
    for(const r of race.riders){
      if(r.wreck){
        for(const part of ['body','bike']){
          const piece=r.wreck[part],delta=(piece.s-centerS)*dir;
          if(delta< -back+1.24||delta>165)continue;
          const p=project(road.at(piece.s,piece.x));
          if(p.d<1.25||p.x< -p.k*2||p.x>w+p.k*2||p.y-p.k*(2+piece.y)>h)continue;
          enqueue(p,null,r,part);
        }
        continue;
      }
      this.spin[r.id]=((this.spin[r.id]??r.id*1.74)+dt*(r.cadence||0)*PI/30)%(2*PI);
      const delta=(r.s-centerS)*dir;
      if(delta< -back+1.24||delta>165)continue;
      const p=project(road.at(r.s,r.x));
      if(p.d<1.25||p.x< -p.k*2||p.x>w+p.k*2||p.y-p.k*2>h)continue;
      if(!wreck&&r!==player&&delta<0&&abs(player.x-r.x)<.68)continue;
      enqueue(p,null,r);
    }
    visible.sort((a,b)=>b.p.d-a.p.d);
    const subject=wreck&&project(road.at(player.s,player.x));
    let pointer;
    for(const {p,obj,r,cutoff,part} of visible){
      c.save();
      if(cutoff<h&&p.y>cutoff+1){
        c.beginPath();c.rect(0,0,w,cutoff+1);c.clip();
      }
      c.translate(p.x,p.y);c.scale(p.k,p.k);
      if(p.d>108)c.globalAlpha=max(0,min(1,(179-p.d)/71));
      if(obj)prop(c,obj,time,stage.theme);
      else if(part){
        const pt=wreckProjection(p,yaw),detail=p.k>28||r===player;
        if(detail)scrape(c,r,part,pt,this.marks);
        if(part==='bike')fallenBike(c,r,pt,detail);
        else{
          const pose=ragdoll(r,this.spin[r.id]??0);
          fallenRider(c,r,pose,pt,detail);
          if(wreck&&r===player){
            const hip=pt(pose.hip),chest=pt(pose.chest),head=pt(pose.head);
            pointer=[p.x+.5*p.k*(hip[0]+chest[0]),p.y+p.k*(min(hip[1],chest[1],head[1])-.22)];
          }
        }
      }else{
        if(subject&&p.d<subject.d){
          const y=subject.y-subject.k*(wreck.body.y+.35);
          const width=.34*p.k+.51*subject.k;
          if(y>p.y-1.87*p.k&&y<p.y+.23*p.k&&abs(p.x-subject.x)<width)
            c.globalAlpha=.33+.67*abs(p.x-subject.x)/width;
        }
        cyclist(c,r,p,{yaw},this.spin[r.id],time,menu);
      }
      c.restore();
    }
    if(pointer){
      const scale=w/(this.canvas.clientWidth||w);
      c.save();c.translate(...pointer);c.scale(scale,scale);
      fill(c,ink,-7,-15,7,-15,0,-3);
      fill(c,gold,-4.6,-13.5,4.6,-13.5,0,-5.8);
      c.restore();
    }
  }
}

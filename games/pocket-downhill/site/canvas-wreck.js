// Every position in this file is in metres in the impact frame. The rig,
// individual wheels, smoke, spray and flying splinters use one camera.
const {PI,abs,sin,cos,min,max,floor}=Math;
const clamp=(a,l=0,h=1)=>min(h,max(l,a));
const ease=a=>(a=clamp(a),a*a*(3-2*a));
const noise=n=>{let a=sin(n*142.73+74.87)*11731.32;return a-floor(a)};
const TAU=2*PI;
function ellipse(c,col,x,y,a,b=a){
  c.fillStyle=col;c.beginPath();c.ellipse(x,y,a,b,0,0,TAU);c.fill();
}
function polygon(c,tint,...p){
  c.fillStyle=tint;c.beginPath();c.moveTo(p[0],p[1]);
  for(let j=2;j<p.length;j+=2)c.lineTo(p[j],p[j+1]);c.fill();
}
function ray(c,col,width,x,y,u,v){
  c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function ring(c,col,width,x,y,a,b){
  c.strokeStyle=col;c.lineWidth=width;c.beginPath();c.ellipse(x,y,a,b,0,0,TAU);c.stroke();
}

// A single small scratch buffer is reused for all loose equipment. This
// avoids enlarging the rider's depth buffer to cover an entire hillside.
export function looseParts(sprite,c,X,Y,scale,unit,focus,pitch){
  const {rider,n,transformed:out,colors}=sprite;
  const {fall,looseBones}=rider;
  if(!looseBones?.length)return;
  if(!sprite.piece){
    const a=sprite.rival?48:96;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=a;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    sprite.piece={n:a,layer:canvas,ctx,pixels:ctx.createImageData(a,a),depth:new Float32Array(a*a),colors,transformed:out};
  }
  const tile=sprite.piece,h=tile.n*.5,cp=cos(pitch),sp=sin(pitch);
  const opacity=c.globalAlpha;
  for(const bone of looseBones){
    const {begin,end}=bone;
    const {p,v,r}=fall.gear[bone.name];
    const wheel=bone.name.startsWith('wheel');
    const tx=p.x-focus.x,ty=(p.z-focus.z)*sp-(p.y-focus.y)*cp;
    const x=X+tx*scale,y=Y+ty*scale;
    // Slightly enlarge tiny parts so the hub still resolves on phones.
    const span=wheel?.125:.60,side=span*scale*(wheel?1.53:1.07);
    const zoom=tile.n/(unit*span),cx=n*.5+tx*unit,cy=n*.5+ty*unit;
    for(let i=begin;i<end;i+=3){
      out[i]=h+(out[i]-cx)*zoom;
      out[i+1]=h+(out[i+1]-cy)*zoom;
      out[i+2]*=zoom;
    }
    sprite.raster.call(tile,begin,end);
    const floorY=fall.ground(p.x,p.z);
    if(Number.isFinite(floorY)&&p.y-floorY<3){
      const drop=(p.y-floorY)*cp*scale;
      ellipse(c,'#0e15384f',x,y+drop,1.46*r*scale,.47*r*scale);
    }
    if(fall.age<.48){
      c.globalAlpha=opacity*(1-clamp(fall.age/.48))*.65;
      ray(c,'#fff8dd',max(.6,.29*r*scale),x,y,x-v.x*.042*scale,y-(v.z*sp-v.y*cp)*.042*scale);
      c.globalAlpha=opacity;
    }
    c.drawImage(tile.layer,x-side*.5,y-side*.5,side,side);
    // Suppress those faces for the subsequent board and rider passes.
    out.fill(0,begin,end);
  }
}

// The radial pressure wave outruns the incandescent fragments. Larger
// shards retain some forward velocity, and the soot drifts up behind them.
export function blast(c,X,Y,scale,focus,pitch,fall,rival){
  const t=fall.age;
  if(!fall.events?.blast||t>=1.3)return;
  const p=fall.blastOrigin,cp=cos(pitch),sp=sin(pitch);
  const x=X+(p.x-focus.x)*scale,y=Y+((p.z-focus.z)*sp*.36-(p.y-focus.y)*cp-min(.37,1.9*t))*scale;
  const opacity=c.globalAlpha;
  const glow=(u,v,r,a,b)=>{
    const g=c.createRadialGradient(u,v,0,u,v,r);
    g.addColorStop(0,a);g.addColorStop(.44,b);g.addColorStop(1,'#ff4c0800');
    ellipse(c,g,u,v,r);
  };
  const puff=1-Math.exp(-9*t),fire=clamp(1-t*2.16);
  if(fire){
    c.globalAlpha=opacity*fire;
    glow(x,y,scale*(.96+2.7*puff),'#fffef6','#ff871dd1');
    ring(c,'#ffb125',.049*scale,x,y,3.5*puff*scale,1.32*puff*scale);
    ring(c,'#fff4b4',.022*scale,x,y,3.24*puff*scale,1.22*puff*scale);
  }
  for(let i=0;i<(rival?8:18);i++){
    const j=41+i,a=noise(j)*TAU;
    const u=x+scale*(1.1+noise(j+112))*puff*cos(a);
    const v=y-scale*(1.3*t+(.49+noise(j+49))*puff*abs(sin(a)));
    const r=scale*(.16+.59*noise(j+54))*(puff+t*.6);
    c.globalAlpha=opacity*clamp(1.2-t)*.83;
    ellipse(c,i%2?'#564047':'#29283c',u,v,r);
    if(fire){
      c.globalAlpha=opacity*min(1,fire*1.8);
      ellipse(c,i%2?'#ff641a':'#ff902b',u,v+r*.21,r*.87);
      ellipse(c,'#ffe883',u,v+r*.35,r*.61);
    }
  }
  if(fire){
    c.globalAlpha=opacity*min(1,fire*1.7);
    glow(x,y-.52*scale,scale*2.11*puff+.1,'#fffde6','#ffcf28');
  }
  for(let i=0;i<(rival?20:61);i++){
    const j=i+170,a=noise(j)*TAU,k=t*(2+noise(j+7)*7);
    const u=x+scale*k*cos(a);
    const v=y+scale*((k*sin(a)*.7-2.7*t+5*t*t)*cp-min(fall.speed*.65,18)*t*sp*noise(j+23));
    const fade=clamp(1-t/(.28+noise(j+72)));if(!fade)continue;
    c.globalAlpha=opacity*fade;
    if(i%3){
      const dx=scale*cos(a)*.33,dy=scale*(sin(a)*.19-.16);
      ray(c,'#ff771e',max(1,.039*scale),u,v,u-dx,v-dy);
      ray(c,'#fff6ad',max(.7,.017*scale),u,v,u-.63*dx,v-.63*dy);
    }else{
      const spin=a+19*t,b=scale*(.043+.17*noise(j+127)),l=cos(spin)*b,m=sin(spin)*b;
      polygon(c,i%2?'#17233b':'#783624',u+l,v+m,u-m*.29,v+l*.29,u-l,v-m,u+m*.23,v-l*.23);
      ray(c,'#ffac4d',.017*scale,u+l,v+m,u-m*.29,v+l*.29);
    }
  }
  c.globalAlpha=opacity;
}

// Keep the launch frame aligned to the road. As the torso clears the rail,
// open up the lens and track vertical motion into the drop. The takeoff
// plane can pass far above the viewport without ever clamping the rider.
export function flightView(view,focus,fall,scale){
  const {w,h,feet}=view;
  const eject=fall.events?.eject;
  const out=eject?(focus.x-fall.edge)*fall.side:0;
  const phase=eject?ease((out+.5)/5):0;
  const blast=fall.events?.blast;
  const flare=blast?1-ease((fall.age-.09)/.68):0;
  const space=fall.terrain==='space';
  const pitch=.56+(space?.04:.175)*phase;
  scale*=1-.23*phase-.12*flare;
  const cp=cos(pitch),sp=sin(pitch);
  const aim=clamp(feet-focus.y*cp*scale-flare*.119*h,h*.34,h*.79);
  const y=aim+phase*(h*(space?.49:.53)-aim);
  return {x:w*.5,y,baseY:y+focus.y*cp*scale,out,phase,pitch,scale,cp,sp,eject,focus,fall};
}
const palettes={
  snow:['#aed3e4','#afd3e4','#cedfea','#b4d4e8','#e0ecf1','#567891','#314056','#fffdea'],
  ice:['#7ba8c8','#6296c1','#6294c2','#9ac7e5','#dbf6fb','#425884','#1d3357','#c6fffc'],
  lava:['#642f37','#693239','#903e39','#833e3b','#ff8039','#341929','#602336','#ffcf65'],
  sand:['#c5744b','#bc6a48','#dc8155','#d27b52','#ffc783','#854236','#91412e','#ffdb96'],
  dark:['#41405b','#483f61','#564866','#53415b','#d48e77','#221e37','#373150','#f5b86e'],
  earth:['#537f55','#4c764f','#77945f','#708e5a','#acc57a','#324a42','#334d4a','#d5c487'],
  city:['#7f5c68','#976763','#bb7463','#876071','#edaf8e','#563445','#4b3851','#ffcc7a']
};
const biomes={everest:'ice',plunge:'snow',vesuvius:'lava',desert:'sand',olympus:'sand',night:'dark',cable:'city',bazaar:'city',storm:'dark'};

// The geometry is anchored in metres, never in screen pixels. Sample the
// same irregular profile that the articulated impact solver collides with.
function hillside(c,view,f){
  const {w,h}=view;
  const {x,y,scale,cp,sp,focus,fall,out}=f,dir=fall.side;
  const colors=palettes[biomes[view.course.id]||'earth'];
  const D=h*.34/(sp*scale);
  const first=max(0,floor((out-w*3/scale)/2)),last=first+Math.ceil(w*6/scale/2)+6;
  const row=z=>{
    const dz=z-focus.z,k=scale*D/max(.3,D-dz);
    const points=[];
    for(let j=first;j<=last;j++){
      const u=fall.edge+j*2*dir;
      const p=x+(u-focus.x)*k,v=y+(sp*dz-cp*(fall.ground(u,z)-focus.y))*k;
      points.push({p,v});
      if(dir>0?p>w+24:p< -24)break;
    }
    return {points,k};
  };
  let far;
  for(let z=floor((focus.z-D*4.6)/2)*2;z<=focus.z+D+2;z+=2){
    const near=row(z);
    if(far){
      const k=near.k;
      for(let j=0;j<min(near.points.length,far.points.length)-1;j++){
        const {p:a,v:b}=near.points[j],{p:d,v:e}=near.points[j+1];
        const {p:r,v:s}=far.points[j],{p:l,v:m}=far.points[j+1];
        if(max(a,d,r,l)<-1||min(a,d,r,l)>w+1||min(b,e,s,m)>h+1||max(b,e,s,m)<-1)continue;
        const seed=z*23+(first+j)*121;
        // Overlap the near diagonal by a pixel to hide antialiasing seams.
        polygon(c,colors[1],a-dir,b+.75,d+dir,e+.75,l+dir,m-.75,r-dir,s-.75);
        polygon(c,colors[floor(noise(seed)*4)],a,b,d,e,r,s);
        polygon(c,colors[floor(noise(seed+1)*4)],d,e,l,m,r,s);
        const px=(a+d+r+l)*.25,py=(b+e+s+m)*.25;
        const size=min(k,far.k)*(.17+.59*noise(seed+2));
        if(noise(seed+51)>.9&&size>1.5){
          const u=size,v=.78*u;
          polygon(c,'#12143147',px-u,py,px,py-.24*v,px+1.55*u,py+.91*v,px+.43*u,py+.98*v);
          polygon(c,colors[5],px-u,py,px-.26*u,py-v,px+.55*u,py-.83*v,px+u,py+.22*v,px+.07*u,py+.4*v);
          polygon(c,colors[6],px-.26*u,py-v,px+.55*u,py-.83*v,px+u,py+.22*v,px+.07*u,py+.4*v);
          polygon(c,colors[4],px-u,py,px-.26*u,py-v,px+.55*u,py-.83*v,px+.23*u,py-.53*v,px-.18*u,py-.48*v);
        }else if(size>1&&noise(seed+14)>.25){
          polygon(c,colors[4]+'94',px-dir*.7*size,py-.34*size,px+dir*size,py+.47*size,px-dir*.37*size,py-.05*size);
        }
      }
    }
    far=near;
  }
}
export function ocean(c,view,f){
  const {w,h}=view;
  const {x,y,scale,cp,sp,focus,fall}=f;
  const D=h*.29/(sp*scale);
  const waterY=y+(focus.y+7)*cp*scale;
  const horizon=h*.41;
  const g=c.createLinearGradient(0,horizon,0,h);
  const deep=view.course.id==='glow';
  if(deep){
    g.addColorStop(0,'#003c6700');g.addColorStop(.44,'#0768a1a8');g.addColorStop(1,'#001c4aea');
  }else{
    g.addColorStop(0,'#169dc100');g.addColorStop(.37,'#119bc074');g.addColorStop(.75,'#12c7c89e');g.addColorStop(1,'#138b97b8');
  }
  c.globalAlpha=f.phase;c.fillStyle=g;c.fillRect(0,horizon,w,h);
  for(let i=0;i<175;i++){
    const z=(noise(i)*8+focus.z/(D*3))%1;
    const t=z<0?z+1:z;
    const k=scale*D/(D*4*(1.03-t));
    const xx=x+((noise(i+42)-.5)*3.4*w/scale-focus.x)*k;
    const yy=horizon+(waterY-horizon)*k/scale;
    if(xx<-k||xx>w+k||yy>h)continue;
    const u=k*(.3+1.25*noise(i+143));
    if(deep){
      ray(c,i%3?'#85ffedaa':'#4ab3fb96',max(.5,u*.03),xx,yy,xx+.01*u,yy-u*.14);
      continue;
    }
    polygon(c,i%2?'#d7ffff82':'#2077a578',xx-u,yy,xx-u*.14,yy-.115*u,xx+u,yy+.052*u,xx,yy+.037*u);
  }
  c.globalAlpha=1;
}
function orbit(c,view,f){
  const {w,h}=view;
  const {x,y,focus,fall,scale}=f;
  const opacity=c.globalAlpha;
  const far=ease(f.out/10);
  const g=c.createLinearGradient(0,0,0,h);
  g.addColorStop(0,'#08093700');g.addColorStop(.62,'#201958bf');g.addColorStop(1,'#090926');
  c.globalAlpha=opacity*far;c.fillStyle=g;c.fillRect(0,0,w,h);
  for(let i=0;i<112;i++){
    const depth=.07+noise(i+18)*.8;
    const a=(noise(i)*w-focus.x*depth*scale*.6)%w;
    const b=(noise(i+219)*h+(-focus.z*.55+focus.y)*scale*depth)%h;
    const u=a<0?w+a:a,v=b<0?h+b:b;
    const col=i%3?'#e8faff':'#fc9eff';
    ray(c,col,1.16*depth,u,v,u+depth*fall.side*3.5,v-depth*9);
    if(i%11===0){
      const q=depth*16;
      polygon(c,col,u-q*.27,v,u-q*.06,v-q*.07,u,v-q*.56,u+q*.06,v-q*.07,u+q*.27,v,u+q*.06,v+q*.07,u,v+q*.56,u-q*.06,v+q*.07);
    }
  }
  // Irregular shards of orbital rock move past at different depths.
  for(let i=0;i<13;i++){
    const u=((noise(i+32)*w*2-focus.x*scale*.39)%(2*w)+2*w)%(2*w)-w*.5;
    const v=((noise(i+17)*h*2-focus.z*scale*.25)%(2*h)+2*h)%(2*h)-h*.5;
    const q=(.1+noise(i)*.57)*scale;
    c.save();c.translate(u,v);c.rotate(i+fall.age*.3);
    polygon(c,'#141334',-q,0,-.42*q,-.68*q,.43*q,-.88*q,q,-.04*q,.48*q,.73*q,-.73*q,.65*q);
    polygon(c,'#6766bd',-q,0,-.42*q,-.68*q,.43*q,-.88*q,-.15*q,-.04*q);
    polygon(c,'#444389',-.15*q,-.04*q,.43*q,-.88*q,q,-.04*q,.17*q,.19*q);
    polygon(c,'#d2dbff',-q,0,-.42*q,-.68*q,.43*q,-.88*q,-.41*q,-.58*q);
    c.restore();
  }
  c.globalAlpha=opacity;
}
export function terrain(c,view,f){
  if(!f.eject||f.out<-.8)return;
  const {x,y,scale,focus,fall,cp}=f;
  const opacity=c.globalAlpha;
  c.globalAlpha=opacity*ease((f.out+.8)/2.5);
  if(fall.terrain==='space')orbit(c,view,f);
  if(fall.terrain==='slope')hillside(c,view,f);
  c.globalAlpha=opacity;
  const floorY=fall.ground(focus.x,focus.z);
  if(Number.isFinite(floorY)){
    const height=focus.y-floorY;
    c.globalAlpha=opacity*clamp(1-height/10);
    ellipse(c,'#13133675',x,y+height*cp*scale,scale*(.84+.03*height),.155*scale);
    c.globalAlpha=opacity;
  }
}
export function splash(c,X,Y,scale,body,pitch,fall){
  if(fall.splashAt==null)return;
  const p=fall.splashPoint,t=fall.age-fall.splashAt;
  const x=X+(p.x-body.x)*scale,y=Y+((p.z-body.z)*sin(pitch)-(p.y-body.y)*cos(pitch))*scale;
  const opacity=c.globalAlpha;
  const water=Y+(body.y+7)*cos(pitch)*scale;
  const foam=ease(t*4);
  c.globalAlpha=opacity*foam;
  ellipse(c,'#50dae298',X,water+.071*scale,.97*scale,.128*scale);
  for(let i=0;i<24;i++){
    const spread=(noise(i)*2-1)*scale,a=sin(15*t+i);
    const up=water+scale*(.19*noise(i+31)-.11+.042*a);
    ellipse(c,i%2?'#ddffffbc':'#8bfeffad',X+spread,up,.108*scale,.031*scale);
  }
  for(let i=0;i<5;i++){
    const r=.58+((t*1.6+i*.38)%2.15);
    c.globalAlpha=opacity*clamp((2.8-r)*.67)*clamp(2.2-t);
    ring(c,i%2?'#71e4ec':'#e6ffff',max(1,(2.9-r)*scale*.033),x,y,r*scale,r*.29*scale);
  }
  for(let i=0;i<70;i++){
    const a=noise(i)*TAU,v=1.2+4.9*noise(i+313),d=1.64*noise(i+17)+1;
    const rise=v*t-4.9*t*t;
    if(rise<0)continue;
    const u=x+d*scale*t*cos(a),b=y+(.38*d*t*sin(a)-rise)*scale;
    c.globalAlpha=opacity*clamp(1.35-t);
    ellipse(c,i%3?'#e7ffff':'#92f3ff',u,b,.045*scale,.11*scale);
    if(t<.35)ray(c,'#ceffff8f',scale*.038,u,b,u-.32*d*scale*t*cos(a),b+rise*scale*.45);
  }
  c.globalAlpha=opacity;
}

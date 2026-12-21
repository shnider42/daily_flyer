// Lenses and body panels use the same road station and scale as the rider.
// The near face is the bumper, since the cars head uphill towards the player.
const {max,min,abs,cos,sin,PI}=Math;
const clamp=(x,l,h)=>max(l,min(h,x));
function polygon(c,col,...p){
  c.fillStyle=col;c.beginPath();c.moveTo(...p[0]);
  for(let i=1;i<p.length;i++)c.lineTo(...p[i]);
  c.fill();
}
function oval(c,col,[x,y],w,h){
  c.fillStyle=col;c.beginPath();c.ellipse(x,y,w,h,0,0,PI*2);c.fill();
}
function tint(color,q){
  const v=parseInt(color.slice(1),16);
  const mix=u=>Math.round(q<0?u*(1+q):u+(255-u)*q);
  return 'rgb('+mix(v>>16)+','+mix((v>>8)&255)+','+mix(v&255)+')';
}
export function traffic(list,cars,origin){
  for(const car of cars??[]){
    const s=car.s-car.length*.5,z=s-origin.s;
    if(z>151||z< -6)continue;
    list.push({s,z,car});
  }
  return list.sort((a,b)=>a.s-b.s);
}
export function drawCar(c,view,{s,z,car},near,far,behind){
  const {width:w,length:l,height:h,color:paint,type}=car;
  const pickup=type==='pickup',hatch=type==='hatch';
  const t=(s-near.s)/(far.s-near.s),k=near.k*(1-t)+far.k*t;
  const x=near.x*(1-t)+far.x*t+car.x*k;
  const bank=near.bank*(1-t)+far.bank*t;
  const y=near.y*(1-t)+far.y*t+car.x*bank*k;
  const half=w/2;
  if(x<-k*w||x>view.w+w*k||y<0||y>view.h+3*k)return;
  const yaw=car.yaw||0,cs=cos(yaw),sn=sin(yaw);
  const base=view.w*view.shift;
  const distance=max(behind*.38,z+behind);
  const project=(u,v,d=0)=>{
    const a=u*half,b=d*l;
    const lateral=a*cs+(l*.5-b)*sn,depth=b*cs+a*sn;
    const factor=distance/max(.4,distance+depth);
    return [base+(x-base+lateral*k)*factor,
      view.vanish+(y-view.vanish+k*(lateral*bank-v*h))*factor];
  };
  const rubber='#101522',rim='#384254',white='#fffde8';
  c.save();
  c.globalAlpha*=clamp((149-z)/42,0,1)*clamp((z+5)/2,0,1);
  const face=(a,b,j,m,color,d=0)=>polygon(c,color,project(a,b,d),project(j,b,d),project(j,m,d),project(a,m,d));
  const panel=(a,b,j,m,color)=>polygon(c,color,project(-a,b),project(a,b),project(j,m),project(-j,m));
  const hull=pickup?.66:.59;
  const rear=pickup?.60:hatch?.89:.76;
  // The silhouettes and lamps stay visible well before the closing car
  // is large enough to resolve glass, wheels or the number plate.
  if(k<6){
    face(-1,.08,1,hull,paint);face(-.79,hull,.79,.99,'#29385e');
    face(-.8,.97,.8,1.06,paint);
    face(-.91,.36,-.46,.54,white);face(.46,.36,.91,.54,white);
    c.restore();return;
  }
  const shadow=tint(paint,-.55),lower=tint(paint,-.26),light=tint(paint,.38);
  const roof=tint(paint,.21),trim='#abbed0';
  polygon(c,'#1511286b',project(-1.13,0,-.03),project(1.16,0,-.03),project(1.22,0,1.02),project(-1.23,0,1.09));
  const side=(x-base)/distance+k*sn>=0?-1:1;
  const sideface=(d,u,v)=>{
    const points=[];
    for(const [step,up,outer] of v)points.push(project(d*(outer??u),up,step));
    return points;
  };
  const flank=(color,...v)=>polygon(c,color,...sideface(side,1,v));
  const glass=c.createLinearGradient(0,y-k*h,0,y-k*h*.49);
  glass.addColorStop(0,'#6c9fc4');glass.addColorStop(.42,'#283960');glass.addColorStop(1,'#121f33');
  flank(lower,[0,.17],[1,.17],[1,hull],[0,hull]);
  flank(shadow,[0,.19],[1,.19],[1,.25],[0,.24]);
  flank(light,[.02,.46],[1,.46],[.99,.49],[.02,.49]);
  if(pickup){
    flank(roof,[.62,.67],[1,.67],[1,.75],[.62,.75]);
    flank('#ab3341',[.92,.46],[1,.46],[1,.67],[.92,.67]);
  }
  for(const d of [.81,.16]){
    const r=max(.71,distance/(distance+d*l)),p=project(side,.20,d);
    const radius=k*r*(pickup?.37:.319);
    const wide=radius*clamp(abs(p[0]-base)/(k*distance),.10,.72);
    oval(c,rubber,p,wide+radius*.11,radius);
    oval(c,trim,p,wide*.77,radius*.64);
    oval(c,rim,p,wide*.57,radius*.48);
    oval(c,white,p,wide*.25,radius*.18);
    if(d<.2)for(const dir of [-1,1])face(.69*dir,.001,dir,.36,rubber,.088);
  }
  flank(lower,[.21,hull],[rear+.055,hull],[rear,1,.76],[.397,1,.776]);
  flank('#172944',[.26,hull+.02,.99],[rear,hull+.02,.98],[rear-.018,.946,.80],[.403,.946,.798]);
  if(!pickup){
    flank(shadow,[.58,hull],[.62,hull],[.62,.975,.77],[.579,.975,.77]);
    flank(light,[.622,.508],[.689,.508],[.689,.55],[.622,.55]);
  }
  flank(light,[.358,.51],[.435,.51],[.435,.55],[.358,.55]);
  polygon(c,roof,project(-.8,1,.4),project(.8,1,.4),project(.75,1,rear),project(-.75,1,rear));
  const trapezoid=(color,a,b,e,j,m,f)=>polygon(c,color,project(-a,b,e),project(a,b,e),project(j,m,f),project(-j,m,f));
  trapezoid(paint,.98,hull,.205,.814,1,.402);
  trapezoid(glass,.88,hull+.018,.223,.737,.948,.39);
  polygon(c,'#c6ecff55',project(-.76,hull+.039,.233),project(-.49,hull+.039,.233),project(.13,.944,.387),project(-.18,.944,.387));
  if(k>12){
    // Driver, seats, wipers and reflections.
    oval(c,'#14213a',project(-.44,.743,.29),k*.135,k*.133);
    trapezoid('#101b31',.867,hull+.015,.22,.843,hull+.039,.241);
    for(const dir of [-1,1]){
      const p=project(dir*1.035,hull+.073,.248);
      oval(c,rubber,[p[0],p[1]+k*.023],k*.139,k*.081);
      oval(c,light,p,k*.138,k*.059);
    }
  }
  trapezoid(light,.946,hull,0,.97,hull+.047,.218);
  trapezoid(roof,.64,hull,0,.72,hull+.04,.21);
  if(pickup)trapezoid(rim,.39,hull+.026,.067,.42,hull+.055,.149);
  panel(.93,.144,1,.29,lower);panel(1,.29,.953,hull,paint);
  face(-.985,.27,.985,.312,light);
  face(-.854,.149,.854,.244,rubber);
  panel(pickup?.56:.36,.319,pickup?.56:.449,hull-.041,rubber);
  if(k>12){
    for(let i=0;i<(pickup?4:2);i++){
      const border=pickup?.492:.35;
      face(-border,.352+i*.055,border,.365+i*.055,rim);
    }
    face(-.241,.158,.241,.277,'#fff7d2');
    face(-.156,.191,.156,.232,rim);
    panel(.049,.384,.085,.46,trim);
  }
  for(const d of [-1,1]){
    const inner=(pickup?.613:.483)*d;
    face(inner,.365,d*.94,hull-.03,shadow);
    face(inner,.397,d*.923,hull-.056,white);
    face(.896*d,.376,d*.955,hull-.031,'#ffad42');
    face(.73*d,.221,d*.837,.256,white);
    const p=project(.742*d,.461);
    oval(c,'#fff4a333',p,k*.36,k*.179);
    if(view.course.id==='night'||view.course.id==='prism'){
      polygon(c,'#fff8b529',p,project(.25*d,0,-.37),project(1.28*d,0,-.39));
      oval(c,'#fff4bc42',p,k*.52,k*.21);
    }
  }
  c.restore();
}

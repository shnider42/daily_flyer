// Paint objects large enough to ride on into the shared heightfield atlas.
// Elevated props, flags and lighting use the renderer’s static mesh batches.
const {sin,cos,PI,atan2}=Math;
const TAU=2*PI, dark='#1f233a',white='#fffbe8',pink='#ff438f',cyan='#43ebff';
export const palette={
  3:['#42344a','#131b3526','#ff897529','#775965','#342738','#955646','#b57055','#cc8968','#755064'],
  4:['#f7d486','#de965c26','#fff8bb48','#ffedba90','#b4824e','#d89758','#e6b56c','#f4c782','#ce8743'],
  5:['#d7e6ef','#8fafdb2a','#ffffff55','#fcffff','#8a96af','#a6948d','#c1afa6','#e3d9d3','#90a9b9']
};

export function paintVenue(c,w,rand){
  if(w.index===3){
    // The arena's banked outer bowl is a giant rideable grandstand.
    for(const [radius,width,col] of [[259,54,'#283450'],[231,2,pink],[287,2,cyan],[278,3,'#7b78a2']]){
      c.beginPath();c.arc(0,0,radius,0,TAU);c.lineWidth=width;c.strokeStyle=col;c.stroke();
    }
    for(let j=0;j<18;j++){
      const r=235+j*2.35;
      c.beginPath();c.arc(0,0,r,0,TAU);c.lineWidth=2;c.strokeStyle='#1d2038';c.stroke();
      for(let k=0;k<864;k++){
        if(k%36<4)continue;
        const t=k*TAU/864;
        c.fillStyle=[pink,white,'#64779c','#ffbd58','#6b4bad',cyan,'#2f365f'][Math.floor(rand()*7)];
        c.fillRect(sin(t)*r,cos(t)*r,1.4,1.5);
      }
    }
    for(const o of w.obstacles){
      const g=c.createRadialGradient(o.x,o.z,1,o.x,o.z,70);
      g.addColorStop(0,o.x<0?'#64ebff55':'#ff70ba55');g.addColorStop(1,'#335bc000');
      c.fillStyle=g;c.fillRect(o.x-70,o.z-70,140,140);
    }
  }else if(w.index===4){
    for(const [d,col] of [[351,'#ecbd73'],[365,'#bc9872'],[377,'#e9fff2'],[380,'#68ddce'],[395,'#22bdc6'],[435,'#268bbd']]){
      c.beginPath();c.moveTo(490,-480);
      for(let z=-480;z<=480;z+=2)c.lineTo(d+8*sin(z*.032)+2*sin(z*.19)+rand(),z);
      c.lineTo(490,480);c.fillStyle=col;c.fill();
    }
    for(let j=0;j<560;j++){
      c.fillStyle=rand()<.7?'#cdf7e865':'#05768376';
      c.fillRect(392+rand()*88,rand()*960-480,.48+rand()*.8,1+rand()*11);
    }
  }else{
    for(let j=0;j<480;j++){
      const x=rand()*950-475,z=rand()*950-475;
      c.fillStyle='#ffffff5c';c.beginPath();c.ellipse(x,z,6+rand()*22,.3+rand()*.65,.23,0,TAU);c.fill();
    }
  }
}
export function paintRun(c,w){
  const i=w.index;
  c.save();
  const strip=(start,end,width,col)=>{c.fillStyle=col;c.fillRect(start,-width,end-start,width*2)};
  if(i===3){
    strip(-10,96,10,dark);strip(96,154,8,'#17162e');strip(154,224,9,'#553372');
    for(let j=152;j<198;j+=8)strip(j,j+2,10,cyan);
    for(let j=198;j<224;j+=8)strip(j,j+2,10,pink);
  }else if(i===4){
    strip(-16,96,12,'#59596a');strip(96,158,17,'#2dacb2');strip(158,230,13,'#4a515f');
    for(let j=162;j<230;j+=3)strip(j,j+.4,12,'#2f3744');
    for(let j=158;j<222;j+=12)strip(j,j+6,.6,white);
    for(let j=-12;j<64;j+=12)strip(j,j+6,.8,white);
    for(let k=-9;k<10;k+=2){c.fillStyle=white;c.fillRect(3,k,10,.8)}
    c.font='900 10px sans-serif';c.save();c.translate(25,-6.5);c.rotate(PI/2);c.fillText('09',0,0);c.restore();
  }else{
    strip(-10,96,7,'#a7c6d8');strip(96,158,15,'#668cab');strip(158,260,14,'#eaf4fc');
    for(let j=168;j<260;j+=10)strip(j,j+1.2,14,j%20===8?'#f46949':'#689fe2');
    for(const v of [-2,2]){c.fillStyle='#698395';c.fillRect(-9,v,105,.6)}
  }
  for(const side of [-1,1]){
    c.fillStyle=i===3?(side===1?pink:cyan):white;c.fillRect(-8,side*(i===5?7:10),104,1);
    c.fillStyle=i===4?'#ffaa18':'#e94c2d';c.fillRect(158,side*11,68,1);
  }
  c.restore();
}

function box(b,x,y,z,a,h,d,col){
  const p=(u,v,w)=>[x+u*a*.5,y+v*h,z+w*d*.5];
  for(const s of [-1,1]){
    b.quad(p(-1,0,s),p(1,0,s),p(1,1,s),p(-1,1,s),col);
    b.quad(p(s,0,-1),p(s,0,1),p(s,1,1),p(s,1,-1),col,.72);
  }
  b.quad(p(-1,1,-1),p(-1,1,1),p(1,1,1),p(1,1,-1),col,1.12);
}
function panel(b,p,x,y,width,height,col,d=0){
  b.quad(p(x,y,d),p(x+width,y,d),p(x+width,y+height,d),p(x,y+height,d),col);
}

export function prop(b,lights,w,o,rand){
  const {x,z,h,r,type}=o,y=w.height(x,z);
  if(type==='palm'){
    const a=rand()*TAU,d=rand()*1.6,px=x+d*sin(a),pz=z+d*cos(a);
    b.tube(x,y-.6,z,r,h,'#956039',6,.24,px-x,pz-z);
    for(let i=0;i<10;i++){
      const t=TAU*i/10+a,span=h*(.32+rand()*.19),lift=i%2?1.5:.1;
      const p=(u,v,q)=>[px+sin(t)*span*u+cos(t)*v,y+h+q+lift*u,pz+cos(t)*span*u-sin(t)*v];
      const c=i%3===0?'#81b740':i%2?'#44904d':'#23734a';
      b.tri(p(0,0,-.65),p(.5,-.82,.3),p(.5,.82,.3),c);
      b.tri(p(.5,-.82,.3),p(.5,.82,.3),p(1,0,-1.9),c,.8);
    }
  }else if(type==='beacon'){
    b.tube(x,y-3,z,r*1.16,7,'#49556b',12);
    for(let j=0;j<5;j++)b.tube(x,y+4+j*h*.15,z,r*(1-j*.09),h*.15,j%2?'#d2372f':white,14,r*(.91-j*.09));
    const top=y+4+h*.75;
    b.tube(x,top,z,r*.83,1.1,dark,14);
    lights.tube(x,top+1,z,r*.46,5,'#fff7b0',12);
    for(let j=0;j<8;j++)b.tube(x+r*.48*sin(j*PI/4),top,z+r*.48*cos(j*PI/4),.21,6,dark);
    b.tube(x,top+6,z,r*.75,4,'#c63d2b',12,.2);
  }else if(type==='light'){
    const t=atan2(-x,-z),p=(u,v,d)=>[x+cos(t)*u+sin(t)*d,y+h+v,z-sin(t)*u+cos(t)*d];
    b.tube(x,y-2,z,1.1,h+2,'#3d4361',7,.54);
    panel(b,p,-9,-4,18,8,dark);
    for(let j=0;j<3;j++)for(let k=0;k<8;k++)
      panel(lights,p,k*2.16-8.52,j*2.35-3.4,1.74,1.95,j===2?'#a8e5ff':white,.14);
    panel(lights,p,-9,-4.7,18,.7,x>0?pink:cyan,.01);
    panel(lights,p,-2,-26,4,14,dark);
    for(let j=0;j<4;j++)panel(lights,p,-1.6,-25+j*3,3.2,1.2,x>0?pink:cyan,.1);
  }else return type==='pylon'||type==='tower'||type==='plane';
  return true;
}

function plane(b,x,y,z){
  const p=(u,v,d)=>[x+u,y+v,z+d];
  let last;
  for(const [u,rise,r] of [[-13,1.9,.16],[-10,2,1.4],[-7,2,1.75],[4,2,1.55],[11,3,.5],[13,3,.12]]){
    const shape=Array.from({length:10},(_,j)=>p(u,rise+cos(TAU*j/10)*r,sin(TAU*j/10)*r));
    if(last)for(let j=0;j<10;j++){
      const m=(j+1)%10;
      b.quad(last[j],last[m],shape[m],shape[j],u===-7&&(j<2||j>=8)?'#285170':j===2||j===7?'#ed5526':white);
    }
    last=shape;
  }
  // Twin turboprop at rest, bordered by a painted wing and tail.
  box(b,x-1,y+1.2,z,5,.48,29,white);
  box(b,x+10,y+2.9,z,3,.32,10,'#e64423');
  b.quad(p(6,3,0),p(11,3,0),p(12,8,0),p(10,8,0),'#e64423');
  for(const s of [-1,1]){
    box(b,x-2,y+.7,z+6*s,7,1.5,1.9,'#dd3d27');
    box(b,x-5.5,y-.5,z+6*s,.25,4,.36,dark);
    box(b,x-1,y+1.1,z+14*s,5,.6,2,'#dd3d27');
    box(b,x+4,y+2.7,z+s*.78,7,.33,.12,'#284855');
    b.tube(x-4,y-.25,z+s*3,.45,1.5,dark,6);
  }
}
export function venue(b,lights,w){
  // Bridge the playable lattice to the skyline beyond the warning boards.
  for(let side=0;side<4;side++){
    const d=side*PI/2;
    const point=(u,k)=>{
      const x=480*sin(d)+u*cos(d),z=-480*cos(d)+u*sin(d);
      return [x*k,k===1?w.height(x,z)-.14:-8,z*k];
    };
    const c=w.index===3?'#42344a':w.index===4?side===1?'#1fa2b5':'#ccae79':'#bbcedb';
    for(let u=-480;u<480;u+=6)
      lights.quad(point(u,1),point(u+6,1),point(u+6,2),point(u,2),c);
  }
  if(w.index===3){
    for(let j=0;j<96;j++){
      const t=j*TAU/96,turn=(j+1)*TAU/96;
      const p=(a,h)=>[277*sin(a),h,-277*cos(a)];
      for(const y of [17.1,20.7,21.5]){
        const c=y===17.1?dark:y===20.7?cyan:pink;
        lights.quad(p(t,y),p(turn,y),p(turn,y+(c===dark?3.5:.53)),p(t,y+(c===dark?3.5:.53)),c);
      }
    }
    for(const side of [-1,1])for(let j=0;j<14;j++){
      const x=side*(12+2.1*sin(j*.25)),z=-j*4-57,y=w.height(x,z);
      box(lights,x,y-.1,z,1.5,1.4,3.9,j%2?dark:side>0?pink:cyan);
    }
    for(let j=0;j<5;j++){
      const x=-235+j*12;
      for(const s of [-1,1])box(lights,x,2,-364+s*14,10,10,1,j%2?pink:cyan);
    }
  }else if(w.index===4){
    for(const {x,z} of w.planes)plane(b,x,w.height(x,z),z);
    for(const side of [-1,1]){
      for(let n=0;n<9;n++)lights.tube(-388+n*10,.15,-364+side*11,.5,.6,'#fff57f');
    }
    for(const {x,z} of w.towers){
      const y=w.height(x,z);
      b.tube(x,y-3,z,4,29,'#f6d59f',8,2.6);
      b.tube(x,y+25,z,3.8,3,'#de5125',8,6.7);
      b.tube(x,y+28,z,6.7,4,'#385574',8,7.4);
      b.tube(x,y+32,z,7.5,1.2,white,8);b.tube(x,y+33,z,.18,6,dark);
    }
  }else{
    // Two cables and a string of enclosed cabins across the valley.
    for(const {x0,x1,z,count,at} of w.lifts){
      for(let n=0;n<=count;n++){
        const x=x0+(x1-x0)*n/count,y=w.height(x,z),top=at(n/count);
        b.tube(x,y-2,z,1.3,top-y+2,'#61758a',6,.57);
        box(b,x,top-1,z,1,1.4,13,dark);
      }
      for(const d of [-1,1]){
        const p=(u,y)=>[x0+(x1-x0)*u,at(u)+y,z+d*5];
        for(let n=0;n<40;n++){
          const l=n/40,r=(n+1)/40;
          b.quad(p(l,.2),p(r,.2),p(r,-.2),p(l,-.2),dark);
          if(n%5!==2)continue;
          const [x,y,c]=p(l,-9);
          b.tube(x,y+4,c,.16,5,dark);
          box(b,x,y,c,4.4,2,3.7,'#fa392a');
          box(b,x,y+2,c,4.4,2.2,3.7,'#21384c');
          box(b,x,y+4.2,c,4.6,.45,3.9,'#fa392a');
        }
      }
    }
  }
}

export function city(b,rand){
  for(let j=0;j<100;j++){
    const a=j*TAU/100,r=555+rand()*55,h=36+rand()*110;
    const p=(d,y,t=0)=>[sin(a)*(r+t)+d*cos(a),y,cos(a)*(r+t)-d*sin(a)];
    const w=17+rand()*9;
    panel(b,p,-w,-160,w*2,h+160,j%2?'#181e40':'#222851');
    for(let k=0;k<8;k++)for(let n=0;n<5;n++){
      if(rand()<.48)continue;
      panel(b,p,-w+4+n*6,h-8-k*7,3.5,2.6,rand()<.6?'#8fb6cf':'#ff9b58',-.9);
    }
    if(j%3===1)panel(b,p,-.8,h,1.64,12,'#db3e69');
  }
}

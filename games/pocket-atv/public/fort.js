// Coyote Keep. All roof edges sit on the 4 m terrain grid. The outside
// stonework covers the last cell of each terrace, leaving a flat riding deck.
const {abs,max,min}=Math;
const clamp=t=>max(0,min(1,t));
const courts=[
  {x:0,w:72,front:696,back:496,base:0,top:9},
  {x:0,w:32,front:592,back:512,base:9,top:23},
  {x:-52,w:8,front:528,back:504,base:9,top:36}
];
export function keepHeight(x,z,y){
  const a=abs(x);
  if(a>208||z<300||z>904)return y;
  const t=clamp(max(a-120,384-z,z-816)/84);
  y*=t*t*(3-2*t);
  for(const c of courts) {
    const d=max(abs(x-c.x)-c.w,z-c.front,c.back-z);
    y+=(c.top-c.base)*clamp(1-d/4);
  }
  // A shared landing slope catches the roof jump and both outer lines.
  if(z<492 && z>392)y+=min(1,(z-392)/64,(492-z)/12)*15*clamp((78-a)/16);
  return y;
}

export function keepGround(x,z){
  return abs(x)<102&&z>=390&&z<=828;
}

const towers=[],teeth=[];
for(const side of [-1,1]){
  for(const [x,z,r,base,top,spire] of [
    [69,692,10,0,22],[69,500,9,0,18],[25,694,8,0,25,true],
    [30,588,8,9,39,true],[30,516,8,9,34]
  ])towers.push({x:x*side,z,r,base,top,spire});
  for(let x=36;x<=58;x+=5)teeth.push([x*side,696,9]);
  for(let z=512;z<=680;z+=6)if(abs(z-644)>18)teeth.push([72*side,z,9]);
  for(let z=528;z<=576;z+=6)teeth.push([32*side,z,23]);
  for(let x=15;x<=21;x+=5)teeth.push([x*side,592,23],[x*side,512,23]);
}
const lanes=[[-52,624],[52,584]];
export const keepShadows=towers.map(({x,z,r,top,base})=>({x,z,r,h:top-base}));
for(const [x,z] of lanes)for(const side of [-1,1])keepShadows.push({x:x+side*10,z,r:2.5,h:21});

export function addKeep(jump,obstruction,landmarks,height){
  landmarks.push({x:0,z:608,name:'Coyote Keep'});
  jump(0,720,0,7.8,36,14);
  jump(0,620,0,6.2,36,11).preload=true;
  jump(0,516,0,4.6,24,9);
  jump(52,544,0,8.5,28,7);
  jump(-52,584,0,8.5,28,6).preload=true;
  jump(-104,644,Math.PI/2,9,36,9);
  for(const {x,z,r,top,spire} of towers)obstruction(x,z,r,top-height(x,z)+(spire?9:2),'turret');
  for(const [x,z] of teeth)obstruction(x,z,1.4,2.1,'wall');
  for(const [x,archZ] of lanes)for(const s of [-1,1])obstruction(x+s*10,archZ,2.2,21,'column');
  for(const c of courts){
    // Low lip collision discs reach the outside of the wall and stop just
    // below the roof. Leave the deck clear for takeoffs in every direction.
    const h=(c.top-c.base)*.5-.1;
    for(const z of [c.front+2,c.back-2])
      for(let x=-c.w;x<=c.w;x+=4)obstruction(c.x+x,z,2.1,h,'wall');
    for(const side of [-1,1])
      for(let z=c.back;z<=c.front;z+=4)obstruction(c.x+side*(c.w+2),z,2.1,h,'wall');
  }
}

// One batched mesh for the whole ruin. Use the same plan for the doorways,
// parapets and towers as for the collision discs.
const {sin,cos,PI}=Math;
const stone='#e6af74',edge='#ffe3ac',brick='#bb7445',shadow='#85472f',
      dark='#321d26',red='#cd3027',blue='#264c62',gold='#ffc334';
function pennant(b,x,y,z){
  b.tube(x,y,z,.16,8,dark,5);
  b.tube(x,y+8,z,.39,1.3,gold,5,0);
  b.quad([x,y+7.7,z],[x+5,y+7,z+1],[x+5,y+3.8,z+1],[x,y+4.6,z],red);
  b.tri([x+5,y+7,z+1],[x+10,y+6.6,z-.6],[x+5,y+4,z+1],red);
  b.tri([x+5,y+5,z+1],[x+9,y+3.3,z],[x+5,y+3.8,z+1],gold);
}

function banner(b,x,y,z,w,h){
  // Split-tip standard and a diamond sun.
  b.box(x,y+h,z,w+.7,.28,.4,gold);
  b.quad([x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z],red);
  b.tri([x-w/2,y,z],[x,y-1.7,z],[x+w/2,y,z],red);
  const mid=y+h*.45;
  b.quad([x,mid-w*.79,z+.08],[x+w*.36,mid,z+.08],[x,mid+w*.79,z+.08],[x-w*.36,mid,z+.08],gold);
  b.tri([x,mid+w*.46,z+.11],[x+w*.2,mid,z+.11],[x-w*.2,mid,z+.11],red);
}

function tower(b,{x,z,r,base,top,spire}){
  const h=top-base;
  b.tube(x,base,z,r,h,stone,16);
  b.tube(x,base,z,r+1,3,brick,16,r+.4);
  b.tube(x,top-4,z,r+.14,.6,brick,16);
  b.tube(x,top-2.1,z,r+.1,1.2,shadow,16,r+1);
  b.tube(x,top-.9,z,r+1,.9,edge,16);
  // Scattered limestone blocks break up the long faces of the towers.
  for(let i=0;i<16;i++){
    const p=(u,y)=>[x+sin(u*PI/8)*(r+.025),y,z+cos(u*PI/8)*(r+.025)];
    for(let j=0;j<3;j++){
      const y=base+3+((i*13+j*7)%(h-8));
      b.quad(p(i,y),p(i+1,y),p(i+1,y+.8),p(i,y+.8),(i+j)%2?'#edbb80':'#d59b60');
    }
  }
  for(let i=0;i<12;i++){
    const a=i*PI/6,dx=sin(a),dz=cos(a);
    b.box(x+dx*r,top,z+dz*r,2.3,2.1,1.7,stone,-a);
    if(i%2)continue;
    b.box(x+dx*r,top-9,z+dz*r,.85,3.4,.28,dark,-a);
    b.box(x+dx*r,top-9.3,z+dz*r,1.6,.36,.64,edge,-a);
  }
  if(spire){
    b.tube(x,top,z,r-.3,3,brick,12);
    b.tube(x,top+2.7,z,r+.3,1.2,dark,12,r-.6);
    b.tube(x,top+3.8,z,r-.6,11,blue,12,.55);
    b.tube(x,top+14.6,z,.65,1.4,gold,6,.13);
    pennant(b,x,top+15.2,z);
    banner(b,x,top-16,z+r+.28,4.1,11);
  }else pennant(b,x,top,z);
}

function arch(b,x,archZ){
  // Drive-through aqueduct separating the lateral jumps from the courtyard.
  for(const d of [-1,1]){
    const a=x+d*10;
    b.box(a,9,archZ,4,20,4,brick);
    b.box(a,9,archZ,5,2,5,stone);
    b.box(a,20,archZ,5,1,5,edge);
  }
  for(let i=0;i<12;i++){
    const p=(j,t,d)=>[x+8*cos(j*PI/12),t?30:21+7*sin(j*PI/12),archZ+d];
    for(const d of [-2,2])b.quad(p(i,0,d),p(i+1,0,d),p(i+1,1,d),p(i,1,d),i%2?stone:edge);
    b.quad(p(i,0,-2),p(i+1,0,-2),p(i+1,0,2),p(i,0,2),shadow);
  }
  b.box(x,29.9,archZ,24.4,.9,4.6,stone);
  b.box(x,27,archZ+2,2.2,3.5,.5,brick);
  for(let k=-2;k<=2;k++)b.box(x+k*5,30.8,archZ,2.5,1.8,3,edge);
}

export function buildKeep(b){
  for(const {x:cx,w,front,back,base,top} of courts){
    const h=top-base,mid=(front+back)/2;
    for(const side of [-1,1]){
      const x=cx+(w+2)*side,z=side>0?front+2:back-2;
      for(const [offset,height,out,col] of [
        [0,h,4,stone],[0,1.5,5,brick],[h-1.4,.55,4.6,shadow],[h-.85,.85,5.2,edge]
      ]){
        b.box(cx,base+offset,z,2*w+8,height,out,col);
        b.box(x,base+offset,mid,out,height,front-back,col);
      }
      for(let k=back+14;k<front-10;k+=12){
        b.box(x+2*side,base+1.45,k,1.2,h-2.85,2,brick);
        b.box(x+2*side,top-5.6,k+5,.3,3,.84,dark);
      }
      for(let k=-w+12;k<w-8;k+=8){
        if(abs(k)<12)continue;
        b.box(cx+k,base+1.45,z+2*side,1.25,h-2.85,.6,brick);
        b.box(cx+k+3,top-5.6,z+2*side,.85,3,.3,dark);
      }
    }
    if(cx!==0){
      for(const d of [-1,1]){
        banner(b,cx+d*6,top-14,front+4.5,4,11);
        pennant(b,cx+d*9,top,front);
      }
      b.tube(cx,top+.01,mid,7,.005,brick,12);
      b.tube(cx,top+.02,mid,6,.005,gold,12);
      b.tube(cx,top+.03,mid,5,.005,red,12);
      b.tube(cx,top+.04,mid,4,.005,edge,4);
      continue;
    }
    // A sealed gate under each jump. The red pennants frame the clear line.
    const z=front+4.13;
    for(const d of [-1,1])banner(b,d*10,base+2,z+.4,3.6,h-3.8);
    b.box(0,base,z,12,h-5,.26,dark);
    for(let k=0;k<12;k++){
      const p=(j,r,t)=>[r*cos(j*PI/12),top-5+r*.62*sin(j*PI/12),z+t];
      b.tri([0,top-5,z+.1],p(k,6,.1),p(k+1,6,.1),dark);
      b.quad(p(k,6,.3),p(k+1,6,.3),p(k+1,7.4,.3),p(k,7.4,.3),k%2?brick:edge);
    }
    for(let k=-5;k<=5;k++)b.box(k,base,z+.19,.24,h-5+3.6*Math.sqrt(1-k*k/36),.18,shadow);
  }
  for(const [x,z,y] of teeth)b.box(x,y,z,2.6,2.1,2.6,stone);
  for(const t of towers)tower(b,t);
  for(const [x,archZ] of lanes)arch(b,x,archZ);
}

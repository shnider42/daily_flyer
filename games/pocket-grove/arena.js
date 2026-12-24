import * as T from 'three';
import {bake,put} from './world.js';

const blue=0x1855bf,ink=0x172c57,white=0xf6f4e3,red=0xec412c,gold=0xffbf16;
const cube=new T.BoxGeometry(),pole=new T.CylinderGeometry(1,1,1,8),materials=new Map();
function block(group,color,x,y,z,w,h,d,shape=cube) {
  if(!materials.has(color))materials.set(color,new T.MeshLambertMaterial({color}));
  const m=put(group,new T.Mesh(shape,materials.get(color)),x,y,z);
  m.scale.set(w,h,d);
  return m;
}
const seedRandom=seed=>()=>((seed=seed*16807%2147483647)/2147483647);
function texture(w,h,draw) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const g=canvas.getContext('2d');
  g.imageSmoothingEnabled=false;
  draw(g);
  const t=new T.CanvasTexture(canvas);
  t.colorSpace=T.SRGBColorSpace;
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.minFilter=T.LinearMipmapLinearFilter;
  t.magFilter=T.LinearFilter;
  t.anisotropy=2;
  return t;
}
function rect(g,color,x,y,w,h){g.fillStyle=color;g.fillRect(x,y,w,h)}
function poly(g,color,...pts){
  g.fillStyle=color;g.beginPath();g.moveTo(pts[0],pts[1]);
  for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);
  g.closePath();g.fill();
}
function label(g,text,x,y,size,color,maxWidth,shadow='#112555'){
  g.save();
  g.font='italic 900 '+size+'px Arial, sans-serif';
  g.textAlign='center';g.textBaseline='middle';
  g.strokeStyle=shadow;g.lineWidth=Math.max(2,size*.12);g.lineJoin='round';
  g.strokeText(text,x,y+size*.06,maxWidth);
  g.fillStyle=color;g.fillText(text,x,y,maxWidth);
  g.restore();
}

// Single repeating spectator atlas. Each sprite has a tiny, individually
// painted face and shirt. The stair aisle doubles as the texture seam.
export function crowdTexture() {
  return texture(256,128,g=>{
    const rnd=seedRandom(3747),pick=a=>a[Math.floor(rnd()*a.length)];
    const skins=['#f3bf74','#f39957','#ebc8a3','#995828','#bf693e','#f6d797'];
    const colors=['#e73631','#f0c528','#f5e2b7','#3fbf6d','#1b79c6','#ef7543','#54ceea','#fff5de','#996fce'];
    const hair=['#14243a','#141339','#512831','#4f271c','#bf7035','#252444','#cf9d27'];
    for(let j=0;j<8;j++){
      const y=j*16;
      rect(g,'#263366',0,y,256,16);
      rect(g,'#4257a4',0,y+5,256,9);
      rect(g,'#141e44',0,y+13,256,3);
      for(let i=0;i<20;i++){
        if(rnd()<.038)continue;
        const x=11+12*i+(j%2)*3,dy=y+Math.floor(3*rnd());
        const shirt=pick(colors),skin=pick(skins),top=pick(hair);
        rect(g,'#101b40',x-1,dy+7,12,7);
        rect(g,shirt,x,dy+8,10,5);
        rect(g,'#131c5570',x,dy+11,10,2);
        rect(g,top,x+1,dy+1,8,7);
        rect(g,skin,x+2,dy+3,6,5);
        rect(g,top,x+2,dy,6,2);
        rect(g,'#2d2528',x+3,dy+4,1,2);rect(g,'#2d2528',x+6,dy+4,1,2);
        if(rnd()<.35){
          const c=pick(colors);
          rect(g,c,x+1,dy+1,8,2);rect(g,c,x,dy+2,10,1);
        }
        if(rnd()<.55) {
          const arm=rnd()<.5?x-1:x+9;
          rect(g,skin,arm,dy+3,2,6);rect(g,skin,arm-1,dy+3,3,2);
        }
      }
      for(let k=0;k<2;k++){
        rect(g,'#6878a0',0,y+8*k,10,8);
        rect(g,'#a8b3ce',0,y+8*k,10,3);
      }
    }
    rect(g,'#15255b44',0,0,256,128);
  });
}

// +Z faces the pitch. The combined mesh is also used on the title set.
export function floodlight(batch=true){
  const tower=new T.Group();
  block(tower,ink,0,3.97,0,.14,7.94,.14,pole);
  block(tower,0x879fc2,0,4.02,.06,.105,7.94,.105,pole);
  for(const s of [-1,1]){
    block(tower,ink,s*.48,7.32,0,.074,1.64,.074).rotation.z=-s*.7;
  }
  const lights=put(tower,new T.Group(),0,8.5,0);
  lights.rotation.x=.32;
  block(lights,ink,0,0,0,3.6,1.55,.32);
  block(lights,0x89a3c4,0,0,.15,3.47,1.42,.084);
  for(let j=-1;j<=1;j++)for(let i=-3;i<=3;i++){
    const x=i*.48,y=j*.455;
    block(lights,0x324870,x,y,.21,.424,.414,.1);
    block(lights,0xffde77,x,y,.276,.185,.096,.185,pole).rotation.x=Math.PI/2;
    block(lights,0xfffce1,x,y,.327,.14,.045,.14,pole).rotation.x=Math.PI/2;
  }
  if(!batch)return tower;
  const root=new T.Group();root.add(bake(tower,false));return root;
}

// Each entry is a quad ordered from its upper left, clockwise.
// UV repetition keeps signs and crowds sharp from a low tracking camera.
function surfaces(parent,map,quads){
  let pos=[],uv=[],ix=[];
  for(const [a,b,c,d,u=1,v=1] of quads){
    const i=pos.length/3;
    pos.push(...a,...b,...c,...d);
    uv.push(0,v,u,v,u,0,0,0);
    ix.push(i,i+1,i+2,i,i+2,i+3);
  }
  let g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(ix);
  const m=new T.Mesh(g,new T.MeshBasicMaterial({map,side:T.DoubleSide}));
  parent.add(m);return m;
}
function trackTexture(){
  return texture(256,1024,g=>{
    const rnd=seedRandom(3827);
    for(let i=0;i<32;i++){
      rect(g,i%2?'#4da842':'#58b74e',0,i*32,256,32);
      rect(g,i%2?'#80c54d':'#8acc54',64,i*32,128,32);
    }
    for(let i=0;i<28000;i++){
      rect(g,rnd()<.5?'#eaffba2e':'#3270302e',Math.floor(rnd()*256),Math.floor(rnd()*1024),1+rnd()*3,1);
    }
    for(let k=0;k<4;k++){
      const x=64+k*32;
      rect(g,'#35823738',x+1,0,1,1024);
      rect(g,'#fff9d9',x,0,1,1024);
      const color=['#9649cb','#e53c26','#2180cf','#50a22d'][k];
      poly(g,color,x+3,850,x+29,850,x+29,875,x+16,881,x+3,875);
      rect(g,'#ffe298',x+3,850,26,2);
      label(g,String(k+1),x+16,865,21,'#ffffff',20);
      for(let z of [16,-3.8,-11]){
        const y=(32+z)*16;
        for(let i=0;i<2;i++){
          const c=y-7*i;
          poly(g,'#eeffb3bf',x+7,c,x+16,c-5,x+25,c,x+25,c+3,x+16,c-2,x+7,c+3);
        }
      }
    }
    for(const x of [62,192]){
      rect(g,'#fff9de',x,0,2,1024);
    }
    for(const x of [58,194]){
      for(let j=0;j<128;j++)rect(g,j%2?'#ed462f':'#fff6e3',x,j*8,4,8);
    }
    for(const x of [48,198]){
      rect(g,'#cc6b46',x,0,10,1024);
      rect(g,'#a95131',x,0,1,1024);
    }
    rect(g,'#fffcee',64,831,128,3);
    for(let i=0;i<16;i++)for(let j=0;j<2;j++)rect(g,(i+j)%2?'#172758':'#fffceb',64+i*8,192+8*j,8,8);
    for(let z of [13,-6,-14]){
      const y=512+16*z;
      for(let k=0;k<4;k++)rect(g,'#22692b77',67+k*32,y-1,28,3);
    }
  });
}
function pondTexture(){
  return texture(128,128,g=>{
    const rnd=seedRandom(771);
    rect(g,'#20b8ce',0,0,128,128);
    for(let y=0;y<128;y+=2){
      rect(g,y%8?'#57cef344':'#218dd533',0,y,128,2);
      for(let j=0;j<6;j++){
        const x=Math.floor(rnd()*128),w=2+Math.floor(rnd()*12);
        rect(g,rnd()<.6?'#9ae9fa88':'#0075bd44',x,y,w,1);
        if(rnd()<.28)rect(g,'#ecffffbf',x+w-3,y+1,7,1);
      }
    }
    for(const x of [0,32,64,96,127]){
      rect(g,'#1876b88c',x,0,1,128);
      for(let y=0;y<128;y+=8)rect(g,'#edffff',x,y,1,3);
    }
  });
}
function checker(g,x,y,w,h,cols,rows){
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)rect(g,(i+j)%2?'#18204c':'#fff9d8',x+i*w/cols,y+j*h/rows,w/cols,h/rows);
}
function lettering(){
  return texture(512,48,g=>{
    rect(g,'#15429b',0,0,512,48);
    for(let i=0;i<8;i++)poly(g,'#2059c6',i*38,0,i*38+24,0,i*38+8,48,i*38-16,48);
    rect(g,'#ee492d',256,0,256,48);
    for(let i=0;i<3;i++){
      for(let x of [3,205,261,461]){
        const l=x+14*i;
        poly(g,'#ffd13a',l,13,l+8,13,l+16,24,l+8,35,l,35,l+8,24);
      }
    }
    label(g,'POCKET GROVE',128,24,26,'#fff8dc',145);
    label(g,'BROOK DASH',384,24,26,'#fff8dc',145);
  });
}
function finishArt(){
  return texture(256,48,g=>{
    rect(g,'#0d2974',0,0,256,48);
    for(let y=2;y<48;y+=4)rect(g,'#204eb9',0,y,256,2);
    for(let x of [0,208])checker(g,x,0,48,48,4,4);
    label(g,'FINISH',128,22,42,'#ffd82a',141);
  });
}
function jumbo(){
  return texture(256,128,g=>{
    rect(g,'#132563',0,0,256,128);
    for(let i=0;i<25;i++)poly(g,'#1d4396',128,60,128+200*Math.cos(i*.25),60+200*Math.sin(i*.25),128+200*Math.cos(i*.25+.1),60+200*Math.sin(i*.25+.1));
    label(g,'BROOK',128,39,54,'#ffc822',207);
    label(g,'DASH',128,86,53,'#fff4da',183);
    for(let x=0;x<256;x+=3)rect(g,'#05142933',x,0,1,128);
    for(let y=0;y<128;y+=3)rect(g,'#00092755',0,y,256,1);
    checker(g,0,0,256,10,48,2);checker(g,0,118,256,10,48,2);
  });
}

export function course(parent) {
  const group=new T.Group();
  const bleachers=[],boards=[];
  block(group,0x317d38,0,-.14,0,42,.28,84);
  surfaces(parent,trackTexture(),[[[-8,.01,-32],[8,.01,-32],[8,.01,32],[-8,.01,32]]]);
  const water=pondTexture();
  surfaces(parent,water,[[[-4,.05,-2.5],[4,.05,-2.5],[4,.05,6.5],[-4,.05,6.5]]]);
  for(const z of [-2.5,6.5])block(group,white,0,.038,z,8,.033,.12);
  // Grandstands split by a gold fascia and alternating team-color pennants.
  for(const s of [-1,1]){
    block(group,ink,s*8.75,.54,0,1,1.08,67);
    block(group,white,s*8.29,1.09,0,.24,.14,67);
    block(group,ink,s*5.47,.32,0,.26,.65,64);
    block(group,white,s*5.47,.72,0,.31,.14,64);
    block(group,gold,s*5.47,.805,0,.27,.04,64);
    const x=5.32*s;
    boards.push([[x,.66,-32],[x,.66,32],[x,.06,32],[x,.06,-32],10*s,1]);
    for(let z=-32;z<=32;z+=3.2)block(group,white,x,.35,z,.09,.67,.11);
    for(let i=0;i<2;i++){
      const x0=(8.6+4.1*i)*s,x1=x0+4.1*s,y=1+i*3.45;
      bleachers.push([[x1,y+2.95,-33],[x1,y+2.95,33],[x0,y,33],[x0,y,-33],6,1]);
      block(group,blue,x1,y+3.13,0,.49,.5,66);
      block(group,white,x1,y+3.4,0,.52,.08,66);
      block(group,gold,x1-s*.25,y+3.01,0,.08,.09,66);
    }
    for(let j=-5;j<=5;j++){
      const z=j*6;
      block(group,ink,s*16.65,7.86,z,.044,2.7,.044,pole);
      block(group,j%2?red:blue,s*16.65,8.56,z+.91,.045,1.04,1.82);
      block(group,white,s*16.65,8.32,z+.91,.057,.115,1.82);
      block(group,gold,s*16.65,9.19,z,.085,.16,.085,pole);
    }
    for(let z of [-26,-8,10,28])put(group,floodlight(false),13.5*s,3.5,z,1.36,-s*1.2);
    for(let j=0;j<18;j++){
      const z=6.25-j*.5;
      block(group,j%2?white:blue,s*4.08,.105,z,.22,.2,.5);
    }
  }
  bleachers.push([[-18,7.9,-38],[18,7.9,-38],[13,1,-28],[-13,1,-28],3,2]);
  block(group,ink,0,.52,-28,27,1.03,.55);
  block(group,white,0,1.08,-28,27,.14,.6);
  block(group,blue,0,7.94,-38,36,.47,.52);
  const crowd=crowdTexture(),signs=lettering();
  surfaces(parent,crowd,bleachers);
  surfaces(parent,signs,boards);
  // Reverse angle for introductions. The portrait chase camera backs through this end.
  const startEnd=new T.Group(),rear=new T.Group();
  parent.add(startEnd);
  surfaces(startEnd,crowd,[[[18,7.9,38],[-18,7.9,38],[-13,1,28],[13,1,28],3,2]]);
  surfaces(startEnd,signs,[[[13,.91,27.69],[-13,.91,27.69],[-13,.12,27.69],[13,.12,27.69],3,1]]);
  block(rear,ink,0,.52,28,27,1.03,.55);
  block(rear,white,0,1.08,28,27,.14,.6);
  block(rear,blue,0,7.94,38,36,.47,.52);
  block(rear,gold,0,8.2,38,36,.09,.54);
  for(const s of [-1,1])put(rear,floodlight(false),s*8,2.4,32,1.14,Math.PI+s*.31);
  startEnd.add(bake(rear,false));
  // Each barrier is lined up to the exact apex of its simulation jump.
  for(const z of [13,-6,-14])for(const x of [-3,-1,1,3]){
    for(const k of [-1,1]){
      block(group,ink,x+.816*k,.31,z,.095,.62,.1);
      block(group,blue,x+.816*k,.068,z,.18,.13,.52);
      block(group,gold,x+.816*k,.62,z,.147,.085,.154);
    }
    for(let j=-3;j<=3;j++)block(group,j%2?white:red,x+j*.216,.48,z,.216,.19,.105);
  }
  // The finish structure sits entirely beyond the runners' stopping plane.
  for(const s of [-1,1]){
    const x=s*4.56;
    block(group,ink,x,2.21,-21.38,.86,4.42,.85);
    block(group,blue,x,2.09,-20.92,.67,4.18,.14);
    for(let j=0;j<3;j++)block(group,j===1?red:white,x,.74+j*.43,-20.82,.64,.17,.09).rotation.z=s*.31;
    for(const h of [.15,3.45,5.15])block(group,gold,x,h,-21.3,1.1,.22,1.12);
    block(group,white,x,4.23,-21.3,1.05,1.57,1.06);
    block(group,blue,x,5.56,-21.3,.46,.68,.46,new T.OctahedronGeometry(1));
    block(group,ink,3.12*s,5.6,-32,.48,11.2,.62);
    put(group,floodlight(false),s*9,2.4,-31,1.14,-s*.31);
  }
  block(group,ink,0,4.32,-21.23,8.6,1.84,.7);
  for(const y of [3.5,5.15])block(group,gold,0,y,-20.84,8.55,.128,.14);
  surfaces(parent,finishArt(),[[[-4.08,5.1,-20.84],[4.08,5.1,-20.84],[4.08,3.55,-20.84],[-4.08,3.55,-20.84]]]);
  block(group,ink,0,9,-31.95,10.15,5.46,.85);
  block(group,red,0,9,-31.45,9.88,5.12,.19);
  surfaces(parent,jumbo(),[[[-4.8,11.4,-31.33],[4.8,11.4,-31.33],[4.8,6.6,-31.33],[-4.8,6.6,-31.33]]]);
  parent.add(bake(group,false));
  return (t,lineup)=>{water.offset.y=(t*.082)%1;startEnd.visible=lineup};
}

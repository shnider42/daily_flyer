import {palette,paintVenue,paintRun,venue,prop,city} from './circuit-scene.js';
import {gravel} from './gravel.js';
import * as T from 'three';
import {randomStream} from './world.js';

const {sin, cos, PI, max, min} = Math, tau=2*PI;
const sand = ['#ffbe74','#dc844d','#b4543d','#873530'];
const stone = ['#c1beb2','#919695','#728084','#45575d'];
const ink = '#201c29', lime = '#ddfa52', cream = '#fff5d4', orange = '#ff5318';

function canvas(size) {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  return el.getContext('2d');
}

// Paint the deck, the exposed framing and the riverbed onto the terrain atlas.
// The actual rideable surface is the same height field as the rest of the map.
function paintClearing(c,w) {
  const {x,z,d}=w.spots[0];
  c.save(); c.translate(x,z); c.scale(d,d);
  if(w.index>=3) paintRun(c,w);
  else if(w.index) {
    for(const [start,end] of [[32,96],[126,156],[168,216],[246,278]]){
      c.fillStyle='#604232';c.fillRect(start,-6,end-start,12);
      for(let u=start;u<end;u+=2) {
        c.fillStyle=['#b07548','#b98253','#c58c55','#d5a270'][u/2%4];
        c.fillRect(u,-6,1.65,12);
      }
      for(const side of [-1,1]){
        c.fillStyle='#66442f';c.fillRect(start,side*5-.4,end-start,.8);
        if(start>=246)continue;
        c.save();c.scale(1,side);
        c.fillStyle='#412d2b';c.fillRect(start,6,end-start,6);
        c.lineWidth=1;c.strokeStyle='#996440';
        for(let u=start;u<end;u+=6) {
          c.strokeRect(u,6,6,6);
          c.beginPath();c.moveTo(u,6);c.lineTo(u+6,12);c.moveTo(u,12);c.lineTo(u+6,6);c.stroke();
        }
        c.restore();
      }
    }
  } else {
    for(let j=0;j<14;j++){
      const width=21-j*1.33;
      c.beginPath();
      for(let u=0;u<=304;u+=4)c.lineTo(u,2*sin(u*.06+j*.15)+.6*sin(u*.3));
      c.lineWidth=width*2;
      c.strokeStyle=['#9e4737a8','#da703fc4','#e68c49ba','#ffd28d91'][j%4];
      c.stroke();
    }
    for(let u=152;u<162;u+=2){
      c.fillStyle=u%4?'#b35239':'#954333';c.fillRect(u,-10,2,20);
    }
  }
  // Two orange chevrons for compression, lime at the release point.
  for(const u of w.index>=3?[72,76,92]:w.index?[72,76,92,152,212]:[72,76,92]){
    const facing=u<90?-1:1;
    c.beginPath(); c.moveTo(u-facing,-3.5); c.lineTo(u+facing,0); c.lineTo(u-facing,3.5);
    c.strokeStyle=ink;c.lineWidth=2.8;c.stroke();
    c.strokeStyle=u<90?orange:lime;c.lineWidth=1.6;c.stroke();
  }
  c.restore();
}

function clearingFlags(b,w) {
  const {point,d}=w.spots[0];
  for(const u of w.index>=3?[72,94,166,210]:w.index?[72,94,154,214]:[72,94,162,236]){
    for(const side of [-1,1]){
      const {x,z}=point(u,(w.index?6:8)*side);
      const y=w.height(x,z), offset=d*side*1.8;
      const p=(v,h)=>[x,y+h,z+offset*v];
      const mark=(v,h)=>[x-d*.08, y+(u<90?6.7-h:h), z+offset*v];
      b.tube(x,y-1,z,.11,6,ink,5);
      b.quad(p(0,5),p(1,4.7),p(1,1.7),p(0,2),ink);
      for(const h of [2.3,3.5]){
        const color=u<90?orange:lime;
        b.quad(mark(.1,h),mark(.5,h+.4),mark(.5,h+1),mark(.1,h+.6),color);
        b.quad(mark(.9,h),mark(.5,h+.4),mark(.5,h+1),mark(.9,h+.6),color);
      }
    }
  }
}

// One broad painted albedo map and a small, repeating, high-frequency gravel map.
function groundMaps(w, rand, shadows) {
  const alpine=w.index, c = canvas(2048), scale=2048/960;
  c.setTransform(scale,0,0,-scale,1024,1024);
  const theme=palette[w.index];
  c.fillStyle = theme?.[0] || (alpine ? '#88a859' : '#ffbd75');
  c.fillRect(-480,-480,960,960);
  const blotch = (x,z,rx,rz,rot,color) => {
    c.beginPath(); c.ellipse(x,z,rx,rz,rot,0,tau);
    c.fillStyle=color; c.fill();
  };
  for(let i=0;i<2200;i++){
    const x=rand()*960-480,z=rand()*960-480;
    blotch(x,z,rand()*30+2,rand()*16+1,rand()*PI,
      theme?theme[1+i%2]:alpine ? (i%2?'#3f60421e':'#f6db741d') : (i%2?'#c3613321':'#ffeb991d'));
  }
  if(theme)paintVenue(c,w,rand);
  c.lineJoin = c.lineCap = 'round';
  function stripe(offset,width,color,wiggle=0,phase=0,chop=0) {
    c.beginPath();
    for(let i=0;i<w.route.length;i++){
      const p = w.route[i], d = offset+wiggle*(.62*sin(.042*p.s+phase)+.38*sin(.078*p.s+phase*4))+(rand()-.5)*chop;
      c.lineTo(p.x+cos(p.yaw)*d,p.z+sin(p.yaw)*d);
    }
    c.closePath();
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  stripe(0,25,theme?theme[3]:alpine?'#bba77190':'#fcd8927c',0,0,2.5);
  stripe(0,21.3,theme?theme[4]:alpine?'#857244':'#a95836',0,0,1.8);
  stripe(0,19.6,theme?theme[5]:alpine?'#af7847':'#cd6f40',0,0,.8);
  stripe(0,17.7,theme?theme[6]:alpine?'#c6955d':'#de8650',0,0,.6);
  stripe(0,13.8,theme?theme[7]:alpine?'#d3a66e':'#ef995d',1.1,0,.5);
  for (const d of [-8.2,-5.4,-2.3,.8,3.4,6.5]) {
    const a = rand()*5;
    stripe(d,.83,'#75402624',1.7,a,.5);
    stripe(d+1,.66,'#fff2bb41',1.7,a,.5);
  }
  for (let i=0;i<30;i++) stripe(rand()*18-9,.16+rand()*.3,
    i%2?'#fff2cf25':'#73312833',1.7,rand()*PI,.32);
  // Pebble streaks sit along each rut. Broken, alternating patches keep
  // them following the bends without reading like painted road markings.
  for(let i=0;i<w.route.length;i++) {
    const p=w.route[i];
    for(let j=0;j<5;j++) {
      const t=sin(p.s*.049+j*3.4)*1.35+(rand()-.5)*.8;
      const d=(j-2)*3.65+t;
      const x=p.x+cos(p.yaw)*d,z=p.z+sin(p.yaw)*d;
      blotch(x,z,.16+rand()*.29,1+rand()*2.2,p.yaw,'#4e1f1933');
      blotch(x+.42*cos(p.yaw),z+.42*sin(p.yaw),.17,1+rand()*1.7,p.yaw,'#fff1c14d');
    }
  }
  for (const p of w.route) {
    for(let j=0;j<7;j++) {
      const d = (9+rand()*3)*(j%2?-1:1);
      blotch(p.x+cos(p.yaw)*d,p.z+sin(p.yaw)*d,.17+rand()*.56,.3+rand(),p.yaw,
        j%3?'#7646264d':'#ffe7b363');
    }
  }
  // Distinguish off-course launch hills by their wide, painted approach arrows.
  for(const p of w.ramps) {
    if(w.roadDistance(p.x,p.z)<20) continue;
    c.save(); c.translate(p.x,p.z); c.rotate(p.yaw);
    const h=p.run;
    c.fillStyle=theme?theme[8]:alpine?'#957253bd':'#c16c3bb8';
    c.fillRect(-p.width,0,p.width*2,h+8);
    for(const side of [-1,1]) {
      c.fillStyle='#332933ae'; c.fillRect(side*(p.width-1)-.55,0,1.1,h+8);
      for(let i=1;i<h+8;i+=4) {
        c.fillStyle='#ffd02c'; c.fillRect(side*(p.width-1)-.55,i,1.1,2);
      }
    }
    for(let i=0;i<3;i++) {
      const z=h*.22+i*h*.22;
      c.beginPath(); c.moveTo(-p.width*.56,z+2.4); c.lineTo(0,z-.75); c.lineTo(p.width*.56,z+2.4);
      c.lineWidth=3.4; c.strokeStyle='#4b312dbd'; c.stroke();
      c.lineWidth=2; c.strokeStyle='#f5fa7cdf'; c.stroke();
    }
    c.restore();
  }
  for (const p of w.mud) {
    const x=p.x+p.shift*cos(p.yaw), z=p.z+p.shift*sin(p.yaw);
    for (const [k,col] of [[1.12,'#83503499'],[1,'#6e4434'],[.84,'#996444'],[.64,'#86513c']]) {
      blotch(x,z,p.r*k,p.half*k,p.yaw,col);
    }
    for (let j=0;j<22;j++) {
      const d=(rand()-.5)*p.r*1.6, e=(rand()-.5)*p.half;
      blotch(x+cos(p.yaw)*d-sin(p.yaw)*e,z+sin(p.yaw)*d+cos(p.yaw)*e,.08+rand()*.24,
        rand()*6,p.yaw,j%2?'#59313a66':'#f0b16a5f');
    }
  }
  paintClearing(c,w);
  for (const p of w.obstacles) {
    const r = p.type==='fir'?2:p.r;
    blotch(p.x,p.z,r*1.4,r*1.24,.2,'#56273c38');
    blotch(p.x-p.h*.29,p.z-p.h*.16,r+p.h*.38,r*.96,.49,'#39223968');
  }
  for (const [x,z,h,r] of shadows) {
    blotch(x,z,r,r*.8,.2,'#49233837');
    blotch(x-h*.36,z-h*.2,r*.7+h*.42,r*.62,.49,'#301e3473');
  }
  for(const s of [-1,1]){
    // Shadows from the staging pennants and the divider blocks.
    c.fillStyle='#331c3366';
    for(let j=0;j<6;j++){
      const x=13*s,z=14-j*14;
      c.beginPath(); c.moveTo(x,z); c.lineTo(x-4.25,z-2.5);
      c.lineTo(x-4.2,z-2.1); c.lineTo(x,z+.24); c.fill();
      if(j>4) continue;
      c.fillStyle='#391c324f'; c.fillRect(s*11.48-.86,z-10.4,1.24,10.65);
      for(let i=0;i<12;i++){
        const h=5.94-.92*sin(PI*i/12);
        const a=x-h*.7,d=z-i*14/12-h*.4;
        c.beginPath(); c.moveTo(a,d); c.lineTo(a,d-1);
        c.lineTo(a+.73,d-.25); c.fill();
      }
    }
  }
  for(const p of w.gates) for(const s of [-1,1]){
    const x=p.x+10.6*s*cos(p.yaw),z=p.z+10.6*s*sin(p.yaw);
    blotch(x-1.96,z-1.14,2.8,.24,.49,'#371c2c83');
    blotch(x-3.3,z-1.9,1.46,.64,.49,'#371c2c6a');
  }
  // Staging boxes behind the line.
  for(let x=-6; x<=6; x+=4) for(let z=4; z<12; z+=4) {
    c.fillStyle='#fff3bfcc';
    c.fillRect(x-1.35,z,2.7,.26); c.fillRect(x-1.35,z,.26,1); c.fillRect(x+1.09,z,.26,1);
  }
  const map = new T.CanvasTexture(c.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy=4;
  const aoMap = gravel(rand);
  aoMap.repeat.set(85,85);
  aoMap.channel=0;
  return {map,aoMap};
}

// Keep every edge vertex even when reducing an interior to avoid cracks between tiles.
function gridIndices(step) {
  const indices=[], id=(x,z)=>x+z*61;
  for(let x=0;x<60;x+=step) for(let z=0;z<60;z+=step){
    const a=id(x,z), b=id(x,z+step), c=id(x+step,z+step), d=id(x+step,z);
    if(step===1 || (x>0 && z>0 && x+step<60 && z+step<60)) {
      indices.push(a,b,d,b,c,d); continue;
    }
    const mid=id(x+step/2,z+step/2);
    function edge(start,end,outer) {
      if(!outer) {indices.push(start,end,mid);return;}
      const inc=(end-start)/step;
      for(let j=0;j<step;j++)indices.push(start+j*inc,start+(j+1)*inc,mid);
    }
    edge(a,b,x===0); edge(b,c,z+step===60); edge(c,d,x+step===60); edge(d,a,z===0);
  }
  return indices;
}

function terrain(scene, w, rand, shadows) {
  const mat=new T.MeshBasicMaterial({...groundMaps(w,rand,shadows), vertexColors:true});
  const near=gridIndices(1), middle=gridIndices(2), far=gridIndices(4);
  const index=new T.Uint16BufferAttribute(near.concat(middle,far),1), tiles=[];
  // Single continuous lattice split into frustum-culled tiles.
  for(let iz=-480;iz<480;iz+=120) for(let ix=-480;ix<480;ix+=120) {
    const geo=new T.PlaneGeometry(120,120,60,60);
    geo.setIndex(index);
    geo.rotateX(-PI/2);
    const {position,uv}=geo.attributes;
    const shade = new Float32Array(position.count*3);
    for(let i=0;i<position.count;i++){
      const x=ix+60+position.getX(i),z=iz+60+position.getZ(i);
      const y=w.height(x,z);
      const delta=w.height(x+1.4,z+.8)-y;
      const mottling=.067*sin(x*.23+z*.17)*sin(z*.14-x*.26);
      const a=max(.44,min(1.26,1.04-delta*.46+mottling));

      shade[i*3]=a; shade[i*3+1]=.05+.95*a; shade[i*3+2]=.33+.67*a;
      uv.setXY(i,x/960+.5,z/960+.5);
      position.setXYZ(i,x,y,z);
    }
    geo.setAttribute('color',new T.BufferAttribute(shade,3));
    scene.add(new T.Mesh(geo,mat));
    tiles.push({x:ix+60,z:iz+60,geo});
  }
  return (x,z)=>{
    for(const tile of tiles) {
      const range=max(Math.abs(tile.x-x),Math.abs(tile.z-z));
      if(range<88) tile.geo.setDrawRange(0,near.length);
      else if(range<166) tile.geo.setDrawRange(near.length,middle.length);
      else tile.geo.setDrawRange(near.length+middle.length,far.length);
    }
  };
}

// Flat-shaded, vertex-painted props. Geometry sharing a tile is batched into one draw.
class Batch {
  constructor() { this.p=[]; this.c=[]; this.color=new T.Color(); }
  tri(a,b,c,col,k=1) {
    this.p.push(...a,...b,...c);
    const {r,g,b:blue}=this.color.set(col);
    for(let j=0;j<3;j++) this.c.push(r*k,g*k,blue*k);
  }
  quad(a,b,c,d,col,k=1){ this.tri(a,b,c,col,k); this.tri(a,c,d,col,k); }
  tube(x,y,z,r,h,col,n=6,top=r,ox=0,oz=0) {
    const point=(t,d,u)=>[x+sin(t)*d+u*ox,y+u*h,z+cos(t)*d+u*oz];
    for(let i=0;i<n;i++){
      const t=i*tau/n, t1=(i+1)*tau/n;
      const hi=point(t,top,1),hi1=point(t1,top,1);
      this.quad(point(t,r,0),point(t1,r,0),hi1,hi,col);
      if(top) this.tri(hi,hi1,[x+ox,y+h,z+oz],col);
    }
  }
  build(scene,mat) {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    geo.computeVertexNormals();
    const m=new T.Mesh(geo,mat);
    scene.add(m);
    this.p=this.c=null;
    return m;
  }
}

function mesas(b,w,rand,{x,z,r,h,type}) {
  const y=w.height(x,z);
  const alpine=w.index, rock=type==='rock';
  const pal=alpine?stone:sand;
  const n=rock?6:11;
  const shape=[];
  for(let i=0;i<n;i++) shape.push([tau*(i+rand()*.29)/n,.83+rand()*.23,rand()-.5]);
  const levels = rock ? [[-.6,1],[.33,1],[.77,.68],[1,.35]] :
    alpine ? [[-.65,1.13],[.13,1.1],[.42,.81],[.53,.81],[.95,.54],[1,.38]] :
    [[-.64,1.23],[.16,1.07],[.26,.89],[.31,.88],[.4,.75],[.64,.7],[.72,.57],[.86,.55],[.89,.63],[.98,.62],[1,.54]];
  const cols=rock?[2,1,1]:alpine?[3,2,3,1,0]:[3,2,1,2,3,2,2,1,2,1];
  let prev;
  const lean=(rand()-.5)*.36;
  const kind=sin(x*4.73+z*.49);
  // Some towers erode into narrow spires while others retain broad caprock.
  const profile=rock?0:alpine?kind*.44-.17:kind*.44+.08;
  for(let j=0;j<levels.length;j++) {
    const [u,width]=levels[j],d=width*(1+profile*max(0,u));
    const ring=shape.map(([a,f,q])=>[
      x + r*(sin(a)*d*f+u*lean),
      y + h*(u+q*(rock?.22:alpine?.15:.035)+sin(a)*max(0,u)*profile*.13),
      z + r*(cos(a)*d*f+u*lean*.36)
    ]);
    for(let i=0;i<n;i++){
      const k=(i+1)%n;
      if(prev) b.quad(prev[i],prev[k],ring[k],ring[i],pal[cols[j-1]],.87+rand()*.23);
      if(j===levels.length-1) b.tri(ring[i],ring[k],[x,y+h,z],pal[0]);
    }
    prev=ring;
  }
}

function fir(b,w,x,z,h,rand) {
  const y=w.height(x,z), shift=rand()*.2;
  b.tube(x,y-.65,z,h*.041,h*.42,'#5e4534',5,h*.029);
  for(let i=0;i<3;i++){
    if(w.index===5)b.tube(x,y+h*(.264+i*.185),z,h*(.19-i*.032),h*(.35+i*.026),'#eaf8ff',7,0,shift,.03);
    b.tube(x,y+h*(.17+i*.185),z,h*(.23-i*.041+shift*.12),
      h*(.42+i*.026),['#174a42','#23604c','#397355'][i],7,0,shift,.03);
  }
}

function cactus(b,w,x,z,h,rand) {
  const y=w.height(x,z),r=h*.067;
  b.tube(x,y-.24,z,r,h+.2,'#48704f',6,r*.8);
  b.tube(x,y+h-.04,z,r*.8,r*.73,'#7d985c',6,r*.35);
  for(const sign of [-1,1]) {
    const j=h*(.27+rand()*.28),dx=sign*h*.21;
    b.tube(x,y+j,z,r*.7,h*.1,'#48704f',5,r*.78,dx);
    b.tube(x+dx,y+j+h*.067,z,r*.76,h*.22,'#62874f',5,r*.66);
  }
}

function brush(b,w,rand,x,z,h) {
  const y=w.height(x,z);
  for(let j=0;j<6;j++){
    const t=j*tau/6, d=.4*h, f=h*(.48+rand()*.65);
    b.tri([x-sin(t)*d,y-.17,z-cos(t)*d],[x+sin(t)*d,y-.17,z+cos(t)*d],
      [x+cos(t)*d*1.73,y+f,z-sin(t)*d*1.73],w.index===5?'#c8d2e7':w.index?'#84a248':j%2?'#c1863c':'#eaaa51');
  }
}

function skyline(scene,w,rand) {
  const b=new Batch(), alpine=w.index;
  if(w.index===3)city(b,rand);
  for(let layer=0;layer<(w.index===3?0:2);layer++) {
    const n=96,r=640-65*layer;
    const rows=[];
    for(let i=0;i<n;i++){
      const t=tau*i/n;
      const h=w.index===4?6+12*sin(7*t)+24*sin(2*t)+rand()*5:(alpine ? 95:76)+rand()*(alpine?83:45)+45*sin(6*t+layer)*sin(3*t+layer)-layer*46;
      const px=r*sin(t),pz=r*cos(t);
      rows.push([[px,-160,pz],[px,h*.51+rand()*h*.26,pz],[px,h,pz]]);
    }
    const fog=w.index===4?[['#7ecbcc','#6ebfbd','#70a49f'],['#3fb6bf','#5eb4ba','#b1ecdc']]:alpine?[['#aabfd1','#b4c6d3','#f2f7fa'],['#7697ac','#8faabc','#cbdbe3']]:
        [['#dda18b','#e8ae91','#f4c392'],['#d27d62','#e9956f','#f6b881']];
    for(let i=0;i<n;i++){
      const a=rows[i], c=rows[(i+1)%n], colors=fog[layer];
      b.tri(a[0],a[1],c[0],colors[0]); b.tri(c[0],a[1],c[1],colors[1]);
      b.tri(a[1],a[2],c[1],colors[1]); b.tri(c[1],a[2],c[2],colors[2]);
    }
  }
  const m=b.build(scene,new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide}));
  m.renderOrder=-1;
  return m;
}

function flags(batch,w,p,first) {
  const {x,z,yaw} = p, dx=cos(yaw), dz=sin(yaw);
  for(const sign of [-1,1]) {
    const a=x+dx*sign*10.6,c=z+dz*sign*10.6,
          y=w.height(a,c), h=first?8.6:5.4;
    const v=(u,t,layer=.026)=>[a+sign*u*dx-layer*dz,y+t,c+sign*u*dz+layer*dx];
    batch.tube(a,y-.55,c,first?.23:.094,h+.55,ink,5);
    batch.tube(a,y-.5,c,.27,1.75,orange,5);
    for(let i=0;i<3;i++) batch.tube(a,y+.09+i*.36,c,.29,.16,cream,5);
    const col=first?'#ffdb28':orange;
    batch.quad(v(0,h-3.85,0),v(.87,h-3.28,0),v(1.24,h-.16,0),v(0,h,0),col);
    batch.quad(v(0,h-.8),v(1.18,h-.38),v(1.21,h-.16),v(0,h-.53),ink);
    for(let i=0;i<3;i++) {
      const y0=h-3+i*.48;
      batch.quad(v(-.013,y0),v(.95+i*.047,y0+.32),v(.97+i*.047,y0+.55),v(-.013,y0+.2),cream);
    }
  }
  if(!first) return;
  const v=(u,h,layer=.04)=>[x+u*dx-layer*dz, h+w.height(x,z), z+u*dz+layer*dx];
  batch.quad(v(-10.6,6.7,0),v(10.6,6.7,0),v(10.6,8.6,0),v(-10.6,8.6,0),ink);
  for(let i=0;i<42;i++) for(let j=0;j<3;j++) {
    const a=(i-21)*.5, h=6.94+j*.48;
    if((i+j)%2===1) for (const z of [-.04,.04])
      batch.quad(v(a,h,z),v(a+.5,h,z),v(a+.5,h+.48,z),v(a,h+.48,z),cream);
  }
}

function arrows(b,w,p,sign) {
  const x=p.x-sign*12.2*cos(p.yaw),z=p.z-sign*12.2*sin(p.yaw),y=w.height(x,z);
  const d=p.yaw+sign*.47;
  const v=(a,h,offset=0)=>[x+a*sign*cos(d)-offset*sin(d),y+h,z+a*sign*sin(d)+offset*cos(d)];
  b.tube(x,y-.5,z,.11,2,ink,5);
  b.quad(v(-2,.77),v(2,.77),v(2,2.47),v(-2,2.47),ink);
  for(let i=-1;i<=1;i++){
    const a=i*1.15;
    for (const s of [-1,1]) {
      b.quad(v(a-.59,1.62+s*.71,.04),v(a-.02,1.62+s*.71,.04),v(a+.56,1.62,.04),v(a-.03,1.62,.04),'#ffcf26');
    }
  }
}

function startLine(b,w,scene) {
  const squares=new Batch();
  const colors=[orange,cream,'#ffde2d',ink];
  for(let i=0;i<32;i++) for(let j=0;j<2;j++) {
    const v=(d,e)=>{
      const x=(i-16+d)*.56,z=(j-1+e)*.56;
      return [x,w.height(x,z)+.027,z];
    };
    squares.quad(v(0,0),v(0,1),v(1,1),v(1,0),(i+j)%2?'#44363a':cream);
  }
  squares.build(scene,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  // Flag bunting marks the grandstand run-up, with open exits between sections.
  for(const side of [-1,1]){
    for(let i=0;i<5;i++){
      const z=14-i*14,x=13*side;
      const y=w.height(x,z);
      b.tube(x,y-.45,z,.083,6.45,ink);
      const v=(f,u=0)=>[x+side*u*.29,y+5.92-.92*sin(f*PI)-u,z-f*14];
      for(let j=0;j<12;j++){
        const t=j/12;
        b.quad(v(t),v(t+1/12),v(t+1/12,.045),v(t,.045),ink);
        b.tri(v(t+.003),v(t+.077),v(t+.04,.85),colors[(j+i)%4]);
      }
      if(i===4) b.tube(x,y-.7,z-14,.083,6.52,ink);
      for(let j=0;j<4;j++){
        const v=(t,h)=>[side*(11.4+h*.27),y+h,z-j*2.6-t];
        const col=(i+j)%2 ? orange:cream;
        b.quad(v(0,-.23),v(2.54,-.23),v(2.54,.9),v(0,.9),col);
        b.quad(v(0,.9),v(2.54,.9),[side*12.1,y+.9,z-j*2.6-2.54],[side*12.1,y+.9,z-j*2.6],col);
      }
    }
  }
}

function nextGateMarker(scene) {
  const b=new Batch(), gold='#ffdc25';
  for(const s of [-1,1]) {
    const p=(x,y)=>[s*x,y,0];
    for(let i=0;i<3;i++) {
      const h=i*1.72;
      b.quad(p(10,h+2.4),p(10,h+3.2),p(8.5,h+2.35),p(8.5,h+1.55),gold);
      b.quad(p(10,h+.7),p(10,h+1.5),p(8.5,h+2.35),p(8.5,h+1.55),gold);
    }
    b.quad(p(2,10.4),p(2,11.4),p(0,10.4),p(0,9.4),gold);
  }
  const m=b.build(scene,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  m.visible=false;
  return m;
}

// If a solid object is between the chase camera and the rider, cut a small
// dithered sight line through its surface. Never hide a whole terrain tile.
function clearSightline(material,range) {
  material.onBeforeCompile = shader=>{
    shader.uniforms.clearRange=range;
    shader.vertexShader='varying vec4 vSight;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvSight=vec4(mvPosition.xy,position.xz-cameraPosition.xz);'
    );
    shader.fragmentShader='varying vec4 vSight; uniform float clearRange;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
       if(dot(vSight.zw,vSight.zw)<clearRange*clearRange && dot(vSight.xy,vSight.xy)<14.44){
         float d=max(length(vSight.zw)-clearRange,length(vSight.xy)-3.8);
         float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
         if(d<-.84*noise)discard;
       }`
    );
  };
  return material;
}

function perimeter(b,w) {
  for(let i=0;i<4;i++){
    const a=PI*i/2;
    for(let d=-440;d<440;d+=20) {
      const x=w.limit*sin(a)+d*cos(a),z=-w.limit*cos(a)+d*sin(a),y=w.height(x,z);
      const p=(t,h,r=0)=>[x+cos(a)*t-r*sin(a),y+h,z+sin(a)*t+r*cos(a)];
      b.tube(x,y-.4,z,.13,3.45,ink,4);
      b.quad(p(-1.5,1.8,.14),p(1.5,1.8,.14),p(1.5,3.1,.14),p(-1.5,3.1,.14),'#ffcb20');
      for(const n of [-1,0,1]) {
        b.quad(p(n-.48,1.8,.18),p(n-.02,1.8,.18),p(n+.48,3.1,.18),p(n+.02,3.1,.18),ink);
      }
    }
  }
}

export function buildScenery(scene,w) {
  const rand=randomStream(w.index?123:941);
  const shadows=[];
  const horizon=skyline(scene,w,rand);
  const batches=new Map(), badges=new Batch(), detail=[];
  const batch=(x,z)=>{
    const id=Math.floor(x/160)+128*Math.floor(z/160);
    if(!batches.has(id)) batches.set(id,new Batch());
    return batches.get(id);
  };
  if(w.index>=3)venue(batch(0,0),badges,w);
  for(const o of w.obstacles) {
    const b=batch(o.x,o.z);
    if(w.index>=3&&prop(b,badges,w,o,rand))continue;
    if(o.type==='fir') fir(b,w,o.x,o.z,o.h,rand);
    else mesas(b,w,rand,o);
  }
  // Landmarks stay on the horizon. Cull small roadside details beyond the riding area.
  const landmarks=Array.from(batches.values())
  batches.clear()
  for(let i=0;i<(w.index===3?0:w.index===4?880:1900);i++) {
    const x=rand()*906-453,z=rand()*906-453;
    if((w.index===4&&x>350)||w.spots[0].contains(x,z) || w.roadDistance(x,z)<14 || w.ramps.some(p=>{
      const dx=x-p.x,dz=z-p.z,offset=dx*p.sin-dz*p.cos;
      return offset>-p.run-10 && offset<19 && Math.abs(dx*p.cos+dz*p.sin)<p.width+1;
    })) continue;
    const b=batch(x,z);
    if(i%5===0) shadows.push([x,z,w.index?2:3.5,w.index?.78:.7]);
    else shadows.push([x,z,.9,1.35]);
    if(w.index===4)brush(b,w,rand,x,z,.5+rand());
    else if(i%5===0) {
      if(w.index) fir(b,w,x,z,1.2+rand()*1.5,rand);
      else cactus(b,w,x,z,2+rand()*3,rand);
    } else if(i%3===0) brush(b,w,rand,x,z,.55+rand());
    else b.tube(x,w.height(x,z)-.42,z,.86+rand(),.64+rand()*.75,w.index?'#879087':'#c87545',5,.56);
  }
  for(let i=0;i<w.route.length;i++){
    const p=w.route[i];
    const g=w.at(p.s+22),curvature=sin(g.yaw-p.yaw);
    if(i%4===0 && Math.abs(curvature)>.26) arrows(badges,w,p,Math.sign(curvature));
    if(w.index===3)continue;
    for(let j=0;j<3;j++) {
      const side=(j%2===1?-1:1)*(i%2===0?-1:1),d=(12.6+rand()*8)*side;
      const x=p.x+cos(p.yaw)*d,z=p.z+sin(p.yaw)*d;
      const b=batch(x,z);
      shadows.push([x,z,j===1?.5:1,.95]);
      if(w.index===4)brush(b,w,rand,x,z,.34+rand()*.63);
      else if(i%8===0 && !j && Math.hypot(x,z)>32) {
        if(w.index) fir(b,w,x,z,1.9+rand()*.9,rand);
        else cactus(b,w,x,z,2.8+rand()*2,rand);
      } else if(j===1) brush(b,w,rand,x,z,.34+rand()*.63);
      else b.tube(x,w.height(x,z)-.27,z,.3+rand()*.68,.4+rand()*.42,w.index?'#95927b':'#d18a59',5,.29);
    }
  }
  for(const p of w.ramps) if(w.roadDistance(p.x,p.z)>20) {
    for(const s of [-1,1]) {
      const x=p.x+s*p.cos*(p.width+1),z=p.z+s*p.sin*(p.width+1),y=w.height(x,z);
      badges.tube(x,y-2,z,.14,7.9,ink,4);
      badges.tri([x,y+5.9,z],[x+s*3*p.cos,y+5.1,z+s*3*p.sin],[x,y+4.3,z],lime);
    }
  }
  for(let i=0;i<w.gates.length;i++) flags(badges,w,w.gates[i],i===0);
  clearingFlags(badges,w);
  startLine(badges,w,scene);
  perimeter(badges,w);
  const range={value:0};
  const mat=clearSightline(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),range);
  badges.build(scene,clearSightline(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),range));
  for(const b of landmarks)b.build(scene,mat)
  for(const b of batches.values()){
    const mesh=b.build(scene,mat)
    mesh.geometry.computeBoundingSphere()
    detail.push(mesh)
  }
  const lod=terrain(scene,w,randomStream(441),shadows);
  const marker=nextGateMarker(scene);
  return {update(x,z,nextGate=-1,camera=null){
    range.value=camera?Math.hypot(camera.x-x,camera.z-z)+1.14:0;
    horizon.position.set(x,0,z);
    lod(x,z);
    for(const mesh of detail){
      const {center,radius}=mesh.geometry.boundingSphere
      mesh.visible=(center.x-x)**2+(center.z-z)**2 < (radius+160)**2
    }
    const p=w.gates[nextGate];
    marker.visible=!!p;
    if(p){
      marker.position.set(p.x,w.height(p.x,p.z),p.z);
      marker.rotation.y=-p.yaw;
    }
  }};
}

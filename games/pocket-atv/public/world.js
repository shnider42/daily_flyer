import {circuits,buildCircuit} from './circuits.js'
import {backcountry} from './backcountry.js'
import {createYard} from './yard.js'
// Shared by simulation, minimap, server and renderer. All lengths in metres.
export const tracks = [
  {name: 'Red Mesa', region: 'Arizona'},
  {name: 'Timberline', region: 'Colorado'},
  {name: 'Train Yard', region: 'Open range', open:true},
  ...circuits.map(({name,region})=>({name,region}))
];

const controls = [
  [[0,0],[0,-85],[0,-174],[34,-244],[115,-268],[192,-221],[225,-116],
   [301,-57],[323,34],[246,94],[158,84],[106,133],[117,229],[63,301],
   [-50,314],[-158,279],[-219,223],[-202,139],[-253,85],[-325,40],
   [-327,-59],[-258,-139],[-181,-136],[-133,-57],[-118,45],[-70,112],
   [-14,94],[0,52]],
  [[0,0],[0,-72],[0,-149],[-48,-205],[-135,-202],[-211,-269],[-295,-225],
   [-329,-126],[-258,-58],[-180,-48],[-154,21],[-224,81],[-282,176],
   [-234,269],[-146,330],[-76,305],[12,235],[105,244],[212,297],
   [298,229],[281,146],[232,42],[302,-48],[321,-155],[260,-242],
   [171,-276],[106,-193],[133,-83],[173,29],[128,111],[52,142],[0,77]]
];

export function randomStream(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
}

const tau = Math.PI * 2;
const sat = t => Math.min(1, Math.max(0, t));
function ease(n) { const t = sat(n); return t*t*(3-2*t); }

function spline(points) {
  const route = [];
  let length = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[(i-1+points.length)%points.length], b = points[i],
          c = points[(i+1)%points.length], d = points[(i+2)%points.length];
    const steps = Math.ceil(Math.hypot(b[0]-c[0], b[1]-c[1])/5);
    for (let k = 0; k < steps; k++) {
      const t = k/steps;
      const p = b.map((v,j) => v + t*.5*(c[j]-a[j] + t*(2*a[j]-5*v+4*c[j]-d[j] +
                                     t*(-a[j]+3*v-3*c[j]+d[j]))));
      const last = route.at(-1);
      if (last) length += Math.hypot(last.x-p[0],last.z-p[1]);
      route.push({x:p[0], z:p[1], s:length});
    }
  }
  length += Math.hypot(route.at(-1).x,route.at(-1).z);
  route.forEach((p,i) => {
    const prev = route[(i-1+route.length)%route.length], next = route[(i+1)%route.length];
    p.yaw = Math.atan2(next.x-prev.x,prev.z-next.z);
    p.dx = next.x-p.x; p.dz = next.z-p.z;
    p.il = 1/(p.dx*p.dx+p.dz*p.dz);
  });
  return {length, route};
}

// Tile lookups keep the number of narrow-phase tests independent of route length.
function buckets(objects, range) {
  const store = new Map(), size = 32;
  const key = (x,z) => x + z*128;
  for (const obj of objects) {
    for (let x = Math.floor((obj.x-range)/size); x <= (obj.x+range)/size; x++)
      for (let z = Math.floor((obj.z-range)/size); z <= (obj.z+range)/size; z++) {
        const n = key(x,z);
        if (!store.has(n)) store.set(n, []);
        store.get(n).push(obj);
      }
  }
  const empty = [];
  return (x,z) => store.get(key(Math.floor(x/size), Math.floor(z/size))) || empty;
}

export function rideMode(index,mode){
  return tracks[index]?.open&&mode==='race'?'free':mode
}
export function isRace(index,mode){
  return !tracks[index]?.open && (mode==='race'||mode==='chaos')
}
export function createWorld(index = 0) {
  if(index===2)return Object.assign(createYard(),{open:true})
  index = Number.isInteger(index)&&tracks[index]?index:0;
  const {length, route} = spline(index>=3?circuits[index-3].path:controls[index]);
  const limit = 440, random = randomStream(index ? 43207 : 8809);
  function at(s) {
    const pos = ((s%length)+length)%length;
    let lo = 0, hi = route.length;
    while (hi-lo > 1) {
      const mid = (lo+hi)>>1;
      if (route[mid].s <= pos) lo = mid;
      else hi = mid;
    }
    const a = route[lo], b = route[hi%route.length], t = (pos-a.s)/((b.s || length)-a.s);
    const d = b.yaw-a.yaw;
    return {x:a.x+t*a.dx, z:a.z+t*a.dz, yaw:a.yaw+Math.atan2(Math.sin(d),Math.cos(d))*t, s:pos};
  }
  const nearby = buckets(route, 41);
  function roadDistance(x,z) {
    let best = 1e6;
    for (const p of nearby(x,z)) {
      const dx = x-p.x, dz = z-p.z, t = sat((p.dx*dx + p.dz*dz)*p.il);
      const rx = dx-p.dx*t, rz = dz-p.dz*t;
      best = Math.min(best,rx*rx+rz*rz);
    }
    return Math.sqrt(best);
  }
  const gates = Array.from({length:34}, (_,i) => at(i*length/34));
  gates[0].yaw = 0;
  if(index>=3)return buildCircuit({index,gates,limit,length,route,at,roadDistance},randomStream(819*index),buckets);
  const spot=backcountry(index);
  const ramps = [];
  function ramp(x,z,yaw,h,run=20,width=11) {
    ramps.push({x,z,yaw,h,run,width, sin: Math.sin(yaw), cos: Math.cos(yaw)});
  }
  ramp(0, -76, 0, 4.3);
  const kickers = index ? [4,7,11,14,17,21,24,28,31] : [4,6,10,13,16,20,23,27,30];
  kickers.forEach((i,j) => {
    const p = at(length*i/34 - 23);
    ramp(p.x,p.z,p.yaw,[3.8,5,3.2,4.6,3.8,5.2,4.6,4.2,3.6][j]);
  });
  // Freeride lines: large bidirectional jumps at the edges and inside the loop.
  const extras = index ?
    [[-83,-84,0],[-111,165,-.47],[103,193,1.5],[88,0,.38],[224,-95,-2.6]] :
    [[84,-92,.12],[177,-37,1.0],[164,-155,-1.45],[-129,195,-2.6],[-69,-118,.12],[4,196,1.6]];
  for (const [x,z,yaw] of extras) ramp(x,z,yaw,8,29,12);
  for (let i=0;i<4;i++) {
    const s = Math.sin(i*tau/4), c = Math.cos(i*tau/4);
    ramp(384*s,-384*c,i*tau/4,12,34,20);
    ramp(384*s+175*c,-384*c+175*s,i*tau/4+Math.PI/2,8.5,28,12);
  }
  const nearRamp = buckets(ramps, 52);
  function height(x,z) {
    const env = ease((Math.sqrt(x*x+z*z)-58)/130);
    const {sin, cos} = Math;
    const broad = index ? 14*sin(.011*x-.003*z)*cos(.009*z)+9.5*sin(.012*z+.004*x)+
      4.5*sin(.023*x-.02*z) :
      6.5*sin(.013*x+.005*z)*cos(.014*z)+4*sin(.022*z+.012*x)+3*sin(.028*x-.02*z);
    let y = broad*env + (.28+.72*env)*(.94*cos(.043*x+.03*z)-.94*cos(.045*z)+
                             .42*sin(.12*x-.075*z)*sin(.074*x+.049*z));
    for (const p of nearRamp(x,z)) {
      const dx=x-p.x, dz=z-p.z, along=dx*p.sin-dz*p.cos;
      if (along < -p.run || along > 19) continue;
      const side = Math.abs(dx*p.cos+dz*p.sin);
      if (side > p.width+10) continue;
      const profile = along < 0 ? (1+along/p.run)**2 : 1-ease(along/19);
      y += p.h * profile * (1-ease((side-p.width)/10));
    }
    return spot.terrain(x,z,y);
  }
  const mud = (index ? [3,9,12,18,22,26] : [8,19,25]).map((g,i) => ({
    ...at(length*g/34+17), r: 5+i%3, half: 12+i%2*5, shift:i%2 ? -4.7 : 5.1
  }));
  function surface(x,z) {
    for (const p of mud) {
      if (Math.abs(p.x-x)>24 || Math.abs(p.z-z)>24) continue;
      const dx = x-p.x, dz = z-p.z;
      const u = (dx*Math.cos(p.yaw)+dz*Math.sin(p.yaw)-p.shift)/p.r,
            v = (dx*Math.sin(p.yaw)-dz*Math.cos(p.yaw))/p.half;
      if (u*u+v*v<1) return 'mud';
    }
    return roadDistance(x,z) <= 9.6 ? 'dirt' : index ? 'grass' : 'sand';
  }
  // Landmarks that block motion share geometry bounds with the collision map.
  const obstacles = [];
  function add(x,z,r,type,h) {
    if (roadDistance(x,z)<r+16 || Math.hypot(x,z)<60 ||
        nearRamp(x,z).some(p=>Math.hypot(x-p.x,z-p.z)<r+38) ||
        obstacles.some(o=>(x-o.x)**2+(z-o.z)**2<(o.r+r+1.5)**2)) return;
    obstacles.push({x,z,r,type,h});
  }
  if (!index) {
    for (const [x,z,r,h] of [[-62,-104,16,43],[62,-153,26,68],[97,-158,11,46],[-121,-212,24,74],[-155,-202,13,49],[42,75,15,48]]) {
      add(x,z,r,'mesa',h);
    }
  }
  for (let i=0;i<85;i++) {
    const x=random()*818-409, z=random()*818-409, r=10+random()*18;
    add(x,z,r,index ? 'bluff':'mesa',r*(1.1+random()*1.8));
  }
  for (let i=0;i<(index?430:140);i++) {
    const x=random()*846-423, z=random()*846-423;
    if (index && random()<.65) add(x,z,.56,'fir',9+random()*11);
    else add(x,z,1.45+random()*3.7,'rock',2+random()*4.8);
  }
  // Mature trees always have a physical trunk. Smaller saplings are soft scenery.
  if(index) {
    for(let i=0;i<420;i++) {
      let x=random()*862-431,z=random()*862-431;
      if(i%3===0) {
        const p=at(random()*length),d=(17+random()*16)*(i%2?-1:1);
        x=p.x+d*Math.cos(p.yaw); z=p.z+d*Math.sin(p.yaw);
      }
      const h=6+random()*10;
      add(x,z,h*.042,'fir',h);
    }
  }
  return {index, height, surface, spots:[spot], obstacles:spot.clear(obstacles), gates, limit, length, route, ramps, mud, at, roadDistance};
}

// The eight optional goals sit on the natural arc of jumps off the circuit.
// They can be cleared in any order, even when approaching from the far side.
export function makeRings(w){
  if(w.open)return []
  const extras=w.ramps.filter(r=>r.h>=8)
  const perimeter=extras.slice(-8)
  return (w.ringRamps||[...extras.slice(0,5),perimeter[0],perimeter[2],perimeter[4]]).map(r=>({
    x:r.x+r.sin*9,z:r.z-r.cos*9,y:w.height(r.x,r.z)+5.2,yaw:r.yaw,found:false
  }))
}
export function throughRing(s,r){
  if(!s.air||r.found||s.crash)return false
  const a=s.x-r.x,b=s.z-r.z,dx=Math.cos(r.yaw)*a+Math.sin(r.yaw)*b,dy=s.y+.95-r.y
  return Math.abs(Math.sin(r.yaw)*a-Math.cos(r.yaw)*b)<.98 && dx*dx+dy*dy<16
}

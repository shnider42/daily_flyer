import assert from 'node:assert/strict';
import {tracks} from '../public/tracks.js';

const [lime,laguna,daytona,glen,gp]=tracks;
const station=(track,number)=>track.turns.find(t=>t.number===String(number)).s;
const slope=(track,s)=>(track.at(s+1).y-track.at(s-1).y)/2;
const compass=(track,s)=>track.at(s).curve>0?'R':'L';
const near=(value,expected,delta)=>assert(Math.abs(value-expected)<delta,expected+' expected, got '+value);

function checkTrack(track,miles,sequence,vertical){
 assert.equal(track.revision,2);
 near(track.length,miles*1609.344,.5);
 const heights=track.points.map(p=>p.y);
 near(Math.max(...heights)-Math.min(...heights),vertical,.1);
 assert.equal(track.turns.map(turn=>compass(track,turn.s)).join(''),sequence);
 for(let i=0;i<track.length;i++){
  const a=track.at(i),b=track.at(i+1);
  near(Math.hypot(a.x-b.x,a.z-b.z),1,.001);
  assert(Math.abs(b.y-a.y)<.19 && Math.abs(track.at(i-1).y+b.y-2*a.y)<.006);
  assert(Math.abs(a.bank-b.bank)<.006);
  // Inner edge of a tight hairpin must still follow increasing race distance.
  assert(Math.abs(a.curve)*(track.width*.5+4.5)<.8);
  assert(Number.isFinite(a.heading));
 }
 assert.deepEqual(track.at(-.5),track.at(track.length-.5));
}

checkTrack(laguna,2.238,'LLRRLLRLRLRL',54.86);
const entry=station(laguna,8)-28;
near(laguna.at(entry).y-laguna.at(entry+137).y,17.98,.1);
near(laguna.at(entry).y-laguna.at(station(laguna,9)).y,33.22,.1);
near(slope(laguna,station(laguna,8)),-.12,.004);
near(slope(laguna,station(laguna,'8A')),-.18,.004);
for(const [turn,radius] of [[2,39],[3,44],[4,61],[5,52],[8,23],[9,80],[10,46]]){
 near(Math.abs(1/laguna.at(station(laguna,turn)).curve),radius,3);
}

checkTrack(glen,2.45,'RRLRRRLR',37.8);
assert(glen.at(0).y>glen.at(station(glen,1)).y);
assert(glen.at(station(glen,4)).y-glen.at(station(glen,2)).y>18);
const bus=station(glen,'IL');
assert.equal([0,50,139,197].map(d=>compass(glen,bus+d)).join(''),'RLLR');
near(Math.atan(glen.at(station(glen,5)).bank)*180/Math.PI,-10,.01);

checkTrack(lime,1.5,'RRLRRRR',16.2);
assert(slope(lime,station(lime,5)+50)>.15);
assert(slope(lime,station(lime,7)-100)<-.11);
assert(lime.at(1591).y>lime.at(1660).y);
assert(lime.at(1998).y<lime.at(2040).y);

checkTrack(daytona,2.5,'LLLLL',6.31);
const bankAngle=s=>Math.atan(daytona.at(s).bank)*180/Math.PI;
near(bankAngle(0),18,.01);
near(bankAngle(daytona.length/2),3,.01);
for(const n of [1,2,3,4]){
 const s=station(daytona,n);
 near(bankAngle(s),31,.01);
 near(-1/daytona.at(s).curve,320,1);
}
for(const p of daytona.points){
 assert(p.curve<.00001);
 near(p.y-p.bank*(daytona.width/2+4.5),0,.0001);
}

checkTrack(gp,3.4,'RRLRRRLRRLLR',42.98);
assert.equal(gp.length-glen.length,1529);
assert.deepEqual(gp.turns.slice(0,6),glen.turns.slice(0,6));
assert.deepEqual([0,50,139,197].map(d=>compass(gp,bus+d)).join(''),'RLLR');
assert(slope(gp,station(gp,6))<-.06);
assert(slope(gp,station(gp,7))>.05);
assert(gp.at(station(gp,7)).y+14<gp.at(station(gp,8)).y);
assert(gp.at(station(gp,9)).bank<0);
// Each map is centred independently. After aligning their start positions,
// shared approach and exit geometry must agree to within a tyre's width.
const dx=gp.at(0).x-glen.at(0).x,dz=gp.at(0).z-glen.at(0).z;
for(let s=-600;s<=2750;s+=5){
 const a=glen.at(s),b=gp.at(s);
 near(Math.hypot(a.x+dx-b.x,a.z+dz-b.z),0,.25);
 near(b.y-a.y,5.18,.07);
}
console.log('Five track layouts, handedness, banking, elevations and Boot alignment passed.');

import assert from 'node:assert/strict';
import {tracks} from '../public/tracks.js';

const laguna=tracks[1],glen=tracks[3];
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
console.log('Laguna Seca and Watkins Glen geometry, elevations, banking and corner directions passed.');

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh} from './life.js';
import {resumeTrip,validTrips,collect} from './trips.js';
import {parseSave} from './transfer.js';
test('trip progress survives returning home, a reload and the old save format',()=>{
  const save=parseSave(JSON.stringify(fresh()));
  const things=Array.from({length:30},(_,i)=>({i:i%5}));
  let a=resumeTrip(save,1,things);
  a.x=43;a.z=-21;
  assert.equal(collect(save,1,things[14]),true);
  assert.equal(collect(save,1,things[14]),false);
  assert.deepEqual(a.found,[14]);
  resumeTrip(save,0,things);
  assert.equal(things[14].found,false);
  const restored=parseSave(JSON.stringify(save));
  assert.deepEqual(resumeTrip(restored,1,things),a);
  assert.equal(things[14].found,true);
  for(const o of things)collect(restored,1,o);
  assert.deepEqual(resumeTrip(restored,1,things).found,[]);
  assert.ok(things.every(o=>!o.found));
  for(const entry of [{x:61,z:0,found:[]},{x:5,z:1,found:[1,1]},{x:0,z:0,found:[30]},{x:3,z:0,found:[-1]}]){
    const trips=[entry,null,null];
    assert.ok(!validTrips(trips));assert.throws(()=>parseSave(JSON.stringify({...save,trips})))
  }
})

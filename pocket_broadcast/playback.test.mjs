import test from 'node:test';
import assert from 'node:assert/strict';
import {FOLLOW,REPLAY,CATCHUP,playback,reconcile,recap} from './public/playback.js';
const plays=[{id:'a'},{id:'b'},{id:'c'}],game={state:'in',plays};
test('manual replay of even the latest play stays in replay until explicitly exited',()=>{
 for(const settled of [true,false]){
  const view=playback({mode:REPLAY,game,behind:0,settled});
  assert.equal(view.label,'Replay');
  assert.equal(view.back,'Go live');
 }
 assert.equal(reconcile(plays,'a',REPLAY).play.id,'a');
 assert.equal(playback({mode:REPLAY,game,behind:2}).detail,'2 plays behind');
 assert.equal(reconcile(plays,'a',FOLLOW).play.id,'c');
 assert.equal(playback({mode:FOLLOW,game,settled:true}).label,'Live');
});
test('an update never knocks a viewer out of a replay or a recap',()=>{
 for(const mode of [REPLAY,CATCHUP]){
  assert.deepEqual(reconcile(plays,'a',mode),{play:plays[0],mode});
  assert.equal(reconcile(plays,'gone',mode).mode,REPLAY);
  assert.ok(reconcile(plays,'gone',mode).withdrawn);
  assert.equal(playback({mode,game,stale:true}).label,'Replay');
 }
});
test('a delayed feed and a finished game have no live indicator',()=>{
 assert.equal(playback({mode:FOLLOW,game,stale:true}).label,'Saved');
 const final={...game,state:'post'};
 assert.equal(playback({mode:FOLLOW,game:final}).label,'Final');
 assert.equal(playback({mode:REPLAY,game:final}).back,'Back to final');
});
test('catch-up starts at the next play or replays the six most recent snaps',()=>{
 assert.equal(recap(9,10),4);
 assert.equal(recap(7,10),8);
 assert.equal(recap(2,3),0);
 assert.equal(recap(0,1),null);
});

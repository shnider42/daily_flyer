import assert from 'node:assert/strict';
import test from 'node:test';
import {Timeline, PLAY_MS, REVEAL_MS, SPEEDS} from './public/timeline.js';

test('all playback speeds reach the last play without skipping a snap',()=>{
 for(const speed of SPEEDS){
  const t=new Timeline(166);
  t.setSpeed(speed);
  assert.equal(t.remaining,Math.ceil(166*7.5/speed));
  t.playing=true;
  const seen=new Set();
  while(t.playing){
   if(t.revealed)seen.add(t.index);
   t.advance(100);
  }
  assert.equal(t.ended,true);
  assert.equal(t.index,165);
  assert.equal(seen.size,166);
  assert.equal(t.remaining,0);
 }
});
test('a rate change and pause leave the current frame intact',()=>{
 const t=new Timeline(8);
 t.playing=true;t.advance(2540);t.setSpeed(4);
 assert.equal(t.elapsed,2540);
 t.playing=false;t.advance(120000);
 assert.equal(t.elapsed,2540);
 t.playing=true;t.advance(250);
 assert.equal(t.elapsed,3540);
 t.jump(4);assert.equal(t.index,4);assert.equal(t.elapsed,0);
 t.setSpeed(NaN);assert.equal(t.rate,4);
});
test('before a result and after a rewind, no points from future plays are shown',()=>{
 const plays=[{awayScore:7,homeScore:0},{awayScore:7,homeScore:3}];
 const t=new Timeline(2);
 assert.deepEqual(t.scores(plays),{home:0,away:0});
 t.seek(REVEAL_MS);assert.deepEqual(t.scores(plays),{home:0,away:7});
 t.seek(PLAY_MS+1);assert.deepEqual(t.scores(plays),{home:0,away:7});
 t.seek(t.length);assert.deepEqual(t.scores(plays),{home:3,away:7});
 t.seek(100);assert.deepEqual(t.scores(plays),{home:0,away:0});
});

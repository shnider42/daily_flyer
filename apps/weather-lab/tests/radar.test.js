'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Radar=require('../public/radar.js');

const now=Date.parse('2026-12-24T00:01:00Z');
const frame=minutes=>({time:now/1000+minutes*60,path:'/v2/radar/d27a4d979a3b'});
const pack=(...past)=>({
  host:'https://tilecache.rainviewer.com',
  radar:{past,nowcast:[frame(10)]}
});

test('radar uses only actual, unique past frames, ordered by provider timestamp',()=>{
  const b={...frame(-1),path:'/v2/radar/different-id'};
  const {frames}=Radar.parse(pack(frame(-1),frame(-111),frame(-10),frame(20),frame(-240),b),now);
  assert.deepEqual(frames.map(f=>f.at),[-111,-10,-1].map(m=>now+m*60000));
  assert.equal(frames[2].url,'https://tilecache.rainviewer.com/v2/radar/different-id');
});

test('stale, empty, future and malformed radar manifests cannot be played',()=>{
  for(const data of [null,pack(),pack(frame(-365)),pack(frame(10)),pack(null),pack({...frame(-1),path:'/v2/radar/../../'}),
      {...pack(frame(-10)),host:'https://tilecache.rainviewer.com.example.com'},
      {...pack(frame(-10)),host:'http://example.com'}]){
    assert.throws(()=>Radar.parse(data,now));
  }
});

test('radar caps the rolling window and respects the selected location’s time zone',()=>{
  const {frames}=Radar.parse(pack(...Array.from({length:25},(_,i)=>frame(-i*10-1))),now);
  assert.equal(frames.length,13);
  assert.equal(frames[0].at,now-121*60000);
  assert.match(Radar.label(frames[12].at,'America/Chicago',true),/Wed.*6:00.*PM/);
  assert.match(Radar.label(frames[12].at,'Europe/Paris',true),/Thu.*1:00.*AM/);
});

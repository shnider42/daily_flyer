'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Planner=require('../public/planner.js');
const Notices=require('../public/notices.js');
const H=3600000;
const f={duration:2,chance:30,wind:15,daylight:true};
const forecast=()=>({hours:Array.from({length:12},(_,i)=>({at:H*i,wind:15,pop:30,precip:0,gust:20})),
  sun:[{rise:1.1*H,set:10.6*H}]});

test('windows fit whole hours within daylight, skip elapsed hours, and exclude missing values',()=>{
  const d=forecast();
  d.hours[5].wind=null;
  d.hours[8].pop=undefined;
  assert.deepEqual(Planner.windows(d,f,0),[{start:2*H,end:5*H,index:2},{start:6*H,end:8*H,index:6}]);
  assert.deepEqual(Planner.windows(d,f,3.5*H),[{start:6*H,end:8*H,index:6}]);
  d.sun=[];
  assert.deepEqual(Planner.windows(d,f,0),[]);
});
test('windows require consecutive time and respect both thresholds',()=>{
  const d=forecast();
  d.hours.splice(3,1);
  d.hours[3].pop=60;
  d.hours[7].wind=20;
  assert.deepEqual(Planner.windows(d,{...f,daylight:false},H/2),[
    {start:H,end:3*H,index:1},{start:5*H,end:8*H,index:4},{start:9*H,end:12*H,index:8}]);
});
test('first wet interval is independent of the peak probability, trace and missing data',()=>{
  const d=forecast();
  d.hours[1].precip=.005;
  d.hours[2].precip=.01;
  d.hours[5].pop=99;
  d.hours[6].gust=40;
  const a=Planner.summaries(d.hours);
  assert.equal(a.first.at,2*H);assert.equal(a.pop.at,5*H);assert.equal(a.gust.at,6*H);
  assert.equal(a.snow,null);
  assert.equal(Planner.summaries([{precip:null}]).wetKnown,false);
});
const alert=(props={})=>({id:'one',properties:{
  status:'Actual',messageType:'Alert',event:'Example',severity:'Minor',
  effective:new Date(H).toISOString(),expires:new Date(3*H).toISOString(),...props}});
test('display only effective, unexpired, actual notices once and sort by severity',()=>{
  const a=alert(), b={...alert({severity:'Extreme',messageType:'Update'}),id:'two'};
  assert.deepEqual(Notices.current([a,a,b],2*H),[b.properties,a.properties]);
  for(const edit of [{messageType:'Cancel'},{status:'Test'},{status:'Exercise'},{ends:new Date(H).toISOString()},
    {effective:new Date(3*H).toISOString()},{expires:'invalid'}])
    assert.deepEqual(Notices.current([alert(edit)],2*H),[]);
  assert.deepEqual(Notices.current([a],3*H),[]);
});
test('failed or stale NWS request cannot indicate absence of alerts, and markup is escaped',()=>{
  const c={tz:'America/New_York',station:'KBOS',lat:42.36,lon:-71.0};
  assert.match(Notices.html(c,null,2*H),/unavailable/);
  assert.match(Notices.html(c,{at:H,features:[]},2*H),/unavailable/);
  const html=Notices.html(c,{at:2*H,features:[alert({description:'<script>alert(1)</script>'})]},2*H);
  assert.doesNotMatch(html,/<script>/);assert.match(html,/&lt;script&gt;/);
});

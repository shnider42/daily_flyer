import test from 'node:test';
import assert from 'node:assert/strict';
import {record,totals,nextLeg,clock} from '../public/tour.js';
import {stages,createRoad} from '../public/stages.js';

const fixture=(order,climb)=>({
  results:()=>order.map((id,i)=>({id,name:'Rider '+id,time:100+i/2})),
  riders:order.map(id=>({id,sprintTime:50-id,komTime:climb?80+id:null}))
});
test('time bonuses, sprints and climbs stay separate across stages',()=>{
  const stage1=record(fixture([0,2,1,3,4,5,6,7],false));
  const stage2=record(fixture([2,1,0,4,3,5,6,7],true));
  const tour=[stage1,stage2],gc=totals(tour);
  assert.equal(stage1[0].mountain,0);
  assert.equal(stage2[2].mountain,10);
  assert.equal(stage1[7].sprint,10);
  assert.equal(gc[0].id,2);
  assert.equal(gc[0].time,195.5);
  assert.equal(totals(tour,'sprint')[0].sprint,25);
  assert.equal(totals(tour,'mountain')[0].id,0);
  assert.equal(clock(gc[0].time),'3:15.5');
  assert.deepEqual(totals(JSON.parse(JSON.stringify(tour))),gc);
  assert.equal(nextLeg(tour),2);
  assert.equal(nextLeg(Array(6)),0);
});
test('all route samples have a consistent width and bounded corners and grades',()=>{
  for(const stage of stages){
    const road=createRoad(stage);
    for(let s=-20;s<=stage.length+20;s+=1.5){
      const a=road.at(s,5.4),b=road.at(s,-5.4);
      assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-10.8)<.001);
      assert.ok(Math.abs(a.curve)<.024&&Math.abs(a.grade)<.18);
    }
  }
});

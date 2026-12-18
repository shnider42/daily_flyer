import test from 'node:test';
import assert from 'node:assert/strict';
import { PARKS } from '../public/parks.mjs';
import { parkView, plateView, parkCamera } from '../public/park-views.mjs';
import { tagReach } from '../public/tag-motion.mjs';
import { paintDiamond } from '../public/diamond.mjs';
import { drawScoreboard } from '../public/scoreboards.mjs';
import { scoreboardRevision } from '../public/broadcast.mjs';
import { samplePlayerMotion } from '../public/renderer.mjs';

test('At bat preview stays on the live lens at every aspect ratio in every park',()=>{
  for(const id of Object.keys(PARKS))for(const aspect of [375/667,430/932,932/430,1280/720,1]){
    for(const time of [0,93]){
      assert.deepEqual(parkCamera(id,null,{menu:true,tourView:'plate'},aspect,time),plateView(aspect));
      for(const view of ['field','landmark','aerial']){
        const {look,eye,fov}=parkView(id,view,aspect,time);
        assert([...Object.values(eye),...Object.values(look),fov].every(Number.isFinite));
        assert(eye.y>0 && fov>=30 && fov<90);
      }
    }
  }
});

test('between-inning camera cannot take over a pitch, live play or replay',()=>{
  const camera=(phase,options={})=>parkCamera('yankee',{phase,half:'bottom'},options,1.7,38);
  assert.deepEqual(camera('half'),parkView('yankee','landmark',1.7,38));
  for(const phase of ['ready','windup','pitch','live','result','half']){
    assert.equal(camera(phase,{replay:{active:true}}),null);
    if(phase!=='half')assert.equal(camera(phase),null);
  }
});

test('chalk boxes are symmetric around home with two continuous foul lines',()=>{
  for(const park of Object.keys(PARKS)){
    const lines=[];
    paintDiamond(park,()=>{},()=>{},(...line)=>lines.push(line));
    const boxes=lines.filter(l=>l[4]===.058);
    assert.equal(boxes.length,8);
    for(const [a,b,c,d] of boxes)assert(boxes.some(([x,z,q,r])=>x===-a&&b===z&&q===-c&&r===d));
    const foul=lines.filter(l=>l[4]===.105);assert.equal(foul.length,2);
    for(const [a,b,c,d] of foul){
      assert(Math.abs(a)<1.59&&b===.915);
      assert(Math.abs(c)>40&&Math.abs(Math.abs(c)-d)<.03);
    }
  }
});

test('scoreboards follow the actual batter, counts, hits and extra innings',()=>{
  const state={inning:11,score:[4,3],hits:[11,7],lineScore:[[],[]],balls:3,strikes:2,outs:1,
    play:{batter:{id:55,name:'Pinch Hitter',number:28}}};
  const labels=[],lamps=[];
  const ctx={fillText(v,x,y){labels.push([v,x,y]);},fillRect(){},beginPath(){},arc(){},fill(){lamps.push(this.fillStyle);}};
  drawScoreboard(ctx,'shea',state);
  assert(labels.some(([s])=>s==='PINCH HITTER'));
  assert(labels.some(([s,x,y])=>s==='11'&&y===143));
  assert(labels.some(([s,x,y])=>s==='7'&&x>900&&y>240));
  assert.equal(lamps.filter(color=>['#85ff95','#ff685d','#ffd775'].includes(color)).length,6);
  const last=scoreboardRevision(state);
  state.hits[1]++;
  assert.notEqual(scoreboardRevision(state),last);
  labels.length=0;drawScoreboard(ctx,'fenway',state);
  assert(labels.some(([s])=>s.includes('BOSTON'))&&!labels.some(([s])=>s==='PINCH HITTER'));
});

test('glove meets the recorded point on a slide with the defender clear of the runner',()=>{
  const f={id:'2B',x:0,z:38.8,action:'tag',actionStartedAt:4,actionUntil:4.5,tagRunnerId:3,tagReadyAt:4.2};
  const state={phase:'live',time:4.1,runners:[{id:3,sliding:true,x:.25,z:38.55,targetBase:2,pathPosition:1.99}],
    closePlay:{type:'tag',tagAt:4.2,base:2,lane:1,fielderId:'2B',runnerId:3,point:{x:0,z:38.8}}};
  const mid=tagReach(state,f);
  assert(mid.weight>0&&mid.weight<1&&mid.low);
  state.time=4.2;
  const copy=JSON.stringify({state,f}),touch=tagReach(state,f);
  assert.equal(touch.weight,1);
  assert.deepEqual([touch.x,touch.y,touch.z],[0,.25,38.8]);
  assert(Math.hypot(touch.plantX,touch.plantZ)>.6);
  const pose=samplePlayerMotion(state,'fielder',{actor:f});
  assert(pose.leftHip<-pose.lean&&pose.rightHip<-pose.lean);
  assert.equal(JSON.stringify({state,f}),copy);
  assert.equal(tagReach({...state,time:4.55},f),null);
  assert.equal(tagReach({...state,closePlay:{...state.closePlay,type:'force'}},{...f,action:'receive'}),null);
});

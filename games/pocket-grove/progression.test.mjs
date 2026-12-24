import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fresh,loadGarden,care,raceFor,cheer,award} from './logic.js';
import {shape,lesson,equip,wildlife,regions,finishRings,goldTime} from './progression.js';
import {breed,swap} from './heritage.js';

function hatched(){
 const s=fresh();
 for(const p of s.pets)p.born=true;
 return s;
}
test('version 1.1 gardens keep their two pets, records, custom names, preferences and inventory',()=>{
 const legacy={version:1,berries:14,selected:1,music:false,elapsed:110,nextFruit:122,pets:[
  {name:'Autumn',x:1,z:4,born:true,bond:96,races:3,wins:2,best:11.51},
  {name:'Spring',x:-6,z:-1,born:true,swim:84,food:62}
 ]};
 const s=loadGarden(JSON.stringify(legacy));
 assert.equal(s.pets[0].name,'Autumn');
 assert.equal(s.pets[0].best,11.51);
 assert.equal(s.pets[s.selected].swim,84);
 assert.equal(s.berries,14);assert.equal(s.music,false);
 assert.equal(shape(s.pets[0]).focus,'bond');
 assert.equal(shape(s.pets[1]).focus,'swim');
 assert.deepEqual(loadGarden(JSON.stringify(s)),s);
});
test('all six encounters add permanent shared options, while the outfit stays with each pet',()=>{
 const s=hatched(),p=s.pets[0],other=structuredClone(s.pets[1]);
 assert.equal(equip(s,'squirrel'),false);
 assert.equal(lesson(s,'bunny'),undefined);
 const start=s.berries;
 for(const {wild} of regions)for(const id of wild){
  const {slot,stat}=wildlife[id],before=p[stat];
  assert.ok(lesson(s,id,true).first);
  assert.equal(p[stat],before+12);
  assert.ok(equip(s,id));assert.equal(p.parts[slot],id);
 }
 assert.equal(s.friends.length,6);
 assert.equal(s.berries,start);
 assert.deepEqual(s.pets[1],other);
 assert.equal(lesson(s,'bunny',true).first,false);
 assert.equal(s.friends.length,6);
 assert.equal(lesson(s,'squirrel').gain,7);
 assert.equal(s.berries,start-1);
 const outfit=structuredClone(p.parts);
 s.selected=1;equip(s,'bunny');equip(s,'duck');equip(s,'bunny');
 assert.deepEqual(s.pets[1].parts,{feet:'duck'});
 assert.deepEqual(p.parts,outfit);
 assert.deepEqual(loadGarden(JSON.stringify(s)),s);
 s.berries=0;assert.equal(lesson(s,'duck'),undefined);
});
test('the leading stat changes the visible growth, and care steers alignment and cheers',()=>{
 const s=hatched(),p=s.pets[0];
 assert.equal(shape(p).tier,0);
 lesson(s,'squirrel',true);
 assert.deepEqual(shape(p),{focus:'run',tier:1,alignment:'Balanced'});
 care(s,0,'ride');assert.equal(shape(p).alignment,'Bold');
 const previous=raceFor(s,0);previous.time=0;cheer(previous);
 for(let i=0;i<11;i++)care(s,0,'pet');
 assert.deepEqual(shape(p),{focus:'bond',tier:2,alignment:'Gentle'});
 const current=raceFor(s,0);current.time=0;cheer(current);
 assert.ok(current.rows[1].boost>previous.rows[1].boost);
 for(let i=0;i<10;i++)lesson(s,'otter',true);
 assert.equal(shape(p).focus,'swim');
 for(let i=0;i<10;i++)lesson(s,'squirrel',true);
 assert.equal(shape(p).focus,'run');
});
test('both competitions award only earned cosmetics, which stay unlocked for new generations',()=>{
 const s=hatched(),r=raceFor(s,0);
 assert.equal(equip(s,'ribbon'),false);
 award(s,r);assert.equal(s.prizes.length,0);
 r.rows.forEach((a,i)=>{a.dist=40;a.finish=i+15});
 r.done=true;award(s,r);
 assert.deepEqual(r.won,['ribbon']);
 assert.deepEqual(finishRings(s,goldTime+1).won,['goggles']);
 assert.deepEqual(finishRings(s,goldTime).won,['crown']);
 assert.deepEqual(finishRings(s,goldTime+1).won,[]);
 assert.equal(s.pets[0].ringBest,goldTime);
 s.pets.forEach(p=>p.bond=16);
 assert.ok(breed(s));swap(s,1,0);
 assert.equal(equip(s,'crown'),false);
 s.pets[1].born=true;assert.ok(equip(s,'crown'));
 assert.deepEqual(loadGarden(JSON.stringify(s)),s);
});
test('bad saves cannot introduce invalid outfits, stats, achievements or duplicate IDs',()=>{
 for(const patch of [{nature:7},{prize:'crown'},{parts:{feet:'bat'}},{ringBest:-3},{uid:1},{training:'jump'}]){
  const s=hatched();s.friends=['bat'];Object.assign(s.pets[0],patch);
  assert.throws(()=>loadGarden(JSON.stringify(s)));
 }
 for(const patch of [{prizes:['made-up']},{friends:['bat','bat']},{nextId:6}]){
  assert.throws(()=>loadGarden(JSON.stringify({...hatched(),...patch})));
 }
});
test('a full basket leaves rewards at zero without granting a second payout',()=>{
 const s=hatched(),r=raceFor(s,0);
 s.berries=20;
 r.done=true;r.rows.forEach((a,i)=>{a.dist=40;a.finish=12+i});
 award(s,r);assert.equal(r.reward,0);
 s.berries=17;award(s,r);assert.equal(s.berries,17);
 assert.equal(s.pets[0].races,1);
 assert.equal(finishRings(s,10).berries,3);assert.equal(s.berries,20);
});

import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {fresh,read,pet,tick,skills,animals,discover,teach,care,award,breed,ready,adopt,invite,relatives} from './life.js'
import {makeMeet} from './meet.js'
import {makeBud,makeKeeper,makeEgg} from './buds.js'
import {wild} from './wild.js'
test('egg care and play time',()=>{
 let s=fresh(),p=pet(s,1);assert.equal(care(s,p,'feed'),undefined);
 assert.equal(s.fruit,7);tick(s,50);assert.equal(s.fruit,8);assert.equal(p.food,64);
 care(s,p,'hatch');care(s,p,'feed');assert.equal(p.food,96);assert.equal(s.fruit,7);assert.equal(p.bond,14);
 assert.equal(care(s,p,'hatch'),undefined);assert.equal(p.bond,14);
})
test('all animals, earned lessons, repeat charge, wearable parts, growth',()=>{
 for(const a of animals){
  let s=fresh(),p=pet(s);
  assert.equal(teach(s,p,a.i),undefined);assert.equal(discover(s,a.i),true)
  assert.ok(teach(s,p,a.i));assert.equal(s.fruit,7);assert.equal(p.parts[a.slot],a.id);
  assert.equal(s.friends[a.id],0);teach(s,p,a.i);assert.equal(s.fruit,6);
  assert.equal(p.dominant,a.skill);assert.equal(p.stage,1);
  for(let n=0;n<4;n++)teach(s,p,a.i);
  assert.equal(p.stage,2);assert.equal(p.alignment,'moon');
  assert.equal(discover(s,a.i),false);teach(s,p,a.i);assert.equal(s.fruit,2);
  for(let n=0;n<17;n++)care(s,p,'pet');
  assert.equal(p.alignment,'sun');assert.equal(p.stage,2);assert.equal(p.bond,100)
  assert.deepEqual(read(JSON.stringify(s)),s)
 }
})
test('crosses retain two pigments and markings without inheriting equipped items',()=>{
 let s=fresh(),a=pet(s),b=pet(s,1);care(s,b,'hatch');
 assert.equal(breed(s,a,b),undefined);
 discover(s,0);teach(s,a,0);discover(s,4);teach(s,b,4);
 care(s,b,'pet');care(s,b,'feed');
 assert.ok(ready(a)&&ready(b));assert.equal(breed(s,a,b),undefined);
 let prize=award(s,a,0,1,10);assert.deepEqual(prize.items,['flower','bow','crown']);a.hat='crown';
 let egg=breed(s,a,b,()=>.82);assert.equal(egg.born,false);assert.equal(s.current,egg.uid);assert.equal(s.stars,4);
 assert.notEqual(egg.color,a.color);assert.notEqual(egg.color,b.color);
 assert.equal(egg.pattern,'stars');assert.deepEqual(egg.parts,{});assert.equal(egg.hat,null);assert.deepEqual(egg.parents,[0,1]);
 let sibling=breed(s,a,b,()=>.43);assert.ok(relatives(a,egg)&&relatives(sibling,egg));
 care(s,egg,'hatch');assert.deepEqual(read(JSON.stringify(s)),s);
 assert.equal(adopt(s),undefined);award(s,a,2,2,19);
 let newPet=adopt(s);assert.ok(!relatives(egg,newPet));assert.ok(s.team.includes(newPet.uid));
 for(let i=0;i<5;i++){award(s,a,1,1,11);adopt(s)}
 assert.equal(s.team.length,5);assert.ok(s.pets.length>5);
 invite(s,egg);assert.equal(pet(s),egg);assert.deepEqual(read(JSON.stringify(s)),s);
})
test('all races finish at phone and landscape ratios and award the correct prizes',()=>{
 for(let ratio of [.46,2.17])for(let i=0;i<3;i++){
  const s=fresh(),p=pet(s),cam=new T.PerspectiveCamera(46,ratio,.06,130),scene=new T.Scene();
  if(ratio>1)for(const k of skills)p.stats[k]=90;
  let race=makeMeet(scene,cam,p,i);
  assert.equal(race.cheer(),false);
  let r;
  for(let step=0;step<2450;step++){
   r=race.update(1/30);if(r.done)break;
   if(!r.countdown&&!r.boosting&&r.cheers&&r.progress<1)race.cheer();
  }
  assert.ok(r.done);assert.equal(r.cheers,0);assert.equal(r.results.length,4);assert.ok(r.results[r.rank-1].player);assert.ok(r.results.every(v=>v.time>0));
  assert.equal(r.time,r.results[r.rank-1].time);assert.equal(r.progress,1);
  let win=award(s,p,i,r.rank,r.time);assert.ok(win.stars>=2);assert.ok(s.hats.includes(['flower','cap','scarf'][i]));
  race.dispose();assert.equal(scene.children.length,0)
 }
})
test('character models remain valid during every action',()=>{
 const p=pet(fresh());
 for(const model of [makeBud(p),makeEgg(p),makeKeeper(),...animals.map(a=>wild(a.id))]){
  for(const action of ['idle','walk','run','swim','pet','eat','jump','fly','held','carry','sleep','cheer']){
   model.update(2.3,.04,action,.8);model.root.updateMatrixWorld(true);model.root.traverse(v=>assert.ok(v.matrixWorld.elements.every(Number.isFinite)))
  }
  model.dispose();
 }
})


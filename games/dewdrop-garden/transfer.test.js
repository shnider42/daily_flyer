import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,discover,teach,care,award,breed,adopt} from './life.js';
import {parseSave,replaceSave,saveKey,backupKey,maxBytes} from './transfer.js';

test('local transfers preserve names, mature friends, eggs, lessons, race results and all 32 pets',()=>{
 const s=fresh(),[a,b]=s.pets;
 care(s,b,'hatch');discover(s,0);teach(s,a,0);discover(s,4);teach(s,b,4);
 care(s,b,'pet');care(s,b,'feed');award(s,a,0,1,10.5);
 a.hat='crown';a.parts.ears=null;a.name='Pip 🌱';b.food=35.72;
 s.seconds=70.13;s.picked=[null,33.55];s.quality=.75;s.seen.push(1);
 assert.ok(breed(s,a,b,()=>.09));
 while(s.pets.length<32){award(s,b,1,1,12);adopt(s)}
 assert.deepEqual(parseSave(JSON.stringify(s)),s)
});
test('reject corrupt, incompatible and unsafe imports',()=>{
 for(const bad of ['','{}','null','0'.repeat(maxBytes+1)])assert.throws(()=>parseSave(bad));
 for(const change of [s=>s.v++,s=>s.pets[1].uid=0,s=>s.pets[0].stats.run=-2,s=>s.team.push(1),
  s=>s.hats.push('<img>'),s=>s.pets[1].parents=[7,8],s=>s.pets[0].pattern='<svg>',
  s=>s.friends=JSON.parse('{"__proto__":0}'),s=>s.pets[0].parts.tail='fox',s=>s.pets[0].best[2]='bad']){
  const s=fresh();change(s);assert.throws(()=>parseSave(JSON.stringify(s)))
 }
});
test('save replacement supports undo and leaves current progress intact on failure',()=>{
 const current=fresh(),next=fresh();next.stars=10;
 const data=new Map([[saveKey,JSON.stringify(current)]]);
 const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 assert.throws(()=>replaceSave(storage,current,{}));assert.equal(data.size,1);
 assert.throws(()=>replaceSave({...storage,setItem(k,v){if(k===saveKey)throw Error('Storage full');data.set(k,v)}},current,next));
 assert.equal(data.size,1);
 assert.deepEqual(parseSave(data.get(saveKey)),current);
 replaceSave(storage,current,next);
 assert.deepEqual(parseSave(data.get(saveKey)),next);
 replaceSave(storage,next,parseSave(data.get(backupKey)));
 assert.deepEqual(parseSave(data.get(saveKey)),current);
 assert.deepEqual(parseSave(data.get(backupKey)),next)
});

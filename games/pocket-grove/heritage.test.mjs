import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,loadGarden} from './logic.js';
import {breed,breedBlock,founder,guestMate,swap,validHeritage} from './heritage.js';

function ready() {
 const s = fresh();
 for (const p of s.pets) Object.assign(p,{born:true,bond:15});
 return s;
}
const first = () => 0, second = () => .99;

test('the nursery declines locked pairs without consuming berries or changing the roster', () => {
 for (const invalid of [
  s => s.pets[0].born = false, s => s.pets[1].bond = 14, s => s.berries = 3
 ]) {
  const s = ready();
  invalid(s);
  const before = structuredClone(s);
  assert.ok(breedBlock(s));
  assert.equal(breed(s),null);
  assert.deepEqual(s,before);
 }
 const s = ready();
 assert.ok(breedBlock(s,true));
 assert.equal(breed(s,first,true),null);
 assert.equal(breedBlock(s),'');
});

test('offspring inherit pigments and markings separately, and start with a clean slate', () => {
 const s = ready(), berries = s.berries;
 Object.assign(s.pets[0],{name:'Mochi',wins:12,races:20,run:99,nature:5,parts:{ears:'bat'},prize:'crown'});
 const parents = structuredClone(s.pets);
 const lilac = breed(s,first), sunset = breed(s,second);
 assert.equal(s.berries,berries-8);
 assert.equal(s.nextId,4);
 assert.deepEqual(s.reserve,[lilac,sunset]);
 assert.deepEqual(s.pets,parents);
 assert.equal(new Set([...s.pets,...s.reserve].map(p=>p.name)).size,4);
 assert.deepEqual(lilac.genes.color,[0,1]);
 assert.deepEqual(sunset.genes.color,[4,5]);
 assert.deepEqual([lilac.color,lilac.pattern,lilac.skill],[2,'plain','run']);
 assert.deepEqual([sunset.color,sunset.pattern,sunset.skill],[6,'stars','swim']);
 assert.ok(lilac.run > lilac.swim && sunset.swim > sunset.run);
 for (const egg of s.reserve) {
  assert.ok(validHeritage(egg));
  assert.equal(egg.generation,2);
  assert.deepEqual(egg.parents,[0,1]);
  assert.deepEqual(egg.parentNames,['Mochi','Dew']);
  assert.equal(egg.born,false);
  assert.deepEqual([egg.races,egg.wins,egg.bond,egg.nature,egg.prize,egg.parts],[0,0,5,0,null,{}]);
 }
});

test('trading eggs keeps both parents available, and close relatives cannot pair', () => {
 const s = ready();
 const parents = [...s.pets];
 const firstEgg = breed(s,first), otherEgg = breed(s,second);
 const before = structuredClone(s);
 assert.equal(swap(s,1,-1),false);
 assert.equal(swap(s,2,1),false);
 assert.deepEqual(s,before);
 s.berries = 8;
 assert.ok(swap(s,1,0));
 assert.deepEqual([s.selected,firstEgg.x,firstEgg.z],[1,1,3.2]);
 assert.equal(s.reserve[0],parents[1]);
 Object.assign(firstEgg,{born:true,bond:15});
 assert.match(breedBlock(s),/relatives/);
 assert.equal(breed(s),null);
 assert.ok(swap(s,0,1));
 Object.assign(otherEgg,{born:true,bond:15});
 assert.match(breedBlock(s),/relatives/);
 assert.equal(breed(s),null);
 assert.equal(s.berries,8);
 assert.deepEqual(s.reserve,parents.reverse());
});

test('guest crosses recombine inherited alleles, rotate partners, and survive reloading', () => {
 const s = ready();
 let child = breed(s,first);
 const guestIds = new Set();
 for (let i=0; i<9; i++) {
  assert.ok(swap(s,i%2,s.reserve.length-1));
  Object.assign(child,{born:true,bond:15});
  s.berries = 4;
  const guest = guestMate(s), parent = child;
  assert.ok(!parent.parents.includes(guest.uid));
  guestIds.add(guest.uid);
  assert.equal(breedBlock(s,true),'');
  child = breed(s,second,true);
  assert.deepEqual(child.parents,[parent.uid,guest.uid]);
  assert.equal(child.generation,parent.generation+1);
  for (const key of ['color','pattern','affinity']) {
   assert.deepEqual(child.genes[key],[parent.genes[key][1],guest.genes[key][1]]);
  }
  assert.ok(validHeritage(child));
  assert.deepEqual(loadGarden(JSON.stringify(s)),s);
 }
 assert.equal(guestIds.size,3);
});

test('validation rejects broken alleles, impossible parent references and invalid appearances', () => {
 const egg = breed(ready(),first);
 assert.ok(validHeritage(founder(0)) && validHeritage(founder(1)));
 for (const fields of [
  {genes:null},{genes:{...egg.genes,color:[8,1]}},{genes:{...egg.genes,pattern:['spots']}},
  {parents:[1,1]},{parents:[2,0]},{parents:[1,-5]},{parentNames:['Pip']},
  {color:-1},{species:2},{pattern:'bad'},{skill:'bad'},{generation:3},{uid:0}
 ]) assert.equal(validHeritage({...egg,...fields}),false);
});

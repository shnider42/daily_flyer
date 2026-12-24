import test from 'node:test';
import assert from 'node:assert/strict';
import {makePet, makeEgg} from './pets.js';

const patterns=['plain','spots','stripes','blaze','stars'];
const parts=[
 {},
 {ears:'bunny', tail:'otter', feet:'frog'},
 {ears:'bat', tail:'squirrel', feet:'duck'}
];
function geometry(root){
 const out=[];
 root.traverse(node=>{if(node.isMesh)out.push(node.geometry)});
 return out;
}
function check(g){
 for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
 assert.ok(g.index.array.every(n=>n<g.attributes.position.count));
}
test('paint, accessories and stat growth share the base model draw budget',()=>{
 for(let color=0;color<8;color++){
  geometry(makeEgg(color)).forEach(check);
  const species=color%2,base=makePet(species),count=geometry(base.root).length;
  base.dispose();
  for(let j=0;j<patterns.length;j++){
   const k=(color+j)%3;
   const look={color,species,pattern:patterns[j],parts:parts[k],
    prize:[null,'ribbon','goggles','crown'][(color+j)%4],
    alignment:['Balanced','Bold','Gentle'][k],
    focus:['run','swim','bond'][j%3],tier:1+(j+color)%2};
   const m=makePet(1-species,look),geos=geometry(m.root);
   assert.equal(geos.length,count);
   geos.forEach(check);
   for(const pose of ['run','swim','happy','ride','sleep']){
    m.update(1.2,.1,pose,.87,.81);
    m.root.updateMatrixWorld();
    m.root.traverse(node=>assert.ok(node.matrixWorld.elements.every(Number.isFinite)));
   }
   let disposed=0;
   for(const g of geos)g.addEventListener('dispose',()=>disposed++);
   m.dispose();
   assert.equal(disposed,count);
  }
 }
});
test('inherited pattern and training tier change the model independently of color',()=>{
 const size=look=>{
  const m=makePet(0,look);
  const n=geometry(m.root).reduce((sum,g)=>sum+g.attributes.position.count,0);
  m.dispose();
  return n;
 };
 assert.equal(new Set(patterns.map(pattern=>size({pattern}))).size,patterns.length);
 for(const focus of ['run','swim','bond']){
  assert.ok(size({focus,tier:1})>size({}));
  assert.ok(size({focus,tier:2})>size({focus,tier:1}));
 }
});

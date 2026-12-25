'use strict'
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const test=require('node:test'),assert=require('node:assert/strict')
const sources=['room.js','engine.js'].map(p=>fs.readFileSync(path.join(__dirname,'../apps/pocket-indoor-football',p),'utf8'))
const L=vm.runInNewContext(sources.join('\n;')+';let seed=19;Math.random=()=>((seed=seed*16807%2147483647)/2147483647);League')
const idle={x:0,y:0},dt=1/120
function run(s,controller=()=>idle) {
 L.snap(s)
 for(let n=0;s.phase==='live'&&n<1300;n++){
   const v=controller(s,n)
   L.tick(s,[v,idle],dt)
   assert(s.kids.every(p=>L.free(p)))
 }
 assert.notEqual(s.phase,'live')
}
test('Every spot between the goal lines can start a drive and accept a legal pass target',()=>{
 for(let side=0;side<2;side++)for(let x=82;x<=478;x++)for(let i=0;i<3;i++){
   let s=L.session()
   s.side=side;s.spot=x;L.setup(s);L.play(s,i)
   for(let p of s.kids)assert(L.free(p))
   for(let k=1;k<=2;k++)for(let y=65;y<250;y+=15)assert(L.free(L.receiveSpot(s,k,{x:x+(side?-1:1)*200,y})))
 }
})
test('A throw into the upper corner wins The Catch',()=>{
 let s=L.session(2);s.aimPoint={x:514,y:118};run(s)
 assert.equal(s.score[0],14);assert.equal(s.lastTag,'td');assert.equal(s.phase,'over')
})
test('A tag before the line wins One Yard Short',()=>{
 let s=L.session(3);L.play(s,1);run(s,(s,t)=>{
  let [p,q]=s.kids,a=Math.atan2(q.y-p.y,q.x-p.x)
  if(!t)L.burst(s,0)
  return {x:Math.cos(a),y:Math.sin(a)}
 })
 assert.equal(s.result,'You did it!')
})
test('Both brothers can score, then the winning touch ends a local match',()=>{
 const s=L.session(0,true)
 for(let i=0;i<3;i++){
   let side=s.side;L.snap(s)
   for(let j=0;j<700&&s.phase==='live';j++){
    const inputs=[idle,idle];inputs[1-side]={x:0,y:1};L.tick(s,inputs,dt)
   }
   assert.equal(s.lastTag,'td')
   if(i!==2){assert.equal(s.side,1-side);L.setup(s)}
 }
 assert.equal(s.phase,'over');assert.equal(s.score[0],14);assert.equal(s.score[1],7)
})
test('A pole impact warns the boys and another at full noise ends play',()=>{
 for(let n of [56,97]){
  const s=L.session(0,true);s.noise=n
  run(s,()=>({x:-.52,y:-.86}))
  assert(s.warning||s.phase==='over')
  if(n===97)assert.equal(s.result,'Game over!')
 }
})
test('Down four brings a turnover if tackled short of the goal',()=>{
 const s=L.session();s.down=4;run(s)
 assert.equal(s.lastTag,'tag');assert.equal(s.side,1);assert.equal(s.down,1)
})

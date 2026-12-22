import assert from 'node:assert/strict'
import {paint} from '../dist/hud.js'
import {Flight} from '../dist/flight.js'
const calls=[]
const mock=new Proxy({}, {get:(_,name)=> (...a)=>{
  calls.push([name,...a])
  for(const value of a)if(typeof value==='number')assert.ok(isFinite(value),String(name))
  return {addColorStop(){}}
}})
const f=new Flight(0,{assist:true,shake:true,view:0},{fx(){},engine(){}})
for(const [w,h] of [[390,844],[844,390],[320,568],[568,320],[2560,1440],[1365,936]]){
 for(const touch of [false,true])for(const view of [0,1,2]){
   calls.length=0;f.options.view=view
   f.update(.01,{boost:true},w/h)
   paint(mock,f,w,h,touch,{complete:true,naturalWidth:451})
   assert.ok(calls.find(c=>c[0]==='fillText'&&c[1].startsWith('UPLINKS')))
   assert.ok(calls.find(c=>c[0]==='drawImage'))
 }
}
f.clear();console.log('36 HUD layouts passed')

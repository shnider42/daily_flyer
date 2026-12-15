'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')

const source=readFileSync(join(__dirname,'../public/track.js'),'utf8')
const {at,road,point,angle,gravel,mapTransform}=new Function(source+`
  setTrack('sonoma')
  return {at,road,point,angle,gravel,mapTransform}
`)()

test('Sonoma follows the Chute to Turn 7 and returns through the Esses and Calamity Corner',()=>{
  assert.equal(road.length,Math.round(1.99*1609.344))
  const direction=s=>Math.sign(at(s).k)
  assert.deepEqual([265,420,651,756,987,1110].map(direction),[-1,1,-1,1,1,-1])
  assert.equal(at(1240).section,'The Chute')
  assert.ok(Math.abs(at(1240).k)<1e-8&&at(1240).grade<-.05)
  assert.equal(at(1430).section,'Turn 7')
  assert.deepEqual([1430,1590,1750,1920,2065,2250,2450].map(direction),[1,-1,1,-1,1,-1,1])
  assert.equal(at(2790).section,'Calamity Corner')
  assert.ok(at(2450).limit>60&&at(2790).limit<at(1430).limit)
  for(const s of [1430,2790]){
    assert.ok(at(s).k>.03&&gravel(s,-12)&&!gravel(s,12))
    assert.ok(at(s-75).safe<at(s-75).limit)
  }
})

test('Sonoma climbs to a blind crest, rolls through the Esses and reaches its low point at Turn 10',()=>{
  assert.ok(at(265).grade>.09&&at(420).grade<0)
  assert.equal(at(756).section,'Turn 3a')
  assert.equal(at(756).height,Math.max(...road.map(p=>p.height)))
  assert.ok(at(756).vertical<0&&at(879).grade<-.08)
  assert.ok(at(1750).height>at(1430).height+5&&at(1920).grade<0)
  assert.ok(Math.abs(at(756).height-at(2450).height-160*.3048)<.05)
  for(const [s,p] of road.entries()){
    assert.ok(Math.abs(p.grade)<.11&&Math.abs(p.vertical)<.0015)
    assert.ok(Math.abs(at(s+1).vertical-p.vertical)<.0001)
  }
})

test('Sonoma closes cleanly, fits its minimap and keeps the pit straight clear of the return road',()=>{
  let x,y,scale,rotation,winding=0
  const marker=130*mapTransform({
    rotate(a){rotation=a},scale(k){scale=k},translate(u,v){x=u;y=v}
  })*scale
  for(const [s,p] of road.entries()){
    const q=at(s+1)
    assert.ok(Math.abs(Math.hypot(q.x-p.x,q.y-p.y)-1)<.0001)
    winding+=angle(q.a-p.a)
    const dx=(p.x+x)*scale,dy=(p.y+y)*scale
    assert.ok(Math.abs(dx*Math.cos(rotation)-dy*Math.sin(rotation))+marker<130)
    assert.ok(Math.abs(dx*Math.sin(rotation)+dy*Math.cos(rotation))+marker<150)
  }
  assert.ok(Math.abs(winding-2*Math.PI)<1e-6)
  for(let s=-245;s<=165;s++){
    assert.ok(Math.abs(at(s).k)<1e-8&&!gravel(s,14)&&!gravel(s,-14))
    if(s%10===0){
      const stall=point(s,21)
      for(let j=2140;j<2800;j+=5){
        const p=at(j)
        assert.ok(Math.hypot(p.x-stall.x,p.y-stall.y)>40)
      }
    }
  }
})

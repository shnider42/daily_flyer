'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const track=new Function(readFileSync(join(__dirname,'../public/track.js'),'utf8')+`
  return {setTrack,outsideWall,point,barrier,get road(){return road}}
`)()
const {setTrack,outsideWall,point,barrier}=track

// Independent cross-check: a ray cast from beyond an exterior rail
// crosses the sampled centre line an even number of times.
function inside({x,y}){
  const road=track.road
  let a=road.at(-1),odd=false
  for(const b of road){
    if((a.y>y)!==(b.y>y)&&x<a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y))odd=!odd
    a=b
  }
  return odd
}
function checkRails(s){
  const side=outsideWall(s)
  assert.ok(side===1||side===-1)
  for(const dir of [side,-side]){
    const p=point(s,dir*(barrier(s,dir)+1))
    assert.equal(inside(p),dir!==side,'rail at '+s+' side '+dir)
  }
}

test('the outside follows the complete lap through opposite turns and cached course changes',()=>{
  const tracks={indy:1,talladega:1,spa:-1,laguna:1,monaco:-1,imola:1,nord:-1,sonoma:-1}
  for(const [name,side] of Object.entries(tracks)){
    setTrack(name)
    const n=track.road.length
    for(let i=0;i<n;i++)assert.equal(outsideWall(i),side,name+' at '+i)
    for(let i=0;i<n;i+=101)checkRails(i+.25)
    setTrack('suzuka')
    setTrack(name)
    assert.equal(outsideWall(-.25),side)
    assert.equal(outsideWall(3*n+.1),side)
  }
})

test('Suzuka swaps outside at each crossing, with neither deck launching at the intersection',()=>{
  setTrack('suzuka')
  const n=track.road.length
  for(const lap of [-2,0,3]){
    for(const s of [0,650,1375,2550,4820,4988,5450,n-1])assert.equal(outsideWall(lap*n+s),-1)
    for(const s of [2610,2900,3200,3790,4270,4760])assert.equal(outsideWall(lap*n+s),1)
    for(const deck of [2580,4790])for(let i=-17;i<=17;i++)assert.equal(outsideWall(lap*n+deck+i),0)
  }
  for(let s=0;s<n;s+=47)if(outsideWall(s))checkRails(s)
})

'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','pit','terrain'].map(name=>
  readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')
).join('\n')

test('Nordschleife scenery follows race distances across the lap seam and both banked turns',()=>{
  let signs,trees,slabs,stack=0
  function canvas(){
    const context=new Proxy({
      save(){stack++},restore(){stack--},
      fillText(text){signs.push(text)},
      fill(){if(this.fillStyle==='#b9b5a7')slabs++},
      drawImage(brush,...args){if(this===track.getContext())trees.push([brush,...args])}
    },{get:(ctx,key)=>ctx[key]??((...args)=>{
      for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n),key)
    })})
    return {style:{},getContext:()=>context}
  }
  const track=canvas(),doc={getElementById:()=>track,createElement:canvas}
  const {move,L,road}=new Function('document',source+`
    const colors=['#ffde00','#3c4bad'],startGrid=[{id:0},{id:1}]
    setTrack('nord')
    return {L,road,move(s){
      Terrain.invalidate()
      Terrain.move({s,p:point(s),x:300,y:420,f:1100,rot:0,pitch:1,k:9,radius:170},null,false)
    }}
  `)(doc)
  const paint=s=>{
    signs=[];trees=[];slabs=0
    move(s)
    assert.equal(stack,0)
    assert.ok(trees.length>0&&trees.length<200)
    return {signs,trees,slabs}
  }
  const grid=paint(-20)
  assert.ok(grid.signs.includes('NORDSCHLEIFE')&&grid.signs.includes('PIT'))
  assert.deepEqual(paint(L-20),grid)
  for(const km of [1,11,20]){
    const {signs}=paint(1000*km)
    assert.ok(signs.includes(String(km))&&signs.includes('km'))
  }
  for(const section of ['Karussell','Kleines Karussell']){
    const turn=road.findIndex(p=>p.section===section&&p.bank>0)
    assert.ok(turn>0)
    assert.equal(paint(turn).slabs,1)
  }
  const camp=paint(road.findIndex(p=>p.section==='Brünnchen'))
  assert.ok(camp.signs.includes('GRÜNE HÖLLE'))
  assert.equal(camp.slabs,0)
})

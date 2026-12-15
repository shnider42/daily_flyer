'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','pit','terrain'].map(n=>
  readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')

function coursePainter(){
  let paint
  const stacks=[]
  function canvas(){
    const stack={depth:0}
    stacks.push(stack)
    const pen=new Proxy({
      save(){stack.depth++},restore(){assert.ok(stack.depth>0);stack.depth--},
      fillText(text){paint.labels.push(text)},
      fillRect(){if(this.fillStyle==='#fadb50')paint.grid++},
      // Count the final placement, independent of whether a brush was
      // already cached or first composed from smaller brushes this frame.
      drawImage(){if(stack===stacks[0])paint.images++}
    },{get:(obj,key)=>obj[key]??((...args)=>{
      for(const v of args)if(typeof v==='number'&&!Number.isFinite(v))assert.fail(String(key))
    })})
    return {style:{},getContext:()=>pen}
  }
  const renderer=new Function('document',source+`
    let stockSeries,startGrid,colors
    return {
      setup(track,series){
        setTrack(track)
        stockSeries=series==='stock'
        startGrid=Roster.grid([],stockSeries?33:22,track,series)
        colors=startGrid.map(c=>c.color)
        return L
      },
      move(s){Terrain.move({s,p:point(s),x:300,y:420,f:1100,rot:0,pitch:1,k:9,radius:170},null,false)}
    }
  `)({getElementById:canvas,createElement:canvas})
  return {setup:renderer.setup,draw(s){
    paint={labels:[],grid:0,images:0}
    renderer.move(s)
    assert.ok(stacks.every(context=>context.depth===0))
    return paint
  }}
}

test('all eight circuits repaint the start markings and pit limit on a series change',()=>{
  const {setup,draw}=coursePainter()
  for(const track of ['spa','laguna','indy','nord','talladega','suzuka','imola','monaco']){
    for(const series of ['stock','formula']){
      const length=setup(track,series),stock=series==='stock'
      const grid=draw(0)
      assert.equal(grid.grid,stock?0:22,track+' '+series)
      assert.deepEqual(draw(length),{labels:[],grid:0,images:0},'reuse the tile on the next lap')
      const pit=track==='talladega'?draw(-440):grid
      assert.ok(pit.labels.includes('PIT'))
      assert.ok(pit.labels.includes(stock?'55':'80'))
    }
  }
})

test('venue signs and scenic brushes survive distant corners and both halves of the tunnel',()=>{
  const {setup,draw}=coursePainter()
  for(const [track,s,label] of [
    ['suzuka',1050,'S CURVES'],['suzuka',4900,'130R'],['imola',650,'TAMBURELLO'],
    ['imola',2580,'ACQUE MINERALI'],['monaco',1260,'FAIRMONT'],
    ['monaco',2100,'PORT HERCULE'],['monaco',2640,'PISCINE']
  ]){
    const length=setup(track,'formula')
    const corner=draw(s)
    assert.ok(corner.labels.includes(label))
    assert.ok(corner.images>0)
    draw(0)
    assert.deepEqual(draw(s-length),corner)
  }
  for(const s of [1520,1610,1668,1669,1790,1910])assert.ok(draw(s).images>0)
})

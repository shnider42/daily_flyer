'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','pit','terrain'].map(n=>
  readFileSync(join(__dirname,'../public',n+'.js'),'utf8')).join('\n;\n')

function coursePainter(){
  let paint,target
  const stacks=[]
  function canvas(){
    const stack={depth:0}
    stacks.push(stack)
    const pen=new Proxy({
      save(){stack.depth++},restore(){assert.ok(stack.depth>0);stack.depth--},
      translate(x,y){target={x,y}},
      fillText(text){paint.labels.push(text)},
      fillRect(x,y,w,h){
        if(this.fillStyle==='#108675'&&w===6&&h===4.5)paint.marker=target
        if(this.fillStyle==='#fadb50')paint.grid++
      },
      // Count the final placement, independent of whether a brush was
      // already cached or first composed from smaller brushes this frame.
      drawImage(){if(stack===stacks[0])paint.images++}
    },{get:(obj,key)=>obj[key]??((...args)=>{
      for(const v of args)if(typeof v==='number'&&!Number.isFinite(v))assert.fail(String(key))
    })})
    return {style:{},getContext:()=>pen}
  }
  const renderer=new Function('document',source+`
    let stockSeries,startGrid,colors,cars,me,timed
    return {
      setup(track,series){
        setTrack(track)
        stockSeries=series==='stock'
        startGrid=Roster.grid([],stockSeries?33:22,track,series)
        colors=startGrid.map(c=>c.color)
        return L
      },
      drive(field,id,timeTrial=false){cars=field;me=field[id];timed=timeTrial},
      grid(){return startGrid.map((c,id)=>({...c,id}))},
      target(c){return point(c.pit?.stop??Pit.box(c.id,cars),Pit.stall)},
      move(s){Terrain.move({s,p:point(s),x:300,y:420,f:1100,rot:0,pitch:1,k:9,radius:170},null,false)}
    }
  `)({getElementById:canvas,createElement:canvas})
  return {...renderer,draw(s){
    paint={labels:[],grid:0,images:0}
    renderer.move(s)
    assert.ok(stacks.every(context=>context.depth===0))
    return paint
  }}
}

test('all nine circuits repaint the start markings and pit limit on a series change',()=>{
  const {setup,draw}=coursePainter()
  for(const track of ['spa','laguna','indy','nord','talladega','sonoma','suzuka','imola','monaco']){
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
    ['sonoma',364,'TURN 2'],['sonoma',1048,'THE CHUTE'],['sonoma',1806,'ESSES'],['sonoma',2714,'TURN 11'],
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

test('Sonoma scoring tower follows live order without moving cars in the simulation',()=>{
  const labels=[]
  const pen=new Proxy({fillText(text){labels.push(text)}},{get:(obj,key)=>obj[key]??(()=>{})})
  const cars=[280,240,275,250,290,223,204,208].map((s,i)=>({s,number:40+i,d:{out:i===4}}))
  const draw=new Function('g','cars',`
    const D=1,W=800,H=600,ground=()=>({x:200,y:240,z:1,k:4})
    ${readFileSync(join(__dirname,'../public/track.js'),'utf8')}
    ${readFileSync(join(__dirname,'../public/landmarks.js'),'utf8')}
    setTrack('sonoma')
    return ()=>CircuitArt.draw({s:210,sr:.85,pitch:1,x:400,radius:30},0)
  `)(pen,cars)
  draw()
  assert.deepEqual(labels,['SONOMA',1,40,2,42,3,43,4,41,5,45,6,47])
  assert.equal(cars[1].number,41)
  cars[1].s=300
  labels.length=0
  draw()
  assert.deepEqual(labels.slice(0,5),['SONOMA',1,41,2,40])
})

test('pit guidance identifies the local driver at either side, even with a shared stall or live handover',()=>{
  const {setup,draw,drive,grid,target}=coursePainter()
  for(const track of ['imola','endurance','talladega']){
    setup(track,track==='talladega'?'stock':'formula')
    const field=grid(),s=track==='talladega'?-440:0
    const a=field[0],b=field.find(c=>c!==a&&c.team===a.team)
    assert.ok(b)
    const check=c=>{
      drive(field,c.id)
      const frame=draw(s)
      assert.ok(frame.labels.includes('YOUR BOX')&&frame.labels.includes('#'+c.number))
      const {x,y}=target(c)
      assert.deepEqual(frame.marker,{x,y})
      assert.equal(draw(s).labels.length,0,'no repaint when unchanged')
    }
    check(a)
    check(b)
    if(track!=='talladega'){
      assert.deepEqual(target(a),target(b))
      b.team='New garage'
      check(b)
      assert.notDeepEqual(target(a),target(b))
      b.pit={stop:-35}
      check(b)
    }else assert.notDeepEqual(target(a),target(b))
    drive(field,b.id,true)
    const quiet=draw(s)
    assert.ok(quiet.labels.includes('PIT'))
    assert.ok(!quiet.labels.includes('YOUR BOX')&&!quiet.marker)
  }
})

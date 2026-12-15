'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=(...names)=>names.map(name=>readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')).join('\n')
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('Talladega closes a left-hand tri-oval, with the stripe 1,250 feet past the apex',()=>{
  const {L,at,angle,barrier,gravel,mapTransform,setTrack}=new Function(source('track')+`
    setTrack('talladega')
    return {L,at,angle,barrier,gravel,mapTransform,setTrack}
  `)()
  assert.equal(L,4281)
  let length=0,heading=0,scale=0
  const marker=mapTransform({scale(x,y){scale=x;near(x,y)}})*115.5*scale
  const sections=[]
  for(let s=0;s<L;s++){
    const p=at(s),q=at(s+1)
    if(p.section!==sections.at(-1)?.name)sections.push({name:p.section,metres:0})
    sections.at(-1).metres++
    const dist=Math.hypot(q.x-p.x,q.y-p.y)
    near(dist,1,.00001)
    length+=dist
    heading+=angle(q.a-p.a)
    near(p.halfWidth*2,48*.3048)
    near(barrier(s,1),p.halfWidth+.55)
    assert.ok(barrier(s,-1)>p.halfWidth+12*.3048)
    assert.equal(gravel(s,-10.9),false)
    assert.ok(Math.abs(p.x)*scale+marker<130&&Math.abs(p.y)*scale+marker<150)
    assert.ok(p.k<=1e-9&&p.k>-.0035&&p.safe>87&&p.safe<=p.limit)
    assert.ok(Math.abs(q.bank-p.bank)<.008)
  }
  near(length,L,.01)
  near(heading,-2*Math.PI)
  assert.deepEqual(sections.map(s=>s.name),['Frontstretch','Turn 1','Turn 2','Backstretch',
    'Turn 3','Turn 4','Frontstretch','Tri-oval','Frontstretch'])
  near(sections[3].metres,4000*.3048,1)
  const apex=-1250*.3048
  near(at(apex).a,Math.PI/2)
  for(const [s,deg] of [[apex,16.5],[0,3],[600,33],[1670,2],[2790,33]])near(at(s).bank,deg*Math.PI/180)
  const finish=at(0)
  setTrack('indy')
  assert.notEqual(finish,at(0))
  setTrack('talladega')
  assert.equal(at(-L),finish)
})

test('Talladega paints a rolling start, double yellows, numbered boxes and a 55 mph entry',()=>{
  let stack=0,paint
  function canvas(){
    const ctx=new Proxy({
      save(){stack++},restore(){stack--},
      fillText(text){paint.labels.push(text)},
      fillRect(){if(this.fillStyle==='#131b23')paint.checks++;if(this.fillStyle==='#fadb50')paint.grid++},
      stroke(){if(this.strokeStyle==='#ffdb25')paint.yellow++}
    },{get:(obj,key)=>obj[key]??((...args)=>{
      for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v),key)
    })})
    return {style:{},getContext:()=>ctx}
  }
  const {move,L,startGrid}=new Function('document',source('track','roster','pit','terrain')+`
    setTrack('talladega')
    const startGrid=Roster.grid([],33,circuit),colors=startGrid.map(c=>c.color)
    return {L,startGrid,move(s){
      Terrain.invalidate()
      Terrain.move({s,p:point(s),x:300,y:420,f:1100,rot:0,pitch:1,k:9,radius:170},null,false)
    }}
  `)({getElementById:canvas,createElement:canvas})
  const draw=s=>{
    paint={labels:[],checks:0,grid:0,yellow:0}
    move(s)
    assert.equal(stack,0)
    assert.equal(paint.grid,0)
    assert.equal(paint.yellow,2)
    return paint
  }
  const stripe=draw(0)
  assert.equal(stripe.checks,56)
  assert.ok(stripe.labels.includes('TALLADEGA'))
  assert.deepEqual(draw(L),stripe)
  const pit=draw(-440)
  assert.ok(pit.labels.includes('PIT'))
  assert.equal(startGrid.length,33)
  // One car also runs #55. Require the speed sign in addition to all 33 bays.
  const boxes=startGrid.map(c=>String(c.number).padStart(2,'0'))
  assert.deepEqual(pit.labels.filter(x=>/^\d+$/.test(x)).sort(),boxes.concat('55').sort())
  const corner=draw(600)
  assert.equal(corner.checks,0)
  assert.ok(corner.labels.includes('TURN 1')&&corner.labels.includes('TURN 2'))
})

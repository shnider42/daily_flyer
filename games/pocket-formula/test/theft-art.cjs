'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const source=['driver','theft-art'].map(n=>readFileSync(require.resolve('../public/'+n+'.js'),'utf8')).join('\n')
const setup=new Function('point','ground','CircuitArt',`
const D=1.5,W=870,H=476
${source}
return {DriverArt,TheftArt}`)
const point=(s,t)=>({x:t,y:-s,a:-Math.PI/2})

function draw(kind,phase,age,{cr=.57,rot=.21,hidden=false,missing=false}={}){
  let depth=0
  const calls=[],record=(...v)=>{assert.ok(v.every(Number.isFinite));calls.push(v)},noop=()=>{}
  const g={
    beginPath:noop,fill:noop,stroke:noop,closePath:noop,fillText:noop,
    save(){depth++},restore(){assert.ok(depth>0);depth--},
    arc:record,moveTo:record,lineTo:record,fillRect:record,ellipse:record,scale:record,
    rotate:record,translate:record,setTransform:record,set strokeStyle(v){calls.push(v)}
  }
  const cam={x:435,y:238,f:800,cr,sr:Math.sqrt(1-cr*cr),bank:.14,rot}
  const {DriverArt,TheftArt}=setup(point,(cam,p)=>({k:48,x:435+p.x*48,y:238+p.y*48*cam.cr}),
    {otherDeck:()=>hidden})
  const kart=kind==='kart'||kind==='comet'
  const theft={age,target:21,duration:phase==='pull'?2.5:phase==='take'?.6:6,phase,kart}
  const c={id:11,kind:'formula',color:'#494',accent:'#fff',number:'11',walk:{s:0,t:0,yaw:0,theft}}
  const rival={id:21,kind:kart?'stock':kind,s:kart?65:0,t:2,
    kart:kart?{s:0,t:-2,comet:kind==='comet'}:null}
  const cars=missing?[c]:[c,rival],before=JSON.stringify(cars)
  DriverArt.draw(g,c,.2,cam,c.walk,cars)
  const driver=calls.splice(0)
  TheftArt.draw(g,cars,c,1,cam)
  assert.equal(depth,0)
  assert.equal(JSON.stringify(cars),before)
  return {driver,signal:calls}
}

test('hands track each attempted seat through the pull, start and hop-in, independent of render history',()=>{
  for(const cam of [{cr:1,rot:0},{cr:.38,rot:-.72}]){
    const frames=new Set()
    for(const kind of ['formula','stock','pod','chariot','kart','comet']){
      for(const phase of ['pull','wire','take']){
        const a=draw(kind,phase,.19,cam),b=draw(kind,phase,.34,cam)
        frames.add(JSON.stringify(a.driver))
        assert.deepEqual(a,draw(kind,phase,.19,cam))
        assert.notDeepEqual(a.driver,b.driver)
        assert.notDeepEqual(a.signal,b.signal)
        assert.equal(a.signal[0][4],1.5*(435+(kind==='kart'||kind==='comet'?-96:96)))
      }
    }
    assert.ok(frames.size>=13) // common boarding motion, distinct tethers
  }
})
test('no alarm across the bridge or for an absent target',()=>{
  for(const options of [{missing:true},{hidden:true}])assert.deepEqual(draw('pod','pull',.2,options).signal,[])
})

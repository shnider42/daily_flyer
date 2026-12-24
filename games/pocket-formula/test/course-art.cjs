'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const source=['track','roster','pit','terrain','view','landmarks','onboard'].map(name=>
  readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n;\n')

// Exercise the actual camera and mobile scanline path. Keep the two paint
// passes separate so cached road signs are distinct from projected bridges.
function harness(){
  const nodes={},depth=[]
  let frame
  function canvas(id){
    const i=depth.push(0)-1
    const pen=new Proxy({
      save(){depth[i]++},restore(){assert.ok(depth[i]>0);depth[i]--},
      createLinearGradient(){
        if(id==='scene')frame.layers.push('sky')
        return {addColorStop(){}}
      },
      fillText(text){if(id==='track'||id==='scene')frame[id].push(text)},
      drawImage(){if(id==='track')frame.stamps++}
    },{get:(obj,key)=>obj[key]??((...args)=>{
      for(const v of args)if(typeof v==='number'&&!Number.isFinite(v))assert.fail(String(key))
    })})
    const node={style:{},getContext:()=>pen}
    pen.canvas=node
    return node
  }
  const document={getElementById:id=>nodes[id]??=canvas(id),createElement:canvas}
  const api=new Function('document','vehicle',source+`
    const state='run',quality='Low',touch=true,clock=0,smoothing=0,particles=[],Skid={draw(){}}
    const me={s:0,t:0,v:50,yaw:0,d:{},energy:1},cars=[me],CarArt={draw:vehicle,effects(){}}
    let startGrid,colors,stockSeries,angled,mixedSeries,timed
    W=canvas.width=390;H=canvas.height=844;D=1
    return {
      setup(track,series){
        setTrack(track)
        stockSeries=series==='stock'
        mixedSeries=series==='chaos'
        startGrid=Roster.grid([],12,track,series)
        colors=startGrid.map(c=>c.color)
        return L
      },
      draw(s,tilt){me.s=s;angled=tilt;drawWorld(1)},
      power(timeTrial,bash){
        timed=timeTrial;me.kind='chariot';me.bash=bash
        machineHud()
        return [$('chaosPower').textContent,$('chaosBoost').textContent]
      }
    }
  `)(document,()=>frame.layers.push('traffic'))
  return {...api,draw(s,tilt=true){
    frame={layers:[],track:[],scene:[],stamps:0}
    api.draw(s,tilt)
    assert.ok(depth.every(d=>!d))
    return frame
  }}
}

test('new venues paint each series grid, retain sections across laps and bound the Mountain Course tile',()=>{
  const {setup,draw}=harness()
  for(const [id,s,label] of [
    ['mugello',2050,'SAVELLI'],['lemans',1490,'TERTRE ROUGE'],['isleman',52000,'WINDY CORNER'],
    ['canyon',5200,'THE NARROWS'],['foundry',3600,'TURBINE RUN'],
    ['endurance',3980,'LES ÉCLUSES'],['mesa',2370,'BIG AIR'],['forest',1218,'FIRE TOWER']
  ]){
    let length
    for(const series of ['bike','pod','formula','stock','chariot','prototype','atv','rally','tuner','chaos']){
      length=setup(id,series)
      assert.ok(draw(0,false).track.includes('PIT'),id+' '+series)
      assert.equal(draw(length,false).stamps,0,'reuse terrain on next lap')
    }
    const frame=draw(s)
    assert.ok(frame.track.includes(label),label)
    assert.ok(frame.stamps>0&&frame.stamps<1200,id+' local scenery only')
    draw(0)
    assert.deepEqual(draw(s-length),frame,id+' approach from the previous lap')
  }
})

test('bridges are projected only in angled views and distant traffic fades under the planetary skies',()=>{
  const {setup,draw}=harness()
  for(const [id,bridge,label] of [['lemans',650,'LE MANS'],['mugello',275,'MUGELLO'],
    ['endurance',3900,'PORT LUMIÈRE'],['mesa',2430,'RED MESA'],['forest',1758,'PINE RIDGE']]){
    setup(id,'formula')
    assert.ok(draw(bridge-43).scene.includes(label))
    assert.deepEqual(draw(bridge-43,false).scene,[])
    assert.deepEqual(draw(bridge+16).scene,[],'a passing bridge cannot occlude the driver')
  }
  for(const id of ['canyon','foundry']){
    setup(id,'formula')
    assert.deepEqual(draw(200).layers,['traffic','sky'])
    assert.deepEqual(draw(200,false).layers,['traffic'])
  }
})

test('circuit chariots advertise and report bashes only in contact races',()=>{
  const {setup,power}=harness()
  setup('mugello','chariot')
  assert.deepEqual(power(false,1),['Bash 100%','Surge / Bash'])
  assert.deepEqual(power(true,0),['Surge 100%','Surge'])
})

test('rally tiles show each timing control and jump without repeating the start at the finish',()=>{
  const {setup,draw}=harness()
  for(const [id,jumps] of [['spruce',[940,2560]],['arroyo',[646,2094,3350]],['fjord',[2340]]]){
    const length=setup(id,'rally')
    const start=draw(0,false)
    assert.ok(start.track.includes('START'))
    assert.ok(!start.track.includes('FINISH')&&!start.track.includes('PIT'))
    for(const [s,label] of [[length/3,'SPLIT 1'],[2*length/3,'SPLIT 2'],[length,'FINISH']]){
      const frame=draw(s-43)
      assert.ok(frame.track.includes(label),id+' stripe '+label)
      assert.ok(frame.scene.includes(label),id+' gantry '+label)
      assert.ok(!frame.track.includes('START')&&!frame.track.includes('PIT'))
      assert.ok(frame.stamps>0&&frame.stamps<1200,id+' local scenery only')
      assert.deepEqual(draw(s).scene,[],'passing the control leaves the road clear')
    }
    for(const lip of jumps)assert.ok(draw(lip-40).track.includes('JUMP'),id+' '+lip)
    assert.deepEqual(draw(0,false),start,id+' return to start after a restart')
  }
})

'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const read=name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8')
const load=new Function('window','me','setTimeout','clearTimeout',
  read('track')+'\n;'+read('audio')+'\n;return {setTrack,RaceAudio,at,get length(){return L}}')

// Record actual routing and automation on the production graph. The
// listener positions below use the same one-metre samples as the camera.
function session(course,stock=false,mono=false){
  const sources=[],filters=[],pans=[],tails=[],mergers=[],calls=[]
  let ctx
  const param=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(n,t,tau){
    assert.ok(Number.isFinite(n)&&Number.isFinite(t)&&tau>0)
    this.value=n
  }})
  const node=obj=>({...obj,connect(next){this.to=next;next.from=this},disconnect(){this.to=null}})
  function source(obj){
    const n=node({...obj,start(){},stop(){this.stopped=true}})
    sources.push(n)
    return n
  }
  class Context {
    constructor(){
      ctx=this
      Object.assign(this,{sampleRate:44100,state:'running',currentTime:0,destination:{}})
      if(mono)this.createStereoPanner=this.createConvolver=this.createDelay=undefined
    }
    createBuffer(n,length){
      const data=Array.from({length:n},()=>new Float32Array(length))
      return {length,getChannelData:i=>data[i]}
    }
    createGain(){return node({gain:param()})}
    createBiquadFilter(){const f=node({Q:param(),frequency:param()});filters.push(f);return f}
    createStereoPanner(){const p=node({pan:param()});pans.push(p);return p}
    createChannelMerger(){const n=node();mergers.push(n);return n}
    createDelay(){return node({delayTime:param()})}
    createConvolver(){const n=node();tails.push(n);return n}
    createOscillator(){return source({frequency:param(),setPeriodicWave(){}})}
    createBufferSource(){return source({playbackRate:param()})}
    createPeriodicWave(){}
    async resume(){this.state='running'}
    async suspend(){this.state='suspended'}
  }
  const window={AudioContext:Context,SpeechSynthesisUtterance:class {constructor(text){this.text=text}},
    speechSynthesis:{speak(line){calls.push(line.text);line.onend()},cancel(){}}}
  const me={id:21,stock,s:0,t:0,v:50,pedal:1,yaw:0,d:{engine:0,drive:0}}
  const race=load(window,me,fn=>fn(),()=>{}),audio=race.RaceAudio
  race.setTrack(course);audio.unlock()
  function tick(s,grid=[]){
    me.s=s
    ctx.currentTime+=.05
    audio.update(me,.05,me.pedal,0,true,grid)
  }
  return {me,audio,race,tick,pans,tails,mergers,sources,filters,calls}
}

test('Monaco fades into stereo tunnel returns, follows the runner and silences the tail',()=>{
  const {tick,me,tails,race,mergers,filters,audio}=session('monaco')
  assert.equal(tails.length,1)
  const wet=tails[0].to.gain,early=mergers[0].to.gain
  const wind=filters.find(n=>n.Q.value===-3).to.gain
  const ir=tails[0].buffer,left=ir.getChannelData(0),right=ir.getChannelData(1)
  assert.ok(left.length<18000&&left.some((v,i)=>v!==right[i]))
  assert.ok(left.subarray(0,450).every(v=>!v)&&right.subarray(0,450).every(v=>!v))
  assert.ok(left.subarray(6000).some(v=>v!==0))
  const edge=Array.from({length:race.length},(_,s)=>s).find(s=>race.at(s).tunnel)
  tick(edge-50)
  const open=early.value,fullWind=wind.value
  assert.equal(wet.value,0)
  tick(edge-2)
  const entering=wet.value
  tick(edge+80)
  assert.ok(entering>0&&wet.value>entering&&early.value>open&&wind.value<fullWind)
  const enclosed=wet.value
  me.walk={s:2300,t:2,yaw:0,speed:0};me.engineOff=true
  tick(edge+80)
  assert.equal(wet.value,0)
  me.walk.s=edge+80+race.length
  tick(2300)
  assert.equal(wet.value,enclosed)
  audio.silence()
  assert.equal(wet.value,0)
})

test('Suzuka traffic on the upper deck is quieter and darker than traffic at the lower exit',()=>{
  const {me,tick,filters,pans,race}=session('suzuka')
  assert.ok(race.at(2580).underpass&&race.at(4790).bridge)
  const pass=filters.find(n=>n.Q.value===-1.5),level=pans[0].from.gain
  const car={...me,id:0,s:4790}
  me.v=0;me.engineOff=true
  tick(2580,[car])
  const distant=level.value,hz=pass.frequency.value
  tick(2580,[{...car,id:1,s:2592}])
  assert.ok(distant>0&&distant<level.value*.5)
  assert.ok(hz<pass.frequency.value*.45)
})

test('grandstands move between ears, follow the shared trackside fader and stay out of previews',()=>{
  const {me,tick,pans,audio,sources,filters,race}=session('imola')
  const fans=pans[5],land=pans[6]
  const cheers=filters.find(f=>f.Q.value===4.2).to.gain
  const count=sources.length
  tick(720)
  assert.ok(fans.pan.value>0&&land.pan.value>0&&cheers.value>0)
  me.yaw=Math.PI;tick(720)
  assert.ok(fans.pan.value<0&&land.pan.value<0)
  me.yaw=0;tick(1770)
  assert.ok(fans.pan.value<0)
  audio.setMix({trackside:0})
  assert.equal(fans.to.gain.value,0)
  assert.equal(land.to.gain.value,0)
  audio.setMix({trackside:25});tick(race.length)
  assert.equal(fans.to.gain.value,.25)
  me.id=-1;tick(0)
  assert.equal(cheers.value,0)
  assert.equal(sources.length,count)
  race.setTrack('suzuka');me.id=21;tick(0)
  assert.ok(sources.slice(0,count).every(n=>n.stopped))
  assert.equal(sources.filter(n=>!n.stopped).length,count)
  assert.ok(pans.at(-2).pan.value<0)
})

test('mono stock cars keep side and clear calls without optional Web Audio nodes',()=>{
  const {tick,me,calls,race}=session('monaco',true,true)
  for(const phrase of ['Car left','Clear','Car right','Clear']){
    me.spotter=phrase
    for(let i=0;i<30;i++)tick(1550+i)
  }
  assert.deepEqual(calls,['Car left',"You're all clear.",'Car right',"You're all clear."])
  for(const track of ['imola','suzuka','spa']){
    race.setTrack(track);tick(-70)
    assert.ok(me.gear>0&&me.rpm>0)
  }
})

test('four karts have independent engines and horns across snapshots and a disconnect',()=>{
  const {me,tick,sources,filters,pans,audio}=session('spa')
  Object.assign(me,{slot:2,v:0,engineOff:true})
  const grid=[3,2,1,0].map(slot=>{
    const c=slot===me.slot?me:{...me,id:23-slot,slot}
    c.kart={id:24+slot,isKart:true,occupied:true,s:slot*5,t:0,v:8+slot*3,d:me.d}
    c.walk={kart:true,s:c.kart.s,t:0,speed:c.kart.v}
    return c
  })
  const motors=()=>filters.filter(f=>f.Q.value===-.7).map(f=>f.to.gain)
  const horns=()=>sources.filter(n=>n.to?.frequency?.value===1790)
  tick(0,grid)
  assert.equal(motors().filter(g=>g.value>0).length,4)
  assert.equal(horns().length,2,'extra voices wait for the first honk')
  for(const c of grid)c.kart.horn=.55
  tick(0,grid)
  assert.equal(horns().length,4)
  for(const h of horns()){
    assert.equal(h.frequency.value,164)
    h.frequency.value=0
  }
  const count=sources.length
  grid[2].kart=null
  tick(0,grid.reverse())
  assert.deepEqual(pans.slice(-3).map(p=>p.from.gain.value>0),[true,false,true])
  assert.ok(horns().every(h=>!h.frequency.value),'held horns do not replay')
  assert.equal(sources.length,count)
  audio.silence()
  assert.ok(motors().every(g=>!g.value))
})

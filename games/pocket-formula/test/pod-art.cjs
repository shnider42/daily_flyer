'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const read=name=>readFileSync(require.resolve('../public/'+name+'.js'),'utf8')
const models=require('../public/roster.js').pods.map(m=>m.id)
const art=new Function('W','H','D',read('chaos-art')+'\nreturn ChaosArt')(720,560,1)

function trace(model,k=0,mask=3,boosting=false){
  const paths=[],colours=new Set()
  let depth=0
  function points(...values){
    assert.ok(values.every(Number.isFinite))
    paths.push(...values)
  }
  const g={save(){depth++},restore(){depth--},moveTo:points,lineTo:points,ellipse:points,translate:points,
    beginPath(){},closePath(){},setTransform(){},stroke(){colours.add(g.strokeStyle)},fill(){colours.add(g.fillStyle)}}
  const c={id:12,kind:'pod',podModel:model,color:'#225588',accent:'#ff5500',v:44,boosting,rig:{engines:mask}}
  if(k)art.draw(g,c,.5,{center:{x:360,y:280,k},cam:{x:360,y:280,cr:.8,sr:.6,f:800},rotation:.27})
  else art.podPreview(g,model,c.color,c.accent)
  assert.equal(depth,0)
  return {paths,colours}
}

test('the four pod silhouettes differ under one livery, from garage cards to distant traffic',()=>{
  for(const scale of [0,7,20,45,86]){
    const shapes=models.map(m=>trace(m,scale).paths.join())
    assert.equal(new Set(shapes).size,4)
    assert.deepEqual(trace('unknown',scale),trace('vector',scale))
  }
})
test('each chassis loses its own jets when detached and shifts exhaust colour on boost',()=>{
  for(const model of models)for(const k of [13,90]){
    const {paths,colours}=trace(model,k)
    const one=trace(model,k,1),empty=trace(model,k,0)
    assert.ok(empty.paths.length<one.paths.length&&one.paths.length<paths.length)
    assert.notDeepEqual(trace(model,k,2).paths,one.paths)
    assert.notDeepEqual(trace(model,k,3,true).colours,colours)
  }
})

// Exercise the actual Web Audio graph. Count nodes and periodic waves
// separately so swapping between same-kind rivals cannot grow either pool.
function session(kind='pod',circuit='canyon',L=6850){
  let nodes=0,waves=0
  const param=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(n,t,tau){
    assert.ok(Number.isFinite(n)&&Number.isFinite(t)&&tau>0)
    this.value=n
  }})
  function node(props){nodes++;return {...props,connect(){},disconnect(){},start(){},stop(){}}}
  class AudioContext {
    constructor(){Object.assign(this,{state:'running',sampleRate:44100,currentTime:0,destination:{}})}
    createGain(){return node({gain:param()})}
    createBuffer(_,length){const data=new Float32Array(length);return {length,getChannelData:()=>data}}
    createBufferSource(){return node({playbackRate:param()})}
    createOscillator(){return node({frequency:param(),setPeriodicWave(wave){this.wave=wave}})}
    createPeriodicWave(_,harmonics){waves++;return harmonics}
    createBiquadFilter(){return node({frequency:param(),Q:param()})}
    createDelay(){return node({delayTime:param()})}
    createChannelMerger(){return node()}
    async resume(){}
    async suspend(){}
  }
  const me={kind,id:3,s:0,t:0,v:61,yaw:0,pedal:1,d:{engine:0,drive:0}},other={...me,id:2,s:6}
  const src=read('chariot/audio')+'\n;'+read('audio').replace('return {unlock,','return {get graph(){return sound},unlock,')
  const env={AudioContext},road={circuit,at:()=>({}),wrap:s=>s,L}
  const audio=new Function('window','globalThis','me','setTimeout','clearTimeout',...Object.keys(road),
    src+'\nreturn RaceAudio')(env,{},me,f=>f(),()=>{},...Object.values(road))
  audio.unlock()
  function tick(){
    audio.graph.ctx.currentTime+=.016
    audio.update(me,.016,1,0,true,[me,other])
    return audio.graph
  }
  return {me,other,tick,count:()=>[nodes,waves]}
}

test('players and pass-bys reuse each turbine spectrum through pod-to-pod handoffs',()=>{
  const {me,other,tick,count}=session()
  const pitches=new Set(),boosts=new Set(),notes=new Set()
  for(const id of models){
    me.podModel=other.podModel=id
    const s=tick(),voice=s.pair[0],rival=s.traffic.find(v=>v.key===other.id)
    assert.equal(voice.rotor.wave,rival.engine.wave)
    notes.add(voice.rotor.wave)
    pitches.add(voice.pitch.value)
    const before=voice.pitch.value
    me.boosting=true
    tick()
    assert.ok(voice.pitch.value>before)
    boosts.add(Math.round(voice.pitch.value-before))
    me.boosting=false
  }
  for(const set of [pitches,boosts,notes])assert.equal(set.size,models.length)
  const warmed=count()
  for(const id of models){
    me.podModel=other.podModel=id
    me.rig={engines:1}
    const {pair}=tick()
    assert.ok(pair[0].gain.value>0)
    assert.equal(pair[1].gain.value,0)
  }
  assert.deepEqual(count(),warmed)
})

test('the canyon reflects racing hooves and the quiet plateau has its own wind',()=>{
  const {me,tick}=session('chariot')
  me.s=1250
  const {axle,room}=tick()
  assert.ok(axle.hoof.gain.value>0&&axle.wheel.gain.value>0)
  const echo=room.early.value,wind=room.wash.value
  me.walk={s:3500,t:-1,speed:0}
  tick()
  assert.equal(axle.hoof.gain.value+axle.wheel.gain.value,0)
  assert.ok(room.early.value<echo&&room.wash.value>wind)
})

test('village crowds give way to mountain air and the smelter gives way to cooling fans',()=>{
  const mountain=session('bike','isleman',60725)
  mountain.me.s=37930
  const village=mountain.tick().room
  const breeze=village.wash.value
  assert.ok(village.crowd.value>0)
  mountain.me.s=50500
  mountain.tick()
  assert.ok(village.wash.value>breeze)
  assert.equal(village.crowd.value,0)
  const forge=session('pod','foundry',5390)
  forge.me.s=2830
  const works=forge.tick().room
  const rumble=works.note.value
  forge.me.s=4200
  forge.tick()
  assert.ok(works.note.value>rumble)
})

test('Mugello and Le Mans grandstands follow an on-foot listener past the last bend',()=>{
  for(const [course,length,turn] of [['mugello',5245,820],['lemans',13626,7100]]){
    const {me,tick}=session('formula',course,length)
    me.walk={s:turn,t:0,speed:0}
    const {room}=tick()
    assert.ok(room.cheer.value>0)
    me.walk.s=2200
    tick()
    assert.equal(room.cheer.value,0)
    me.walk.s=length-40
    tick()
    assert.ok(room.cheer.value>0)
  }
})

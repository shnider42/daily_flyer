'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')

// Inspect the notes and envelopes directly at the AudioParam boundary.
// Spatial placement, mute and network clock are exercised separately.
const source=readFileSync(require.resolve('../public/audio.js'),'utf8')
const soloStep=new Function('module',source.replace('return {unlock,','return {soloStep,unlock,')+
  '\n;return RaceAudio.soloStep')()
const Jam=new Function(readFileSync(require.resolve('../public/music.js'),'utf8')+'\n;return Jam')()
function play(instrument,phrase,strike=1,part=0,soloAt=0){
  function parameter(){
    return {events:[],setTargetAtTime(value,time,tau){
      assert.ok(Number.isFinite(value)&&value>=0&&value<2000)
      assert.ok(time>=0&&time<2&&tau>0&&tau<1)
      assert.ok(!this.events.length||time>=this.events.at(-1).time,'out of order automation')
      this.events.push({value,time,tau})
    }}
  }
  const notes=Array.from({length:4},()=>({pitch:parameter(),level:parameter()}))
  const b={notes,pick:parameter(),snare:parameter()}
  const walk={post:true,instrument,part,strike:strike-1,beat:soloAt,accent:0}
  Jam.act({walk},'lead'+phrase)
  for(let step=0;step<16;step++)soloStep(b,step,step/8,walk)
  return b
}
const attacks=p=>p.level.events.filter(e=>e.value>0&&e.tau===.002)

for(const instrument of ['guitar','drums'])test(instrument+' has four distinct, reproducible takes on every pad',()=>{
  const bars=new Set()
  for(let style=1;style<=4;style++){
    for(let strike=1;strike<=4;strike++){
      const music=play(instrument,style,strike)
      assert.equal(JSON.stringify(music),JSON.stringify(play(instrument,style,strike)))
      bars.add(JSON.stringify(music))
      const hits=music.notes.flatMap(attacks)
      assert.ok(hits.some(h=>h.time===0))
      assert.ok(hits.some(h=>h.time>=1.5))
      assert.ok(hits.length>=12)
    }
    // Repeating a four-pad sequence and joining as a second player
    // should both vary the music without client-side randomness.
    const first=JSON.stringify(play(instrument,style))
    assert.notEqual(first,JSON.stringify(play(instrument,style,5)))
    assert.notEqual(first,JSON.stringify(play(instrument,style,1,1)))
  }
  assert.equal(bars.size,16)
})

test('bends sustain with vibrato, slides glide, shred doubles and harmony pairs strings',()=>{
  const [, , ,bends]=play('guitar',1).notes
  const opening=bends.pitch.events.filter(e=>e.time<.375)
  assert.ok(opening.length>=5)
  assert.ok(opening[1].value/opening[0].value>1.12)
  assert.ok(opening[2].value>opening[1].value&&opening[3].value<opening[1].value)
  const slide=play('guitar',2).notes[3].pitch.events
  assert.ok(slide[1].value/slide[0].value>1.49)
  const fast=attacks(play('guitar',3).notes[3]).filter(e=>e.time>=1&&e.time<1.5)
  assert.equal(fast.length,8)
  const [, ,high,lead]=play('guitar',4).notes
  assert.equal(attacks(high).length,attacks(lead).length)
  assert.ok(high.pitch.events[0].value/lead.pitch.events[0].value>1.18)
  const backing=play('guitar',4,1,0,1).notes[0].pitch.events
  assert.equal(backing[0].value,82.407)
  assert.ok(backing.at(-1).value>97)
})

test('drum phrases travel across the kit, roll, double the footwork and choke a crash',()=>{
  const toms=play('drums',1).notes[2]
  assert.equal(new Set(toms.pitch.events.filter(e=>e.tau===.0007).map(e=>e.value)).size,4)
  const roll=attacks(play('drums',2).notes[1])
  assert.ok(roll.length>20&&roll.at(-1).value>roll[0].value)
  const feet=attacks(play('drums',3).notes[0])
  assert.ok(feet.length>16&&feet.some(e=>e.time*8%1===.5))
  const crash=play('drums',4).notes[3]
  assert.equal(attacks(crash).length,6)
  assert.ok(crash.level.events.find(e=>e.time>.76&&e.value===0).tau<.04)
})

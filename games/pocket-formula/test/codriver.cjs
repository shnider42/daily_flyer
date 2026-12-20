'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {Script}=require('node:vm')
const read=name=>readFileSync(join(__dirname,'../public',name),'utf8')
const tracks=new Script(read('track.js')+';worldTracks').runInNewContext()
const script=new Script(read('codriver.js')+';CoDriver')
const bank=JSON.parse(read('codriver.json'))
const words=['','one','two','three','four','five','six']

// Exercise actual pace notes with a controllable audio clock. A network
// client can jump forward, reverse, or rejoin between any two frames.
async function game(track='spruce',mode='voice',recorded=true){
  const nodes={},played=[],noop=()=>{}
  function $(id){
    return nodes[id]??={children:[],options:[],dataset:{},setAttribute:noop,insertAdjacentHTML:noop,
      append(b){this.children.push(b);this.firstElementChild??=b},add(o){this.options.push(o)}}
  }
  const context={
    currentTime:0,decodeAudioData:async()=>({duration:21}),
    createBufferSource:()=>({
      connect:noop,disconnect:noop,stop(){this.stopped=true},
      start(t,offset,duration){
        const key=Object.keys(bank).find(key=>bank[key][0]===offset)
        assert.equal(duration,bank[key][1])
        played.push({key,t,end:t+duration,source:this})
      }
    })
  }
  const env={
    $,worldTracks:tracks,circuit:track,state:'run',count:2,raceLaps:1,sfx:true,
    me:{kind:'rally',s:0,v:0,d:{}},Online:{active:true},Garage:{},
    RaceAudio:{noteBus:{context},noteVolume:.7},store:noop,pref:()=>mode,
    setAudio:on=>env.sfx=on,
    Option:class{},document:{createElement:()=>({dataset:{},setAttribute:noop}),addEventListener:noop},
    window:{addEventListener:noop,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
      speechSynthesis:{speak:u=>played.push(u),cancel:()=>played.push('cancel')}},
    fetch:async()=>({ok:recorded,json:()=>bank,arrayBuffer:()=>new ArrayBuffer(0)})
  }
  const driver=script.runInNewContext(env)
  driver.init()
  await new Promise(setImmediate)
  env.count=-1
  function at(s,v=40,t=0){
    env.me.s=s;env.me.v=v;context.currentTime=t
    const last=played.at(-1)
    if(last?.end<=t)last.source.onended?.()
    driver.update()
  }
  return {$,driver,env,at,played}
}

test('each course calls turns, jumps and the finish ahead of the car without talking over itself',async()=>{
  for(const name of ['spruce','arroyo','fjord','forest','mesa'])for(const speed of [25,46,64]){
    const {at,played}=await game(name)
    const track=tracks[name]
    for(let i=0;i*speed/30<track.length;i++)at(i*speed/30,speed,i/30)
    const calls=played.filter(c=>/^(left |right |jump|finish)/.test(c.key))
    const notes=track.notes.filter(n=>n.type!=='surface')
    if(!track.stage)notes.push({type:'finish',s:track.length})
    const where=name+' at '+speed+' m/s'
    assert.deepEqual(calls.map(c=>c.key),Array.from(notes,n=>n.type==='turn'?n.dir+' '+words[n.grade]:n.type),where)
    calls.forEach((c,i)=>assert.ok(c.end*speed<notes[i].s,where+' late '+c.key+' at '+notes[i].s))
    played.forEach((c,i)=>{if(i)assert.ok(played[i-1].end<=c.t,where+' overlap')})
    if(track.stage)assert.ok(played.some(c=>c.key==='caution'))
  }
})

test('fast drivers hear warnings sooner, close combinations link, and small corrections never repeat them',async()=>{
  const {at,driver,played,env,$}=await game()
  at(812,20)
  assert.equal(played.length,0)
  at(812,50)
  assert.deepEqual(played.map(c=>c.key),['caution','jump','into','right four'])
  assert.equal($('paceMeters').textContent,'128 m')
  at(811,50,3)
  assert.equal(played.length,4)
  at(1030,50,7)
  assert.equal(driver.speaking,true)
  env.me.reverse=true;at(1000)
  assert.ok(played.at(-1).source.stopped)
  assert.ok($('paceNote').hidden)
  env.me.reverse=false;at(810,50)
  assert.equal(played.at(-1).key,'right four')
})

test('a rejoin starts at the local driver, and a pause, mute or finish silences pending clips',async()=>{
  const {at,driver,played,env,$}=await game('arroyo')
  at(3230)
  assert.deepEqual(played.map(c=>c.key),['caution','jump'])
  env.state='paused';at(3232)
  assert.ok(played.every(c=>c.source.stopped))
  env.state='run';at(3430)
  assert.equal(played.at(-1).key,'right three')
  env.me.finished=true;at(4200)
  assert.equal(driver.speaking,false)
  assert.ok($('paceNote').hidden)
  env.me={kind:'rally',d:{}};at(54)
  assert.ok(driver.speaking)
  driver.setVoice(false)
  assert.equal(driver.speaking,false)
  assert.equal(driver.voice,false)
  at(543)
  assert.equal($('paceCall').textContent,'jump')
  env.me.kind='pod';at(575)
  assert.ok($('paceSetup').hidden&&$('paceNote').hidden)
})

test('muted rooms can enable voice, and unsupported audio falls back to browser speech or notes alone',async()=>{
  const {at,driver,played,env,$}=await game('spruce','notes',false)
  env.sfx=false;at(50)
  assert.equal(played.length,0)
  driver.room(env.me,'spruce',true)
  assert.equal($('roomPace').hidden,false)
  $('roomPaceMode').onchange({target:{value:'voice'}})
  assert.equal(env.sfx,true)
  at(55)
  assert.match(played[0].text,/right six/)
  assert.equal(played[0].volume,.7)
  env.Online.ended=true;at(65)
  assert.equal(played.at(-1),'cancel')
  env.Online.ended=false;env.window.speechSynthesis=null;at(225)
  assert.equal($('paceCall').textContent,'left 3')
  $('paceChoices').children[2].onclick()
  at(240)
  assert.ok($('paceNote').hidden)
})

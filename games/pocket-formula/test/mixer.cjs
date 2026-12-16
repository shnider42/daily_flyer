'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {Script}=require('node:vm')
const read=name=>readFileSync(join(__dirname,'../public',name),'utf8')
const index=read('index.html')
const scripts=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race','garage','sound-demo','mixer','game']
const gameScript=new Script(scripts.map(name=>read(name+'.js')).join('\n;\n')+
  '\n;({Garage,SoundDemo,frame,get me(){return me},get count(){return count}})')

// Run the real garage, mixer and frame loop. Record what reaches the
// audio engine and let each test decide when the long-press timer fires.
function game(prefs={}){
  const nodes=new Map(),buttons=[],audio={},events={}
  const noop=()=>{}
  let hold
  function element(id){
    return {id,style:{setProperty:noop},dataset:{},children:[],focus:noop,
      setAttribute(k,v){this[k]=v},
      add(child){this.children.push(child)},
      append(...list){this.children.push(...list);for(const el of list)if(el.id)nodes.set(el.id,el)},
      replaceChildren(...list){this.children=list},
      querySelector:s=>$(id+s),querySelectorAll(){return this.children},
      classList:{toggle:noop,contains:noop}}
  }
  function $(id){
    if(!nodes.has(id))nodes.set(id,element(id))
    return nodes.get(id)
  }
  for(const [,key,value] of index.matchAll(/<button data-(series|mix)="([^"]+)"/g)){
    const b=element()
    b.dataset[key]=value
    $(key==='series'?'series':'mixChoices').append(b)
    buttons.push(b)
  }
  const env={
    $,location:{search:''},URLSearchParams,
    document:{createElement:()=>element(),querySelector:$,addEventListener:noop,
      querySelectorAll:s=>buttons.filter(b=>Object.hasOwn(b.dataset,s.slice(6,-1)))},
    window:{addEventListener:(k,f)=>events[k]=f},navigator:{maxTouchPoints:2},Option:class {},
    localStorage:{getItem:k=>prefs[k],setItem:(k,v)=>prefs[k]=v},
    RaceAudio:{setMix:mix=>audio.mix=mix,setSpotter:on=>audio.voice=on,silence:()=>audio.last=null,
      unlock:noop,update:car=>audio.last=car},
    Online:{stop:noop,init:noop,advance:()=>audio.advanced=true},
    onkeydown:null,onkeyup:null,onblur:null,requestAnimationFrame:noop,installRaceViewport:noop,
    dirty:false,samples:0,frameSum:0,carReport:noop,inspectCar:noop,sampleFrame:noop,drawWorld:noop,drawHud:noop,
    performance:{now:()=>0},queueMicrotask:noop,setTimeout:fn=>{hold=fn;return 1},clearTimeout:()=>hold=null
  }
  const app=gameScript.runInNewContext(env)
  const click=id=>$(id).onclick({detail:1})
  const slide=(key,value)=>{const slider=$('mix-'+key);slider.value=String(value);slider.oninput()}
  const choose=(key,value)=>buttons.find(b=>b.dataset[key]===value).onclick()
  const key=code=>env.onkeydown({code,preventDefault:noop})
  return {$,app,audio,click,slide,choose,key,events,online:env.Online,fireHold:()=>hold?.()}
}

test('global mute survives reload and restores the previous master volume',()=>{
  const prefs={'pf.mix.master':'oops','pf.mix.formula':'{'}
  const a=game(prefs)
  a.click('mixBtn')
  assert.equal(a.audio.mix.master,100)
  assert.ok(a.$('mixRadio').hidden)
  a.slide('master',41)
  a.slide('engine',17)
  a.slide('far',0)
  a.click('mixMute')
  assert.equal(a.audio.mix.master,0)
  const b=game(prefs)
  b.click('mixBtn')
  assert.equal(b.audio.mix.master,0)
  assert.ok(b.$('mixPreview').disabled)
  b.click('mixMute')
  assert.equal(b.audio.mix.master,41)
  assert.equal(b.audio.mix.engine,17)
  assert.equal(b.audio.mix.far,0)
  b.slide('master',0)
  assert.equal(b.$('sound')['aria-pressed'],'false')
  b.slide('master',35)
  assert.equal(b.audio.mix.master,35)
  assert.equal(b.$('sound')['aria-pressed'],'true')
})

test('editing a preset seeds Custom without overwriting the preset or the other series',()=>{
  const prefs={}
  const a=game(prefs)
  a.click('mixBtn')
  a.slide('master',68)
  a.slide('engine',17)
  a.click('mixDone')
  a.choose('series','stock')
  assert.equal(a.audio.mix.engine,100)
  assert.equal(a.audio.mix.master,68)
  a.click('mixBtn')
  a.choose('mix','night')
  const night={...a.audio.mix}
  assert.ok(night.engine<100&&night.impact<100)
  a.slide('engine',61)
  assert.deepEqual({...a.audio.mix},{...night,engine:61})
  a.choose('mix','night')
  assert.deepEqual({...a.audio.mix},night)
  const b=game(prefs)
  b.click('mixBtn')
  assert.deepEqual({...b.audio.mix},night)
  b.choose('mix','custom')
  assert.equal(b.audio.mix.engine,61)
  b.click('mixReset')
  assert.equal(b.audio.mix.engine,100)
  assert.equal(b.audio.mix.master,68)
  b.click('mixDone')
  b.choose('series','formula')
  assert.equal(b.audio.mix.engine,17)
})

test('stock spotter volume and garage voice toggle share mute state and retain the last level',()=>{
  const prefs={'pf.track':'talladega','pf.spotterVoice':'off'}
  const a=game(prefs)
  a.click('mixBtn')
  assert.equal(a.$('mixRadio').hidden,false)
  assert.equal(a.audio.voice,false)
  a.slide('spotter',47)
  assert.equal(a.audio.voice,true)
  assert.equal(a.$('spotterVoice')['aria-pressed'],'true')
  a.slide('spotter',0)
  assert.equal(a.audio.voice,false)
  a.click('mixDone')
  a.click('venue')
  a.click('spotterVoice')
  a.click('apply')
  const b=game(prefs)
  b.click('mixBtn')
  assert.equal(b.audio.voice,true)
  assert.equal(b.$('mix-spotter').value,'47')
  b.click('mixVoiceToggle')
  assert.equal(b.audio.voice,false)
  assert.equal(b.$('mix-spotter').value,'0')
})

for(const stock of [false,true])test('paused '+(stock?'V8':'V10')+' preview stops on blur, mute and Escape',()=>{
  const {app,click,events,key,audio}=game({'pf.track':stock?'talladega':'spa'})
  click('start')
  click('pause')
  const count=app.count
  click('mixBtn')
  click('mixPreview')
  app.frame(50)
  assert.equal(audio.last.stock,stock)
  assert.notEqual(audio.last,app.me)
  assert.equal(app.count,count)
  events.blur()
  assert.equal(app.SoundDemo.playing,false)
  click('mixPreview')
  click('mixMute')
  assert.equal(app.SoundDemo.playing,false)
  click('mixMute')
  click('mixPreview')
  assert.ok(app.SoundDemo.playing)
  key('Escape')
  assert.equal(app.SoundDemo.playing,false)
  assert.equal(audio.last,null)
  assert.ok(!app.Garage.sheet)
})

test('HUD tap mutes, hold opens the mixer without muting and solo countdown waits for Done',()=>{
  const {$,app,audio,click,fireHold}=game()
  click('start')
  const sound=$('sound'),count=app.count
  sound.onpointerdown({button:0})
  sound.onpointerup()
  fireHold()
  click('sound')
  assert.equal(audio.mix.master,0)
  assert.ok(!app.Garage.sheet)
  click('sound')
  sound.onpointerdown({button:0})
  fireHold()
  sound.onpointerup()
  click('sound')
  assert.equal(app.Garage.sheet,'soundMix')
  assert.equal(audio.mix.master,100)
  app.frame(50)
  assert.equal(app.count,count)
  click('mixDone')
  app.frame(100)
  assert.ok(app.count<count)
})

for(const active of [false,true])test((active?'online':'retired')+' mixing keeps live race audio and simulation running',()=>{
  const {$,app,online,audio,click,key,slide}=game()
  click('start')
  if(active)online.active=true
  else app.me.d.out='Accident'
  const count=app.count
  key('KeyM')
  assert.equal(app.Garage.sheet,'soundMix')
  assert.ok($('mixPreview').hidden)
  click('mixPreview')
  slide('near',31)
  app.frame(50)
  assert.equal(app.SoundDemo.playing,false)
  assert.equal(audio.mix.near,31)
  assert.equal(audio.last,app.me)
  assert.ok(active?audio.advanced:app.count<count)
})

test('guitar and drums inherit previous track volume, then save independently for each series',()=>{
  const prefs={'pf.mix.formula':JSON.stringify({choice:'custom',custom:{trackside:28}})}
  const a=game(prefs)
  a.click('mixBtn')
  assert.equal(a.audio.mix.music,28)
  a.slide('music',86)
  assert.equal(a.audio.mix.trackside,28)
  const b=game(prefs)
  b.click('mixBtn')
  assert.equal(b.audio.mix.music,86)
  b.slide('trackside',0)
  assert.equal(b.audio.mix.music,86)
  b.click('mixDone')
  b.choose('series','stock')
  assert.equal(b.audio.mix.music,100)
})

'use strict'
const Mixer=(()=>{
  // Channel mixes follow the car being driven, including a guest who
  // joined a different series. Master volume and the quick mute are global.
  const presets={
    custom:{engine:100,gearbox:100,tires:100,wind:100,near:100,far:100,impact:100,trackside:100,music:100,spotter:100},
    driver:{engine:94,gearbox:68,tires:100,wind:52,near:75,far:40,impact:72,trackside:64,music:64,spotter:100},
    trackside:{engine:32,gearbox:18,tires:78,wind:42,near:100,far:100,impact:81,trackside:100,music:100,spotter:80},
    night:{engine:42,gearbox:20,tires:42,wind:24,near:44,far:30,impact:20,trackside:32,music:32,spotter:52}
  }
  const profiles={},rows={}
  const pace=()=>typeof CoDriver!=='undefined'&&CoDriver.supported
  const voice=()=>pace()?CoDriver.voice:Garage.voice
  const setVoice=on=>pace()?CoDriver.setVoice(on):Garage.setVoice(on)
  const series=()=>Roster.dedicated(me.kind)?me.kind:me.stock?'stock':'formula'
  const profile=()=>profiles[series()]
  const values=()=>profile().choice==='custom'?profile().custom:presets[profile().choice]
  const valid=n=>Number.isInteger(n)&&n>=0&&n<=100
  let master=100,live=false,opener
  function read(name){
    let data
    try{data=JSON.parse(pref('mix.'+name,'null'))}catch{}
    const choice=typeof data?.choice==='string'&&Object.hasOwn(presets,data.choice)?data.choice:'custom'
    const custom={...presets.custom}
    for(const k of Object.keys(custom)){
      // Older mixes used Track ambience for the band too. Preserve
      // the saved volume until the player moves the new fader.
      const v=data?.custom?.[k]??(k==='music'?data?.custom?.trackside:undefined)
      if(valid(v)&&(k!=='spotter'||v>0))custom[k]=v
    }
    return {choice,custom}
  }
  function apply(){
    if(!profiles.formula||!me)return
    RaceAudio.setMix({...values(),master:sfx?master:0})
  }
  function paint(key,value){
    const {slider,out}=rows[key]
    if(Number(slider.value)!==value)slider.value=String(value)
    const pct=value+'%'
    slider.style.setProperty('--fill',pct)
    slider.setAttribute('aria-valuetext',pct)
    out.textContent=pct
  }
  function cue(){
    const playing=SoundDemo.playing
    const shortcut=typeof Controller!=='undefined'&&Controller.key?.('mix')
    const message=!sfx?'Sound muted':live?'Live race audio':playing?
      RaceAudio.needsGesture?'Click to enable audio':SoundDemo.cue:
      shortcut?shortcut+' on track':touch?'Hold SFX to mix':'M on track or open Settings'
    if($('mixCue').textContent!==message)$('mixCue').textContent=message
  }
  function transport(){
    const playing=SoundDemo.playing
    const preview=$('mixPreview')
    preview.hidden=live
    preview.disabled=!sfx
    preview.setAttribute('aria-pressed',String(playing))
    $('mixPlay').textContent=playing?'Stop':'Preview'
    $('mixMute').textContent=sfx?'Mute':'Unmute'
    $('mixMute').setAttribute('aria-pressed',String(!sfx))
    $('mixVoiceToggle').textContent=voice()?'On':'Off'
    $('mixVoiceToggle').setAttribute('aria-pressed',String(voice()))
    cue()
  }
  function show(){
    const mix=values()
    const bike=me.kind==='bike',pod=me.kind==='pod',team=me.kind==='chariot'
    const name=series()
    const engine=me.kind==='tuner'?Roster.tuner(me.tunerModel).engine:me.kind==='prototype'?'Hybrid V6':me.kind==='atv'?'Single':me.kind==='rally'?'Turbo four':
      bike?'Twin':pod?Roster.pod(me.podModel).name:team?'Team':me.stock?'V8':'V10'
    const group=bike?'bikes':pod?'pods':team?'teams':me.kind==='atv'?'ATVs':'cars'
    $('mixSeries').textContent=Roster.labels[name]+' · '+engine
    rows.engine.title.textContent=pod?'Turbines':team?'Hooves & wheels':engine+' engine'
    rows.near.title.textContent='Nearby '+group
    rows.far.title.textContent='Distant '+group
    rows.gearbox.wrap.hidden=team||pod
    rows.tires.title.textContent=pod?'Nearby tires':team?'Gravel':'Tires & gravel'
    $('mixRadio').hidden=!me.stock&&!pace()
    const label=pace()?'Co-driver voice':'Spotter voice'
    rows.spotter.title.textContent=label
    $('mixVoiceToggle').setAttribute('aria-label',label)
    for(const b of $('mixChoices').querySelectorAll('button'))b.setAttribute('aria-pressed',String(profile().choice===b.dataset.mix))
    paint('master',sfx?master:0)
    for(const key of Object.keys(mix))paint(key,key==='spotter'&&!voice()?0:mix[key])
    transport()
  }
  function commit(){
    store('mix.'+series(),JSON.stringify(profile()))
    apply();show()
  }
  function enable(on){
    if(!on)SoundDemo.stop()
    if(sfx!==on)setAudio(on)
    else apply()
    paint('master',sfx?master:0)
    transport()
  }
  function change(key,v){
    if(key==='master'){
      if(v>0){master=v;store('mix.master',String(master))}
      enable(v>0)
      return
    }
    if(key==='spotter'){
      if(voice()!==(v>0))setVoice(v>0)
      if(!v){show();return}
    }
    // Presets are immutable. Editing one seeds the next custom mix.
    if(profile().choice!=='custom'){
      profile().custom={...values()}
      profile().choice='custom'
    }
    profile().custom[key]=v
    if(key==='music'&&SoundDemo.playing)SoundDemo.auditionMusic()
    commit()
  }
  function row(parent,key,name){
    const wrap=document.createElement('label'),title=document.createElement('span')
    const slider=document.createElement('input'),out=document.createElement('output')
    title.textContent=name;title.id='mixLabel-'+key
    slider.type='range';slider.id='mix-'+key
    slider.min=0;slider.max=100;slider.step=1
    slider.setAttribute('aria-labelledby',title.id)
    out.setAttribute('for',slider.id)
    slider.oninput=()=>change(key,Number(slider.value))
    wrap.append(title,slider,out)
    $(parent).append(wrap)
    rows[key]={slider,title,out,wrap}
  }
  function open(){
    if(Garage.sheet&&Garage.sheet!=='options')return
    opener=document.activeElement
    live=state==='run'&&(Online.active||!!me.d.out)
    if(!live)RaceAudio.silence()
    Garage.modal('soundMix')
    show()
    rows.master.slider.focus({preventScroll:true})
  }
  function leave(){
    SoundDemo.stop()
    if(state==='run'&&!live){
      last=performance.now()
      if(sfx)RaceAudio.unlock()
    }
    live=false
    const previous=opener
    opener=null
    queueMicrotask(()=>{if(!Garage.sheet&&previous?.isConnected)previous.focus?.({preventScroll:true})})
  }
  function step(dt){
    if(!SoundDemo.playing)return
    SoundDemo.step(Math.min(dt,.2))
    cue()
  }
  function init(){
    for(const name of Roster.seriesIds)if(name!=='chaos')profiles[name]=read(name)
    const volume=Number(pref('mix.master','100'))
    if(valid(volume)&&volume>0)master=volume
    row('mixVolume','master','Master')
    row('mixCar','engine','Engine')
    row('mixCar','gearbox','Gearbox')
    row('mixCar','tires','Tires & gravel')
    row('mixCar','wind','Wind')
    row('mixTrack','near','Nearby cars')
    row('mixTrack','far','Distant cars')
    row('mixTrack','impact','Crashes & debris')
    row('mixTrack','trackside','Track ambience')
    rows.trackside.slider.title='Crowds, scenery, pit stops and footsteps'
    row('mixTrack','music','Music')
    row('mixVoice','spotter','Spotter voice')
    for(const b of $('mixChoices').querySelectorAll('button'))b.onclick=()=>{
      profile().choice=b.dataset.mix
      commit()
    }
    $('mixBtn').onclick=open
    $('mixDone').onclick=()=>Garage.back()
    $('mixMute').onclick=()=>enable(!sfx)
    $('mixVoiceToggle').onclick=()=>{setVoice(!voice());show()}
    $('mixReset').onclick=()=>{
      profiles[series()]={choice:'custom',custom:{...presets.custom}}
      commit()
    }
    $('mixPreview').onclick=()=>{
      if(!sfx||live)return
      if(SoundDemo.playing)SoundDemo.stop()
      else SoundDemo.start(!!me.stock,Roster.dedicated(me.kind)?me.kind:undefined,me.podModel,me.tunerModel)
      transport()
    }
    const stopPreview=()=>{
      if(SoundDemo.playing){SoundDemo.stop();transport()}
    }
    window.addEventListener('pagehide',stopPreview)
    window.addEventListener('blur',stopPreview)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPreview()})
    // A tap keeps the original instant mute. A hold opens the same mix
    // even when the player is watching from a retired car with no pause.
    let hold,held=false
    const sound=$('sound')
    const cancel=()=>clearTimeout(hold)
    sound.onpointerdown=e=>{
      if(e.button!==0)return
      cancel();held=false
      hold=setTimeout(()=>{
        if(state!=='run'||document.hidden||Garage.sheet)return
        held=true;open()
      },500)
    }
    sound.onpointerup=sound.onpointerleave=sound.onpointercancel=cancel
    sound.oncontextmenu=e=>e.preventDefault()
    sound.onclick=e=>{
      if(held&&e?.detail!==0){held=false;return}
      setAudio(!sfx)
    }
  }
  return {init,open,leave,apply,step}
})()

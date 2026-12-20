'use strict'

// Pace notes belong to the local seat. Read the same metre position as
// the HUD, including after a network correction or a mid-stage rejoin.
const CoDriver=(()=>{
  const grades=['','one','two','three','four','five','six']
  const distances=['','fifty','one hundred','one fifty','two hundred']
  const modes={voice:'Voice + notes',notes:'Notes only',off:'Off'}
  const supported=(car,track)=>car?.kind==='rally'&&!!worldTracks[track]?.notes?.length
  const word=n=>n.type==='turn'?n.dir+' '+grades[n.grade]:n.surface||n.type
  const label=n=>n.type==='turn'?n.dir+' '+n.grade:word(n)
  // Combine a surface change at a bend with the bend itself. Never let
  // a gravel announcement take the place of a jump or turn warning.
  function route(track,lap,laps){
    const notes=track.notes.map(n=>({...n,s:n.s+lap*track.length}))
    for(const n of notes){
      if(n.type!=='surface')continue
      const bend=notes.find(b=>b.type==='turn'&&b.s>=n.s-18&&b.s<=n.s+90)
      if(bend){bend.surface=n.surface;n.merged=true}
    }
    if(!track.stage&&lap+1>=laps)notes.push({s:track.length*laps,type:'finish'})
    return notes.filter(n=>!n.merged)
  }
  function lead(n,v){
    // About three seconds at speed, longer for braking into hairpins
    // and for getting the car straight before leaving a jump.
    const seconds=n.type==='turn'?3.1+(4-n.grade)*.27:
      n.type==='jump'?3.65:n.type==='surface'?2.35:3
    return Math.min(240,Math.max(40,14+v*seconds))
  }
  function link(n,next){
    if(next?.type!=='turn')return ''
    const gap=next.s-n.s-(n.span||0)
    if(gap>(n.type==='jump'?115:55))return ''
    if(n.dir===next.dir&&gap<=22){
      if(next.grade<n.grade)return 'tightens'
      if(next.grade>n.grade)return 'opens'
    }
    return 'into'
  }
  function phrase(n,next,s,v){
    const d=n.s-s
    if(d>lead(n,v)||d<Math.max(4,v*.35))return
    const parts=[],join=link(n,next)
    const pair=join&&next.s-n.s<Math.max(80,v*3.2)
    const space=d>v*2&&(!next||next.s-n.s>v*1.9)
    if(space&&(n.type==='jump'||n.grade===1))parts.push('caution')
    else if(space&&n.type==='turn'&&n.surface)parts.push(n.surface)
    else if(space&&!pair&&n.type!=='surface'){
      const fifties=Math.round(d/50)
      if(distances[fifties]&&Math.abs(fifties*50-d)<=15)parts.push(distances[fifties])
    }
    parts.push(word(n))
    if(pair)parts.push(join,word(next))
    return {parts,through:pair?next.s:n.s}
  }

  // Fetch only on a course with notes. No async completion can start a
  // stale call. The next frame decides what the driver still needs.
  let loading,bank,clips,failed=false,current
  function load(){
    if(loading||typeof fetch==='undefined')return
    const asset=(name,method)=>fetch('codriver.'+name+'?v=1').then(r=>{
      if(!r.ok)throw Error('Missing pace notes')
      return r[method]()
    })
    loading=Promise.all([asset('json','json'),asset('mp3','arrayBuffer')])
    loading.catch(()=>{failed=true})
  }
  let decoding=false
  function decode(bus){
    if(!loading||!bus||decoding||failed)return
    decoding=true
    loading.then(async([ranges,bytes])=>{
      const buffer=await bus.context.decodeAudioData(bytes)
      if(!buffer?.duration)throw Error('Missing voice')
      clips=ranges;bank=buffer
    }).catch(()=>{failed=true})
  }
  function stop(){
    const call=current
    current=null
    if(!call)return
    if(call.lines){
      for(const line of call.lines)try{line.stop();line.disconnect()}catch{}
    }else try{window.speechSynthesis.cancel()}catch{}
  }
  function say({parts,through:last},bus){
    const call={last}
    // A canceled sequence may have cut off the second bend. Mark it
    // consumed only when it played, then reassess from the current car.
    const done=()=>{if(current===call){current=null;through=last}}
    try{
      if(bank&&bus&&parts.every(key=>clips[key])){
        const ctx=bus.context
        let t=ctx.currentTime+.015
        current=call
        call.lines=[]
        for(const key of parts){
          const [offset,duration]=clips[key],line=ctx.createBufferSource()
          line.buffer=bank
          line.connect(bus)
          call.lines.push(line)
          line.start(t,offset,duration)
          t+=duration+.025
        }
        call.lines.at(-1).onended=done
        return
      }
      const synth=window.speechSynthesis
      if(!synth||synth.speaking||synth.pending||!window.SpeechSynthesisUtterance)return
      const text=parts[0]==='caution'||distances.includes(parts[0])?
        parts[0]+', '+parts.slice(1).join(' '):parts.join(' ')
      const voice=new window.SpeechSynthesisUtterance(text)
      voice.lang='en-US'
      voice.rate=1.2
      voice.volume=RaceAudio.noteVolume
      voice.onend=voice.onerror=done
      current=call
      synth.speak(voice)
    }catch{stop()}
  }

  const icons={
    tight:'M18 21V9C18 1 6 1 6 9V15M2 11L6 15L10 11',
    bend:'M18 21V13Q18 7 12 7H3M8 2L3 7L8 12',
    fast:'M18 21Q18 13 5 4M5 12V4H13',
    jump:'M2 18Q8 17 13 11M14 6L21 4L20 11M16 18H22',
    finish:'M4 22V3H20L16 8L20 13H4',
    surface:'M3 12L12 6L21 12L12 18ZM3 17L12 23L21 17'
  }
  let mode='voice',ready=false,enabled,muted
  let owner,track,lap,notes,through,peak,shown
  function display(n,next,s){
    const hud=$('paceNote')
    if(!n||n.s-s>320){if(!hud.hidden)hud.hidden=true;return}
    if(hud.hidden)hud.hidden=false
    if(shown!==n){
      shown=n
      hud.dataset.tone=n.type==='jump'||n.grade<=2?'red':n.grade<=4?'amber':n.type==='turn'?'green':'blue'
      const path=n.type==='turn'?n.grade===1?'tight':n.grade<=4?'bend':'fast':n.type
      $('pacePath').setAttribute('d',icons[path])
      $('pacePath').setAttribute('transform',n.dir==='right'?'translate(24 0) scale(-1 1)':'')
      $('paceCall').textContent=label(n)
      const join=link(n,next)
      $('paceNext').textContent=join?join+' '+label(next):n.type==='turn'&&n.surface?n.surface:''
    }
    const d=n.s-s,text=d<=0?'Now':Math.ceil(d)+' m'
    if($('paceMeters').textContent!==text)$('paceMeters').textContent=text
  }
  function sync(){
    $('paceSetup').hidden=!enabled
    const active=muted&&mode==='voice'?'notes':mode
    for(const b of $('paceChoices').children)b.setAttribute('aria-pressed',String(b.dataset.pace===active))
    $('paceChoices').firstElementChild.textContent=muted?'Unmute + voice':modes.voice
    $('roomPaceMode').options[0].text=muted?'Unmute + voice':modes.voice
    $('roomPaceMode').value=active
  }
  function choose(value){
    mode=value
    store('codriver',mode)
    if(mode==='voice'&&!sfx)setAudio(true)
    if(mode!=='voice')stop()
    muted=!sfx
    sync()
  }
  function room(car,id,available){
    if(!ready)return
    $('roomPace').hidden=!available||!supported(car,id)
    if(!$('roomPace').hidden&&sfx&&mode==='voice')load()
  }
  function update(){
    if(!ready)return
    const on=supported(me,circuit)
    if(enabled!==on||muted===sfx){
      enabled=on;muted=!sfx;sync()
    }
    const voice=on&&sfx&&mode==='voice'&&RaceAudio.noteVolume>0
    if(voice)load()
    if(!on||mode==='off'||state!=='run'||me.d.out||me.finished||me.walk||
       me.pit||me.reverse||me.v<0||Online.ended||Garage.sheet||document.hidden||
       typeof Cockpit!=='undefined'&&Cockpit.isOpen||
       typeof ActionWheel!=='undefined'&&ActionWheel.isOpen){
      if(state==='grid'||!on)owner=null
      if(current)stop()
      if(shown){shown=null;display()}
      return
    }
    const course=worldTracks[circuit],s=me.s,v=me.v
    const index=course.stage?0:Math.max(0,Math.floor(s/course.length))
    if(owner!==me||course!==track||index!==lap||s<peak-60){
      owner=me;track=course;lap=index;peak=s
      notes=route(track,lap,raceLaps)
      through=-Infinity
      stop()
    }
    peak=Math.max(peak,s)
    const bus=voice?RaceAudio.noteBus:null
    if(bus)decode(bus)
    if(count>0){display();return}
    const i=notes.findIndex(n=>n.s+(n.type==='turn'?Math.min(26,n.span*.3):0)>=s)
    display(notes[i],notes[i+1],s)
    if(current&&(!voice||s>current.last+20))stop()
    if(!voice||current||RaceAudio.needsGesture||v<1)return
    const j=notes.findIndex(n=>n.s>through&&n.s-s>=Math.max(4,v*.35))
    if(j===-1)return
    const call=phrase(notes[j],notes[j+1],s,v)
    if(call)say(call,bus)
  }
  function init(){
    const stored=pref('codriver','voice')
    if(Object.hasOwn(modes,stored))mode=stored
    $('timedRules').insertAdjacentHTML('afterend',
      '<div id="paceSetup" hidden><h2 id="paceTitle">Co-driver</h2>'+
      '<div class="choices" id="paceChoices" role="group" aria-labelledby="paceTitle"></div>'+
      '<p>1 is tightest · 6 is fastest. Distances are in metres.</p></div>')
    $('roomActions').insertAdjacentHTML('beforebegin',
      '<div id="roomPace" hidden><label>Co-driver<select id="roomPaceMode"></select></label></div>')
    for(const [id,text] of Object.entries(modes)){
      const b=document.createElement('button')
      b.type='button';b.dataset.pace=id;b.textContent=text;b.onclick=()=>choose(id)
      $('paceChoices').append(b)
      $('roomPaceMode').add(new Option(text,id))
    }
    $('roomPaceMode').onchange=e=>choose(e.target.value)
    $('hud').insertAdjacentHTML('beforeend',
      '<div id="paceNote" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path id="pacePath"/></svg>'+
      '<div><b id="paceCall"></b> <span id="paceMeters"></span><small id="paceNext"></small></div></div>')
    window.addEventListener('pagehide',stop)
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
    ready=true
    update()
  }
  return {init,update,room,stop,get voice(){return mode==='voice'},setVoice:on=>choose(on?'voice':'notes'),
    get speaking(){return !!current},get supported(){return supported(me,circuit)}}
})()

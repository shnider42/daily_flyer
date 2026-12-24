import {sample,dist,clamp} from './physics.js'

export const mixDefaults={clubVolume:90,crowdVolume:55,airVolume:0,rollVolume:15}
// The sound bank keeps the original key for the new isolated bird calls.
const birdGain=.135

// The mix follows simulation events so skips, replays and accelerated play
// do not leave a queue of stale hits behind.
export function createMix(bank,prefs){
  let ctx,master,buses={},hidden=false,inside=false,style=null,ambience,roll
  let cursor=0,skipped=false,cupPlayed=false,previewID=0,decoded
  const clips={},voices=new Set()
  const audible=()=>ctx&&prefs.sound&&!hidden
  const smooth=(param,v,t=.02)=>param.setTargetAtTime(v,ctx.currentTime,t)
  function level(id){
    const v=(prefs[id]??mixDefaults[id])/100
    // Give the quiet end of the ambience slider extra resolution.
    return id==='airVolume'?v*Math.sqrt(v):v
  }
  const birdRate=()=>style==='links'?.91:style==='parkland'?.96:1
  // Keep the roll below the impact sounds. Taper it further as the ball
  // slows below one yard per second. At 100% the original mix is restored.
  function rollingSound(lie,speed){
    const pace=clamp(speed/3,0,1)
    const taper=1-clamp(1-speed,0,1)*(1-level('rollVolume'))
    const surface=lie==='green'?.245:lie==='sand'?.025:.135
    return {gain:pace*taper*surface,rate:.58+.59*pace}
  }
  function fade(v,t=.028){
    if(!v||v.done)return
    v.done=true
    v.gain.gain.cancelScheduledValues(ctx.currentTime)
    smooth(v.gain.gain,0,t)
    v.src.stop(ctx.currentTime+t*5)
    voices.delete(v)
  }
  function clear(group){
    for(const v of voices)if(!group||v.group===group)fade(v)
  }
  function voice(name,vol,rate=1,{delay=0,pan=0,loop=false,bus='clubVolume',group='shot',offset=0}={}){
    if(!audible()||!clips[name])return
    const src=ctx.createBufferSource(),gain=ctx.createGain()
    src.buffer=clips[name];src.loop=loop;src.playbackRate.value=rate
    gain.gain.value=vol
    src.connect(gain)
    const dest=buses[bus]
    if(pan&&ctx.createStereoPanner){
      const stereo=ctx.createStereoPanner()
      stereo.pan.value=pan;gain.connect(stereo);stereo.connect(dest)
    }else gain.connect(dest)
    const v={src,gain,group}
    voices.add(v)
    src.onended=()=>{v.done=true;voices.delete(v);src.disconnect();gain.disconnect()}
    src.start(ctx.currentTime+delay,offset)
    return v
  }
  function bed(){
    if(!audible()||!style||!prefs.airVolume){
      fade(ambience,.1);ambience=null;return
    }
    if(!ambience&&inside!=='mixer')ambience=voice('brook',0,birdRate(),{loop:true,bus:'airVolume',group:'course'})
    if(ambience){
      smooth(ambience.src.playbackRate,birdRate(),.3)
      // The mixer previews the actual course volume in isolation.
      smooth(ambience.gain.gain,inside==='mixer'?0:inside?birdGain*.2:birdGain,.06)
    }
  }
  function sync(){
    if(!ctx)return
    if(!audible()){
      clear();roll=null;ambience=null;previewID++
    }
    smooth(master.gain,audible()?.94:0,.01)
    for(const id in buses)smooth(buses[id].gain,level(id))
    if(!level('rollVolume')){fade(roll);roll=null}
    bed()
  }
  function unlock(){
    if(!prefs.sound||hidden)return
    if(!ctx){
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!Audio)return
      try{ctx=new Audio()}catch{return}
      master=ctx.createGain();master.connect(ctx.destination)
      for(const id in mixDefaults){
        const bus=buses[id]=ctx.createGain()
        bus.gain.value=level(id)
      }
      // Muting clubs and ball still silences every ball sound, including roll.
      for(const id in buses)buses[id].connect(id==='rollVolume'?buses.clubVolume:master)
      decoded=Promise.all(Object.entries(bank).map(async ([name,bytes])=>{
        try{clips[name]=await ctx.decodeAudioData(bytes.slice().buffer)}catch{/* Allow partial codec support. */}
      })).then(bed)
      sync()
    }
    if(ctx.state!=='running')ctx.resume().catch(()=>{})
  }
  function visibility(value){
    hidden=value
    if(!ctx)return
    sync()
    if(hidden)ctx.suspend().catch(()=>{})
    else unlock()
  }
  function course(next){
    if(!next||style!==next){clear('shot');roll=null}
    style=next;bed()
  }
  function menu(open){
    previewID++;clear('preview')
    inside=open;bed()
  }
  async function preview(key){
    unlock()
    const token=++previewID
    clear('preview')
    await decoded
    if(!audible()||token!==previewID)return
    const opts={group:'preview'}
    if(key==='strike'){
      voice('whoosh',.48,1,opts)
      voice('drive',.94,1,{...opts,delay:.264})
    }else if(key==='roll'&&level('rollVolume')){
      const {gain,rate}=rollingSound('green',2)
      const v=voice('roll',gain,rate,{...opts,bus:'rollVolume'})
      if(v)v.gain.gain.setTargetAtTime(0,ctx.currentTime+1.3,.16)
    }else if(key==='gallery')voice('gallery',.8,1,{...opts,bus:'crowdVolume'})
    else if(key==='brook'&&prefs.airVolume){
      const v=voice('brook',birdGain,birdRate(),{...opts,bus:'airVolume'})
      if(v){
        v.gain.gain.setTargetAtTime(0,ctx.currentTime+2.1,.14)
        v.src.stop(ctx.currentTime+3)
      }
    }
  }
  function begin(){
    clear('shot');cursor=0;roll=null;skipped=false;cupPlayed=false
  }
  function swing(s,lead){
    if(s.club===13||s.mode==='Chip')return
    const rate=.79+.16*s.power
    voice('whoosh',(.14+.41*s.power)*(s.mode==='Pitch'?.58:1),rate,
      {offset:Math.max(0,.252-lead*rate),delay:Math.max(0,lead-.252/rate),pan:s.left?.26:-.26})
  }
  function strike(s){
    const {club,lie,mode,power}=s
    const strength=Math.sqrt(clamp(power,0,1)),pan=s.left?-.09:.09
    const quality=1-.24*Math.abs(s.miss||0)
    if(club===13){
      voice('putt',.32+.39*strength,1.02+.17*strength,{pan})
      return
    }
    const level=(.28+.72*strength)*quality
    if(lie==='sand'){
      voice('sand',.6+.38*strength,.9+.15*strength,{pan})
      voice('wedge',.29*level,1.03,{delay:.022})
      return
    }
    const pitch=.89+.12*strength-.08*(1-quality)
    if(club===0)voice('drive',.94*level,pitch,{pan})
    else if(club<3){
      voice('drive',.65*level,pitch*.85,{pan})
      voice('iron',.29*level,pitch*.92,{pan})
    }else if(club<9&&mode!=='Chip')voice('iron',.96*level,pitch*(.91+club*.014),{pan})
    else voice('wedge',(mode==='Chip'?.64:.92)*level,pitch*(mode==='Chip'?1.17:1),{pan})
    if(lie==='rough'||lie==='fringe')voice('grass',level*(lie==='rough'?.39:.18),.86,{delay:.015})
  }
  function impact({lie,speed},g){
    const level=clamp(Math.sqrt(speed/24),.08,1)
    const pan=clamp(g.s.shape*(g.s.left?-.31:.31),-.36,.36)
    if(lie==='water')voice('water',.6+.35*level,.93+.13*level,{pan})
    else if(lie==='tree')voice('wood',.48+.43*level,.86+.22*level,{pan})
    else if(lie==='sand')voice('sand',.21+.39*level,.8+.12*level,{pan})
    else if(lie!=='ob'){
      const soft=lie==='green'||lie==='fringe',rough=lie==='rough'
      voice('grass',(.05+.58*level)*(soft?.8:rough?.72:1),(rough?.79:soft?1.19:1.03)+.22*(1-level),{pan})
    }
  }
  function endRoll(shot){
    fade(roll);roll=null
    if(shot.cup&&!cupPlayed){
      cupPlayed=true;voice('cup',.95,1.12)
    }
  }
  function travel(g,p,h){
    if(skipped)return
    const {shot,time}=g
    while(cursor<shot.impacts.length&&shot.impacts[cursor].t<=time)impact(shot.impacts[cursor++],g)
    if(time>=shot.duration){endRoll(shot);return}
    if(shot.rollStart==null||time<shot.rollStart||!audible()||!level('rollVolume'))return
    const speed=dist(p,sample(shot.path,Math.max(0,time-.06)))/.06
    const {gain,rate}=rollingSound(h.lie(p.x,p.d),speed)
    if(!roll&&speed>.13)roll=voice('roll',0,rate,{loop:true,bus:'rollVolume'})
    if(roll){
      smooth(roll.gain.gain,gain,.045)
      smooth(roll.src.playbackRate,rate,.06)
    }
  }
  function skip(g){
    if(!skipped&&g.shot.hazard==='water'&&cursor<g.shot.impacts.length)voice('water',.72)
    skipped=true;endRoll(g.shot)
  }
  function finish(g,h,strokes){
    endRoll(g.shot)
    if(!g.shot.cup||h.ci===-1)return
    const n=g.strokes??strokes
    const big=n<h.par||g.shot.total>=12
    if(big||n===h.par||g.shot.total>2)
      voice(big?'gallery':'clap',big?(n<=h.par-2?.98:.74):.54,1,{delay:.05,bus:'crowdVolume',pan:.12})
  }
  return {unlock,sync,visibility,course,menu,preview,begin,swing,strike,travel,skip,finish}
}

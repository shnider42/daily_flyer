// Riftburn • 44.1 kHz stereo masters. Native playback and envelopes run on
// the audio clock, so the beat stays fixed even when a frame runs long.
import {lines} from './lines.js'
const durations = [40, 56*240/144, 48*240/116, 64*240/174,80]
const localSlot = durations.length
const clamp = (x,max=1) => Math.max(0,Math.min(max,Number(x)||0))
let ctx, scoreBus, fxBus, engineBus, wind, rumble, turbine, noise
let selection = 0, active, error = '', hidden = false
let musicLevel = .8, effectLevel = .7, throttle = 0
let voiceBus, voiceLevel = .87, voiceLoad, speech, speechRequest = 0
let localBuffer, localRequest = 0
const cache = new Map(), pending = new Map(), lastFX = {}
const gain = (dest,level) => {
  const node = ctx.createGain()
  node.gain.value = level
  node.connect(dest)
  return node
}
const smooth = (param,value,tau=.03) => param.setTargetAtTime(value,ctx.currentTime,tau)
function init() {
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) throw new Error('No Web Audio support')
  ctx = new AC()
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -4
  limiter.knee.value = 4
  limiter.ratio.value = 10
  limiter.attack.value = .002
  limiter.release.value = .12
  limiter.connect(ctx.destination)
  scoreBus = gain(limiter,musicLevel*.81)
  fxBus = gain(limiter,effectLevel*.76)
  voiceBus = gain(limiter,voiceLevel)
  noise = ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
  const a = noise.getChannelData(0)
  for (let i=0; i<a.length; ++i) a[i]=Math.random()*2-1
  engineBus = gain(fxBus,0)
  const loop = ctx.createBufferSource()
  loop.buffer = noise
  loop.loop = true
  wind = ctx.createBiquadFilter()
  wind.type='lowpass'
  wind.frequency.value=480
  wind.Q.value=.38
  loop.connect(wind)
  wind.connect(gain(engineBus,.67))
  loop.start()
  const hum = (pitch,volume,type) => {
    const o = ctx.createOscillator()
    o.frequency.value=pitch
    o.type=type
    o.connect(gain(engineBus,volume))
    o.start()
    return o
  }
  rumble=hum(60,.074,'triangle')
  turbine=hum(132,.018,'sine')
  engine(throttle,true)
}
function engine(power,force=false) {
  const v=clamp(power,2)
  if (!force && v && throttle && Math.abs(v-throttle)<.009) return
  if (!force && throttle===v) return
  throttle=v
  if (!ctx) return
  smooth(engineBus.gain, v ? .25+.33*v : 0,.073)
  smooth(wind.frequency, 300+440*v+v*v*170,.13)
  smooth(rumble.frequency, 48+33*v,.111)
  smooth(turbine.frequency, 138+109*v+57*Math.max(0,v-1),.164)
}
function balance(tau=.03) {
  if (ctx) smooth(scoreBus.gain,musicLevel*.81*(speech ? .5 : 1),tau)
}
function mix(music,effects,voice=.87) {
  musicLevel=clamp(music)
  effectLevel=clamp(effects)
  voiceLevel=clamp(voice)
  if (!ctx) return
  if (!voiceLevel) hush()
  balance()
  smooth(fxBus.gain,effectLevel*.76)
  smooth(voiceBus.gain,voiceLevel)
}
const decode = bytes => new Promise((resolve,reject)=>ctx.decodeAudioData(bytes,resolve,reject))
function hush() {
  ++speechRequest
  if (!speech) return
  const old=speech
  speech=null
  smooth(old.fader.gain,0,.004)
  old.source.stop(ctx.currentTime+.025)
  balance(.095)
}
async function say(id) {
  const line=lines[id]
  if (!ctx || hidden || !voiceLevel || !Array.isArray(line)) return false
  hush()
  const ticket=speechRequest
  try {
    // Share a single decoded sprite. A newer line or pause supersedes a
    // pending request, even if the first download is still in flight.
    if (!voiceLoad) {
      voiceLoad=fetch(new URL('./radio.mp3',import.meta.url),{cache:'force-cache'})
        .then(r=>{if (!r.ok) throw new Error('Radio offline'); return r.arrayBuffer()})
        .then(decode)
        .catch(err=>{voiceLoad=null; throw err})
    }
    const buffer=await voiceLoad
    if (ticket!==speechRequest || hidden || !voiceLevel) return false
    const source=ctx.createBufferSource(), fader=gain(voiceBus,1)
    source.buffer=buffer
    source.connect(fader)
    source.onended=()=>{
      source.disconnect(); fader.disconnect()
      if (source!==speech?.source) return
      speech=null
      balance(.095)
    }
    source.start(ctx.currentTime,line[0],line[1])
    speech={source,fader}
    balance(.025)
    return true
  } catch {
    // Captions still work if the browser cannot decode the radio.
    return false
  }
}
async function localSong(file) {
  const ticket=++localRequest
  if (!file?.size || typeof file.arrayBuffer!=='function') throw new Error('Choose a non-empty audio file.')
  if (file.size>32*1024*1024) throw new Error('Choose a file of 32 MB or less.')
  if (!/\.(mp3|m4a|wav)$/i.test(file.name||'') && !/^audio\/(mpeg|mp3|mp4|x-m4a|m4a|x-wav|wav|wave)$/i.test(file.type||'')) {
    throw new Error('Choose an MP3, M4A or WAV file.')
  }
  // Never upload the bytes or write them to storage. The slot goes away
  // on reload. Keep the previous selection if replacement fails.
  if (!ctx) init()
  resume()
  let decoded
  try {
    decoded=await decode(await file.arrayBuffer())
    if (!(decoded.duration>0) || !Number.isFinite(decoded.duration)) throw new Error()
  } catch {
    throw new Error('This song could not be decoded. Try a different MP3, M4A or WAV.')
  }
  if (ticket!==localRequest) throw new Error('A newer song was selected.')
  localBuffer=decoded
  for (const j of cache.keys()) if (j!==active?.i) cache.delete(j)
  return localBuffer.duration
}
function loadTrack(i) {
  if (i===localSlot) return Promise.resolve(localBuffer)
  if (cache.has(i)) return Promise.resolve(cache.get(i))
  if (pending.has(i)) return pending.get(i)
  const url = new URL('./music/'+i+'.mp3',import.meta.url)
  const work = fetch(url,{cache:'force-cache'}).then(r=>{
    if (!r.ok) throw new Error('Track unavailable')
    return r.arrayBuffer()
  }).then(decode)
    .then(b=>{
      // Keep two decoded buffers on phones. Other masters stay HTTP-cached.
      if (i===selection) {
        cache.set(i,b)
        for (const j of cache.keys()) if (cache.size>(localBuffer?1:2) && j!==i) cache.delete(j)
      }
      return b
    }).finally(()=>pending.delete(i))
  pending.set(i,work)
  return work
}
function current(i) {
  return active?.i===i && (i!==localSlot || active.source.buffer===localBuffer)
}
function startTrack(i,b) {
  if (selection!==i || current(i) || (i===localSlot && b!==localBuffer)) return
  const now=ctx.currentTime
  const source=ctx.createBufferSource(), fader=gain(scoreBus,0)
  source.buffer=b
  source.loop=true
  // Safari versions differ on stripping MP3 encoder priming and padding.
  const length=i===localSlot?b.duration:durations[i]
  const extra=Math.max(0,b.duration-length)
  const offset=extra>.024 ? Math.min(extra,1105/44100) : 0
  const duration=Math.min(length,b.duration-offset)
  source.loopStart=offset
  source.loopEnd=offset+duration
  source.connect(fader)
  source.onended=()=>{source.disconnect(); fader.disconnect()}
  fader.gain.setValueAtTime(0,now)
  fader.gain.linearRampToValueAtTime(1,now+(active?.source ? .24 : .035))
  source.start(now,offset)
  if (active) {
    const prev=active
    const g=prev.fader.gain, v=g.value
    g.cancelScheduledValues(now)
    g.setValueAtTime(v,now)
    g.linearRampToValueAtTime(0,now+.29)
    prev.source.stop(now+.3)
  }
  active={i,source,fader,now,duration}
  error=''
}
function music(index) {
  const i=Math.trunc(clamp(index,localSlot))
  if (i===localSlot && !localBuffer) return
  selection=i
  error=''
  if (!ctx || current(i)) return
  return loadTrack(i).then(b=>startTrack(i,b)).catch(()=>{
    if (selection===i) error='Track failed to load. Tap to retry.'
  })
}
function resume() {
  if (hidden || !ctx || ctx.state==='running') return
  ctx.resume().catch(()=>{ error='Tap to enable audio.' })
}
function unlock() {
  try {
    const first=!ctx
    if (first) init()
    if (first || ctx.state!=='running') {
      // Start the silent source and request resume within the same gesture.
      resume()
      const ping=ctx.createBufferSource()
      ping.buffer=ctx.createBuffer(1,1,ctx.sampleRate)
      ping.connect(ctx.destination)
      ping.start()
    }
    if (first || error || (active?.i!==selection && !pending.has(selection))) return music(selection)
  } catch {
    error='Audio unavailable in this browser.'
  }
}
function pause(flag) {
  hidden=!!flag
  if (!ctx) return
  if (hidden) {hush();ctx.suspend().catch(()=>{})}
  else ctx.resume().catch(()=>{error='Tap to resume audio.'})
}
const intervals = {laser:.054, hit:.048, damage:.14, explode:.064, lock:.18, missile:.11, menu:.043}
function fx(name,amount=1) {
  if (!ctx || hidden || !effectLevel || amount<=0) return
  const now=ctx.currentTime
  if (now-(lastFX[name]??-1)<(intervals[name]??.055)) return
  lastFX[name]=now
  const intensity=clamp(amount,1.28)
  const jitter=.953+.094*Math.random()
  function shape(node,start,duration,volume,attack=.004) {
    const amp=gain(fxBus,0)
    const t=now+start
    amp.gain.setValueAtTime(0,t)
    amp.gain.linearRampToValueAtTime(volume*intensity,t+attack)
    amp.gain.exponentialRampToValueAtTime(.00008,t+duration)
    node.connect(amp)
    return t
  }
  function tone(start,end,len,vol,type='sine',offset=0) {
    const o=ctx.createOscillator(), t=shape(o,offset,len,vol)
    o.type=type
    o.frequency.setValueAtTime(start,t)
    o.frequency.exponentialRampToValueAtTime(end,t+len)
    o.start(t)
    o.stop(t+len+.013)
  }
  function hiss(start,end,len,vol,offset=0,q=.84,attack=.006) {
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter()
    src.buffer=noise
    src.loop=true
    filter.type='bandpass'
    filter.Q.value=q
    const t=shape(filter,offset,len,vol,attack)
    filter.frequency.setValueAtTime(start,t)
    filter.frequency.exponentialRampToValueAtTime(end,t+len)
    src.connect(filter)
    src.start(t,Math.random()*1.32)
    src.stop(t+len+.01)
  }
  function chime(notes,speed,vol) {
    notes.forEach((f,i)=>{
      tone(f,f*.998,.47,vol,'triangle',i*speed)
      tone(f*2.002,f*2,.23,vol*.34,'sine',i*speed)
    })
  }
  switch(name) {
    case 'menu':
      tone(770,570,.09,.11,'triangle')
      tone(1210,1140,.095,.066,'sine',.035)
      break
    case 'laser':
      tone(1230*jitter,132,.165,.149,'triangle')
      tone(225*jitter,77,.127,.105)
      hiss(4500,1150,.094,.178)
      break
    case 'missile':
      hiss(3100,190,.73,.51)
      hiss(660,2100,.58,.24,.04,2,.09)
      tone(130,39,.42,.225,'triangle')
      break
    case 'hit':
      hiss(4150,430,.151,.22)
      tone(633*jitter,197,.092,.087,'triangle')
      break
    case 'damage':
      tone(177,48,.445,.295,'triangle')
      tone(392,144,.22,.108,'sawtooth')
      hiss(2450,120,.336,.46)
      break
    case 'boss':
    case 'explode': {
      const scale=name==='boss'?1.74:1
      hiss(3900*jitter,123,.61*scale,.5)
      hiss(1100,66,1.12*scale,.61,.026,.77,.031)
      tone(134*jitter,34,.74*scale,.274,'triangle')
      tone(72*jitter,30,.646*scale,.19)
      if (name==='boss') {
        hiss(1800,95,1.39,.68,.37,.46,.05)
        tone(174,34,1.22,.32,'triangle',.43)
      }
      break
    }
    case 'gate':
      hiss(340,5100,.83,.45,0,.68,.209)
      tone(127,1170,.72,.23,'triangle')
      chime([587,880,1174],.105,.113)
      break
    case 'heal': chime([440,660,880,1320],.052,.157); break
    case 'roll':
      hiss(470,4490,.58,.38,0,1,.12)
      hiss(4100,190,.43,.36,.15,1.36,.042)
      break
    case 'win': chime([293.66,440,587.33,659.26,880,1174.66],.101,.176); break
    case 'lose':
      chime([349,293.66,220,146.83],.142,.18)
      hiss(1800,85,1.54,.34)
      break
    case 'lock':
      tone(1175,1175,.099,.102)
      tone(1568,1568,.121,.11,'sine',.074)
      break
  }
}
export const sound={
  unlock, music, mix, fx, engine, pause, say, hush, localSong,
  get hasLocal(){return !!localBuffer},
  get track(){return selection},
  get playing(){return !!active && active.i===selection && !hidden && ctx.state==='running'},
  get duration(){return active?.i===selection ? active.duration : durations[selection]??localBuffer?.duration??0},
  get elapsed(){return active?.i===selection ? Math.max(0,ctx.currentTime-active.now)%active.duration : 0},
  get error(){return error}
}

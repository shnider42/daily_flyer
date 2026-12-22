import {sound} from '../dist/audio.js'
import {lines} from '../dist/lines.js'
import assert from 'node:assert/strict'
let context, starts=0, lastStarted
class Param {
 setValueAtTime(v,t){this.value=v}
 linearRampToValueAtTime(v,t){this.value=v}
 exponentialRampToValueAtTime(v,t){assert.ok(v>0);this.value=v}
 setTargetAtTime(v,t,s){this.value=v}
 cancelScheduledValues(){}
}
class AudioNode {
  constructor(){
    for(const name of ['threshold','knee','ratio','attack','release','frequency','gain','Q'])this[name]=new Param()
  }
  start(...args){starts++;lastStarted=this;this.startArgs=args}
  stop(){this.stopped=true;this.onended?.()}
  connect(n){this.output=n;return n}
  disconnect(){}
}
class AC {
 constructor(){this.sampleRate=48000;this.currentTime=0;this.state='suspended';this.destination={};context=this}
 resume(){this.state='running';return Promise.resolve()}
 suspend(){this.state='suspended';return Promise.resolve()}
 createGain(){return new AudioNode()}
 createDynamicsCompressor(){return new AudioNode()}
 createBiquadFilter(){return new AudioNode()}
 createBufferSource(){return new AudioNode()}
 createOscillator(){return new AudioNode()}
 createBuffer(n,len){return {getChannelData:()=>new Float32Array(len)}}
 decodeAudioData(bytes,success){success(bytes)}
}
globalThis.window={AudioContext:AC}
const lengths=[40,56*240/144,48*240/116,64*240/174,80]
let loaded=0
globalThis.fetch=async url=>{
  const i=Number(url.pathname.match(/(\d).mp3/)[1]);loaded++
  await new Promise(r=>setTimeout(r,4-i))
  return {ok:true,arrayBuffer:()=>Promise.resolve({duration:lengths[i]+.046})}
}
assert.equal(sound.playing,false)
assert.equal(sound.error,'')
assert.equal(await sound.say('night'),false)
sound.mix(.74,.5)
sound.engine(.1)
sound.music(0)
assert.equal(loaded,0)
await sound.unlock()
assert.equal(sound.playing,true)
assert.equal(sound.duration,40)
context.currentTime=42.09
assert.ok(Math.abs(sound.elapsed-2.09)<.001)
sound.pause(true)
assert.equal(sound.playing,false)
sound.pause(false)
assert.equal(sound.playing,true)
for(const name of ['menu','laser','missile','hit','damage','explode','boss','gate','heal','roll','win','lose','lock']){
 let was=starts
 sound.fx(name)
 assert.ok(starts>was,name)
}
for (let i=0;i<500;i++)sound.engine(2*i/500)
await Promise.all([sound.music(1),sound.music(2),sound.music(3)])
assert.equal(sound.track,3)
assert.equal(sound.duration,lengths[3])
assert.equal(sound.elapsed,0)
await sound.music(0)
assert.equal(loaded,4)
await sound.music(2)
assert.equal(sound.duration,lengths[2])
await sound.music(4)
assert.equal(sound.track,4)
assert.equal(sound.duration,80)
await sound.music(2)
const score=lastStarted.output.output.gain
const fullVolume=score.value
assert.ok(fullVolume>0)
globalThis.fetch=()=>Promise.reject(new Error('Offline'))
await sound.music(1)
assert.ok(sound.error)
await sound.music(2)
assert.equal(sound.error,'')
assert.equal(sound.playing,true)
console.log('Engine API passed, including 13 cues, initial gesture, tab visibility, loop position, cache reuse, rapid selection changes and load error/recovery.')

// An offline radio must not silence the music or prevent a later retry.
assert.equal(await sound.say('night'),false)
assert.equal(score.value,fullVolume)
assert.equal(sound.error,'')
const requests=[]
globalThis.fetch=async url=>{
  requests.push(url.href)
  return {ok:true,arrayBuffer:async()=>({duration:57})}
}
const beforeSpeech=starts
assert.equal(await sound.say('unknown'),false)
assert.equal(requests.length,0)
const cancelled=sound.say('night')
sound.hush()
assert.equal(await cancelled,false)
assert.equal(starts,beforeSpeech)
assert.deepEqual(await Promise.all([sound.say('ice'),sound.say('cave')]),[false,true])
assert.equal(starts,beforeSpeech+1)
assert.deepEqual(lastStarted.startArgs,[context.currentTime,...lines.cave.slice(0,2)])
assert.ok(score.value>0 && score.value<fullVolume)
const firstLine=lastStarted
assert.equal(await sound.say('escape'),true)
assert.equal(firstLine.stopped,true)
assert.ok(score.value<fullVolume)
lastStarted.onended()
assert.equal(score.value,fullVolume)

assert.equal(await sound.say('space'),true)
sound.pause(true)
assert.equal(lastStarted.stopped,true)
assert.equal(score.value,fullVolume)
assert.equal(await sound.say('return'),false)
sound.pause(false)
assert.equal(await sound.say('low'),true)
sound.mix(.74,.5,0)
assert.equal(lastStarted.stopped,true)
assert.equal(score.value,fullVolume)
assert.equal(await sound.say('lock'),false)
sound.mix(.74,.5,.87)
assert.equal(await sound.say('lock'),true)
sound.hush()
assert.equal(lastStarted.stopped,true)
assert.equal(score.value,fullVolume)
assert.deepEqual(requests,[new URL('../dist/radio.mp3',import.meta.url).href])
console.log('Radio passed, including sprite reuse, clip timing, interruption, ducking, pause, mute and offline recovery.')

// File reads and decoding stay local. The mock decoder treats the bytes as
// a decoded buffer, so the cases below need no audio fixtures or codecs.
requests.length=0
const song=(name,duration)=>({name,size:1024,arrayBuffer:async()=>({duration})})
assert.equal(sound.hasLocal,false)
await sound.music(5)
assert.equal(sound.track,2)
await assert.rejects(sound.localSong({...song('empty.mp3',90),size:0}),/non-empty/)
await assert.rejects(sound.localSong(song('bad.txt',90)),/MP3/)
await assert.rejects(sound.localSong({...song('big.wav',90),size:32*1024*1024+1}),/32 MB/)
assert.equal(sound.hasLocal,false)
assert.equal(await sound.localSong(song('first.MP3',90)),90)
assert.equal(sound.hasLocal,true)
assert.equal(sound.track,2)
await sound.music(5)
assert.equal(sound.track,5)
assert.equal(sound.playing,true)
assert.equal(lastStarted.loop,true)
assert.equal(lastStarted.loopStart,0)
assert.equal(lastStarted.loopEnd,90)
context.currentTime+=91.5
assert.equal(sound.elapsed,1.5)
await sound.music(2)
assert.equal(sound.duration,lengths[2])
await sound.music(5)
assert.equal(sound.duration,90)

const firstSong=lastStarted
assert.equal(await sound.localSong(song('second.m4a',120)),120)
assert.equal(sound.duration,90)
assert.equal(lastStarted,firstSong)
await sound.music(5)
assert.equal(firstSong.stopped,true)
assert.equal(sound.duration,120)
await assert.rejects(sound.localSong(song('corrupt.wav',NaN)),/decoded/)
await sound.music(5)
assert.equal(sound.duration,120)

// A slower read must never overwrite the user's newer selection.
let finishRead
const slow=sound.localSong({...song('slow.mp3',60),arrayBuffer:()=>new Promise(r=>{finishRead=r})})
assert.equal(await sound.localSong(song('latest.wav',150)),150)
finishRead({duration:60})
await assert.rejects(slow,/newer/)
await sound.music(5)
assert.equal(sound.duration,150)
assert.deepEqual(requests,[])
console.log('Local song passed, including size and type checks, looping, replacement, failed imports, concurrent reads and no network requests.')

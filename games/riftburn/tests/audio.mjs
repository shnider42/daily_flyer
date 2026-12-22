import {sound} from '../dist/audio.js'
import assert from 'node:assert/strict'
let context, starts=0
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
  start(){starts++}
  stop(){this.onended?.()}
  connect(n){return n}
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
globalThis.fetch=()=>Promise.reject(new Error('Offline'))
await sound.music(1)
assert.ok(sound.error)
await sound.music(2)
assert.equal(sound.error,'')
assert.equal(sound.playing,true)
console.log('Engine API passed, including 13 cues, initial gesture, tab visibility, loop position, cache reuse, rapid selection changes and load error/recovery.')

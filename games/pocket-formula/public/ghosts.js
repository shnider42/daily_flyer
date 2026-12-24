'use strict'
// Shared by the browser and the replay worker. Only a server-generated
// trajectory is public. Neither inputs nor browser identifiers are in it.
const Ghosts=(()=>{
  const maxTicks=90*18010,maxWords=900000,maxFrames=24576
  const clampAxis=v=>Math.round(Math.max(-1,Math.min(1,v||0))*2047)
  function encode(bytes){
    if(typeof Buffer!=='undefined')return Buffer.from(bytes).toString('base64')
    let raw=''
    for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
    return btoa(raw)
  }
  function decode(text){
    if(typeof Buffer!=='undefined')return Buffer.from(text,'base64')
    return Uint8Array.from(atob(text),c=>c.charCodeAt(0))
  }
  // Little endian: two 12-bit axes, class action, ignition, six repeat bits.
  // A timed run has a fixed chassis. Cars use the boost bit for the
  // handbrake, so simultaneous shifts don't need another input word.
  // Quantize before driving so a replay uses the exact original values.
  function recorder(){
    let bytes=new Uint8Array(8192),view=new DataView(bytes.buffer)
    let words=0,ticks=0,previous=-1,repeat=0,overflow=false
    let mode,clutch=false,seq=0
    function append(word){
      if(words===maxWords){overflow=true;return}
      if(words*4===bytes.length){
        const grown=new Uint8Array(bytes.length*2)
        grown.set(bytes);bytes=grown;view=new DataView(bytes.buffer)
      }
      view.setUint32(words++*4,word,true)
      previous=word;repeat=0
    }
    function push(command,engineOff){
      const steer=clampAxis(command.turn),pedal=clampAxis(command.throttle)
      command.turn=steer/2047
      command.throttle=pedal/2047
      if(overflow)return
      const packed=(steer+2047)|((pedal+2047)<<12)|(command.boost||command.handbrake?1<<24:0)|(engineOff?1<<25:0)
      if(++ticks>maxTicks){overflow=true;return}
      // Axis codes stop at 4094. Reserve 4095 for a manual gearbox
      // transition before the next physics tick. This preserves automatic
      // logs byte for byte and doesn't split a long hold into 90 Hz words.
      if(ticks===1)mode=command.transmission||'auto'
      if(mode!=='auto'){
        const shift=command.shiftSeq>seq?command.shift:0
        if(ticks===1||clutch!==!!command.clutch||shift){
          clutch=!!command.clutch
          if(shift)seq=command.shiftSeq
          append(4095|(clutch?1<<12:0)|(shift>0?1<<13:shift<0?1<<14:0)|
            (shift&&command.shiftClutch?1<<15:0)|(mode==='clutch'?1<<16:0))
        }
      }
      if(packed===previous&&repeat<63)view.setUint32((words-1)*4,packed|(++repeat<<26),true)
      else append(packed)
    }
    function proof(pod,tuner){
      return overflow?null:{inputs:encode(bytes.subarray(0,words*4)),pod:pod||null,...(tuner?{tuner}:{})}
    }
    return {push,proof}
  }

  // Sample the actual trajectory in track coordinates every 100 ms.
  // Straight-line interpolation between adjacent ticks places both the
  // start and finish exactly at the timing line. For multi-hour trials,
  // thin the uniform samples in place to keep memory and storage bounded.
  function trace(){
    let buffer=new ArrayBuffer(8*1024),view=new DataView(buffer)
    let length=0,period=100,start,origin,prevMs,prevS,prevT,prevYaw,prevBank,last
    // Keep the original road replay layout. A jump adds a separate
    // two-byte height/pitch sample only to laps which actually go airborne.
    let air,prevHeight,prevPitch
    function write(s,t,yaw,bank,z=0,pitch=0){
      if(length===maxFrames){
        const bytes=new Uint8Array(buffer)
        for(let i=1;i<length/2;i++){
          bytes.copyWithin(i*8,i*16,i*16+8)
          air?.copyWithin(i*2,i*4,i*4+2)
        }
        length/=2;period*=2
      }
      if(length*8===buffer.byteLength){
        const bigger=new ArrayBuffer(buffer.byteLength*2)
        new Uint8Array(bigger).set(new Uint8Array(buffer))
        buffer=bigger;view=new DataView(buffer)
      }
      if(z>0||air){
        air??=new Uint8Array(2*maxFrames)
        air[length*2]=Math.min(255,Math.max(0,Math.round(z*20)))
        air[length*2+1]=Math.min(127,Math.max(-127,Math.round(pitch*100)))
      }
      const pos=8*length++
      view.setInt32(pos,Math.round(100*s))
      view.setInt16(pos+4,Math.round(100*t))
      view.setInt8(pos+6,Math.round(yaw*40))
      view.setInt8(pos+7,Math.round(Math.max(-1,Math.min(1,bank))*127))
    }
    function step(timing,car,now,meters){
      if(!timing.started)return
      let result
      const lap=timing.result,bank=car.lean??car.drift??car.steer??0
      const z=car.jumpZ||0,pitch=car.jumpPitch||0
      const flying=timing.mode==='hotlap'
      if(start!==undefined){
        const ms=1000*(now-start),s=car.s-origin
        const finished=lap&&last!==lap
        const limit=finished?lap.ms:ms
        while(length*period<limit){
          const f=(length*period-prevMs)/(ms-prevMs)
          const diff=car.yaw-prevYaw
          write(prevS+(s-prevS)*f,prevT+(car.t-prevT)*f,
            prevYaw+(diff>Math.PI?diff-2*Math.PI:diff< -Math.PI?diff+2*Math.PI:diff)*f,prevBank+(bank-prevBank)*f,
            prevHeight+(z-prevHeight)*f,prevPitch+(pitch-prevPitch)*f)
        }
        if(finished){
          last=lap
          if(lap.valid){
            // The previous tick can lie a fraction of a millisecond beyond
            // the rounded finish. Keep one endpoint for that instant.
            length=Math.min(length,Math.ceil(lap.ms/period))
            write(meters*(timing.mode==='trial'?3:1),car.t,car.yaw,bank,z,pitch)
            result={period,frames:encode(new Uint8Array(buffer,0,length*8)),pod:car.podModel||null,splits:lap.splits}
            if(car.tunerModel)result.tuner=car.tunerModel
            if(air)result.air=encode(air.subarray(0,length*2))
          }
        }
      }
      if(start!==timing.start){
        start=timing.start;origin=flying?car.completed*meters:0
        length=0;period=100;air=null
        write(0,flying?car.t:0,flying?car.yaw:0,flying?bank:0,z,pitch)
      }
      prevMs=1000*(now-start);prevS=car.s-origin;prevT=car.t;prevYaw=car.yaw;prevBank=bank;prevHeight=z;prevPitch=pitch
      return result
    }
    return {step}
  }
  function playback({ms,replay}){
    const {period,frames,pod,tuner,splits}=replay
    if(!Number.isSafeInteger(ms)||ms<=0||ms>18000000||!Number.isInteger(period)||period<100||
      period>1600||typeof frames!=='string'||frames.length>270000||!Array.isArray(splits)||splits.at(-1)!==ms)
      throw Error('Invalid ghost')
    const bytes=decode(frames),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length)
    const end=Math.ceil(ms/period)
    if(bytes.length!==(end+1)*8)throw Error('Incomplete ghost')
    let air
    if(replay.air!==undefined){
      if(typeof replay.air!=='string'||replay.air.length>65536)throw Error('Invalid air samples')
      air=decode(replay.air)
      air=new DataView(air.buffer,air.byteOffset,air.byteLength)
      if(air.byteLength!==(end+1)*2)throw Error('Incomplete air samples')
    }
    return elapsed=>{
      if(elapsed<0||elapsed>ms)return null
      const i=Math.min(end-1,Math.floor(elapsed/period)),pos=i*8
      const duration=Math.min(period,ms-i*period),f=(elapsed-i*period)/duration
      const a=view.getInt32(pos),b=view.getInt32(pos+8)
      const left=view.getInt16(pos+4),right=view.getInt16(pos+12)
      const yaw=view.getInt8(pos+6)/40,diff=view.getInt8(pos+14)/40-yaw
      const bank=(view.getInt8(pos+7)*(1-f)+view.getInt8(pos+15)*f)/127
      const z=air?(air.getUint8(2*i)*(1-f)+air.getUint8(2*i+2)*f)/20:0
      const pitch=z?(air.getInt8(2*i+1)*(1-f)+air.getInt8(2*i+3)*f)/100:0
      return {jumpZ:z,jumpPitch:pitch,s:(a+(b-a)*f)/100,t:(left+(right-left)*f)/100,
        yaw:yaw+(diff>Math.PI?diff-2*Math.PI:diff< -Math.PI?diff+2*Math.PI:diff)*f,
        v:Math.min(140,Math.abs(b-a)*10/duration),steer:bank,lean:bank,drift:bank,podModel:pod,...(tuner?{tunerModel:tuner}:{})}
    }
  }

  // Keep the fastest recorded ghost per board. Evict old ghost data only,
  // leaving run history, preferences and pending uploads intact.
  const storagePrefix='pf.ghost.'
  const session=new Map()
  function read(id){
    try{return session.get(id)||JSON.parse(localStorage.getItem(storagePrefix+id))}
    catch{return session.get(id)}
  }
  function save(id,row){
    const old=read(id)
    if(old&&old.ms<=row.ms)return
    session.set(id,row)
    if(session.size>8)session.delete(session.keys().next().value)
    try{
      const index=JSON.parse(localStorage.getItem(storagePrefix+'index')||'[]').filter(r=>r.id!==id)
      const text=JSON.stringify(row)
      let size=text.length+index.reduce((n,r)=>n+r.size,0)
      while(index.length&&size>1300000){
        const removed=index.shift()
        size-=removed.size;localStorage.removeItem(storagePrefix+removed.id)
      }
      localStorage.setItem(storagePrefix+id,text)
      index.push({id,size:text.length})
      localStorage.setItem(storagePrefix+'index',JSON.stringify(index))
    }catch{} // A private tab can still race its PB in memory.
  }
  let log,path,id,rival,sample
  function begin(key){
    id=key;log=recorder();path=trace()
    target(null)
  }
  function target(row){
    if(row===rival)return !!sample
    try{sample=row?playback(row):null;rival=row}
    catch{sample=rival=null}
    return !!sample
  }
  function input(command){log?.push(command,me.engineOff)}
  function step(){
    const replay=path?.step(timed,me,clock,L)
    if(replay)save(id,{ms:timed.result.ms,replay})
  }
  function pose(){
    if(!sample||!timed?.started||me.finished||me.d.out)return null
    return sample(1000*(clock-timed.start))
  }
  function draw(ctx,time,cam){
    const frame=pose()
    if(!frame||typeof CircuitArt!=='undefined'&&CircuitArt.otherDeck(cam,frame.s))return
    const p=point(frame.s,frame.t),yaw=p.a+PI/2+frame.yaw
    ctx.save()
    if(project(cam,p,yaw)){
      const c={...me,...frame,human:false,color:'#47ddff',accent:'#d1fbff',boosting:false,brake:false}
      const view={cam,center:ground(cam,p),rotation:yaw+cam.rot}
      ctx.globalAlpha=.43
      if(c.kind==='chariot'||c.kind==='bike'||c.kind==='pod')ChaosArt.draw(ctx,c,time,view)
      else CarArt.draw(ctx,c,time,view)
    }
    ctx.restore()
  }
  function map(ctx,scale){
    const frame=pose()
    if(!frame)return
    const p=at(frame.s)
    ctx.save()
    ctx.beginPath();ctx.arc(p.x,p.y,87*scale,0,7)
    ctx.strokeStyle='#09131c';ctx.lineWidth=20*scale
    ctx.fillStyle='#47ddff';ctx.fill();ctx.stroke()
    ctx.restore()
  }
  return {maxTicks,maxWords,recorder,trace,playback,read,save,begin,target,input,step,draw,map,
    proof:()=>log?.proof(me.podModel,me.tunerModel),get rival(){return rival}}
})()
if(typeof module!=='undefined')module.exports=Ghosts

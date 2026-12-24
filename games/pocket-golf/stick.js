import {clamp} from './physics.js'

export const stickDefaults={stick:true,deadZone:13,tolerance:1}
const hitLine=-.55

// Sample by distance along each leg, so holding at the top doesn't get
// extra weight and a fast stroke can cross the center between two frames.
function resample(leg,start,end,count){
  const xs=[]
  let i=1
  for(let n=0;n<=count;n++){
    const y=start+(end-start)*n/count
    while(i<leg.length-1&&(end-start)*(leg[i].y-y)<0)i++
    const a=leg[i-1],b=leg[i]
    const f=clamp((y-a.y)/(b.y-a.y||1),0,1)
    xs.push(a.x+(b.x-a.x)*f)
  }
  return xs
}
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length

export function evaluatePath(back,down,shot,tolerance=1){
  const depth=back.at(-1).y
  const pull=resample(back,0,depth,12)
  const forward=resample(down,depth,hitLine,24)
  const center=resample(down,Math.min(depth,.22),-.22,8)
  const bottom=mean(pull.slice(-4)),tip=mean(forward.slice(-4))
  // Lean of the downswing plus the face position as it crosses center.
  // Stick right means screen right in both stances. Intentional shape
  // remains relative to the golfer's handedness.
  const lean=(tip-bottom)/(depth-hitLine)
  const direction=.85*lean+.9*mean(center)+.2*tip
  const rms=Math.sqrt(mean([...pull,...forward].map(x=>x*x)))
  const putt=shot.club===13
  const rating=putt?shot.pro.putting:shot.pro.accuracy
  const control=[1.5,1,.68][tolerance]||1
  const lie=shot.lie==='sand'?.86:shot.lie==='rough'?.92:1
  const scale=control*lie*(1+(rating-90)*.009)*(putt?1.2:1)*(1-6*Math.max(0,shot.power-1))
  const miss=Math.sign(direction)*clamp((Math.abs(direction)-.052*scale)/(.61*scale),0,1)||0
  // A bowed or S-shaped stroke can return to square but loses compression.
  const pathError=clamp((rms-.069*scale)/(.53*scale),0,1)
  const error=Math.max(Math.abs(miss),pathError)
  return {kind:'stick',miss,pathError,quality:error===0?'Pure':error<.18?'Solid':error<.65?'Off center':'Mishit',
    angle:Math.round(Math.atan(Math.abs(lean))*180/Math.PI),back,down}
}

export function pullPower(depth,zone,boost=0){
  const stroke=clamp((depth-zone)/(.97-zone),0,1)
  const base=Math.pow(stroke,1.3)
  return Math.max(.015,base+.06*boost*clamp((base-.85)/.15,0,1))
}

export class SwingStick{
  constructor(){this.reset()}
  reset(centered=false){
    this.armed=centered
    this.active=false
    this.neutralAt=null
    this.back=[];this.down=[]
  }
  read(x,y,now,s,p,trigger=0){
    if(!Number.isFinite(x)||!Number.isFinite(y)){
      this.reset();return {kind:'cancel'}
    }
    const zone=p.deadZone/100
    x=clamp(x,-1,1);y=clamp(y,-1,1)
    const centered=Math.hypot(x,y)<=zone
    if(!this.active){
      if(centered)this.armed=true
      if(!this.armed||y<zone+.07||Math.abs(x)>y)return null
      this.active=true
      this.back=[{x:0,y:0}]
      this.peak=0;this.boost=0
    }
    if(centered){
      if(this.neutralAt===null)this.neutralAt=now
      if(now-this.neutralAt>=280){
        // This sample already establishes neutral. A fresh pull can come
        // on the very next frame, especially on a slower device.
        this.reset(true);return {kind:'cancel'}
      }
    }else this.neutralAt=null
    const point={x,y}
    if(y>this.peak){
      this.peak=y
      this.back.push(point)
      this.down=[point]
    }else if(y<this.down.at(-1).y){
      this.down.push(point)
    }
    // Store only advancing samples. Thin unusually long, noisy pulls.
    for(const leg of [this.back,this.down])if(leg.length>160)leg.splice(1,leg.length-2,...leg.slice(1,-1).filter((_,i)=>i%2===0))
    if(s.club!==13&&y>=this.peak-.05)this.boost=Math.max(this.boost,clamp(trigger,0,1))
    const power=pullPower(this.peak,zone,this.boost)
    const unwound=clamp((this.peak-y)/(this.peak-hitLine),0,1)
    const pose=.45*Math.min(1,this.peak/.38)+.112*unwound**2
    const state={power,pose,back:this.back,down:this.down,point}
    if(y<=hitLine){
      const contact=evaluatePath(this.back,this.down,{...s,power},p.tolerance)
      this.reset()
      return {...state,kind:'hit',contact}
    }
    return {...state,kind:'move',returning:this.peak-y>.08}
  }
}

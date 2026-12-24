import {clamp,maxDistance} from './physics.js'

// All durations are milliseconds. A timestamp selects a stroke, independent
// of GPU speed and the last animation frame. Neither sweep changes direction.
export function powerSweep(s,elapsed){
  // Slow the first few inches of the backswing for short chips, then ease
  // into full power. The final amber section trades accuracy for distance.
  const t=elapsed/s.pro.tempo
  const max=s.club===13?1:1.06
  const p=t<360?.12*(Math.max(0,t)/360)**1.5:
          t<1530?.12+(t-360)/1500:.9+(t-1530)/2500
  return {power:clamp(p,0,max),progress:clamp(p/max,0,1),expired:t>(s.club===13?1870:1930)}
}

export function contactWindow(s){
  const putt=s.club===13
  const skill=putt?s.pro.putting:s.pro.accuracy
  const over=clamp((s.power-1)/.06,0,1)
  const recovery=s.lie==='sand'?.85:s.lie==='rough'?.92:1
  const scale=(1+(skill-90)*.009)*recovery*(1-over*.38)
  const center=(putt?850:760)*s.pro.tempo
  const pure=(putt?31:18)*scale
  return {center,pure,solid:(putt?95:59)*scale,span:(putt?295:235)*scale}
}
export function contactSweep(s,elapsed){
  const {center,pure,solid,span}=contactWindow(s)
  const delta=elapsed-center
  const magnitude=clamp((Math.abs(delta)-pure)/span,0,1)
  const miss=Math.sign(delta)*(s.left?-1:1)*magnitude
  return {delta,miss:miss||0,progress:clamp(.5-delta/(2*center),0,1),
    expired:elapsed>center*2,quality:!magnitude?'Pure':Math.abs(delta)<=solid?'Solid':magnitude<.65?'Off center':'Mishit'}
}

export function strikeReport(contact){
  if(!contact)return 'Clean contact'
  if(contact.kind==='stick'){
    if(!contact.miss)return contact.pathError?'Uneven path':'Straight path'
    const side=contact.miss<0?'left':'right'
    return 'Path '+(contact.angle?contact.angle+'° ':'')+side
  }
  if(!contact.miss)return 'Pure strike'
  const time=Math.round(Math.abs(contact.delta))
  const side=contact.miss<0?'left':'right'
  return time+' ms '+(contact.delta<0?'early':'late')+' · '+side
}

export function stockDistance(s,power=s.power){
  return maxDistance(s)*power
}

export function migrateSettings(defaults,saved){
  const p={...defaults,...saved}
  if(!saved.swingRevision){
    // Retain explicit accessibility options, saved golfers and in-progress rounds.
    if(saved.swing!==2)p.swing=1
    p.guide=saved.assist===false?0:1
    if(saved.airVolume===25||saved.airVolume==null)p.airVolume=0
    p.swingRevision=2
  }
  delete p.assist
  return p
}

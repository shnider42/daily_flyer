import {courses,makeHole} from './courses.js'
import {clamp,dist,heading,origin,maxDistance,slope,puttPace} from './physics.js'
import {pros} from './golfer.js'
export const defaults={course:0,start:0,count:3,roster:[{idx:0,left:pros[0].left}],wind:1,turf:1,assist:true,swing:0,sound:true,rate:1,quality:1}
export const diff=n=>n===0?'E':n>0?'+'+n:String(n)
export const result=(n,par)=>n===1?'Hole in one':({'-3':'Albatross','-2':'Eagle','-1':'Birdie',0:'Par',1:'Bogey',2:'Double bogey',3:'Triple bogey'}[n-par]||diff(n-par))
export const sum=a=>a.reduce((v,b)=>v+b,0)
export function startRound(prefs,type){
  const {count,course,start,roster}=prefs
  const order=[]
  if(type==='range')order.push([-1,0])
  else if(type==='cup'||type==='sprint'){
    const signature=[[11,12,14],[5,16,17],[6,10,17],[6,14,17]]
    for(let c=0;c<4;c++)for(const i of type==='cup'?Array.from({length:18},(_,i)=>i):signature[c])order.push([c,i])
  }else for(let i=0;i<count;i++)order.push([course,(start+i)%18])
  return {order,type,seed:Math.floor(Math.random()*99999),players:roster.slice(0,type==='round'?4:1).map(p=>({...p,scores:[],putts:0,penalties:0})),index:0,who:0,from:{...origin},strokes:0}
}
export function score(p,r){
  return sum(p.scores.map((n,i)=>n-courses[r.order[i][0]].holes[r.order[i][1]].par))
}
export const isCup=r=>r.type==='cup'||r.type==='sprint'
function random(n){
  const x=Math.sin(n*7.817+4621)*18759.11;return x-Math.floor(x)
}
export function standings(r){
  const all=r.players.map((p,i)=>({name:pros[p.idx].name,score:score(p,r),user:true,holes:p.scores.length}))
  if(isCup(r))pros.forEach((pro,i)=>{
    if(i===r.players[0].idx)return
    const n=r.players[0].scores.length
    let val=0
    for(let j=0;j<n;j++){
      const q=random(r.seed+841*i+j*57)+(pro.power+pro.accuracy+pro.spin+pro.putting-344)*.0015
      val+=q<.03?2:q<.18?1:q<.77?0:q<.98?-1:-2
    }
    all.push({name:pro.name,score:val,holes:n})
  })
  return all.sort((a,b)=>a.score-b.score)
}
export function nextTurn(r){
  r.who=(r.who+1)%r.players.length
  if(!r.who)r.index++
  r.from={...origin};r.strokes=0;r.previous=null
}
export function weather(r,h,prefs){
  const val=random(r.seed+r.index*23), angle=random(r.seed+r.index*26+71)*Math.PI*2
  let k=[0,3+val*7,11+val*12][prefs.wind]
  if(['links','heath'].includes(h.style))k*=1.25
  return {x:k*Math.sin(angle),d:k*Math.cos(angle)}
}
export function plan(r,h,prefs,target=h.pin){
  const from={...r.from},person=r.players[r.who],pro=pros[person.idx],lie=h.lie(from.x,from.d)
  const distance=dist(from,target),elev=h.height(target.x,target.d)-h.height(from.x,from.d)
  const s={from,lie,pro,left:person.left,aim:heading(from,target),wind:weather(r,h,prefs),firm:[1.24,1,.79][prefs.turf],shape:0,spin:0,power:1,mode:'Full',club:0,assist:prefs.assist}
  if(lie==='green'||(lie==='fringe'&&distance<8)){
    s.club=13;s.mode='Putt'
    const adjusted=puttPace(h,from,target,s.firm)
    s.puttMax=Math.max(2,Math.ceil(Math.max(adjusted,distance)*1.25))
    s.power=clamp(adjusted/s.puttMax,.015,1)
  }else{
    const want=distance+elev*.95
    const nearSlope=slope(h,from.x,from.d)
    const uphill=nearSlope.x*Math.sin(s.aim)+nearSlope.d*Math.cos(s.aim)
    if(uphill>.45){s.club=12;s.mode='Flop'}
    else if(want<18&&lie!=='sand'){s.club=11;s.mode='Chip'}
    else if(want<49){s.club=10;s.mode='Pitch'}
    else{
      const first=lie==='sand'?11:lie==='tee'?0:1
      for(let i=first;i<=12;i++){
        if(maxDistance({...s,club:i})>=want*.998||i===first)s.club=i
      }
    }
    const cap=maxDistance(s)
    if(h.ci!==-1&&want>cap+22&&target.d>from.d+cap*.85){
      const d=from.d+cap*.95
      s.aim=heading(from,{x:h.center(d),d})
    }
    // Short chips need room to run. When the green starts too far away, favor
    // a higher pitch to clear the intervening collar or bunker.
    if(s.mode==='Chip'){
      const fraction=clamp(.37*s.firm*s.firm,.24,.6)
      const landing=h.lie(from.x+(target.x-from.x)*fraction,from.d+(target.d-from.d)*fraction)
      if(landing==='green'){
        s.power=clamp((distance*fraction+elev*1.45)/cap,.025,1)
        return s
      }
      s.mode='Pitch';s.club=11
    }
    const expected=s.mode==='Flop'?.9:s.mode==='Pitch'?2.1:
      [18,15,14,11,9,7,5.5,4.5,3.5,2.5,2,1.7,1.3][s.club]
    const rollout=expected/Math.pow(s.firm,1.7)*clamp(want/40,.34,1)
    s.power=clamp((want-rollout)/maxDistance(s),.025,1)
  }
  return s
}

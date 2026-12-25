import {AUTO} from './resolution.js'
import {courses} from './courses.js'
import {dist,heading,origin,maxDistance,slope} from './physics.js'
import {pros} from './golfer.js'
export const defaults={course:0,start:0,count:3,roster:[{idx:0,left:pros[0].left}],wind:1,turf:1,lane:1,guide:1,swing:1,sound:true,rate:1,quality:AUTO}
export const diff=n=>n===0?'E':n>0?'+'+n:String(n)
export const result=(n,par)=>n===1?'Hole in one':({'-3':'Albatross','-2':'Eagle','-1':'Birdie',0:'Par',1:'Bogey',2:'Double bogey',3:'Triple bogey'}[n-par]||diff(n-par))
export const sum=a=>a.reduce((v,b)=>v+b,0)
export function startRound(prefs,type){
  const {count,course,start,roster}=prefs
  const order=[]
  if(type==='range')order.push([-1,prefs.lane??1])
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

// The caddie selects a club and a safe initial line. Power marks are stock
// references. They never use the predicted result, green speed or break.
export const puttFeet=[5,10,20,40,80,120,180]
export function putterScale(distance){
  return (puttFeet.find(n=>n>=distance*3*1.3)??180)/3
}
export function initialPower(s){
  if(s.club===13)return .5
  if(s.mode==='Chip'||s.mode==='Pitch'||s.mode==='Flop')return .75
  return 1
}
export function plan(r,h,prefs,target=h.pin){
  const from={...r.from},person=r.players[r.who],pro=pros[person.idx],lie=h.lie(from.x,from.d)
  const n=dist(from,target)
  const s={from,lie,pro,left:person.left,aim:heading(from,target),wind:weather(r,h,prefs),firm:[1.24,1,.79][prefs.turf],shape:0,spin:0,power:1,mode:'Full',club:0,guide:prefs.guide}
  if(lie==='green'||(lie==='fringe'&&n<8)){
    s.club=13;s.mode='Putt';s.puttMax=putterScale(n)
  }else{
    const uphill=slope(h,from.x,from.d)
    if(uphill.x*Math.sin(s.aim)+uphill.d*Math.cos(s.aim)>.45){
      s.club=12;s.mode='Flop'
    }else if(n<17&&lie!=='sand'){
      s.club=11
      const collar=h.lie(from.x+(target.x-from.x)*.4,from.d+(target.d-from.d)*.4)
      s.mode=collar==='green'?'Chip':'Pitch'
    }else if(n<49){
      s.club=10;s.mode='Pitch'
    }else{
      const first=lie==='sand'?8:lie==='tee'?0:1
      s.club=first
      for(let i=first;i<=12;i++)if(maxDistance({...s,club:i})>=n)s.club=i
    }
    if(h.ci!==-1){
      const cap=maxDistance(s)
      if(n>cap+22&&target.d>from.d+cap*.85){
        const d=from.d+cap*.97
        s.aim=heading(from,{x:h.center(d),d})
      }else if(h.green&&n>=35)s.aim=heading(from,h.green)
    }
  }
  s.power=initialPower(s)
  return s
}

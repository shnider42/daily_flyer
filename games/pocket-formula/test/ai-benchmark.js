'use strict'
// Opt-in, no rendering, no network. Example from games/pocket-formula:
// node test/ai-benchmark.js --tracks=spa,indy --series=stock --laps=3 --seed=42
// Compare JSON lines from two revisions with identical arguments. A higher
// pass count can also mean unrealistic leapfrogging through tight corners.
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {parseArgs}=require('node:util')
const {values}=parseArgs({options:{
  tracks:{type:'string',default:'spa,monaco,sonoma,indy,talladega'},
  series:{type:'string',default:'formula,stock'},
  laps:{type:'string',default:'3'},
  seed:{type:'string',default:'42'},
  level:{type:'string',default:'medium'}
}})
const laps=Number(values.laps),seed=Number(values.seed),level=values.level
if(![1,3,5,10].includes(laps)||!Number.isSafeInteger(seed)||!['basic','medium','hardcore'].includes(level))
  throw Error('Use 1, 3, 5 or 10 laps, integer seed and basic, medium or hardcore damage')
const source=['track','roster','damage','skid','strategy','pit','flags','helmet','foot','race']
  .map(name=>readFileSync(join(__dirname,'..','public',name+'.js'),'utf8')).join('\n;\n')
let rng=seed>>>0
// Keep the game's full grid. Give the player seat a roster profile and
// AI controls so a parked car cannot trigger flags or affect the field.
const sim=new Function('module','Math',source+`
  return {
    grid(track,series,level,laps){
      const driver=series==='stock'?null:21
      reset(level,Math.random,{track,series,gridSize:22,laps,drivers:[driver]})
      if(track!==circuit)throw Error('Unknown track: '+track)
      me.human=false
      me.slot=-1
      me.style=(me.stock?Roster.stockStyles:Roster.styles)[me.number]
      if(!stockOval()){
        me.pace+=.5*.043
        if(!me.stock)me.commitUntil=0
      }
      Strategy.fit(me,['soft','medium','hard'][me.id%3])
      return {cars,L,contacts}
    },
    tick(){simulate(1/90,0,0,[])},
    get time(){return clock},
    get yellow(){return !!Speedway.neutral()}
  }
`)(undefined,Object.assign(Object.create(Math),{random:()=>{
  rng=(Math.imul(1664525,rng)+1013904223)>>>0
  return rng/4294967296
}}))
const round=n=>Math.round(n*100)/100
const percent=(count,total)=>total?round(100*count/total):null
function run(track,series){
  if(!['formula','stock'].includes(series))throw Error('Unknown series: '+series)
  rng=seed>>>0
  const {cars,L,contacts}=sim.grid(track,series,level,laps),n=cars.length
  const oldContacts=new Set(),damaged=new Set(),pair=new Int8Array(n*n)
  const passesByLap=Array(laps).fill(0),stalled=Array(n).fill(0),pitUntil=Array(n).fill(0)
  const inTraffic=new Set(),beside=new Set()
  let passes=0,leadPasses=0,stallMax=0,touches=0,samples=0,towing=0,yellow=0
  let inTrain=0,alongside=0,sameLine=0,trainMax=0
  // Sample at 10 Hz. Require both drivers to be clear of the start, any
  // pit call/exit and yellows. Unwrapped s excludes lapping backmarkers.
  function sample(t){
    const green=!sim.yellow
    if(!green)yellow++
    inTraffic.clear()
    beside.clear()
    let leading=-Infinity
    for(const c of cars){
      const {id,d}=c
      if(![c.s,c.t,c.v].every(Number.isFinite))throw Error(`${track} ${series} car ${id} lost position at ${t}`)
      if(d.front||d.rear||d.body||d.floor||d.broken||d.tires.some(v=>v>0))damaged.add(id)
      if(!c.finished&&!d.out&&!c.pit&&c.v<1.5&&t>8)stallMax=Math.max(stallMax,++stalled[id])
      else stalled[id]=0
      if(c.pit||c.order)pitUntil[id]=t+3
      if(!d.out)leading=Math.max(leading,c.s)
      if(green&&t>8&&!c.finished&&!d.out&&c.s>0&&c.v>7&&pitUntil[id]<t&&
         !c.hazard&&c.yellowGap===Infinity&&c.doubleGap===Infinity)inTraffic.add(c)
    }
    // Only count a switch if the new leader of this pair clears the
    // other car by at least six metres. Nose-to-nose shuffling is ignored.
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      const a=cars[i],b=cars[j],key=i*n+j
      if(!inTraffic.has(a)||!inTraffic.has(b)){pair[key]=0;continue}
      const diff=a.s-b.s
      if(Math.abs(diff)<6){
        if(Math.abs(a.t-b.t)<8){beside.add(a);beside.add(b)}
        continue
      }
      const sign=Math.sign(diff)
      if(pair[key]===-sign){
        const front=sign>0?a:b
        passes++
        passesByLap[front.completed]++
        if(front.s===leading)leadPasses++
      }
      pair[key]=sign
    }
    // A train = at least three consecutive cars connected by gaps under
    // half a second. Include different lanes and count each car only once.
    const order=Array.from(inTraffic).sort((a,b)=>b.s-a.s)
    alongside+=beside.size
    samples+=order.length
    let train=1
    for(let i=0;i<order.length;i++){
      const c=order[i],ahead=order[i-1]
      if(c.tow>=20)towing++
      if(ahead&&ahead.s-c.s<.5*c.v){
        train++
        if(train>=3){inTrain+=train===3?3:1;trainMax=Math.max(trainMax,train)}
      }else train=1
      for(let j=i-1;j>=0&&order[j].s-c.s<.5*c.v;j--){
        if(Math.abs(c.t-order[j].t)<2.5){sameLine++;break}
      }
    }
  }
  const deadline=90*(120+laps*L/16)
  for(let tick=0;tick<deadline;tick++){
    sim.tick()
    // Count each latched contact once, including legal draft bumps.
    for(const key of oldContacts)if(!contacts.has(key))oldContacts.delete(key)
    for(const key of contacts)if(!oldContacts.has(key)){oldContacts.add(key);touches++}
    if(tick%9===0){
      sample(sim.time)
      if(cars.every(c=>c.finished||c.d.out))break
    }
  }
  const finish=cars.filter(c=>c.finished).map(c=>c.finishTime).sort((a,b)=>a-b)
  const best=cars.filter(c=>c.bestLap).map(c=>c.bestLap).sort((a,b)=>a-b)
  const dnfs=cars.filter(c=>c.d.out).length
  return {track,series,level,laps,seed,cars:n,finished:finish.length,dnfs,timedOut:n-dnfs-finish.length,
    passes,passesByLap,leadPasses,touches,damaged:damaged.size,stops:cars.reduce((p,c)=>p+c.stops,0),
    longestStallSec:stallMax/10,yellowSec:yellow/10,
    trainMax,trainPct:percent(inTrain,samples),alongsidePct:percent(alongside,samples),
    closeFollowingPct:percent(sameLine,samples),draftPct:series==='stock'?percent(towing,samples):null,
    winnerSec:finish.length?round(finish[0]):null,finishSpreadSec:finish.length?round(finish.at(-1)-finish[0]):null,
    bestLapSpreadPct:best.length?percent(best.at(-1)-best[0],best[0]):null}
}
for(const track of values.tracks.split(','))for(const series of values.series.split(','))
  console.log(JSON.stringify(run(track,series)))

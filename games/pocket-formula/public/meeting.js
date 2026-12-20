'use strict'
// Public options are normalized again on the host. Never trust a URL,
// saved setup or multiplayer client to relax a competitive race.
const Meeting=(()=>{
  const labels={standard:'Grand Prix',endurance:'Endurance',championship:'Championship',junkyard:'Junkyard Grand Prix',escape:'The Great Escape'}
  const isStage=track=>['spruce','arroyo','fjord'].includes(track)
  function rules(o){
    if(o.series==='rally'&&isStage(o.track))return {
      event:'standard',rules:'competitive',activities:false,laps:1,level:'medium',footStart:false,noAI:true
    }
    const chaos=o.series==='chaos'
    let event=Object.hasOwn(labels,o.event)?o.event:'standard'
    if(chaos&&event==='championship'||!chaos&&event==='escape')event='standard'
    const competitive=!chaos&&(o.rules==='competitive'||event==='championship')
    if(competitive&&event==='junkyard')event='standard'
    const activities=chaos||!competitive&&o.activities!==false
    const laps=event==='escape'?1:event==='endurance'&&![3,5,10].includes(o.laps)?3:o.laps
    return {event,rules:chaos?'chaos':competitive?'competitive':'casual',activities,laps,
      level:competitive?'medium':o.level,footStart:!!o.footStart&&activities&&event==='standard'}
  }
  const calendar=track=>[...new Set([track,'mugello','suzuka','spa'])].slice(0,3)
  // The same small-grid and full-grid scale. A DNF never earns points.
  function points(place,finished){
    return finished?([25,18,15,12,10,8,6,4,2,1][place-1]||0):0
  }
  return {labels,rules,calendar,points,isStage}
})()
if(typeof module!=='undefined')module.exports=Meeting

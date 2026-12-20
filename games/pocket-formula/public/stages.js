'use strict'
// Stage times never enter lap leaderboards. Each browser saves the three
// cumulative crossings of its quickest completed run, including room runs.
const StageUI=(()=>{
  let owner,best,signature
  const key=id=>'stage.v1.'+id
  const format=ms=>Math.floor(ms/60000)+':'+(ms%60000/1000).toFixed(3).padStart(6,'0')
  const delta=ms=>(ms>0?'+':ms<0?'−':'')+(Math.abs(ms)/1000).toFixed(3)
  function personal(id){
    try{
      const run=JSON.parse(pref(key(id),'null'))
      if(Array.isArray(run)&&run.length===3&&run.every((v,i)=>Number.isSafeInteger(v)&&v>(run[i-1]||0)))return run
    }catch{}
    return null
  }
  function bests(){
    for(const b of $('stageChoices').querySelectorAll('button')){
      const run=personal(b.dataset.stage)
      b.querySelector('b').textContent=run?'PB '+format(run[2]):''
    }
  }
  function load(){
    if(owner===me)return
    owner=me;best=personal(circuit);signature=null
  }
  function standings(){
    const field=$('stageField')
    if(!field)return
    const stamp=cars.map(c=>c.finished?c.d.out||c.finishTime:'s'+c.stageSplits.length).join(',')
    if(signature===stamp)return
    signature=stamp
    const order=c=>c.d.out?Infinity:c.finished?c.finishTime:1e6-c.stageSplits.length*1e4+(c.stageSplits.at(-1)||0)/1000
    const rows=[...cars].sort((a,b)=>order(a)-order(b)).map(c=>{
      const row=document.createElement('div'),score=document.createElement('strong')
      row.classList.toggle('own',c===me)
      row.textContent=(c.finished&&!c.d.out?'P'+c.place+'  ':'')+'#'+c.number+(c===me?' · You':' · '+c.name)
      const n=c.stageSplits.length
      score.textContent=c.d.out?'DNF':c.finished?format(c.stageSplits[2]):n?'S'+n+'  '+format(c.stageSplits[n-1]):'Running'
      row.append(score)
      return row
    })
    field.replaceChildren(...rows)
  }
  function menu(){
    const box=$('stageReport')
    box.hidden=true;box.replaceChildren()
    if(!me.stageSplits)return
    load()
    if(state==='grid'){
      $('start').innerHTML='Start stage <span>➜</span>'
      $('info').textContent='Point to point · Medium damage · No pits'
      if(best)$('venueDistance').textContent=(L/1000).toFixed(2)+' km · PB '+format(best[2])
      return
    }
    const run=me.stageSplits
    if(state==='paused'){
      $('info').textContent=time(clock)+'  /  '+Math.round(max(0,L-me.s))+' m left'+(Online.active?' · Live':'')
      return
    }
    const complete=run.length===3&&!me.d.out
    if(complete){
      const pb=!best||run[2]<best[2]
      if(pb)store(key(circuit),JSON.stringify(run))
      $('title').innerHTML=cars.length>1?'FINISH <em>P'+me.place+'</em>':pb?'NEW <em>BEST</em>':'<em>FINISH</em>'
      $('info').textContent=format(run[2])+'  /  '+(best?delta(run[2]-best[2])+' vs PB':'First finish')
      if(!Online.inRoom&&!Online.active)$('start').innerHTML='Run again <span>➜</span>'
    }else $('info').textContent='DNF  /  '+Math.round(max(0,me.s))+' m  /  '+(me.d.out||'Retired')
    box.hidden=false
    const line=document.createElement('div')
    line.id='stageTimes'
    for(const [i,title] of ['Split 1','Split 2','Finish'].entries()){
      const cell=document.createElement('div'),elapsed=document.createElement('strong')
      cell.textContent=title
      elapsed.textContent=run[i]?format(run[i]):'—'
      cell.append(elapsed)
      if(run[i]&&best){
        const gap=document.createElement('small')
        gap.textContent=delta(run[i]-best[i])
        gap.className=run[i]<=best[i]?'ahead':'behind'
        cell.append(gap)
      }
      line.append(cell)
    }
    box.append(line)
    if(cars.length>1){
      const field=document.createElement('div')
      field.id='stageField';box.append(field)
      signature=null;standings()
    }
  }
  function hud(){
    const strip=$('stageSplit'),run=me.stageSplits
    strip.hidden=!run||!!me.d.out||count>0
    if(!run)return
    load()
    const n=run.length,multi=cars.length>1,remaining=max(0,Math.ceil(L-me.s))
    textAt('place',multi?'P'+position():'S'+min(3,n+1))
    textAt('fieldSize',multi?'/'+cars.length:'')
    textAt('lapText',remaining>=1000?(remaining/1000).toFixed(2)+' km left':remaining+' m left')
    textAt('timer',format(Math.round(1000*(me.finishTime||clock))))
    if(strip.hidden)return
    const i=n-1
    let target=best?.[i],who='PB'
    if(multi&&n){
      let fastest=Infinity
      for(const c of cars)if(c!==me&&!c.d.out&&c.stageSplits[i]<fastest)fastest=c.stageSplits[i]
      if(fastest<Infinity){target=fastest;who='rival'}
    }
    const gap=run[i]-target
    strip.className=target?gap<=0?'ahead':'behind':''
    textAt('stageSplit',n?'S'+n+'  '+(target?delta(gap)+' vs '+who:format(run[i])):
      best?'PB  '+format(best[2]):'Split 1  ·  '+Math.ceil(max(0,L/3-me.s))+' m')
  }
  return {menu,bests,hud,standings}
})()

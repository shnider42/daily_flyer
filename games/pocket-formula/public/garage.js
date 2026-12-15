'use strict'
const Garage=(()=>{
  let track,laps,gridSize,tire,driver,change,openSheet='',lastPit=null
  const label=name=>name==='nord'?'Nürburgring':name==='indy'?'Indianapolis Oval':name==='laguna'?'Laguna Seca':'Spa-Francorchamps'
  function options(){return {laps,track,level,gridSize,compounds:[tire],drivers:[driver]}}
  function modal(id=''){
    openSheet=id
    for(const name of ['garage','styles','lobby','pitPlan','steeringSetup'])$(name).hidden=id!==name
    $('overlay').hidden=!id
    menu.inert=!!id
    if(id)$(id).scrollTop=0
    clearInput()
  }
  function refresh(){
    const grid=state==='grid'
    $('onlineBtn').hidden=!grid
    $('venue').disabled=!grid
    $('editRace').hidden=!grid
    $('trackName').textContent=label(circuit)
    $('venue').classList.toggle('laguna',circuit==='laguna'||circuit==='indy')
    $('venue').classList.toggle('nord',circuit==='nord')
    $('eventName').textContent=circuit==='nord'?'DFE  /  Nordschleife':circuit==='indy'?'DFE  /  Indianapolis':circuit==='laguna'?'DFE  /  California':'DFE  /  Belgian GP'
    if(grid){
      const entry=Roster.entries[driver]||Roster.home
      $('info').textContent=(laps===1?'1 LAP':laps+' LAPS')+' / '+gridSize+' CARS / '+tire.toUpperCase()+' / #'+entry.number+' '+entry.team.toUpperCase()
    }
  }
  function buttons(id,current,attr){
    for(const b of $(id).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset[attr]===String(current)))
  }
  function sync(){
    buttons('trackChoice',track,'track');buttons('lengths',laps,'laps');buttons('gridSizes',gridSize,'grid');buttons('tires',tire,'rubber')
    $('driver').value=driver===null?'':String(driver)
    $('driver').style.borderLeft='5px solid '+(Roster.entries[driver]||Roster.home).color
    $('tireNote').textContent=Strategy.compounds[tire].description+' depending on driving style.'
    $('raceNote').textContent=(track==='nord'?'Nordschleife · ':'')+(laps*L/1000).toFixed(3)+' km  ·  '+(laps===1?'Sprint, no pit stops':'Pit calls available before the last lap')
  }
  function update(){
    store('track',track);store('laps',String(laps));store('compound',tire);store('grid',String(gridSize))
    store('driverNumber',Roster.entries[driver]?.number||'dfe')
    reset(level,Math.random,options())
    sync();refresh();dirty=true
  }
  function estimate(){
    buttons('changes',change,'rubber')
    $('changeNote').textContent=Strategy.compounds[change].description
    const lasting=Strategy.persistent(me)
    $('estimate').textContent=Strategy.serviceTime(me,$('repairs').checked).toFixed(1)+' s stationary · '+Math.round(100*Strategy.life(me))+'% tires left'+
      (lasting.length?'\nStays damaged · '+lasting.join(', '):'')
  }
  function closePit(){
    modal()
    if(!Online.active)last=performance.now()
  }
  function selectPit(){
    if(state!=='run'||!canBox(me))return
    if(openSheet==='pitPlan')return closePit()
    const order=Online.active?Online.order:me.order
    change=order?.box||me.compound
    $('repairs').checked=order?.repair??true
    $('pitTitle').textContent='Lap '+lapOf(me)+' / '+raceLaps+'  ·  '+(Online.active?'Race continues':'Pit strategy')
    $('requestStop').textContent=me.s>0&&wrap(me.s)>L+Pit.open?'Box next lap':'Box this lap'
    estimate();modal('pitPlan')
  }
  function orderStop(request){
    if(canBox(me)){
      if(Online.active)Online.order=request
      else me.order=request
    }
    closePit()
  }
  function init(){
    track=pref('track','spa')
    if(!['spa','laguna','indy','nord'].includes(track))track='spa'
    laps=Number(pref('laps','1'));if(![1,3,5,10].includes(laps))laps=1
    tire=pref('compound','medium');if(!Object.hasOwn(Strategy.compounds,tire))tire='medium'
    gridSize=Roster.size(Number(pref('grid','22')))
    driver=Roster.saved(pref('driverNumber',''),pref('driver','dfe'))
    $('driver').add(new Option('DFE  ·  #42',''))
    Roster.entries.forEach((c,i)=>$('driver').add(new Option(c.team+'  ·  #'+c.number+' '+c.name,i)))
    $('driver').onchange=e=>{driver=e.target.value===''?null:Number(e.target.value);update()}
    for(const b of document.querySelectorAll('[data-track]'))b.onclick=()=>{track=b.dataset.track;update()}
    for(const b of document.querySelectorAll('[data-laps]'))b.onclick=()=>{laps=Number(b.dataset.laps);update()}
    for(const b of document.querySelectorAll('[data-grid]'))b.onclick=()=>{gridSize=Roster.size(Number(b.dataset.grid));update()}
    for(const [name,spec] of Object.entries(Strategy.compounds)){
      for(const id of ['tires','changes']){
        const b=document.createElement('button')
        b.dataset.rubber=name;b.textContent=spec.name;b.style.setProperty('--tone',spec.color)
        b.onclick=()=>{
          if(id==='tires'){tire=name;update()}
          else{change=name;estimate()}
        }
        $(id).append(b)
      }
    }
    $('venue').onclick=()=>{if(state==='grid'){sync();modal('garage')}}
    $('apply').onclick=()=>modal()
    $('rivals').onclick=()=>{
      $('opponents').replaceChildren(...cars.filter(c=>!c.human).map(c=>{
        const row=document.createElement('div'),num=document.createElement('b')
        const entry=document.createElement('div'),name=document.createElement('strong')
        num.style.color=c.color;num.textContent='#'+c.number
        name.textContent=c.name+' · '+c.team
        entry.append(name,c.style.note);row.append(num,entry)
        return row
      }))
      modal('styles')
    }
    $('toSetup').onclick=back
    $('pitBtn').onclick=selectPit
    $('repairs').onchange=estimate
    $('requestStop').onclick=()=>orderStop({box:change,repair:$('repairs').checked})
    $('stayOut').onclick=()=>orderStop(null)
    $('overlay').onclick=e=>{if(e.target===$('overlay'))back()}
    $('acknowledge').onclick=()=>{if(me.d.out)showMenu('retired')}
  }
  function back(){
    if(openSheet==='styles')modal('garage')
    else if(openSheet==='lobby')Online.leave()
    else if(openSheet==='pitPlan')closePit()
    else modal()
  }
  function hud(){
    const out=!!me.d.out
    if(out&&!$('hud').classList.contains('retired'))clearInput()
    $('hud').classList.toggle('retired',out)
    $('acknowledge').hidden=!out
    $('pause').hidden=out
    if(openSheet==='pitPlan'&&!canBox(me))closePit()
    textAt('lapText','Lap '+lapOf(me)+'/'+raceLaps)
    textAt('carLabel','Car '+me.number)
    const life=Math.round(100*Strategy.life(me)),rubber=$('rubber')
    rubber.style.setProperty('--compound',Strategy.compounds[me.compound].color)
    textAt('rubber',me.compound[0].toUpperCase())
    textAt('remaining',life+'%')
    $('remaining').style.color=life<15?'#ff7766':life<35?'#ffd447':''
    const box=canBox(me),plan=Online.active?Online.order:me.order
    $('pitBtn').disabled=!box
    textAt('boxLabel',me.pit?'Pit':box?(plan?'Box · '+plan.box[0]:'Pit ›'):'')
    $('warning').classList.toggle('service',!!me.pit)
    if(Online.active)Online.hud()
    else $('netInfo').hidden=true
    if(me.pit){
      lastPit=me
      const {phase,remaining}=me.pit
      if(phase==='service')return remaining>0?'Service · '+remaining.toFixed(1)+' s':'Waiting for gap'
      if(phase==='entry')return 'Pit entry · Auto'
      if(phase==='exit')return 'Pit exit · Take over soon'
      return 'Limiter · 80 km/h'
    }
    if(lastPit){
      if(lastPit===me)me.released=clock+1.35
      lastPit=null
    }
    if(out){textAt('place','OUT');return ''}
    if(clock<me.released)return 'Take control'
    return ''
  }
  return {init,options,refresh,hud,modal,back,selectPit,label,get sheet(){return openSheet}}
})()

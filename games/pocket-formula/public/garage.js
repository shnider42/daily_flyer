'use strict'
const Garage=(()=>{
  let formula,stock,race,change,voice,openSheet='',lastPit=null
  const label=name=>name==='talladega'?'Talladega':name==='nord'?'Nürburgring':name==='indy'?'Indianapolis Oval':name==='laguna'?'Laguna Seca':'Spa-Francorchamps'
  const isStock=()=>race===stock
  const entry=()=>isStock()?Roster.stockEntries[race.driver]||Roster.stockHome:Roster.entries[race.driver]||Roster.home
  const setupFor=track=>track==='talladega'?stock:formula
  const driverFor=track=>setupFor(track).driver
  const compoundFor=track=>setupFor(track).tire
  function options(){
    const {laps,track,gridSize,tire,driver}=race
    return {laps,track,level,gridSize,compounds:[tire],drivers:[driver]}
  }
  function modal(id=''){
    if(openSheet==='soundMix'&&id!==openSheet)Mixer.leave()
    openSheet=id
    for(const name of ['garage','styles','lobby','pitPlan','steeringSetup','controllerSetup','soundMix'])$(name).hidden=id!==name
    $('overlay').hidden=!id
    menu.inert=!!id
    if(id)$(id).scrollTop=0
    clearInput()
  }
  function refresh(){
    const grid=state==='grid',oval=circuit==='talladega'
    $('gameRoot').classList.toggle('stock',oval)
    $('series').hidden=!grid
    $('onlineBtn').hidden=!grid
    $('venue').disabled=!grid
    $('editRace').hidden=!grid
    $('trackName').textContent=label(circuit)
    $('venue').classList.toggle('laguna',oval||circuit==='laguna'||circuit==='indy')
    $('venue').classList.toggle('nord',circuit==='nord')
    $('eventName').textContent=oval?'DFE  /  Superspeedway':circuit==='nord'?'DFE  /  Nordschleife':circuit==='indy'?'DFE  /  Indianapolis':circuit==='laguna'?'DFE  /  California':'DFE  /  Belgian GP'
    if(grid){
      const {laps,gridSize,tire}=race,car=entry()
      buttons('series',oval?'stock':'formula','series')
      $('title').innerHTML=oval?'POCKET<br><em>STOCK</em>':'POCKET<br><em>FORMULA</em>'
      $('info').textContent=(laps===1?'1 LAP':laps+' LAPS')+' / '+gridSize+' CARS / '+tire.toUpperCase()+' / #'+car.number+' '+car.team.toUpperCase()
    }
  }
  function buttons(id,current,attr){
    for(const b of $(id).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset[attr]===String(current)))
  }
  function sync(){
    const {track,laps,gridSize,tire,driver}=race
    const oval=isStock()
    $('gridTitle').textContent=oval?'33 cars · Rolling start':'Grid size'
    $('gridSizes').hidden=oval
    $('spotterVoice').hidden=!oval
    $('rosterName').textContent=oval?'Stock car roster':'2026 starting roster'
    buttons('trackChoice',track,'track');buttons('lengths',laps,'laps');buttons('gridSizes',gridSize,'grid');buttons('tires',tire,'rubber')
    $('driver').value=driver===null?'':String(driver)
    $('driver').style.borderLeft='5px solid '+entry().color
    $('tireNote').textContent=Strategy.compounds[tire].description+' depending on driving style.'
    const distance=oval?(laps*L/1609.344).toFixed(2)+' mi':(track==='nord'?'Nordschleife · ':'')+(laps*L/1000).toFixed(3)+' km'
    $('raceNote').textContent=distance+'  ·  '+(laps===1?'Sprint, no pit stops':'Pit calls available before the last lap')
  }
  function update(){
    const {track,laps,tire}=race
    store('track',track)
    store('formulaTrack',formula.track)
    if(!isStock())store('grid',String(race.gridSize))
    const key=isStock()?'stock.':''
    store(key+'laps',String(laps));store(key+'compound',tire)
    store(key+'driverNumber',entry().number)
    reset(level,Math.random,options())
    sync();refresh();settings()
  }
  function fillSeats(){
    const select=$('driver')
    select.replaceChildren(new Option('DFE  ·  #42',''))
    const list=isStock()?Roster.stockEntries:Roster.entries
    list.forEach((c,i)=>select.add(new Option(c.team+'  ·  #'+c.number+' '+c.name,i)))
  }
  function choose(track){
    if(state!=='grid'||track===race.track)return
    const next=setupFor(track)
    if(next!==race){
      race=next
      fillSeats()
      // A shared series link selects the starting tab. Once the user changes
      // series, refreshing the tab should respect the new choice.
      if(location.search){
        const url=new URL(location.href)
        if(url.searchParams.has('series')){
          url.searchParams.delete('series')
          history.replaceState(null,'',url.pathname+url.search+url.hash)
        }
      }
    }
    race.track=track
    update()
  }
  function setVoice(on){
    voice=!!on
    store('spotterVoice',voice?'on':'off')
    syncVoice()
  }
  function syncVoice(){
    $('spotterVoice').setAttribute('aria-pressed',String(voice))
    $('voiceState').textContent=voice?'On':'Off'
    RaceAudio.setSpotter(voice)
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
    $('pitInfo').textContent=me.stock?
      'Auto entry on the inside. The pit limiter holds 55 mph until exit. Mechanical faults stay with the car.':
      'Auto entry on the main straight. The 80 km/h limiter takes over until pit exit. Mechanical faults stay with the car.'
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
  function savedSetup(oval){
    const key=oval?'stock.':''
    const laps=Number(pref(key+'laps',oval?'3':'1'))
    const tire=pref(key+'compound','medium')
    const number=pref(key+'driverNumber','')
    const id=oval?Roster.stockEntries.findIndex(c=>c.number===number):Roster.saved(number,pref('driver','dfe'))
    const track=pref('formulaTrack',pref('track','spa'))
    const size=Number(pref('grid','22'))
    return {
      track:oval?'talladega':['laguna','indy','nord'].includes(track)?track:'spa',
      laps:[1,3,5,10].includes(laps)?laps:1,
      tire:Object.hasOwn(Strategy.compounds,tire)?tire:'medium',
      gridSize:oval?33:size===33?22:Roster.size(size),
      driver:id===-1?null:id
    }
  }
  function init(){
    formula=savedSetup(false);stock=savedSetup(true)
    const series=new URLSearchParams(location.search).get('series')
    race=series==='stock'||series!=='formula'&&pref('track','')==='talladega'?stock:formula
    voice=pref('spotterVoice','on')!=='off'
    syncVoice()
    $('spotterVoice').onclick=()=>setVoice(!voice)
    fillSeats()
    $('driver').onchange=e=>{race.driver=e.target.value===''?null:Number(e.target.value);update()}
    for(const b of document.querySelectorAll('[data-series]'))b.onclick=()=>choose(b.dataset.series==='stock'?'talladega':formula.track)
    for(const b of document.querySelectorAll('[data-track]'))b.onclick=()=>choose(b.dataset.track)
    for(const b of document.querySelectorAll('[data-laps]'))b.onclick=()=>{race.laps=Number(b.dataset.laps);update()}
    for(const b of document.querySelectorAll('[data-grid]'))b.onclick=()=>{if(!isStock()){race.gridSize=Roster.size(Number(b.dataset.grid));update()}}
    for(const [name,spec] of Object.entries(Strategy.compounds)){
      for(const id of ['tires','changes']){
        const b=document.createElement('button')
        b.dataset.rubber=name;b.textContent=spec.name;b.style.setProperty('--tone',spec.color)
        b.onclick=()=>{
          if(id==='tires'){race.tire=name;update()}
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
      return me.stock?'Limiter · 55 mph':'Limiter · 80 km/h'
    }
    if(lastPit){
      if(lastPit===me)me.released=clock+1.35
      lastPit=null
    }
    if(out){textAt('place','OUT');return ''}
    if(clock<me.released)return 'Take control'
    return ''
  }
  return {init,options,setVoice,get voice(){return voice},driverFor,compoundFor,refresh,hud,modal,back,selectPit,label,get sheet(){return openSheet}}
})()

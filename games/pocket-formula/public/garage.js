'use strict'
const Garage=(()=>{
  let setups,race,change,voice,openSheet='',lastPit=null,editingStop=false,shownStop=false
  let podModel,tunerModel,legendModel
  const homeCourse={prototype:'endurance',atv:'mesa',rally:'forest',tuner:'suzuka'}
  const stage=name=>typeof isStage==='function'&&isStage(name)
  const venues={
    spruce:['Spruce Run','SS1 · Spruce Run','Forest · Gravel and dirt','Finish braking before the tight bends. Straighten the car for both crests, then wait for the tires to bite.'],
    arroyo:['Copper Wash','SS2 · Copper Wash','Desert · Dirt and sand','Keep the throttle steady in the wash. The middle jump is the biggest of the three.'],
    fjord:['North Sound','SS3 · North Sound','Coast · Asphalt and gravel','Brake on the pavement before each stretch of gravel. Set up early for the jump halfway up the coast.'],
    endurance:['Port Lumière','Port Lumière','Harbor circuit · Asphalt','Brake under the lamps at the end of the quay. A clean exit onto the back straight pays off all the way to the docks.'],
    mesa:['Red Mesa','Red Mesa','High desert · Dirt and sand','Line up straight for the two jumps. Carry momentum through the sand and wait for the wheels to settle before turning.'],
    forest:['Pine Ridge','Pine Ridge','Forest rally · Asphalt, gravel and dirt','Do your braking on the pavement before the gravel starts. Feed the power back in as the switchbacks open up.'],
    canyon:['Shard Canyon','Shard Canyon','Kestrel Reach · Twin suns','Thread the sandstone gates. Bank early through the narrows and boost on the open flats.'],
    foundry:['Ion Foundry','Ion Foundry','Vesper Rift · Smelting district','Brake before the switchbacks. Keep your eyes on the kerbs as the road crosses the lava fields.'],
    isleman:['Isle of Man TT','Mountain Course','Isle of Man · 37.73 miles','Follow the hedgerows out of Douglas and save your concentration for the exposed mountain climb after Ramsey.'],
    mugello:['Mugello','Italian MotoGP','Tuscany, Italy','Use the whole front straight. Brake in time for San Donato, then link the fast changes of direction.'],
    lemans:['Le Mans','Circuit de la Sarthe','Sarthe, France','Look for both chicanes on the Mulsanne Straight. Keep a smooth line through the Porsche Curves.'],
    spa:['Spa-Francorchamps','Belgian GP','Ardennes forest','Climb through Eau Rouge and over the crest at Raidillon.'],
    laguna:['Laguna Seca','California','Monterey hills','Brake before the blind drop into the Corkscrew.'],
    indy:['Indianapolis Oval','Indianapolis','The Brickyard','Four banked turns linked by two long straights and two short chutes.'],
    nord:['Nürburgring','Nordschleife','Eifel forest','A full lap through the forest, from Hatzenbach to the long Döttinger Höhe straight.'],
    talladega:['Talladega','Superspeedway','Alabama','Carry speed through the banking and draft down the backstretch.'],
    sonoma:['Sonoma Raceway','Sears Point','Wine Country, California','Crest the hill at Turn 3a, dive down the Chute and brake early for the Turn 7 hairpin.'],
    suzuka:['Suzuka','Japanese GP','Mie, Japan','Find a rhythm through the Esses, duck under the bridge and climb back over it toward 130R.'],
    imola:['Imola','Emilia-Romagna','Emilia-Romagna, Italy','Clip the tricolour kerbs at Tamburello and brake early for the descent to Rivazza.'],
    monaco:['Monaco','Monaco GP','Monte Carlo','Watch the walls at the hairpin and brake for the harbour chicane as you leave the tunnel.']
  }
  const label=name=>(venues[name]||venues.spa)[0]
  const seriesName=()=>race.series
  const isStock=()=>race?.series==='stock'
  const isChaos=()=>race?.series==='chaos'
  const special=kind=>kind==='pod'||kind==='chariot'||kind==='bike'
  const rideNotes={
    tuner:'Street cars · Pick a model to compare power and handling.',
    prototype:'Le Mans prototype · Long gearing and downforce reward fast, sweeping corners. Brake early on loose surfaces.',
    atv:'Pocket ATV · Knobby tires hold a tight line in sand. Stay straight over the lip, then steer after landing.',
    rally:'All-wheel drive · Tap the handbrake on turn-in, release it and countersteer. Ease back onto the gas as the car straightens.',
    formula:'Quick off the line. Take a tight line through slower traffic and protect your wings.',
    stock:'Heavy V8. Stay in the draft and use the extra bodywork in a squeeze.',
    chariot:'Slowest ride. Steer and surge to bash. Hard hits can cost you a horse, a wheel or your seat.',
    bike:'Hold Wheelie on a straight. Steer into a rival for a kick. Ease out of the lean on gravel and keep the bars steady if the front wobbles.',
    pod:'Fastest and fragile. Boost on straights. Lose a turbine and you’ll have to fight the pull.'
  }
  const racingNotes={
    chariot:'Hold Surge for speed. Steer into a rival to bash. Ease off to recover your team’s stamina.',
    bike:'Release Wheelie and brake before leaning in. If the rear slides, ease off the gas gradually. Snapping it shut can throw you over the bike.',
    pod:'Hold Boost on a straight. Ease off to recharge. Losing a turbine disables boost.'
  }
  const entry=()=>Roster.entrants(seriesName())[race.driver]||Roster.local(seriesName())
  const setupFor=series=>series==='talladega'?setups.stock:Object.hasOwn(setups,series)?setups[series]:setups.formula
  const driverFor=series=>setupFor(series).driver
  const chaosTireKey=driver=>Roster.chaosEntries[driver]?.kind==='rally'?'rallyCompound':'compound'
  const compoundFor=(series,driver)=>series==='chaos'?setups.chaos[chaosTireKey(driver??setups.chaos.driver)]:setupFor(series).tire
  function options(){
    const {laps,track,gridSize,tire,driver}=race
    return {series:seriesName(),laps,track,level,gridSize,compounds:[tire],drivers:[driver],
      ...(stage(track)?{laps:1,level:'medium',noAI:true}:{}),
      ...(entry().stock&&legendModel?{legends:[legendModel]}:{}),
      ...(entry().kind==='tuner'?{tuners:[tunerModel]}:{}),
      ...(entry().kind==='pod'?{pods:[podModel]}:{})}
  }
  function rememberLegend(id){
    legendModel=Roster.legend(id)?.id||''
    store('stock.legend',legendModel)
  }
  function chooseLegend(id){
    if(state!=='grid'||!entry().stock||legendModel===id)return
    legendModel=Roster.legend(id)?.id||''
    update()
  }
  function buildLegends(){
    for(const select of ['legendSelect','roomLegend']){
      $(select).add(new Option('Original roster',''))
      for(const s of Roster.legends)
        $(select).add(new Option('#'+s.number+' '+s.name+' · '+s.year,s.id))
    }
    $('legendSelect').onchange=e=>chooseLegend(e.target.value)
    $('legendReset').onclick=()=>chooseLegend('')
  }
  // Do not allocate any classic car previews until the Stock sheet opens.
  function paintLegends(){
    if(openSheet!=='vehicles'||!entry().stock)return
    const rack=$('legendRack'),spec=Roster.legend(legendModel),car=spec||entry()
    const primary=spec?.alternateOf||legendModel
    const alternate=spec?.alternateOf?Roster.legend(primary):Roster.legends.find(s=>s.alternateOf===primary)
    const swap=$('legendAlternate')
    swap.hidden=!alternate
    if(alternate){
      swap.textContent='Switch to '+alternate.year+' '+alternate.team+'  ›'
      swap.onclick=()=>chooseLegend(alternate.id)
    }
    if(!rack.children.length)for(const spec of Roster.legends){
      if(spec.alternateOf)continue
      const b=document.createElement('button'),canvas=document.createElement('canvas')
      const name=document.createElement('strong'),year=document.createElement('small')
      b.dataset.legend=spec.id
      const other=Roster.legends.find(s=>s.alternateOf===spec.id)
      b.setAttribute('aria-label','#'+spec.number+' '+spec.name+', '+spec.year+' '+spec.model+(other?', also available in '+other.year:''))
      b.onclick=()=>chooseLegend(spec.id)
      canvas.width=280;canvas.height=158
      canvas.setAttribute('aria-hidden','true')
      if(typeof CarArt!=='undefined')CarArt.stockPreview(canvas.getContext('2d'),spec)
      name.textContent=spec.name.split(' ').at(-1)
      year.textContent='#'+spec.number+'  ·  '+(other?'2 cars':spec.year)
      b.append(canvas,name,year);rack.append(b)
    }
    buttons('legendRack',primary,'legend')
    $('legendReset').setAttribute('aria-pressed',String(!spec))
    $('legendName').textContent='#'+car.number+' '+car.name
    $('legendBody').textContent=spec?spec.year+' '+spec.model:car.team+' · Original roster'
    $('legendTeam').textContent=spec?spec.team:'Choose a historic livery'
    if(typeof CarArt!=='undefined')CarArt.stockPreview($('legendCar').getContext('2d'),car)
  }
  function rememberTuner(id){
    tunerModel=Roster.tuner(id).id
    store('tuner.model',tunerModel)
  }
  function chooseTuner(id){
    if(state!=='grid'||entry().kind!=='tuner'||tunerModel===id)return
    tunerModel=Roster.tuner(id).id
    update()
  }
  function buildTuners(){
    for(const spec of Roster.tuners){
      const b=document.createElement('button'),canvas=document.createElement('canvas')
      const name=document.createElement('strong'),stats=document.createElement('small')
      b.dataset.model=spec.id
      b.style.setProperty('--paint',spec.color)
      b.onclick=()=>chooseTuner(spec.id)
      canvas.width=280;canvas.height=170
      canvas.setAttribute('aria-hidden','true')
      if(typeof CarArt!=='undefined')CarArt.tunerPreview(canvas.getContext('2d'),spec.id)
      name.textContent=spec.name
      stats.textContent=spec.drive+' · '+spec.hp+' hp'
      b.append(canvas,name,stats)
      $('tunerRack').append(b)
      for(const select of ['tunerSelect','roomTuner'])
        $(select).add(new Option(spec.make+' '+spec.model+' · '+spec.drive,spec.id))
    }
    $('tunerSelect').onchange=e=>chooseTuner(e.target.value)
  }
  function tuners(show){
    $('tunerGarage').hidden=!show
    if(!show)return
    const t=Roster.tuner(tunerModel)
    buttons('tunerRack',t.id,'model')
    $('tunerName').textContent=t.year+' '+t.make+' '+t.model
    $('tunerEngine').textContent=t.engine+' · '+t.drive+' · '+t.gears.length+' gears'
    $('tunerData').replaceChildren(...[t.hp+' hp',t.torque+' lb-ft',t.lb.toLocaleString('en-US')+' lb',t.redline.toLocaleString('en-US')+' rpm'].map(value=>{
      const slot=document.createElement('b')
      slot.textContent=value
      return slot
    }))
    $('tunerAdvice').textContent=t.note
  }
  function rememberPod(id){
    podModel=Roster.pod(id).id
    store('pod.model',podModel)
  }
  function choosePod(id){
    if(state!=='grid'||podModel===id||entry().kind!=='pod')return
    podModel=Roster.pod(id).id
    update()
  }
  function buildHangar(){
    for(const spec of Roster.pods){
      const b=document.createElement('button'),canvas=document.createElement('canvas')
      const name=document.createElement('strong'),tag=document.createElement('small')
      name.textContent=spec.name;tag.textContent=spec.tag
      canvas.width=200;canvas.height=148
      canvas.setAttribute('aria-hidden','true')
      if(typeof ChaosArt!=='undefined')ChaosArt.podPreview(canvas.getContext('2d'),spec.id,undefined,undefined,200,148)
      b.dataset.model=spec.id
      b.title=spec.note
      b.onclick=()=>choosePod(spec.id)
      b.append(canvas,name,tag)
      $('podRack').append(b)
      for(const select of ['podSelect','roomPod'])$(select).add(new Option(spec.name+' · '+spec.tag,spec.id))
    }
    $('podSelect').onchange=e=>choosePod(e.target.value)
  }
  function hangar(show){
    $('podHangar').hidden=!show
    if(!show)return
    const spec=Roster.pod(podModel)
    buttons('podRack',spec.id,'model')
    $('podSpec').textContent=Math.round(spec.top*3.6)+' km/h cap   ·   '+(1/spec.drain).toFixed(1)+' s boost   ·   '+(.7+1/spec.regen).toFixed(1)+' s recharge'
  }
  function modal(id='',dismissAll=false){
    if(typeof RaceNav!=='undefined')id=RaceNav.transition(openSheet,id,dismissAll)
    if(openSheet==='soundMix'&&id!==openSheet)Mixer.leave()
    openSheet=id
    paintLegends()
    if($('feats'))$('feats').hidden=id!=='feats'
    if($('meetingSheet'))$('meetingSheet').hidden=id!=='meetingSheet'
    for(const name of ['garage','styles','lobby','pitPlan','steeringSetup','controllerSetup','soundMix','boards'])$(name).hidden=id!==name
    $('overlay').hidden=!id
    menu.inert=!!id
    if(id)$(id).scrollTop=0
    clearInput()
  }
  function refresh(){
    const grid=state==='grid',v8=!!me.stock,mixed=grid?isChaos():mixedSeries
    const series=grid?seriesName():mixed?'chaos':me.kind||(v8?'stock':'formula')
    const title=v8?'Stock':Roster.labels[series]
    if(grid&&(mixed||series==='chariot'))globalThis.CircusAudio?.warmTeam?.()
    $('chariotLink').hidden=!grid||series!=='chariot'
    hangar(grid&&entry().kind==='pod')
    tuners(grid&&entry().kind==='tuner')
    $('legendGarage').hidden=!grid||!entry().stock
    if(grid)paintLegends()
    $('gameRoot').classList.toggle('stock',v8&&!mixed)
    $('gameRoot').classList.toggle('chaos',mixed)
    $('gameRoot').setAttribute('data-class',series)
    $('chaosPicker').hidden=!grid||!mixed
    document.title=(mixed?'Total Chaos':'Pocket '+title)+' • DFE'
    $('series').hidden=!grid
    $('onlineBtn').hidden=!grid
    $('venue').disabled=!grid
    $('editRace').hidden=!grid
    $('trackName').textContent=label(circuit)
    $('venue').setAttribute('data-course',circuit)
    $('eventName').textContent='DFE  /  '+venues[circuit][1]
    if(grid){
      const {laps,gridSize,tire}=race,car=entry().stock&&Roster.legend(legendModel)||entry()
      buttons('series',seriesName(),'series')
      if(mixed)buttons('rides',race.driver,'ride')
      $('title').innerHTML=mixed?'TOTAL<br><em>CHAOS</em>':'POCKET<br><em>'+title.toUpperCase()+'</em>'
      const field=mixed?'STARTERS':Roster.dedicated(series)&&!homeCourse[series]?title.toUpperCase():'CARS / '+tire.toUpperCase()
      $('info').textContent=(laps===1?'1 LAP':laps+' LAPS')+' / '+gridSize+' '+field+
        ' / #'+car.number+' '+(mixed?car.name:car.team).toUpperCase()
    }
    if(typeof Timing!=='undefined')Timing.menu()
    if(typeof RaceDesk!=='undefined')RaceDesk.refresh()
    if(typeof RaceNav!=='undefined')RaceNav.refresh()
    if(typeof StageUI!=='undefined')StageUI.menu()
  }
  function buttons(id,current,attr){
    for(const b of $(id).querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset[attr]===String(current)))
  }
  function tireButtons(id,car,current){
    for(const b of $(id).querySelectorAll('button')){
      b.hidden=!Strategy.available(car,b.dataset.rubber)
      b.setAttribute('aria-pressed',String(b.dataset.rubber===current))
    }
  }
  function sync(){
    const {track,laps,gridSize,tire,driver}=race
    $('circuitName').textContent=label(track)
    $('region').textContent=venues[track][2]
    $('courseNotes').textContent=venues[track][3]
    const mixed=isChaos(),kind=entry().kind,car=!special(kind),series=seriesName()
    $('meeting').textContent=Roster.labels[series]+'  /  Race setup'
    if(typeof Timing!=='undefined')Timing.setup()
    if(typeof Paddock!=='undefined')Paddock.show(track)
    if(typeof StageUI!=='undefined'){
      $('stagePicker').hidden=series!=='rally'
      $('garage').classList.toggle('stage',stage(track))
      if(series==='rally'){
        buttons('stageChoices',track,'stage')
        StageUI.bests()
      }
      if(stage(track))$('rivals').hidden=true
    }
    const v8=isStock()
    $('gridTitle').textContent=v8?'33 cars · Rolling start':'Grid size'
    $('gridSizes').hidden=v8
    for(const b of $('gridSizes').querySelectorAll('button'))b.textContent=b.dataset.grid+(mixed?' racers':kind==='atv'?' ATVs':car?' cars':' '+Roster.labels[series].toLowerCase())
    $('driverLabel').textContent=mixed?'Your ride':kind==='bike'||kind==='atv'?'Rider':kind==='pod'?'Pilot':'Driver'
    $('legendChoice').hidden=!entry().stock
    $('legendSelect').value=legendModel
    $('driver').hidden=$('seatLabel').hidden=v8&&!!legendModel
    $('tunerChoice').hidden=kind!=='tuner'
    $('tunerSelect').value=tunerModel
    $('podChoice').hidden=kind!=='pod'
    $('podSelect').value=podModel
    $('startingTires').hidden=!car
    $('rideNote').hidden=!mixed&&car&&!homeCourse[kind]
    if(mixed||!car||homeCourse[kind])$('rideNote').textContent=kind==='tuner'?Roster.tuner(tunerModel).note:kind==='pod'?Roster.pod(podModel).note+' '+racingNotes.pod:
      mixed||homeCourse[kind]?rideNotes[kind]:racingNotes[kind]
    $('spotterVoice').hidden=!v8
    $('rosterName').textContent=mixed?'Mixed grid':v8?'Stock car roster':Roster.dedicated(kind)?'Circuit series':'2026 starting roster'
    buttons('trackChoice',track,'track');buttons('lengths',laps,'laps');buttons('gridSizes',gridSize,'grid')
    tireButtons('tires',entry(),tire)
    $('driver').value=driver===null?'':String(driver)
    const historic=entry().stock&&Roster.legend(legendModel)
    if(mixed){
      const i=Roster.chaosEntries.findIndex(c=>c.stock),stock=Roster.chaosEntries[i]
      const pick=Roster.legend(legendModel)||stock
      $('driver').children[i].text=stock.name+'  ·  '+pick.team+'  #'+pick.number
    }
    $('driver').style.borderLeft='5px solid '+(historic||entry()).color
    $('tireNote').textContent=Strategy.compounds[tire].description+' depending on driving style.'
    if(stage(track)){
      $('rosterName').textContent='Rally team'
      $('rideNote').textContent='The car keeps rotating after you release the handbrake. Countersteer early, then add power as the rear settles.'
      $('tireNote').textContent={
        rally:'Quickest recovery on dirt, sand and gravel. Less grip on asphalt.',
        soft:'Maximum road grip. Expect a wider slide on loose ground.',
        medium:'Balanced grip on asphalt. Leave room to catch slides on gravel.',
        hard:'Longest tire life, with less cornering grip. Allow more room to brake.'
      }[tire]
    }
    const distance=v8?(laps*L/1609.344).toFixed(2)+' mi':(track==='nord'?'Nordschleife · ':'')+(laps*L/1000).toFixed(3)+' km'
    $('raceNote').textContent=distance+'  ·  '+(!car?'Drive into pit lane for service':'Pit by request or drive in')
    if(stage(track))$('raceNote').textContent=distance+' · Standing start · Medium damage · No pits'
    if(typeof RaceDesk!=='undefined')RaceDesk.setup()
    if(typeof ShiftControls!=='undefined')ShiftControls.sync()
  }
  function update(){
    const {track,laps,tire}=race
    const key=seriesName()==='formula'?'':seriesName()+'.'
    store('series',seriesName())
    if(entry().kind==='pod')rememberPod(podModel)
    if(entry().kind==='tuner')rememberTuner(tunerModel)
    if(entry().stock)rememberLegend(legendModel)
    if(/[?&](pod|tuner|vehicle|legend)=/.test(location.search)){
      const url=new URL(location.href)
      for(const key of ['pod','tuner','vehicle','legend'])url.searchParams.delete(key)
      history.replaceState(null,'',url.pathname+url.search+url.hash)
    }
    store(key+'laps',String(laps));store(key+(isChaos()?chaosTireKey(race.driver):'compound'),tire)
    if(isChaos()){
      store('chaos.track',track)
      store('chaos.grid',String(race.gridSize))
      store('chaos.ride',String(race.driver))
    }else{
      if(!stage(track))store('track',track)
      store(seriesName()+'Track',track)
      if(!isStock())store(key+'grid',String(race.gridSize))
      store(key+'driverNumber',entry().number)
    }
    reset(level,Math.random,options())
    sync();refresh();settings()
  }
  function fillSeats(){
    const select=$('driver')
    if(isChaos()){
      select.replaceChildren(...Roster.chaosEntries.map((c,i)=>new Option(c.name+'  ·  '+c.team+'  #'+c.number,i)))
      return
    }
    select.replaceChildren(new Option('DFE  ·  #42',''))
    const list=Roster.entrants(seriesName())
    list.forEach((c,i)=>select.add(new Option(c.team+'  ·  #'+c.number+' '+c.name,i)))
  }
  function choose(track,next=race){
    if(stage(track)&&next.series!=='rally')track=next.track
    if(state!=='grid'||!Object.hasOwn(venues,track)||(track===race.track&&race===next))return
    const crossing=isChaos()!==(next===setups.chaos)
    if(next!==race){
      race=next
      fillSeats()
      if(crossing){
        restoreDamage()
        if(typeof Timing!=='undefined')Timing.switchSeries()
      }
    }
    // An explicit link chooses an initial event. After an edit, refreshing
    // should preserve the local selection and any multiplayer room hash.
    if(location.search){
      const url=new URL(location.href)
      if(url.searchParams.has('series')||url.searchParams.has('track')||url.searchParams.has('pod')||crossing){
        url.searchParams.delete('pod')
        if(crossing)url.searchParams.delete('mode')
        url.searchParams.delete('series')
        url.searchParams.delete('track')
        history.replaceState(null,'',url.pathname+url.search+url.hash)
      }
    }
    race.track=track
    if(stage(track)&&typeof Timing!=='undefined')Timing.switchSeries('race')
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
    tireButtons('changes',me,change)
    const e=me.event
    const endurance=e?.fuel!=null
    const wet=change==='soft'?'Best in rain':change==='hard'?'Least wet grip':'Balanced in rain'
    $('changeNote').textContent=Strategy.compounds[change].description+(endurance?' · '+wet:'')
    const lasting=Strategy.persistent(me)
    const fuel=me.kind==='chariot'?'feed':'fuel'
    $('estimate').textContent=Strategy.serviceTime(me,$('repairs').checked).toFixed(1)+' s stationary · '+
      (me.rig?Math.round(100*me.energy)+(me.kind==='pod'?'% charge':'% stamina'):Math.round(100*Strategy.life(me))+'% tires left')+
      (endurance?'\nIncludes '+RaceEvents.stopTime(me).toFixed(1)+' s for '+fuel+' and service · '+Math.ceil(e.fuel*100)+'% '+fuel+' left':'')+
      (lasting.length?'\nStays damaged · '+lasting.join(', '):'')
  }
  function closePit(){
    modal()
    if(!Online.active)last=performance.now()
  }
  function atBox(){
    return Pit.editable(me.pit)&&!Online.order?.service
  }
  function quickPit(){
    if(atBox())return selectPit()
    if(state!=='run'||openSheet||!canBox(me))return
    // Use the regular request channel, without pausing or dropping steering.
    const order={box:me.compound,repair:true}
    if(Online.active)Online.order=order
    else me.order=order
  }
  function pitLabels(){
    const p=me.pit
    const label=Online.active?'Race continues':'Pit strategy'
    const waiting=editingStop&&p?.phase==='parked'
    const time=editingStop&&Online.active?' · '+Math.ceil(p.remaining)+' s':''
    textAt('pitTitle',editingStop?'Box · #'+me.number+time:'Lap '+lapOf(me)+' / '+raceLaps+'  ·  '+label)
    textAt('requestStop',editingStop?(waiting?'Start service':'Update service'):me.s>0&&wrap(me.s)>L+Pit.open?'Box next lap':'Box this lap')
    textAt('stayOut',editingStop?(waiting?'Use defaults':'Keep plan'):'Stay out')
  }
  function selectPit(){
    if(state!=='run'||!canBox(me)&&!atBox())return
    if(openSheet==='pitPlan')return closePit()
    editingStop=atBox()
    const order=editingStop?me.pit:Online.active?Online.order:me.order
    change=order?.box||me.compound
    $('repairs').checked=order?.repair??true
    const pod=me.kind==='pod',team=me.kind==='chariot'
    $('changes').hidden=$('changeNote').hidden=pod||team
    textAt('pitWork',pod?'Recharge pod':team?'Rest team':'Choose tires')
    textAt('repairLabel',pod?'Repair turbines and bodywork':team?'Replace missing horses and repair cart':'Repair bodywork and minor alignment')
    const help=me.pit?.phase==='parked'?'Choose the work before the crew starts.':
      'Changing the work order restarts the service timer.'
    $('pitInfo').textContent=editingStop?help+(Online.active?
      (me.pit.phase==='parked'?' Your current plan starts when time runs out.':' The crew is working while you choose.'):' The race is paused.'):
      'Drive through the marked opening on the '+(Pit.side<0?'left':'right')+
      ' to choose service at your box. Or book a guided stop here. Hold Pit for standard service and repairs.'
    pitLabels();estimate();modal('pitPlan')
  }
  function orderStop(request){
    if(editingStop){
      if(atBox()&&(request||me.pit.phase==='parked')){
        const job=request||{box:me.pit.box,repair:me.pit.repair}
        if(Online.active)Online.order={...job,service:true}
        else Pit.confirm(me,job)
      }
    }else if(canBox(me)){
      if(Online.active)Online.order=request
      else me.order=request
    }
    closePit()
  }
  function savedSetup(series){
    const v8=series==='stock',dedicated=Roster.dedicated(series)
    const key=series==='formula'?'':series+'.'
    const laps=Number(pref(key+'laps',v8?'3':'1'))
    const fallback=series==='rally'?'rally':'medium'
    const tire=pref(key+'compound',fallback)
    const number=pref(key+'driverNumber','')
    const id=v8||dedicated?Roster.entrants(series).findIndex(c=>c.number===number):Roster.saved(number,pref('driver','dfe'))
    const lastTrack=pref('track',series==='pod'?'canyon':series==='bike'?'mugello':'spa')
    const track=pref(series+'Track',homeCourse[series]||(v8?'talladega':!dedicated&&lastTrack==='talladega'?'spa':lastTrack))
    const size=Number(pref(key+'grid',dedicated?'12':'22'))
    return {series,
      track:Object.hasOwn(venues,track)&&(series==='rally'||!stage(track))?track:v8?'talladega':'spa',
      laps:[1,3,5,10].includes(laps)?laps:1,
      tire:(!dedicated||homeCourse[series])&&Strategy.available({kind:series},tire)?tire:fallback,
      gridSize:v8?33:size===33?22:Roster.size(size),
      driver:id===-1?null:id
    }
  }
  function savedChaos(){
    const track=pref('chaos.track','spa'),laps=Number(pref('chaos.laps','1'))
    const tire=pref('chaos.compound','medium'),rally=pref('chaos.rallyCompound','rally')
    const size=Number(pref('chaos.grid','12'))
    const id=Number(pref('chaos.ride','3'))
    return {series:'chaos',track:Object.hasOwn(venues,track)&&!stage(track)?track:'spa',laps:[1,3,5,10].includes(laps)?laps:1,
      // Keep a separate Rally choice when changing rides in the garage
      // or lobby. Formula and Stock still share the usual road compounds.
      compound:Strategy.available({},tire)?tire:'medium',
      rallyCompound:Strategy.available({kind:'rally'},rally)?rally:'rally',
      get tire(){return this[chaosTireKey(this.driver)]},
      set tire(value){this[chaosTireKey(this.driver)]=value},
      gridSize:[6,12,22].includes(size)?size:12,driver:Roster.valid(id,null,'chaos')?id:3}
  }
  function restoreDamage(){
    const saved=pref(isChaos()?'chaos.damage':'damage','medium')
    level=Object.hasOwn(levels,saved)?saved:'medium'
  }
  // Lobby changes are already authoritative on the server. Keep the next
  // garage selection in sync without resetting an active room.
  function rememberRide(id){
    if(!Roster.valid(id,null,'chaos'))return
    setups.chaos.driver=id
    store('chaos.ride',String(id))
  }
  function init(){
    setups=Object.fromEntries(Roster.seriesIds.map(id=>[id,id==='chaos'?savedChaos():savedSetup(id)]))
    const params=new URLSearchParams(location.search),track=params.get('track'),series=params.get('series')
    podModel=Roster.pod(params.get('pod')||pref('pod.model','vector')).id
    tunerModel=Roster.tuner(params.get('tuner')||pref('tuner.model','supra')).id
    legendModel=Roster.legend(params.get('legend')??pref('stock.legend',''))?.id||''
    buildLegends()
    buildHangar()
    buildTuners()
    const legacy=pref('track','')==='talladega'?'stock':'formula'
    race=setupFor(Roster.seriesIds.includes(series)?series:pref('series',legacy))
    if(isChaos()){
      const ride=Roster.chaosEntries.findIndex(c=>c.kind===params.get('vehicle'))
      if(ride>=0)race.driver=ride
      restoreDamage()
    }
    if(Object.hasOwn(venues,track)&&(race.series==='rally'||!stage(track)))race.track=track
    voice=pref('spotterVoice','on')!=='off'
    syncVoice()
    $('spotterVoice').onclick=()=>setVoice(!voice)
    fillSeats()
    $('driver').onchange=e=>{race.driver=e.target.value===''?null:Number(e.target.value);update()}
    for(const b of document.querySelectorAll('[data-series]'))b.onclick=()=>{
      const next=setupFor(b.dataset.series)
      choose(isChaos()||next===setups.chaos||homeCourse[next.series]?next.track:race.track,next)
    }
    for(const b of document.querySelectorAll('[data-ride]'))b.onclick=()=>{
      if(state!=='grid'||!isChaos())return
      race.driver=Number(b.dataset.ride)
      update()
    }
    if(typeof StageUI!=='undefined')for(const b of document.querySelectorAll('[data-stage]'))b.onclick=()=>choose(b.dataset.stage)
    for(const b of document.querySelectorAll('[data-track]'))b.onclick=()=>choose(b.dataset.track)
    for(const b of document.querySelectorAll('[data-laps]'))b.onclick=()=>{race.laps=Number(b.dataset.laps);update()}
    for(const b of document.querySelectorAll('[data-grid]'))b.onclick=()=>{if(!isStock()){race.gridSize=Roster.size(Number(b.dataset.grid));update()}}
    for(const [name,spec] of Object.entries(Strategy.compounds)){
      for(const id of ['tires','changes']){
        const b=document.createElement('button')
        b.dataset.rubber=name;b.textContent=spec.name;b.style.setProperty('--tone',spec.color)
        b.hidden=name==='rally'
        b.onclick=()=>{
          if(!Strategy.available(id==='tires'?entry():me,name))return
          if(id==='tires'){race.tire=name;update()}
          else{change=name;estimate()}
        }
        $(id).append(b)
      }
    }
    function openSetup(config){
      if(state!=='grid')return
      sync()
      if(typeof RaceNav!=='undefined')RaceNav.setup(config)
      modal('garage')
    }
    $('venue').onclick=()=>openSetup(false)
    if($('configure'))$('configure').onclick=()=>openSetup(true)
    $('apply').onclick=()=>modal()
    $('rivals').onclick=()=>{
      $('opponents').replaceChildren(...cars.filter(c=>!c.human).map(c=>{
        const row=document.createElement('div'),num=document.createElement('b')
        const entry=document.createElement('div'),name=document.createElement('strong')
        num.style.color=c.color;num.textContent='#'+c.number
        const historic=c.stock&&Roster.legend(c.livery)
        name.textContent=c.name+' · '+(historic?historic.year+' '+historic.model:isChaos()?Roster.chaosEntries.find(v=>v.kind===c.kind).name:c.team)
        if(historic)num.style.color=historic.ink==='#fff'?'#fff':historic.color
        if(c.kind==='tuner')name.textContent+=' · '+Roster.tuner(c.tunerModel).name
        if(c.kind==='pod')name.textContent+=' · '+Roster.pod(c.podModel).name
        entry.append(name,c.style?.note||rideNotes[c.kind]);row.append(num,entry)
        return row
      }))
      modal('styles')
    }
    $('toSetup').onclick=back
    const pit=$('pitBtn')
    // The button may belong to the second thumb while the first steers.
    // Secondary touches do not generate a click. Activate on release and
    // reserve click for keyboard, assistive and wheel activation.
    let press=null
    pit.onpointerdown=e=>{
      if(e.button===0&&!press)press={id:e.pointerId,at:e.timeStamp,driver:me}
    }
    pit.onpointercancel=pit.onpointerleave=e=>{if(press?.id===e.pointerId)press=null}
    pit.oncontextmenu=e=>e.preventDefault()
    // A synthesized tap at the same coordinates would dismiss the new sheet.
    pit.addEventListener?.('touchend',e=>{if(e.cancelable)e.preventDefault()},{passive:false})
    pit.onpointerup=e=>{
      if(press?.id!==e.pointerId)return
      const {at,driver}=press
      press=null
      const r=pit.getBoundingClientRect()
      if(driver!==me||e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)return
      if(e.timeStamp-at>=400)quickPit()
      else selectPit()
    }
    pit.onclick=e=>{if(!e?.detail)selectPit()}
    $('repairs').onchange=estimate
    $('requestStop').onclick=()=>orderStop({box:change,repair:$('repairs').checked})
    $('stayOut').onclick=()=>orderStop(null)
    $('overlay').onclick=e=>{if(e.target===$('overlay'))back()}
    $('acknowledge').onclick=()=>{if(me.d.out)showMenu('retired')}
  }
  function back(){
    if(openSheet==='styles')modal('garage')
    else if(openSheet==='lobby'){
      // A stray tap on the backdrop mustn't give up a multiplayer seat.
      if(Online.inRoom)Online.cancelEdit()
      else Online.leave()
    }
    else if(openSheet==='pitPlan')closePit()
    else modal()
  }
  function hud(){
    const out=!!me.d.out
    if(out&&!$('hud').classList.contains('retired'))clearInput()
    $('hud').classList.toggle('retired',out)
    $('acknowledge').hidden=!out
    $('pause').hidden=out
    if(!me.pit||me.pit.phase!=='parked')shownStop=false
    if(openSheet==='pitPlan'){
      if(editingStop?!atBox():!canBox(me))closePit()
      else if(Online.active)pitLabels()
    }
    if(!shownStop&&!openSheet&&me.pit?.phase==='parked'&&atBox()){
      shownStop=true
      selectPit()
    }
    if(!me.stageSplits&&(typeof timed==='undefined'||!timed))textAt('lapText','Lap '+lapOf(me)+'/'+raceLaps)
    textAt('carLabel',(me.kind==='atv'?'ATV':special(me.kind)?me.kind:'Car')+' '+me.number)
    const life=Math.round(100*Strategy.life(me)),rubber=$('rubber')
    rubber.style.setProperty('--compound',Strategy.compounds[me.compound].color)
    textAt('rubber',me.compound[0].toUpperCase())
    textAt('remaining',life+'%')
    $('remaining').style.color=life<15?'#ff7766':life<35?'#ffd447':''
    const edit=atBox(),box=canBox(me)||edit,plan=Online.active?Online.order:me.order
    $('pitBtn').disabled=!box
    textAt('boxLabel',edit?'Edit stop':me.pit?'Pit':box?(plan?'Box · '+plan.box[0]:'Pit ›'):'')
    $('warning').classList.toggle('service',!!me.pit)
    if(Online.active)Online.hud()
    else $('netInfo').hidden=true
    if(me.pit){
      lastPit=me
      const {phase,remaining}=me.pit
      if(phase==='parked')return edit?'Box · Select service':'Sending order'
      if(phase==='service')return remaining>0?'Service · '+remaining.toFixed(1)+' s':'Waiting for gap'
      if(me.pit.manual&&!me.pit.served){
        const distance=Math.ceil(me.pit.line+me.pit.stop-me.s)
        return distance<=10?'Your box · Brake':(me.v<.4?'Release brake':'Your box')+' · '+distance+' m'
      }
      if(phase==='entry')return 'Pit entry · Auto'
      if(phase==='exit')return 'Pit exit · Take over soon'
      return me.stock?'Limiter · 55 mph':'Limiter · 80 km/h'
    }
    if(lastPit){
      if(lastPit===me)me.released=clock+1.35
      lastPit=null,editingStop=false,shownStop=false
    }
    if(out){textAt('place','OUT');return ''}
    if(clock<me.released)return 'Take control'
    if(canDriveIn(me)&&me.s>0&&!me.reverse&&Math.cos(me.yaw)>.6){
      const offset=wrap(me.s)-L
      if(offset>Pit.open-90&&offset<Pit.limit){
        const arrow=Pit.side<0?'← Pit':'Pit →'
        textAt('boxLabel',plan?'Box · '+plan.box[0]:arrow)
        if(offset>=Pit.open&&Pit.side*me.t>4)return arrow+' · Drive in'
      }
    }
    return ''
  }
  return {init,options,rememberRide,rememberLegend,get legendModel(){return legendModel},rememberTuner,get tunerModel(){return tunerModel},rememberPod,get podModel(){return podModel},get isChaos(){return isChaos()},select:(series,track)=>choose(track,setupFor(series)),setVoice,get voice(){return voice},driverFor,compoundFor,refresh,hud,modal,back,selectPit,quickPit,label,get sheet(){return openSheet}}
})()

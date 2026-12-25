'use strict'
// Presentation only. Garage and RaceDesk continue to own the selected race.
const RaceNav=(()=>{
  let ready=false,opener,parent,previous,artKey
  const icons={
    recordsBtn:'M7 3h10v5a5 5 0 0 1-10 0ZM7 5H3v2q0 5 6 5m8-7h4v2q0 5-6 5M12 13v6m-5 2h10',
    controlsBtn:'M8 5h8q4 0 5 6l1 6q-1 5-6-1H8q-5 6-6 1l1-6q1-6 5-6ZM6 11h4m-2-2v4m7-1h.2m2-2h.2',
    optionsBtn:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9M7 4h4v4H7zm6 6h4v4h-4zm-5 6h4v4H8z',
    onlineBtn:'M2 21v-2q0-5 6-5t6 5v2m2-7q6 0 6 5v2M8 4a3.5 3.5 0 1 0 .1 0Zm7 0a3.5 3.5 0 1 1 0 7'
  }
  function init(){
    ready=true
    for(const id of [...Object.keys(icons),'chaosRecords']){
      $(id).insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+(icons[id]||icons.recordsBtn)+'"/></svg>')
    }
    const silhouettes={formula:0,stock:1,chariot:2,bike:4,pod:3,prototype:5,atv:6,rally:7,tuner:8}
    for(const b of $('series').children){
      const ride=silhouettes[b.dataset.series]
      if(ride!=null)b.prepend($('rides').children[ride].querySelector('svg').cloneNode(true))
      else b.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 80 30" aria-hidden="true"><path d="M7 21h14l9-16H16ZM26 25 42 1h10l-8 11h14L36 30l5-11H29Zm29 0h10l10-18H64Z"/></svg>')
    }
    $('chooseTrack').onclick=()=>setup(false)
    $('chooseSetup').onclick=()=>setup(true)
    $('machine').onclick=()=>Garage.options().series==='rally'?$('venue').click():Garage.modal('vehicles')
    $('optionsBtn').onclick=()=>Garage.modal('options')
    $('optionsDone').onclick=$('vehiclesDone').onclick=()=>Garage.back()
    refresh()
  }
  function setup(config){
    $('courseList').hidden=config
    $('setupList').hidden=!config
    $('chooseTrack').setAttribute('aria-pressed',!config)
    $('chooseSetup').setAttribute('aria-pressed',config)
    $('garage').scrollTop=0
  }
  function refresh(){
    if(!ready)return
    if(state!==previous){$('panel').scrollTop=0;previous=state}
    $('entryTag').hidden=state!=='grid'
    if(state!=='grid')return
    const {track,series,drivers,pods,tuners,gridSize}=Garage.options()
    const option=RaceDesk.options(),solo=Timing.mode!=='race'
    const laps=option.laps,kind=me.kind
    const classic=me.stock&&Roster.legend(me.livery)
    const driver='#'+me.number+' '+(classic?classic.name:series==='chaos'?me.name:me.team)
    $('entryTag').textContent=(series==='stock'?'Experimental · ':'')+driver
    const brief=laps+(laps===1?' lap':' laps')+' · '+gridSize+' '+(series==='formula'||series==='stock'||series==='tuner'?'cars':'racers')
    $('configBrief').textContent=me.stageSplits?Strategy.compounds[me.compound].name+' tires':solo?'#'+me.number+' · '+({bike:'Rider',atv:'Rider',pod:'Pilot'}[kind]||'Driver'):brief
    const rally=series==='rally',stage=!!me.stageSplits
    $('machine').hidden=series!=='chaos'&&!pods&&!tuners&&(!rally||stage)
    $('machineType').textContent=series==='chaos'?'Vehicle':tuners?'Choose car':'Chassis'
    $('vehiclesTitle').textContent=series==='chaos'?'Choose a ride':tuners?'Choose a tuner':'Pod chassis'
    $('machineName').textContent=tuners?Roster.tuner(tuners[0]).name:pods?Roster.pod(pods[0]).name+(series==='chaos'?' pod':''):
      series==='chaos'?Roster.chaosEntries[drivers[0]].name:''
    if(me.stock){
      $('machine').hidden=false
      $('machineType').textContent=series==='chaos'?'Stock':'Liveries'
      $('machineName').textContent=classic?'#'+classic.number+' '+classic.name.split(' ').at(-1):series==='chaos'?'Stock car':'Historic cars'
      if(series==='stock')$('vehiclesTitle').textContent='Stock car legends'
    }
    if(rally){
      $('machineType').textContent='3 routes'
      $('machineName').textContent='Rally stages'
    }
    $('chooseTrack').textContent=rally?'Stages & tracks':'Circuit'
    const choose=rally?'Stages & circuits':'Change circuit'
    $('venue').setAttribute('aria-label',Garage.label(track)+'. '+choose)
    $('editRace').textContent=choose+' ›'
    const key=series+':'+track
    if(artKey===key)return
    artKey=key
    Paddock.show(track)
    const card=stage?$('stageChoices').querySelector('[data-stage="'+track+'"]'):$('trackChoice').querySelector('[data-track="'+track+'"]')
    $('venueDistance').textContent=card.querySelector('small').textContent
    $('venueArt').getContext('2d').drawImage($('landscape'),0,0)
    const map=$('venueMap').getContext('2d')
    map.clearRect(0,0,132,90)
    map.drawImage(card.querySelector('canvas'),0,0)
  }
  // A child opened from Settings returns there. The same child opened with
  // a hotkey while driving must return straight to the race.
  function transition(from,to,dismissAll){
    if(!ready)return to
    const active=document.activeElement
    if(!from&&to)opener=active
    if(from==='options'&&['soundMix','controllerSetup','steeringSetup'].includes(to))parent=active
    let target
    if(parent&&from!=='options'){
      if(!to&&!dismissAll){to='options';target=parent}
      parent=null
    }
    if(!to){target=opener;opener=null}
    $('options').hidden=to!=='options'
    $('vehicles').hidden=to!=='vehicles'
    if(to==='garage'&&from==='styles')target=$('rivals')
    if(target||to)queueMicrotask(()=>{
      if(Garage.sheet!==to)return
      if(target?.getClientRects().length)target.focus()
      else if(to&&!$(to).contains(document.activeElement)){
        const first=$(to).querySelector('button:not([hidden]):not(:disabled)')
        first?.focus({preventScroll:true})
      }
    })
    return to
  }
  // Pick a neighbour in the same row/column first. Fall back to document
  // order for wrapping and irregular controls. 12..15 are standard D-pad IDs.
  function adjacent(items,current,direction){
    const vertical=direction<14,sign=direction%2?1:-1
    const bounds=current.getBoundingClientRect()
    let best=Infinity,choice
    for(const item of items){
      if(item===current)continue
      const rect=item.getBoundingClientRect()
      const dx=rect.left-bounds.left+(rect.width-bounds.width)/2
      const dy=rect.top-bounds.top+(rect.height-bounds.height)/2
      const forward=sign*(vertical?dy:dx),cross=Math.abs(vertical?dx:dy)
      const gap=vertical?(rect.height+bounds.height)/2:(rect.width+bounds.width)/2
      if(forward<gap-2)continue
      const score=forward+cross*2
      if(score<best){best=score;choice=item}
    }
    return choice
  }
  function key(e){
    const sheet=Garage.sheet
    if(!ready||e.altKey||e.metaKey||e.ctrlKey||(!sheet&&state==='run')||Cockpit.isOpen)return false
    const direction=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].indexOf(e.code)
    if(direction<0||e.target.matches?.('input,select,textarea'))return false
    const items=Array.from($(sheet||'panel').querySelectorAll('button,input,select,a[href]'))
      .filter(el=>!el.disabled&&el.getClientRects().length)
    if(!items.length)return false
    const current=items.indexOf(document.activeElement),step=direction%2?1:-1
    const next=current<0?(sheet?items[0]:$('start')):adjacent(items,items[current],direction+12)||items[(current+step+items.length)%items.length]
    e.preventDefault();next.focus()
    return true
  }
  return {init,setup,refresh,transition,adjacent,key}
})()

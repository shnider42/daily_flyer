'use strict'

// Broadcast cameras follow a car without replacing me, moving the driver's
// DNF marker or changing a saved racing camera. Only target changes travel.
const RolesUI=(()=>{
  const modes=['angled','chase','flat']
  const names=['Angle','Chase','Overhead']
  const remote=c=>c?.role?.kind==='commentator'||c?.role?.kind==='pitCrew'
  let lens=0,panel,radio
  function camera(c){
    if(!remote(c))return false
    lens=(lens+1)%modes.length
    return true
  }
  function focus(c,cars){
    if(!remote(c))return null
    const car=cars[c.role.target]
    return car?{car,mode:modes[lens]}:null
  }
  function mount(send){
    if(panel)return
    $('hud').insertAdjacentHTML('beforeend',`
      <button id="tracksideMenu" hidden>Trackside <span aria-hidden="true">›</span></button>
      <section id="rolePanel" aria-label="Trackside" hidden>
        <div id="roleHeader"><span id="roleTitle"></span><span id="roleDriver"></span></div>
        <div id="roleDetail"></div>
        <div id="roleActions">
          <button id="rolePrev" aria-label="Previous driver" aria-keyshortcuts="[" title="Previous driver [">‹</button>
          <button id="roleNext" aria-label="Next driver" aria-keyshortcuts="]" title="Next driver ]">›</button>
          <button id="roleCamera" aria-label="Cycle broadcast camera" title="Cycle broadcast camera"></button>
          <button id="roleUse" aria-keyshortcuts="Y" title="Send a call or prepare the pit crew (Y)"></button>
        </div>
      </section>
      <div id="raceRadio" role="status" hidden></div>`)
    panel=$('rolePanel')
    $('tracksideMenu').onclick=()=>RaceDesk.trackside()
    radio=$('raceRadio')
    for(const id of ['rolePrev','roleNext','roleUse'])$(id).onclick=()=>send(id)
    $('roleCamera').onclick=()=>camera(me)
    const shortcuts={BracketLeft:'rolePrev',BracketRight:'roleNext',KeyY:'roleUse'}
    window.addEventListener('keydown',event=>{
      const id=shortcuts[event.code]
      if(!id||Cockpit.isOpen||event.repeat||event.altKey||event.metaKey||event.ctrlKey||state!=='run'||
         panel.hidden||Garage.sheet||!$('actionWheel').hidden||!remote(me))return
      if(!$(id).hidden&&!$(id).disabled){event.preventDefault();$(id).click()}
    })
  }
  function spot(c,cars){
    const w=c.walk
    if(!w||w.hit||w.jump||w.kit||w.returning||w.ttl||w.scoot||w.camera||w.hail||w.instrument||w.theft)return
    const approach=Roles.incoming(w,cars)
    textAt('crewTask',approach?'Marshal · #'+approach.car.number+' in '+approach.seconds.toFixed(1)+'s':'Marshal · Road clear')
    textAt('crewHint',w.flag?'Yellow out · '+c.crew.flags+' warned':w.safe?'Wave yellow as traffic approaches':'Vault behind the wall for cover')
  }
  function draw(c,cars){
    if(!panel)return
    const watching=remote(c),marshal=c.role?.kind==='marshal'
    $('hud').classList.toggle('roleRemote',watching)
    $('hud').classList.toggle('roleMarshal',marshal)
    panel.hidden=!watching
    $('tracksideMenu').hidden=state!=='run'||!c.d.out||!!timed||!!c.walk&&!c.walk.hit||c.finished
    if(c.walk?.hit&&!raceActivities){
      $('callMedic').hidden=$('crewScore').hidden=true
      textAt('where','Driver out')
      textAt('carDistance','Trackside to spectate')
    }
    // Keep one short message in view. A crew radio call has priority over
    // the race feed, which never covers the flag or the driver's controls.
    let speaker=null
    for(const other of cars)if(other.role?.call){
      const to=other.role.call.to
      if(to===c.id){speaker=other;break}
      if(to===null)speaker=other
    }
    radio.hidden=!speaker||watching
    if(!radio.hidden)textAt('raceRadio',(speaker.role.call.to==null?'Live':'Crew')+' #'+speaker.number+' · '+speaker.role.call.text)
    if(marshal)spot(c,cars)
    if(!watching)return
    const r=c.role,b=cars[r.target],pit=r.kind==='pitCrew',wait=Math.ceil(c.radioWait||r.wait||0)
    const restricted=!raceActivities||raceRules==='competitive'
    const ready=pit&&b&&!r.prepared&&Roles.canPrep(b)&&!cars.some(a=>a.role?.target===b.id&&a.role.prepared)
    const busy=!pit&&speaker?.role.call.to===null
    textAt('roleTitle',pit?'Pit crew'+(r.assists?' · '+r.assists+' helped':''):restricted?'Spectator':'Commentator')
    textAt('roleDriver',b?'P'+position(b)+'  /  #'+b.number+'  /  Lap '+lapOf(b):'No cars running')
    textAt('roleDetail',r.call?.text||speaker?.role.call.text||
      (b?r.prepared?'Crew ready · Waiting for #'+b.number+' to pit':Roles.report(b,cars,pit):'Choose another job or end race'))
    textAt('roleCamera',names[lens])
    textAt('roleUse',wait?'Radio '+wait+'s':pit?ready?'Prep stop':'Spotter':busy?'On air':'Go live')
    $('roleUse').hidden=restricted
    $('roleUse').disabled=!!(wait||busy||!b)
    const one=!cars.some(a=>a!==b&&!a.finished&&!a.d.out)
    $('rolePrev').disabled=$('roleNext').disabled=one
    $('roleCamera').disabled=!b
  }
  return {mount,camera,focus,draw}
})()

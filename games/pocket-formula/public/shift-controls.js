'use strict'
// One preference per kind, including in a mixed grid. Lock the requested
// mode for the run so a pause, pit visit or stolen car can't change it.
const ShiftControls=(()=>{
  const names={auto:'Automatic',sequential:'Sequential',clutch:'Manual + clutch'}
  const kind=car=>car.kind||(car.stock?'stock':'formula')
  const settings=Object.create(null)
  let ready=false,override,seat,requested='auto'
  let seq=0,direction=0,shiftClutch=false,padClutch=false
  const keys=new Set(),contacts=new Map()
  function modeFor(car){
    const id=kind(car)
    return Gearbox.mode(id,settings[id]??override??pref('transmission.'+id,'auto'))
  }
  function save(car,mode){
    const id=kind(car)
    settings[id]=Gearbox.mode(id,mode)
    store('transmission.'+id,settings[id])
    sync()
  }
  function controlsNote(mode){
    if(mode==='auto')return ''
    const clutch=mode==='clutch',pad=Controller.shiftKeys
    if(pad)return pad.down+' down · '+pad.up+' up'+(clutch?' · Hold '+pad.clutch+' for clutch':'')+
      ' · '+pad.pit+' pit · '+pad.engine+' ignition'
    if(touch)return clutch?'Slide from Clutch to − or +, then release. You can also hold Clutch and tap a gear.':'Tap − to downshift or + to upshift.'
    return 'Comma (,) down · Period (.) up'+(clutch?' · Hold Shift for clutch':'')
  }
  function sync(){
    if(!ready)return
    const show=Gearbox.supports(kind(me)),mode=modeFor(me)
    $('shiftSetup').hidden=!show
    for(const b of $('transmission').children)b.setAttribute('aria-pressed',String(mode===b.dataset.transmission))
    $('shiftGuide').textContent=mode==='auto'?'Gears change automatically. Each vehicle class remembers its own setting.':
      mode==='sequential'?'Shift up at 88–98% revs. The clutch is automatic. Drop a gear as you brake to keep the engine pulling.':
      'Hold the clutch and pulse the gas to 50–82% revs. Release on green. For quicker acceleration and a higher top speed, lift briefly and shift up at 88–98%. Blip the gas on downshifts. A missed shift costs time.'
    $('shiftLegend').textContent=controlsNote(mode)
    $('shiftLegend').hidden=mode==='auto'
    const canSlide=typeof Drift!=='undefined'&&Drift.supports(me)
    $('driftGuide').hidden=!canSlide
    if(canSlide){
      const key=Controller.key('jump',mode==='auto'?'auto':'manual')||(touch?'Handbrake':'Space')
      $('driftGuide').textContent='Hold '+key+' briefly as you turn to start a slide. Release, steer into the skid and ease back onto the gas.'+
        (touch&&Cockpit.prefs.layout!=='wide'?' Slide from the accelerator to Handbrake and back.':'')
    }
    if(seat){
      $('roomTransmission').value=modeFor(seat)
      $('roomShiftKeys').textContent=controlsNote(modeFor(seat))
    }
  }
  function room(car,available){
    if(!ready)return
    seat=car
    $('roomShift').hidden=!available||!car||!Gearbox.supports(kind(car))
    sync()
  }
  function begin(){
    requested=modeFor(me)
    reset()
  }
  const driving=()=>state==='run'&&!me.walk&&!me.d.out&&!me.finished&&
    requested!=='auto'&&Gearbox.mode(kind(me),requested)!=='auto'
  const active=()=>driving()&&!me.pit&&!Garage.sheet&&!Cockpit.isOpen&&!ActionWheel.isOpen
  function clutch(){
    if(requested!=='clutch')return false
    if(keys.size||padClutch)return true
    for(const press of contacts.values())if(press.key==='clutch')return true
    return false
  }
  function shift(step){
    if(!active()||me.engineOff||me.reverse)return
    direction=step
    shiftClutch=clutch()
    seq++
  }
  function pad(held,down,up){
    padClutch=held
    if(down!==up)shift(up?1:-1)
  }
  function releasePad(){padClutch=false}
  // Keep the edge until the next command. Repeated 90 Hz ticks and network
  // packets share its serial number, even after a quick clutch release.
  function apply(command){
    command.transmission=requested
    if(requested!=='auto'&&active()){
      command.clutch=clutch()
      command.shiftSeq=seq
      command.shift=direction
      command.shiftClutch=shiftClutch
    }
    return command
  }
  function release(id){
    const press=contacts.get(id)
    if(!press)return
    contacts.delete(id)
    press.el.setAttribute('aria-pressed','false')
    try{if(press.el.hasPointerCapture(id))press.el.releasePointerCapture(id)}catch{}
  }
  function reset(){
    for(const id of contacts.keys())release(id)
    keys.clear()
    padClutch=shiftClutch=false
    direction=0
  }
  function resume(last,mode){
    reset()
    if(Object.hasOwn(names,mode))requested=mode
    if(Number.isSafeInteger(last))seq=Math.max(seq,last)
  }
  function keydown(e){
    if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||!active())return
    if(e.code==='Comma'||e.code==='Period'){
      e.preventDefault()
      shift(e.code==='Comma'?-1:1)
    }else if(requested==='clutch'&&(e.code==='ShiftLeft'||e.code==='ShiftRight'))keys.add(e.code)
  }
  function bindTouch(){
    for(const el of $('shiftKeys').children){
      el.oncontextmenu=e=>e.preventDefault()
      el.onpointerdown=e=>{
        if(!active()||e.button!==0)return
        e.preventDefault()
        for(const [id,p] of contacts)
          if(id===e.pointerId||p.el===el||e.pointerType==='touch'&&e.isPrimary&&p.touch)release(id)
        const key=el.dataset.shift
        const press={key,el,touch:e.pointerType==='touch'}
        contacts.set(e.pointerId,press)
        try{el.setPointerCapture(e.pointerId)}catch{}
        el.setAttribute('aria-pressed','true')
        if(key==='clutch')press.bounds=el.getBoundingClientRect()
        else shift(key==='up'?1:-1)
      }
      el.onlostpointercapture=e=>{if(contacts.get(e.pointerId)?.el===el)release(e.pointerId)}
    }
    // A thumb can operate clutch and paddle in a single motion, leaving
    // the steering contact in place. One sweep can request only one gear.
    window.addEventListener('pointermove',e=>{
      const p=contacts.get(e.pointerId)
      if(!p?.bounds)return
      if(e.pointerType==='mouse'&&!e.buttons)return release(e.pointerId)
      const b=p.bounds,x=e.clientX,y=e.clientY
      if(y<b.top-b.height/2||y>b.bottom+b.height/2||x>=b.left-5&&x<=b.right+5)return
      p.bounds=null
      shift(x>b.right?1:-1)
    },true)
    for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>release(e.pointerId),true)
    for(const type of ['touchstart','touchend','touchcancel'])window.addEventListener(type,e=>{
      for(const [id,p] of contacts)if(p.touch&&!Array.from(e.touches).some(t=>p.el.contains(t.target)))release(id)
    },{capture:true,passive:true})
  }
  function update(){
    const enabled=driving()
    const hud=$('hud')
    if(!enabled){
      if(hud.classList.contains('manual')){
        reset()
        hud.classList.remove('manual')
        $('shiftReadout').hidden=$('shiftKeys').hidden=true
      }
      return
    }
    if(me.pit)reset()
    const t=me.trans,rev=t?.rev||0,held=clutch()
    const label=requested==='clutch'?'MT':'SEQ'
    const message=me.pit?'Pit limiter':me.engineOff?'Ignition off':me.reverse?'Reverse':
      t?.message||(held?'Clutch in':requested==='clutch'&&me.v<1.5?'Launch 50–82%':
        t&&t.gear===t.gears?'Top gear':'Shift at 88–98%')
    const up=message==='Shift now'
    const cue=up||message==='Launch ready'||message==='Release'||message==='Perfect shift'
    const fault=message==='Limiter'||message==='Overrev · brake'||message==='Missed · clutch'||message==='Wheelspin'||message==='Bogged'
    if(!hud.classList.contains('manual'))hud.classList.add('manual')
    if($('shiftReadout').hidden)$('shiftReadout').hidden=false
    const hide=!touch||!!me.pit
    if($('shiftKeys').hidden!==hide)$('shiftKeys').hidden=hide
    if($('clutchKey').hidden===(requested==='clutch'))$('clutchKey').hidden=requested!=='clutch'
    $('clutchKey').classList.toggle('engaged',held)
    $('shiftReadout').classList.toggle('ready',cue)
    $('shiftReadout').classList.toggle('limit',fault)
    $('shiftUp').classList.toggle('ready',up)
    textAt('shiftMode',label+' · '+Math.round(100*rev)+'% RPM')
    textAt('shiftMessage',message)
    if(!touch){
      const buttons=Controller.shiftKeys
      const hints=buttons?buttons.down+' −   '+buttons.up+' +'+(requested==='clutch'?'   '+buttons.clutch+' clutch':''):
        ', down   . up'+(requested==='clutch'?'   Shift clutch':'')
      textAt('shiftHints',hints)
    }
  }
  function init(){
    const choice=new URLSearchParams(location.search).get('transmission')
    if(Object.hasOwn(names,choice))override=choice
    $('timedRules').insertAdjacentHTML('afterend',
      '<div id="shiftSetup"><h2 id="shiftTitle">Transmission</h2>'+
      '<div class="choices" id="transmission" role="group" aria-labelledby="shiftTitle"></div>'+
      '<p id="shiftLegend"></p><p id="shiftGuide" aria-live="polite"></p><p id="driftGuide" hidden></p></div>')
    $('roomActions').insertAdjacentHTML('beforebegin',
      '<div id="roomShift" hidden><label>Your transmission<select id="roomTransmission"></select></label><p id="roomShiftKeys"></p></div>')
    for(const [mode,label] of Object.entries(names)){
      const button=document.createElement('button')
      button.textContent=label
      button.type='button'
      button.dataset.transmission=mode
      button.onclick=()=>save(me,mode)
      $('transmission').append(button)
      $('roomTransmission').add(new Option(label,mode))
    }
    $('roomTransmission').onchange=e=>{if(seat)save(seat,e.target.value)}
    $('speed').insertAdjacentHTML('afterbegin',
      '<div id="shiftReadout" hidden><span id="shiftMode"></span><b id="shiftMessage"></b><span id="shiftHints"></span></div>')
    $('pads').insertAdjacentHTML('beforeend',
      '<div id="shiftKeys" role="group" aria-label="Manual transmission" hidden>'+
      '<button id="shiftDown" type="button" data-shift="down" aria-label="Shift down" aria-pressed="false">−</button>'+
      '<button id="clutchKey" type="button" data-shift="clutch" aria-pressed="false">Clutch</button>'+
      '<button id="shiftUp" type="button" data-shift="up" aria-label="Shift up" aria-pressed="false">+</button></div>')
    bindTouch()
    window.addEventListener('keydown',keydown,true)
    window.addEventListener('keyup',e=>keys.delete(e.code),true)
    ready=true
    sync()
  }
  // Select the button layout from the locked race preference. Losing
  // eligibility for a shift must not give the paddle a second meaning.
  function layout(){
    const mode=state==='run'||state==='paused'?requested:modeFor(me)
    return mode==='auto'?'auto':'manual'
  }
  return {init,sync,room,begin,reset,resume,driving,apply,pad,releasePad,update,layout}
})()

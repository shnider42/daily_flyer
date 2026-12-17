'use strict'
// Personal display preferences are shared by the circuit and arena pages.
// They never enter a race snapshot or change a driver's input profile.
const Cockpit=(()=>{
  const key='pf.cockpit.1'
  const defaults={layout:'standard',zoom:100,controlSize:100,controlAlpha:90,
    hudAlpha:95,mapAlpha:95,mapSize:100,map:true,stats:true}
  const ranges={
    zoom:['Camera zoom',75,140],controlSize:['Button size',85,120],
    controlAlpha:['Button opacity',30,100],hudAlpha:['Display opacity',35,100],
    mapSize:['Map size',80,130],mapAlpha:['Map opacity',25,100]
  }
  const layouts={standard:'Side by side',mirror:'Left pedals',stack:'Stacked'}
  let prefs={...defaults},hooks,dialog,returnTo,repeatAt=0,lastWheel=0
  const byId=id=>document.getElementById('cp-'+id)
  function read(){
    try{
      const saved=JSON.parse(localStorage.getItem(key))
      if(!saved)return
      for(const name of ['stats','map'])if(typeof saved[name]==='boolean')prefs[name]=saved[name]
      if(Object.hasOwn(layouts,saved.layout))prefs.layout=saved.layout
      for(const [name,[,lo,hi]] of Object.entries(ranges)){
        const n=saved[name]
        if(Number.isInteger(n)&&n%5===0&&n>=lo&&n<=hi)prefs[name]=n
      }
    }catch{}
  }
  function apply(save=true){
    const root=document.documentElement
    root.dataset.layout=prefs.layout
    for(const name of ['map','stats']){
      root.dataset[name]=prefs[name]?'on':'off'
      const toggle=byId(name)
      toggle.setAttribute('aria-pressed',String(prefs[name]))
      toggle.lastElementChild.textContent=prefs[name]?'On':'Off'
    }
    for(const name of Object.keys(layouts))byId(name).setAttribute('aria-pressed',String(prefs.layout===name))
    for(const name of Object.keys(ranges)){
      const value=prefs[name]
      byId(name).value=value
      byId(name+'Out').textContent=value+'%'
      if(name==='mapAlpha'||name==='mapSize')byId(name).disabled=!prefs.map
      if(name!=='zoom')root.style.setProperty('--'+name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase()),String(value/100))
    }
    byId('out').disabled=prefs.zoom<=ranges.zoom[1]
    byId('in').disabled=prefs.zoom>=ranges.zoom[2]
    if(save)try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}
    hooks.change(prefs)
  }
  function zoom(delta){
    const [,min,max]=ranges.zoom
    const next=delta?Math.max(min,Math.min(max,prefs.zoom+delta)):100
    if(next===prefs.zoom)return
    prefs.zoom=next;apply()
    if(!dialog.open){
      const box=byId('notice')
      box.textContent='Zoom  '+next+'%'
      box.hidden=false
      clearTimeout(box.timer)
      box.timer=setTimeout(()=>{box.hidden=true},950)
    }
  }
  function close(){
    if(!dialog.open)return
    dialog.close()
    hooks.afterClose?.()
    returnTo?.focus?.({preventScroll:true})
  }
  function open(){
    if(dialog.open)return
    returnTo=document.activeElement
    hooks.beforeOpen?.()
    dialog.showModal()
    dialog.scrollTop=0
    byId('done').focus({preventScroll:true})
  }
  function keys(e){
    if(dialog.open){
      e.stopImmediatePropagation()
      if(e.code==='Escape'||e.code==='KeyI'){
        e.preventDefault()
        if(!e.repeat)close()
      }
      return
    }
    if(e.metaKey||e.ctrlKey||e.altKey||!hooks.available()||e.target.closest?.('input,textarea,select,[contenteditable]'))return
    const step={Equal:5,NumpadAdd:5,Minus:-5,NumpadSubtract:-5,Backspace:0}[e.code]
    if(step===undefined&&e.code!=='KeyI')return
    e.preventDefault();e.stopImmediatePropagation()
    if(step!==undefined)zoom(step)
    else if(!e.repeat)open()
  }
  function pad(pressed,held,now){
    if(pressed.includes(1)||pressed.includes(9))return close()
    const direction=held.find(i=>i>=12&&i<=15)
    const items=Array.from(dialog.querySelectorAll('button,input')).filter(el=>!el.disabled&&el.getClientRects().length)
    const current=items.includes(document.activeElement)?document.activeElement:items[0]
    if(pressed.includes(0)&&current.type!=='range')return current.click()
    if(direction==null||!pressed.includes(direction)&&now<repeatAt)return
    repeatAt=now+(pressed.includes(direction)?330:115)
    const step=direction===12||direction===14?-1:1
    if(current.type==='range'&&direction>=14){
      if(step>0)current.stepUp()
      else current.stepDown()
      current.dispatchEvent(new Event('input'))
    }else items[(items.indexOf(current)+step+items.length)%items.length].focus()
  }
  function range(name){
    const [label,lo,hi]=ranges[name]
    return '<label for="cp-'+name+'"><span>'+label+'</span><output id="cp-'+name+'Out"></output>'+
      '<input type="range" id="cp-'+name+'" min="'+lo+'" max="'+hi+'" step="5"></label>'
  }
  const toggle=(name,label)=>'<button id="cp-'+name+'" class="cp-toggle">'+label+'<b></b></button>'
  function init(options){
    hooks=options
    read()
    dialog=document.createElement('dialog')
    dialog.id='cockpit'
    dialog.setAttribute('aria-labelledby','cp-title')
    dialog.innerHTML=`
      <div class="cp-top"><h2 id="cp-title">Controls &amp; view</h2><button id="cp-done" autofocus>Done</button></div>
      <div class="cp-grid">
        <div>
          <div class="cp-section">Camera</div>
          ${range('zoom')}
          <div class="cp-row"><button id="cp-out" aria-label="Zoom out">−</button><button id="cp-center">Reset 100%</button><button id="cp-in" aria-label="Zoom in">+</button></div>
          <div class="cp-section">Touch layout</div>
          <div class="cp-row">${Object.entries(layouts).map(([id,label])=>'<button id="cp-'+id+'"><span class="cp-example" aria-hidden="true"><i></i><i></i><i></i></span>'+label+'</button>').join('')}</div>
          ${range('controlSize')}${range('controlAlpha')}
        </div>
        <div>
          <div class="cp-section">Race display</div>
          ${toggle('map','Track map')}
          ${range('mapSize')}${range('mapAlpha')}
          ${toggle('stats','Extra details')}${range('hudAlpha')}
          <div class="cp-notes">${options.arena?'Cycle the camera with C.':'Tap Actions to choose, or drag to a shortcut and release. Hold Tab and point with the mouse. On a controller, hold the Actions button and aim with the look stick.'}
            <br>Zoom with + / − or scroll. Backspace resets zoom. Press I for controls.</div>
          <button id="cp-reset">Restore defaults</button>
        </div>
      </div>`
    const notice=document.createElement('div')
    notice.hidden=true;notice.id='cp-notice';notice.setAttribute('role','status')
    document.body.append(dialog,notice)
    for(const name of Object.keys(layouts))byId(name).onclick=()=>{prefs.layout=name;apply()}
    for(const name of ['stats','map'])byId(name).onclick=()=>{prefs[name]=!prefs[name];apply()}
    for(const name of Object.keys(ranges))byId(name).oninput=e=>{prefs[name]=Number(e.target.value);apply()}
    byId('reset').onclick=()=>{prefs={...defaults};apply()}
    byId('out').onclick=()=>zoom(-5)
    byId('in').onclick=()=>zoom(5)
    byId('center').onclick=()=>zoom(0)
    byId('done').onclick=close
    dialog.oncancel=e=>{e.preventDefault();close()}
    dialog.onclick=e=>{
      if(e.target!==dialog)return
      const r=dialog.getBoundingClientRect()
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
    }
    window.addEventListener('keydown',keys,true)
    window.addEventListener('wheel',e=>{
      if(dialog.open||!hooks.available()||e.ctrlKey||e.metaKey||!e.deltaY||e.target.closest?.('main,input,select,textarea,[role=dialog]'))return
      e.preventDefault()
      if(performance.now()-lastWheel>55){zoom(e.deltaY<0?5:-5);lastWheel=performance.now()}
    },{passive:false})
    apply(false)
  }
  return {init,open,close,zoom,pad,get isOpen(){return !!dialog?.open},get prefs(){return prefs}}
})()

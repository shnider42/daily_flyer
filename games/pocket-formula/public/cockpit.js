'use strict'
// Personal display preferences are shared by the circuit and arena pages.
// They never enter a race snapshot or change a driver's input profile.
const Cockpit=(()=>{
  const key='pf.cockpit.1'
  // One lens calibration for all cameras. The old 75% view is now 100%.
  const zoomBasis=75
  const defaults={layout:'standard',wideTravel:100,zoom:100,controlSize:100,controlAlpha:90,
    hudAlpha:95,mapAlpha:95,mapSize:100,map:true,stats:true}
  const ranges={
    zoom:['Camera zoom',75,190],wideTravel:['Steering width',60,100],controlSize:['Button size',85,120],
    controlAlpha:['Button opacity',30,100],hudAlpha:['Display opacity',35,100],
    mapSize:['Map size',80,130],mapAlpha:['Map opacity',25,100]
  }
  const layouts={standard:'Side by side',mirror:'Left pedals',stack:'Stacked',wide:'Wide steering'}
  let wideAxes
  let prefs={...defaults},hooks,dialog,returnTo,repeatAt=0,lastWheel=0
  const byId=id=>document.getElementById('cp-'+id)
  function magnification(percent){
    const value=Number(percent),[,min,max]=ranges.zoom
    const displayed=Number.isFinite(value)?Math.max(min,Math.min(max,value)):defaults.zoom
    return displayed*zoomBasis/10000
  }
  function read(){
    try{
      const saved=JSON.parse(localStorage.getItem(key))
      if(!saved)return
      for(const name of ['stats','map'])if(typeof saved[name]==='boolean')prefs[name]=saved[name]
      if(Object.hasOwn(layouts,saved.layout))prefs.layout=saved.layout
      for(const [name,[,lo,hi]] of Object.entries(ranges)){
        const n=saved[name]
        if(!Number.isInteger(n)||n%5!==0||n<lo||n>hi)continue
        // A controls-only save also stored 100. Adopt the new default for
        // those players, but keep custom lenses at the closest slider step.
        if(name==='zoom'&&saved.zoomBasis!==zoomBasis){
          if(n!==100&&n<=140)prefs.zoom=5*Math.round(n*100/zoomBasis/5)
        }else prefs[name]=n
      }
    }catch{}
  }
  function apply(save=true){
    const root=document.documentElement
    root.dataset.layout=prefs.layout
    if(wideAxes)for(const axis of wideAxes)axis.el.hidden=prefs.layout!=='wide'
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
    byId('wideOptions').hidden=prefs.layout!=='wide'
    byId('out').disabled=prefs.zoom<=ranges.zoom[1]
    byId('in').disabled=prefs.zoom>=ranges.zoom[2]
    if(save)try{localStorage.setItem(key,JSON.stringify({...prefs,zoomBasis}))}catch{}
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
  // Both race pages use the same two spring-return axes. Measure at
  // contact start in CSS pixels, independent of canvas scale and DPR.
  function bindWide(parent,{allowed,change,gas='Gas',brake='Brake'}){
    const axes=wideAxes=[]
    function publish(){change(axes[0].value,axes[1].value)}
    function paint(axis,value){
      const {el,thumb,fill,vertical,limit}=axis
      axis.value=value
      const distance=value*limit*(vertical?-1:1)
      thumb.style.transform=vertical?'translateY('+distance+'px)':'translateX('+distance+'px)'
      fill.style.transform=vertical?'scaleY('+-value+')':'scaleX('+value+')'
      if(vertical){
        el.classList.toggle('braking',value<0)
        el.classList.toggle('powering',value>0)
      }
    }
    function release(axis){
      const {id,el}=axis
      if(id===null)return
      axis.id=null
      el.classList.remove('held')
      paint(axis,0)
      publish()
      try{if(el.hasPointerCapture(id))el.releasePointerCapture(id)}catch{}
    }
    function clear(){for(const axis of axes)release(axis)}
    function move(axis,e){
      if(e.pointerType==='mouse'&&!e.buttons)return release(axis)
      const {vertical,center,scale,limit}=axis
      const delta=(vertical?center-e.clientY:e.clientX-center)*scale
      // A narrow detent lets a resting thumb coast or track straight.
      // Full lock and full power coincide with the visible end stops.
      const dead=Math.min(4,limit*.06)
      const value=Math.sign(delta)*Math.min(1,Math.max(0,(Math.abs(delta)-dead)/(limit-dead)))
      if(value!==axis.value){paint(axis,value);publish()}
    }
    for(const vertical of [false,true]){
      const el=document.createElement('div')
      el.id=vertical?'widePower':'wideSteer'
      el.className='cp-axis'
      el.hidden=true
      el.setAttribute('role','group')
      el.setAttribute('aria-label',vertical?'Slide up to '+(gas==='Gas'?'accelerate':gas.toLowerCase())+', down to '+brake.toLowerCase():'Slide left or right to steer')
      const ends=[document.createElement('span'),document.createElement('span')]
      if(vertical){ends[0].textContent=gas;ends[1].textContent=brake}
      const thumb=document.createElement('b'),fill=document.createElement('i')
      el.append(...ends,fill,thumb)
      parent.append(el)
      const axis={el,vertical,thumb,fill,id:null,value:0}
      axes.push(axis)
      el.oncontextmenu=e=>e.preventDefault()
      el.onpointerdown=e=>{
        if(prefs.layout!=='wide'||dialog?.open||!allowed()||e.pointerType==='mouse'&&e.button!==0)return
        e.preventDefault()
        // A new primary touch can also recover from a missed OS cancel.
        for(const a of axes)if(a.id===e.pointerId||e.pointerType==='touch'&&e.isPrimary&&a.touch)release(a)
        if(axis.id!==null)return
        const r=el.getBoundingClientRect(),length=vertical?r.height:r.width
        if(!length)return
        const size=vertical?el.offsetHeight:el.offsetWidth
        axis.id=e.pointerId
        axis.touch=e.pointerType==='touch'
        axis.center=vertical?r.top+length/2:r.left+length/2
        axis.scale=size/length
        axis.limit=Math.max(1,(size-thumb.offsetWidth)/2-5)
        el.classList.add('held')
        try{el.setPointerCapture(e.pointerId)}catch{} // Window listeners cover denied capture.
        move(axis,e)
      }
      el.onlostpointercapture=e=>{if(axis.id===e.pointerId)release(axis)}
    }
    window.addEventListener('pointermove',e=>{
      for(const a of axes)if(a.id===e.pointerId)move(a,e)
    },true)
    for(const type of ['pointerup','pointercancel'])window.addEventListener(type,e=>{
      for(const a of axes)if(a.id===e.pointerId)release(a)
    },true)
    for(const type of ['touchstart','touchend','touchcancel'])window.addEventListener(type,e=>{
      for(const a of axes)if(a.id!==null&&a.touch&&!Array.from(e.touches).some(t=>a.el.contains(t.target)))release(a)
    },{capture:true,passive:true})
    for(const type of ['resize','orientationchange','pagehide','blur'])window.addEventListener(type,clear)
    return {clear}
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
          <div class="cp-row cp-layouts">${Object.entries(layouts).map(([id,label])=>'<button id="cp-'+id+'"><span class="cp-example" aria-hidden="true"><i></i><i></i><i></i></span>'+label+'</button>').join('')}</div>
          <div id="cp-wideOptions" hidden>
            ${range('wideTravel')}
            <p>Steer along the bottom. Slide up to ${options.arena?'surge and down to rein in':'accelerate and down to brake'}. Lift to center each slider.</p>
          </div>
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
    // Some CDN edges update the game, shared controls and styles at
    // different times. Keep the old pads usable until all parts arrive.
    const css=getComputedStyle(document.documentElement)
    if(options.touch&&(!wideAxes||!css.getPropertyValue('--wide-axes')||!css.getPropertyValue('--wide-layout'))){
      byId('wide').hidden=true
      if(prefs.layout==='wide')prefs.layout='standard'
    }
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
  return {init,open,close,zoom,magnification,pad,bindWide,get isOpen(){return !!dialog?.open},get prefs(){return prefs}}
})()

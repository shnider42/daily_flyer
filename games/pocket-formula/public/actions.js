'use strict'
// The wheel routes choices through the same buttons as the HUD. Keep the
// original controls for sustained input (pedals, jump, fire, music, theft).
const ActionWheel=(()=>{
  let source='',choices=[],hover=-1,more=false,contact,pick,origin,repeatAt=0,stickMoved=false,keyAt=0,padMenu=false
  let padOpener=null
  const panel=$('actionWheel'),trigger=$('actionBtn'),ring=$('actionRing')
  const available=()=>state==='run'&&!Garage.sheet&&!Cockpit.isOpen
  function action(id,title,key){
    const button=$(id)
    return {title,key,id,disabled:button.disabled||button.hidden,
      run(){if(!button.disabled&&!button.hidden)button.click()}}
  }
  function makeChoices(){
    const w=me.walk,walking=w&&!w.kart&&!w.hit&&!w.gust
    const free=walking&&w.post&&!w.camera&&!w.scoot&&w.ride==null
    const kart=w?.kart,comet=kart&&me.kart?.comet
    const item=action,read=id=>$(id).textContent
    const sound=item('sound',sfx?'Mute':'Sound on','SFX')
    const police=!$('callPolice').hidden?item('callPolice','Call police','O'):null
    const gear=item('openGear',gearOpen?'Close gear':'Gear','Z')
    const ride=item('getRide',read('rideText')||'Ride','J')
    const back={title:'Back',key:'‹',back:true}
    const controls={title:'Controls',key:'I',run:()=>Cockpit.open()}
    if(more&&comet)return [
      item('stuntPark',read('parkText'),'G'),item('serveBall','Serve ball','T'),
      item('getKart',read('kartText'),'F'),item('ejectComet','Eject','Q'),
      item('useKit','Honk','E'),sound,police||back,item('flipComet','Flip','X')
    ]
    const ball=free&&typeof Football!=='undefined'&&mixedSeries
    const match=ball&&Football.state(cars)?.match
    const joined=match&&match.players.includes(me.id)
    const five=ball&&{id:'five',title:joined?'Leave 5v5':match?'Join 5v5':'Start 5v5',key:'X',
      disabled:!Football.ready(me),run:()=>requestAction('five')}
    if(more)return [
      item('throwHelmet',read('throwText'),'H'), item('waveFlag','Wave flag','Q'),
      item('goScoot',read('scootText'),'G'),item('takePhoto',read('photoText'),'V'),
      ride,item('goFun',read('funText'),'T'),
      ball?{id:'footballPass',title:match&&Football.command(me,cars)?read('footballText'):'Football',key:'B',
        disabled:!Football.ready(me)||!Football.command(me,cars),run:()=>playBall()}:police||sound,
      five||gear
    ]
    // Clockwise, starting at twelve. Keep the top arc identical whether
    // riding, running, spectating or using the stunt park.
    const view=item('cycleCam','Camera','C')
    const inc={title:'Zoom in',key:'+',run:()=>Cockpit.zoom(5)}
    const dec={title:'Zoom out',key:'−',run:()=>Cockpit.zoom(-5)}
    const reset={title:'Reset zoom',key:'100%',run:()=>Cockpit.zoom(0)}
    const mix={title:'Sound mix',key:'M',run:()=>Mixer.open()}
    const extra={title:comet?'Stunts':'Activities',key:'›',submenu:true}
    let right=sound,left=reset,bottomRight=mix,bottomLeft=police||reset
    if(free){
      right=extra
      left=item('getKart',read('kartText'),'K')
      bottomLeft=gear
      bottomRight=sound
    }else if(kart){
      left=item('getKart',read('kartText'),'K')
      right=comet?extra:item('useKit','Honk','E')
      if(comet)bottomLeft=item('serveBall','Serve ball','T')
      bottomRight=sound
    }else if(walking){
      left=w.camera?item('takePhoto','Snap','V'):w.scoot?item('goScoot','Dismount','G'):ride
    }else if(!w){
      left=item('engine',me.kind==='chariot'?(me.engineOff?'Release':'Halt team'):me.engineOff?'Start engine':'Engine off','E')
      if(!$('pitBtn').hidden&&!$('pitBtn').disabled){
        bottomRight=(Online.active?Online.order:me.order)?item('pitBtn','Pit plan','B'):
          {id:'pitBtn',title:'Quick pit',key:'⇧B',run:()=>Garage.quickPit()}
      }
    }else if(w.hit)left=item('callMedic','Call medic','R')
    if(typeof RaceDesk!=='undefined'&&!timed&&(raceActivities||me.d.out)){
      const desk={title:'Trackside',key:'/',run:()=>RaceDesk.trackside()}
      if(free||kart)bottomRight=desk
      else if(!police)bottomLeft=desk
      else right=desk
      if(kart&&me.kart?.fleet)right=item('useKit',read('useText'),'E')
      if(me.role&&me.role.kind!=='marshal'){
        left=item('rolePrev','Previous','[')
        right=item('roleNext','Next',']')
        bottomRight=item('roleUse','Radio','Y')
        bottomLeft=desk
      }
    }
    if(joined)left=five
    return [view,inc,right,bottomRight,ball&&police||controls,bottomLeft,left,dec]
  }
  // Share the same symbols across devices, with keycaps on desktop.
  const marks={
    '+':'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10h6M10 7v6',
    '−':'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10h6',
    '›':'M4 7h8M4 12h8M4 17h8M16 7l5 5-5 5',
    '‹':'M14 5l-7 7 7 7',
    pitBtn:'M4 20V5h11v15 M5 11h9m1 2h3v4h3V9l-3-3',
    '/':'M3 21h18M6 21V5l6-3 6 3v16M9 21v-8h6v8M10 7h4',
    cycleCam:'M3 6h12v12H3z M15 10l6-3v10l-6-3',
    sound:'M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6 M19 6q6 6 0 12',
    engine:'M12 2v10 M7 5a9 9 0 1 0 10 0',
    getKart:'M3 14h18v4H3z M6 14l2-6h7l3 6 M6 18v2m12-2v2',
    openGear:'M3 8h18v12H3z M9 8V4h6v4 M4 13h16 M11 12v3h2v-3',
    throwHelmet:'M3 17a9 9 0 1 1 18-3v4H10v-3h4v-4H4z',
    waveFlag:'M5 22V3l14 4-14 5',
    goScoot:'M6 17h9l3-13h-4 M5 18a2 2 0 1 0 0 .1 M19 18a2 2 0 1 0 0 .1',
    getRide:'M4 12h15m-6-6 6 6-6 6',
    takePhoto:'M2 7h5l2-3h6l2 3h5v13H2z M16 13a4 4 0 1 0 0 .1',
    footballPass:'M3 20Q1 3 21 3Q23 20 3 20Z M7 16L17 7 M9 11L13 15 M12 8L16 12',
    five:'M3 4h18v16H3z M7 4v16 M17 4v16 M12 4v16 M9 9h1 M9 15h1 M14 9h1 M14 15h1',
    callPolice:'M5 17l2-9h10l2 9z M3 20h18 M12 2v2 M4 4l2 2m14-2-2 2',
    serveBall:'M21 12a9 9 0 1 0 0 .1M12 3q-7 8 0 18m0-18q7 8 0 18',
    goFun:'M21 12a9 9 0 1 0 0 .1M4 8q10 1 10 12M21 12q-6 3-10-1',
    ejectComet:'M5 18l7-7 7 7M5 12l7-7 7 7',
    stuntPark:'M2 18h20L17 6l-7 9-3-4z',
    useKit:'M3 9h5l9-4v14l-9-4H3z M20 10v4',
    I:'M3 6h7m4 0h7M3 12h12m4 0h2M3 18h2m4 0h12 M10 4v4m5 2v4M9 16v4',
    M:'M5 9v6m5-12v18m5-15v12m5-9v6'
  }
  function draw(){
    choices=makeChoices()
    hover=-1;stickMoved=false
    const mode=me.walk?.kart?(me.kart?.comet?'Comet':'Driving'):me.walk?'On foot':'Race'
    $('wheelTitle').textContent=more?(mode==='Comet'?'Comet stunts':'Trackside activities'):mode+' actions'
    $('wheelHelp').textContent=padMenu?'Stick or D-pad to choose  ·  '+(source==='pad'?'Release to use':'Confirm to use'):
      source==='key'?'Aim or scroll  ·  Release Tab to use':'Click to use  ·  Scroll or use arrows, then Enter'
    ring.setAttribute('aria-label',$('wheelTitle').textContent)
    ring.replaceChildren(...choices.map((a,i)=>{
      const button=document.createElement('button'),shortcut=document.createElement('b'),label=document.createElement('span')
      button.type='button'
      button.disabled=a.disabled||false
      const mark=marks[a.id||a.key]
      if(mark){
        shortcut.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+mark+'"/></svg>'
        if(!touch&&!padMenu&&!a.back&&!a.submenu&&a.key!=='SFX'){
          const key=document.createElement('kbd')
          key.textContent=a.key
          button.append(key)
        }
      }else shortcut.textContent=a.key
      label.textContent=a.title
      button.append(shortcut,label)
      button.dataset.slot=i
      button.onpointerenter=e=>{if(source==='tap'&&e.pointerType==='mouse')highlight(i)}
      button.onpointerleave=e=>{if(source==='tap'&&e.pointerType==='mouse'&&hover===i)highlight(-1)}
      button.onclick=()=>choose(i)
      return button
    }))
    $('wheelCancel').textContent=more?'Back':'Cancel'
    const r=ring.getBoundingClientRect()
    origin={x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height}
  }
  function open(mode){
    if(!available()||source)return
    source=mode;padMenu=mode==='pad';more=false;panel.hidden=false
    trigger.setAttribute('aria-expanded','true')
    draw()
  }
  function close(){
    if(!source)return
    source='';contact=null;pick=null;hover=-1;padOpener=null
    panel.hidden=true
    trigger.setAttribute('aria-expanded','false')
  }
  function choose(i){
    const a=choices[i]
    if(!source||!available()||!a||a.disabled){close();return}
    if(a.submenu||a.back){
      more=!more
      source='tap';draw();return
    }
    close()
    a.run()
  }
  function highlight(i){
    if(i===hover)return
    if(hover!==-1)ring.children[hover]?.classList.remove('aimed')
    hover=i
    if(i!==-1)ring.children[i]?.classList.add('aimed')
  }
  function point(x,y,dead=.27){
    const slot=(Math.round(Math.atan2(x,-y)*4/Math.PI)+8)%8
    highlight(Math.hypot(x,y)<dead?-1:slot)
  }
  function atPointer(e){
    const dx=(e.clientX-origin.x)/origin.w,dy=(e.clientY-origin.y)/origin.h
    const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]')
    if(hit)highlight(Number(hit.dataset.slot))
    else if(Math.max(Math.abs(dx),Math.abs(dy))>.54)highlight(-1)
    else point(dx,dy,.16)
  }
  function step(n){
    let j=hover===-1?(n>0?-1:0):hover
    for(let i=0;i<8;i++){j=(j+n+8)%8;if(!choices[j].disabled)break}
    highlight(j)
  }
  // The same directional navigation as the menus, starting in the
  // center. Scrolling or pressing Tab still goes around the ring.
  function move(dir){
    if(typeof RaceNav==='undefined')return step(dir===12||dir===14?-1:1)
    const current=ring.children[hover]||$('wheelCancel')
    const target=RaceNav.adjacent([...ring.children].filter(b=>!b.disabled),current,dir)
    if(target)highlight(Number(target.dataset.slot))
  }
  function pad(pressed,held,button,look,now){
    // The opener owns this press until release, even through a submenu.
    // Once browsing, fresh A/B/Menu and D-pad presses belong to the wheel.
    if(pressed.includes(button)){
      if(!source)open('pad')
      else if(source==='tap'&&![0,1,9,12,13,14,15].includes(button))source='pad'
      if(source==='pad')padOpener=button
    }
    if(!source)return false
    if(!held.includes(padOpener))padOpener=null
    const hit=i=>i!==padOpener&&pressed.includes(i)
    if(hit(1)||hit(9)){back();return true}
    if(hit(0)){choose(hover);return true}
    if(source==='pad'&&padOpener===null){
      if(hover===-1&&!stickMoved&&!more&&me.walk&&!me.walk.kart&&!$('openGear').hidden){
        close();toggleGear()
      }else choose(hover)
      return true
    }
    const dir=held.find(i=>i>=12&&i<=15&&i!==padOpener)
    if(dir!=null&&(pressed.includes(dir)||now>=repeatAt)){
      move(dir);repeatAt=now+(pressed.includes(dir)?320:125)
    }
    if(Math.hypot(look.x,look.y)>.35){stickMoved=true;point(look.x,look.y)}
    return true
  }
  function back(){
    if(more){more=false;draw()}
    else close()
  }
  function init(){
    trigger.onpointerdown=e=>{
      if(e.button!==0||source||!available())return
      e.preventDefault()
      open('pointer')
      contact={id:e.pointerId,x:e.clientX,y:e.clientY}
      trigger.setPointerCapture(e.pointerId)
    }
    trigger.onpointermove=e=>{
      if(e.pointerId!==contact?.id)return
      if(Math.hypot(e.clientX-contact.x,e.clientY-contact.y)>14){
        contact.moved=true;atPointer(e)
      }
    }
    trigger.onpointerup=e=>{
      if(e.pointerId!==contact?.id)return
      const moved=contact.moved
      contact=null
      if(moved){atPointer(e);choose(hover)}
      else source='tap'
    }
    trigger.onlostpointercapture=trigger.onpointercancel=e=>{
      if(e.pointerId===contact?.id)close()
    }
    // The panel appears on pointerdown. A compatibility click at the
    // old button position would hit the backdrop or a different command.
    trigger.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault()},{passive:false})
    trigger.oncontextmenu=e=>e.preventDefault()
    trigger.onclick=e=>{if(!e.detail)open('tap')}
    // Safari may omit click for a second thumb while the other one
    // holds the steering pad. Select on release, with drag-off to cancel.
    panel.onpointerdown=e=>{
      if(e.pointerType==='touch'&&!pick)pick={id:e.pointerId,button:e.target.closest('button')}
    }
    panel.onpointercancel=e=>{if(e.pointerId===pick?.id)pick=null}
    panel.onpointerup=e=>{
      if(e.pointerId!==pick?.id)return
      const button=pick.button
      pick=null
      if(!source)return
      const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('button')
      if(button&&button===hit)button.click()
      else if(!hit)close()
    }
    panel.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault()},{passive:false})
    panel.onclick=e=>{if(e.target===panel)close()}
    $('wheelCancel').onclick=back
    window.addEventListener('resize',close)
    const arrows=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
    window.addEventListener('keydown',e=>{
      if(!available()||e.ctrlKey||e.altKey||e.metaKey)return
      if(e.code==='Tab'){
        e.preventDefault();e.stopImmediatePropagation()
        if(!e.repeat){
          if(!source){keyAt=performance.now();open('key')}
          else if(source!=='key')step(e.shiftKey?-1:1)
        }
      }else if(source&&(e.code==='Escape'||e.code==='Enter'||arrows.includes(e.code))){
        e.preventDefault();e.stopImmediatePropagation()
        if(e.code==='Escape')back()
        else if(e.code==='Enter')choose(hover)
        else move(12+arrows.indexOf(e.code))
      }else if(source&&!e.repeat){
        const key={Equal:'+',NumpadAdd:'+',Minus:'−',NumpadSubtract:'−',Slash:'/'}[e.code]||e.code.replace(/^Key/,'')
        const slot=choices.findIndex(a=>a.key===key&&!a.disabled)
        if(slot!==-1){e.preventDefault();e.stopImmediatePropagation();choose(slot)}
      }else if(e.code==='Escape'&&gearOpen){
        e.preventDefault();e.stopImmediatePropagation();setGear(false)
      }
    },true)
    window.addEventListener('keyup',e=>{
      if(e.code==='Tab'&&source==='key'){
        e.preventDefault()
        // A quick tap leaves the menu up for browsing. Holding Tab
        // and releasing in the center still cancels the gesture.
        if(hover===-1&&performance.now()-keyAt<300){source='tap';draw()}
        else choose(hover)
      }
    },true)
    window.addEventListener('pointermove',e=>{
      if(source==='key'&&e.pointerType==='mouse')point((e.clientX-origin.x)/origin.w,(e.clientY-origin.y)/origin.h,.15)
    })
    window.addEventListener('wheel',e=>{
      // The equipment tray scrolls on short screens. Keep those wheel
      // events away from the camera zoom listener.
      if(!source&&gearOpen&&e.target.closest?.('#footButtons')){e.stopPropagation();return}
      if(!source||e.ctrlKey||e.metaKey||!e.deltaY)return
      e.preventDefault();e.stopImmediatePropagation();step(Math.sign(e.deltaY))
    },{capture:true,passive:false})
    $('controlsBtn').onclick=Cockpit.open
    Cockpit.init({
      touch,available:()=>!Garage.sheet,
      beforeOpen:()=>{clearInput();RaceAudio.silence()},
      afterClose:()=>{clearInput();last=performance.now();dirty=true;if(state==='run'&&sfx)RaceAudio.unlock()},
      change:p=>{
        if(touch)showTuning()
        setCameraZoom(p.zoom)
        $('map').hidden=!p.map
        dirty=true
      }
    })
  }
  return {init,close,pad,get isOpen(){return !!source}}
})()

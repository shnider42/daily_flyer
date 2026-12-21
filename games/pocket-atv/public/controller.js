import {actions,classicActions,limits,profile,layout,assign,family,sony,label,read,value,axis} from './gamepad.js'

const $=s=>document.querySelector(s)
const tuning={dead:'Stick dead zone',trigger:'Trigger dead zone',sensitivity:'Sensitivity',
  curve:'Steering curve',speed:'Speed damping',rumble:'Vibration'}
const load=k=>{try{return JSON.parse(localStorage.getItem('atv.pad.'+k))}catch{return null}}
const save=(k,o)=>{try{localStorage.setItem('atv.pad.'+k,JSON.stringify(o))}catch{}}
const supported=p=>!!(p?.vibrationActuator?.playEffect||p?.hapticActuators?.[0]?.pulse)
const set=(el,v)=>{if(el&&el.textContent!==v)el.textContent=v}
const heldButton=(pad,i)=>value(pad,i)>.5
const menuItems='button:not(:disabled),input,select,a[href]'

function focus(el){
  const was=$('.padFocus')
  if(was===el)return
  was?.classList.remove('padFocus')
  if(!el)return
  el.classList.add('padFocus')
  if(el.type==='text')el.scrollIntoView({block:'nearest'})
  else el.focus({preventScroll:true})
  el.scrollIntoView({block:'nearest',inline:'nearest'})
}
function shift(el,dir){
  if(el.tagName==='SELECT'){
    el.selectedIndex=(el.selectedIndex+dir+el.options.length)%el.options.length
    el.dispatchEvent(new Event('change',{bubbles:true}))
  }else{
    const step=el.dataset.setting?5:1
    if(dir>0)el.stepUp(step)
    else el.stepDown(step)
    el.dispatchEvent(new Event('input',{bubbles:true}))
  }
}
// Vertical movement visits every row. A row of paint swatches or toolbar
// buttons is a single stop, with horizontal movement within the row.
function navigate(dialog,dir,select,enterText){
  const root=$(dialog?'#panel':'#home')
  const items=Array.from(root.querySelectorAll(menuItems)).filter(b=>b.getClientRects().length)
  const choice=root.querySelector('.choice.selected')
  const primary=({
    controller:root.querySelector('input'),settings:root.querySelector('.padOpen'),
    help:root.querySelector('.close'),music:root.querySelector('input'),
    home:root.querySelector('[data-act=solo]')
  })[dialog||'home']||choice||root.querySelector('.cta.gold')||items.find(b=>!b.matches('.close'))
  const el=items.find(b=>b.classList.contains('padFocus'))||primary||items[0]
  if(!el)return
  if(select){
    focus(el)
    if(el.tagName==='SELECT')shift(el,1)
    else if(el.type==='text')enterText(el)
    else if(el.type!=='range')el.click()
    return
  }
  if(!dir){focus(el);return}
  const delta=dir===12||dir===14?-1:1
  if(dir>=14&&(el.type==='range'||el.tagName==='SELECT')){focus(el);shift(el,delta);return}
  if(dialog==='help'){
    root.scrollBy(0,delta*root.clientHeight*.55)
    if(root.scrollTop+root.clientHeight>=root.scrollHeight-2)focus(root.querySelector('.cta'))
    else if(root.scrollTop===0)focus(root.querySelector('.close'))
    return
  }
  const group=b=>b.closest('.picks,nav,.swatches')||b
  if(dir>=14&&group(el)!==el){
    const row=items.filter(b=>group(b)===group(el))
    focus(row[(row.indexOf(el)+delta+row.length)%row.length])
    return
  }
  const rows=[...new Set(items.map(group))]
  const target=rows[(rows.indexOf(group(el))+delta+rows.length)%rows.length]
  focus(target.matches(menuItems)?target:target.querySelector('.selected')||target.querySelector(menuItems))
}

export function controller({classic,game,dialog,action,panel,toast,wake}){
  let pad=null,previous=null,active=false,sample=null,blocked=false,failed=!navigator.getGamepads
  const storage=()=>(classic()?'classic.':'')+family(pad)
  const getMap=()=>layout(load(storage()),classic())
  let map=getMap(),tune=profile(load('tuning')),binding=null
  let menuHold=null,stickMoved=false
  let nextRepeat=0,resetAt=0,lastDirection=0,lastScreen='',rumbling=0,autoLock=false
  const name=k=>k==='right'?'→':k==='up'?'↑':label(pad,map[k])
  const mode=()=>sony(pad)?'PlayStation':family(pad)==='raw'?'Custom':'Xbox'
  // Room invitations and rider names can be entered from the couch.
  function enterText(input){
    const code=input.id==='code',alphabet=code?'ABCDEFGHJKLMNPQRSTUVWXYZ23456789':'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ._-'
    const id=input.id
    let draft=input.value
    panel('padText',code?'Room code':'Rider name',
      '<output id="typed"></output><div id="padKeys"></div>'+
      '<div class="line"><button class="link" id="erase">Delete</button><button class="link" id="accept">Done</button></div>')
    const update=()=>set($('#typed'),draft||(code?'— — — — —':'Rider'))
    const keys=$('#padKeys')
    for(const ch of alphabet){
      const b=document.createElement('button')
      b.textContent=ch===' '?'␣':ch
      b.onclick=()=>{if(draft.length<input.maxLength){draft+=ch;update()}}
      keys.append(b)
    }
    set($('#erase'),label(pad,2)+' · Delete')
    set($('#accept'),label(pad,9)+' · Done')
    $('#erase').onclick=()=>{draft=Array.from(draft).slice(0,-1).join('');update()}
    $('#accept').onclick=()=>{
      input.value=draft;input.dispatchEvent(new Event('input'))
      action('multi')
      focus(id==='code'&&draft.length===5?$('#panel [data-act=join]'):$('#'+id))
    }
    update();focus(keys.firstElementChild)
  }
  function keyboard(pressed,dir){
    const items=Array.from($('#padKeys').children)
    let i=Math.max(0,items.findIndex(b=>b.classList.contains('padFocus')))
    if(pressed.includes(9)){$('#accept').click();return}
    if(pressed.includes(2))$('#erase').click()
    if(pressed.includes(0))items[i].click()
    if(dir)i=(i+({12:-8,13:8,14:-1,15:1})[dir]+items.length)%items.length
    focus(items[i])
  }
  const setup=()=>dialog()==='controller'
  const driving=()=>game()&&!game().ended&&!dialog()
  const clear=()=>{sample=null;resetAt=0}
  function status(){
    set($('#padStatus'),pad?mode()+' connected':'Setup')
    $('#padStatus')?.classList.toggle('online',!!pad)
    if(!setup())return
    set($('#device'),pad?(pad.id||mode()).split(' (STANDARD GAMEPAD')[0]:failed?'Gamepad access unavailable':'Waiting for a controller')
    $('#device').classList.toggle('online',!!pad)
    set($('#padHelp'),pad?'D-pad to move, '+label(pad,0)+' to select, '+label(pad,1)+' to go back. '+(classic()?'Hold throttle and brake to reverse. Press both shoulder buttons to reset.':'Pull the look stick down for rear view.'):
      failed?'Open the game in a browser with controller access.':'Connect by USB or Bluetooth and press a button while the game is in focus.')
    for(const k in tuning){
      const el=$('#tune-'+k)
      el.value=tune[k];set(el.nextElementSibling,tune[k]+'%')
    }
    const buzz=$('#padBuzz')
    buzz.disabled=!supported(pad)||!tune.rumble
    set(buzz,supported(pad)?'Test vibration':'Vibration unavailable')
    for(const b of document.querySelectorAll('[data-bind]')){
      const k=b.dataset.bind,on=binding?.k===k
      b.setAttribute('aria-pressed',String(on))
      set(b.querySelector('kbd'),on?'Press…':k==='swap'?(map.swap?'Right / left':'Left / right'):name(k))
    }
    set($('#bindHint'),binding?'Press a new button. Use the D-pad or Esc to cancel.':'Select an action, then press a button. Assigned buttons swap. Menu controls stay fixed.')
  }
  function stop(){
    rumbling=0
    try{pad?.vibrationActuator?.reset?.()?.catch?.(()=>{})}catch{}
  }
  function vibrate(duration,strong,weak,test=false){
    const strength=tune.rumble/100
    if(!(test||active&&driving())||!strength||!supported(pad))return
    const now=performance.now()
    if(!test&&now<rumbling&&strong<.45)return
    rumbling=now+duration
    const fail=()=>{if(test)toast('Vibration could not start')}
    try{
      const a=pad.vibrationActuator
      const go=a?.playEffect?a.playEffect('dual-rumble',{duration,startDelay:0,strongMagnitude:strong*strength,weakMagnitude:weak*strength}):
        pad.hapticActuators[0].pulse(Math.max(strong,weak)*strength,duration)
      go?.catch?.(fail)
    }catch{fail()}
  }
  function feedback(type,s){
    if(type==='launch'||type==='crash'||type==='explode'||type==='fall')vibrate(320,.94,.8)
    else if(type==='land')vibrate(105,Math.min(.75,Math.abs(s.vy)/32+.09),.2)
    else if(type==='preload')vibrate(85,.28,.63)
    else if(type==='boost')vibrate(160,.26,.53)
    else if(type==='bump'||type==='deck')vibrate(90,.36,.23)
  }
  function panelOpen(){
    panel('controller','Controller',
      '<div id="device"></div><p id="padHelp"></p>'+
      '<div id="meters">'+['Steer','Throttle','Brake'].map((k,i)=>'<div><span>'+k+'</span><b>0%</b><i><em></em></i></div>').join('')+'</div>'+
      '<h3>Handling</h3>'+Object.entries(tuning).map(([k,text])=>'<label class="padSlider">'+text+
        '<input type="range" id="tune-'+k+'" data-tune="'+k+'" min="'+limits[k][0]+'" max="'+limits[k][1]+'" step="'+(k==='rumble'||k==='sensitivity'?5:1)+'"><output></output></label>').join('')+
      '<div class="line"><button class="link" id="padBuzz"></button><button class="link" id="padDefault">Reset tuning</button></div>'+
      '<h3>Button layout</h3><p id="bindHint"></p><div id="bindings">'+Object.entries({swap:'Steer / look',...(classic()?classicActions:actions)}).map(([k,text])=>'<button data-bind="'+k+'">'+text+'<kbd></kbd></button>').join('')+'</div>'+
      '<div class="line"><span>'+(classic()?'D-pad · Steer & lean':'D-pad down · Music')+'</span><button id="padLayout" class="link">Reset layout</button></div>'+
      '<button class="cta gold" data-act="back">Done</button>')
    binding=null
    $('#padBuzz').onclick=()=>vibrate(250,.72,.9,true)
    $('#padDefault').onclick=()=>{tune=profile();save('tuning',tune);status()}
    $('#padLayout').onclick=()=>{binding=null;map=layout(null,classic());save(storage(),map);status()}
    for(const el of document.querySelectorAll('[data-tune]'))el.oninput=()=>{
      tune[el.dataset.tune]=+el.value;save('tuning',tune)
      if(!tune.rumble)stop()
      status()
    }
    for(const b of document.querySelectorAll('[data-bind]'))b.onclick=()=>{
      const k=b.dataset.bind
      if(k==='swap'){map.swap=!map.swap;save(storage(),map);binding=null}
      else if(!pad){toast('Connect a controller to assign buttons');return}
      else binding=binding?.k===k?null:{k,axes:Array.from(pad.axes||[]),until:performance.now()+10000}
      status()
    }
    status()
  }
  function meters(input){
    const bars=$('#meters')?.children
    if(!bars)return
    for(const [i,v] of [input?.steer||0,input?.gas||0,input?.brake||0].entries()){
      const n=Math.round(v*100),bar=bars[i]
      set(bar.querySelector('b'),(n<0?'← ':i===0&&n>0?'→ ':'')+Math.abs(n)+'%')
      bar.querySelector('em').style.transform='scaleX('+(n/100)+')'
    }
  }
  function bind(pressed,now){
    if(pressed.some(i=>i>=12&&i<=15)||now>binding.until){binding=null;status();return}
    let key=pressed.find(i=>i<12||i>16)
    if(key==null&&['gas','brake'].includes(binding.k)){
      for(let i=4;i<Math.min(binding.axes.length,16);i++){
        const idle=binding.axes[i],delta=axis(pad,i)-idle
        if(Math.abs(idle)>.9&&Math.abs(delta)>1.3){key=(delta>0?'+':'-')+i;break}
      }
    }
    if(key==null)return
    assign(map,binding.k,key);save(storage(),map)
    focus($('[data-bind="'+binding.k+'"]'))
    binding=null;blocked=true;status()
  }
  function using(on){
    if(active===on)return
    active=on
    $('#play').classList.toggle('padActive',on)
    if(!on){focus(null);stop();clear();set($('#padReverse'),'')}
  }
  function release(){
    previous=null;blocked=true;binding=null;lastDirection=0;clear();stop();focus(null)
    if(setup())status()
  }
  function disconnect(){
    if(!pad)return
    const wasRiding=active&&driving()
    release();using(false);pad=null;map=getMap();status();meters()
    if(wasRiding){
      autoLock=true
      if(!game().online)action('pause')
      toast(game().online?'Controller disconnected · Ride continues':'Controller disconnected · Ride paused')
    }
  }
  function find(){
    if(failed)return null
    try{
      let first=null
      for(const p of navigator.getGamepads()){
        if(!p||p.connected===false||!p.buttons?.length)continue
        if(p.index===pad?.index&&p.id===pad.id)return p
        if(!first||p.mapping==='standard'&&first.mapping!=='standard')first=p
      }
      return first
    }catch{failed=true;status();return null}
  }
  function poll(now){
    sample=null
    if(document.hidden||!document.hasFocus())return
    const current=find()
    if(pad&&(!current||pad.index!==current.index||pad.id!==current.id))disconnect()
    if(!current)return
    const fresh=!pad
    pad=current
    if(fresh){
      map=getMap();status()
      if(!dialog())toast(mode()+' controller · '+label(pad,0)+' select · '+label(pad,1)+' back')
    }
    const s=game()?.players[0]?.s,raw=read(pad,map,tune,s?.speed,s?.drifting)
    const held=[]
    for(let i=0;i<Math.min(32,pad.buttons.length);i++)if(heldButton(pad,i))held.push(i)
    for(const k of Object.values(map))if(typeof k==='string'&&heldButton(pad,k))held.push(k)
    const pressed=previous?held.filter(k=>!previous.includes(k)):[]
    const moved=Math.max(Math.abs(raw.steer),Math.abs(raw.lean),raw.gas,raw.brake)
    const tapStick=!stickMoved&&moved>.35
    stickMoved=moved>.22
    const motion=Math.max(raw.gas,raw.brake,Math.abs(raw.steer),Math.abs(raw.lean),Math.hypot(raw.look.x,raw.look.y))
    if(previous===null)blocked=motion>.06||!!held.length
    previous=held
    if(setup())meters(raw)
    if(!setup())binding=null
    if(blocked){
      if(!held.length&&motion<.09)blocked=false
      else return
    }
    if(pressed.length||motion>.055){
      using(true);autoLock=false
      if(pressed.length)wake()
    }
    if(setup()&&binding){bind(pressed,now);return}
    const hit=k=>pressed.includes(map[k])
    if(!driving()){
      resetAt=0
      // A held Select or Back must not also preload a jump or fire nitro.
      menuHold=held.filter(k=>k===0||k===1||k===9||classic()&&k===3)
      const screen=dialog()||'home'
      if((pressed.includes(1)||classic()&&pressed.includes(3))&&dialog()){action('back');return}
      if(screen!=='padText'&&(pressed.includes(9)||dialog()==='pause'&&hit('pause'))){
        if(dialog()==='pause')action('resume')
        else if(!dialog()&&!game())action('solo')
        return
      }
      const dir=held.find(i=>i>=12&&i<=15)
      const step=dir&&(dir!==lastDirection||now>=nextRepeat)
      if(step)nextRepeat=now+(dir!==lastDirection?340:110)
      lastDirection=dir
      if(screen==='padText'){if(active)keyboard(pressed,step?dir:null);return}
      if(active&&(step||pressed.includes(0)||lastScreen!==screen||!$('.padFocus'))){
        lastScreen=screen
        navigate(dialog(),step?dir:null,pressed.includes(0),enterText)
      }
      return
    }
    lastScreen='';lastDirection=0
    if(hit('pause')){action('pause');return}
    if((s.down||s.foot?.down)&&(pressed.length||tapStick)){
      action(hit('mine')?'interact':'up')
      return
    }
    if(classic()&&held.includes(map.clutch)&&held.includes(map.zoom)){
      if(hit('clutch')||hit('zoom')){action('reset');vibrate(100,.4,.3)}
      return
    }
    if(!classic()&&pressed.includes(13)){lastDirection=13;nextRepeat=now+350;action('music');return}
    if(hit('map')&&game().track===2){action('overview');return}
    if(hit('reset'))resetAt=now+650
    if(!held.includes(map.reset))resetAt=0
    if(resetAt&&now>=resetAt){resetAt=0;action('reset');vibrate(100,.4,.3);return}
    if(hit('camera'))action('camera')
    const chaos=['mayhem','chaos'].includes(game().mode)
    const modified=chaos&&classic()&&held.includes(map.zoom)
    if(hit('mine')){action(modified?'mine':'interact');return}
    if(chaos){
      if(modified&&hit('boost')||!classic()&&pressed.includes(14))action('arm')
      if(!classic()&&pressed.includes(12))action('mine')
      if(modified)raw.boost=false
    }
    if(s.foot){
      if(hit(classic()?'trick1':'action'))action('jump')
      if(hit(classic()?'trick2':'drift'))action('dive')
      if(classic()?hit('clutch'):pressed.includes(15))action('service')
    }
    if(menuHold?.length){
      menuHold=menuHold.filter(k=>held.includes(k))
      for(const k of ['gas','brake','action','boost','drift','clutch','trick1','trick2'])if(menuHold.includes(map[k]))raw[k]=0
      if(menuHold.includes(map.rear))raw.look.rear=false
      if(menuHold.includes(map.thrill))raw.look.thrill=false
    }
    if(active)sample=raw
  }
  function hud(s,g,input){
    if(!active)return
    const hints=$('#padHints')
    const entries=classic()?[['gas','Gas'],['brake','Brake'],['clutch','Clutch'],['trick1','Stunt 1'],['trick2','Stunt 2']]:[['action',s.air?'Trick':s.charge?'Release':'Pop'],['boost','Nitro'],['drift','Drift']]
    const f=s.foot,chaos=['mayhem','chaos'].includes(g.mode)
    if(f)entries.splice(0,entries.length,['gas','Run'],[classic()?'trick1':'action','Jump'],[classic()?'trick2':'drift','Dive'],['boost','Sprint'])
    if(chaos&&classic()&&previous?.includes(map.zoom)){
      entries.splice(0,entries.length,['mine','Mine'],['boost','Fuse ×2'])
    }else{
      entries.push(['mine',f?'Ride':'Bail'])
      if(f&&!$('#clutch').disabled)entries.push([classic()?'clutch':'right',$('#clutch span').textContent])
      else if(chaos)entries.push([classic()?'zoom':'up',classic()?'Tools':'Mine'])
    }
    if(s.down||f?.down)entries.splice(0,entries.length,['gas','Get up'],['mine',s.down?'On foot':'Stand'])

    if(resetAt)entries.splice(0,entries.length,['reset','Hold to reset'])
    const html=entries.map(([k,v])=>'<span class="'+(input[k]?'lit':'')+'"><kbd>'+name(k)+'</kbd>'+v+'</span>').join('')
    if(hints.last!==html){hints.innerHTML=html;hints.last=html}
    $('#padBrake').style.transform='scaleX('+input.brake+')'
    $('#padGas').style.transform='scaleX('+input.gas+')'
  }
  function pointer(){
    focus(null);autoLock=false
    if(active){blocked=!!previous?.length;using(false)}
  }
  window.addEventListener('pointerdown',pointer,true)
  window.addEventListener('keydown',e=>{
    if(setup()&&binding&&e.key==='Escape'){binding=null;status();e.preventDefault();e.stopImmediatePropagation();return}
    pointer();wake()
  },true)
  window.addEventListener('blur',release)
  window.addEventListener('pagehide',release)
  window.addEventListener('gamepaddisconnected',e=>{if(e.gamepad.index===pad?.index)disconnect()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release()})
  return {poll,hud,panelOpen,feedback,status,reload(){map=getMap();clear();binding=null;status()},
    get sample(){return sample},
    get active(){return active},
    get allowAuto(){return !autoLock&&!active}}
}

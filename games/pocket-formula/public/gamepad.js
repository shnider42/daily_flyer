'use strict'
// Translate browser gamepad samples to the same normalized inputs used by
// solo physics and the race server. No heading or racing line enters here.
const PadInput=(()=>{
  const clip=(n,a=0,b=1)=>Number.isFinite(n)?Math.min(b,Math.max(a,n)):0
  const xbox=['A','B','X','Y','LB','RB','LT','RT','View','Menu','LS','RS']
  const ps=['×','○','□','△','L1','R1','L2','R2','Share','Options','L3','R3']
  const actions={gas:'Accelerate',brake:'Brake',engine:'Engine',pit:'Pit / helmet',car:'Get in or out',jump:'Jump / boost',pause:'Pause',camera:'Cycle camera',weapon:'Chaos · Next weapon',fire:'Chaos · Fire / drop'}
  const standard={gas:7,brake:6,engine:1,pit:2,car:3,jump:0,pause:9,camera:5,weapon:10,fire:11}
  const limits={dead:[0,30],trigger:[0,25],sensitivity:[55,150],curve:[0,80],speed:[0,60],rumble:[0,100]}
  const playstation=pad=>/dualshock|dualsense|playstation|sony|054c|wireless controller(?!.*xbox)/i.test(pad?.id||'')&&!/xbox/i.test(pad?.id||'')
  function keyName(pad,key){
    if(typeof key==='string')return 'Axis '+(Number(key.slice(1))+1)+(key[0]==='-'?'−':'+')
    if(key==null)return ''
    if(key>=12&&key<=15)return 'D-pad '+'↑↓←→'[key-12]
    return (playstation(pad)?ps:xbox)[key]||'Btn '+(key+1)
  }
  function profile(stock,settings){
    const p=stock?{dead:7,trigger:3,sensitivity:90,curve:50,speed:32,rumble:65}:
      {dead:7,trigger:3,sensitivity:105,curve:38,speed:24,rumble:65}
    for(const key of Object.keys(p)){
      const [min,max]=limits[key],v=settings?.[key]
      if(Number.isInteger(v)&&v>=min&&v<=max)p[key]=v
    }
    return p
  }
  function layout(saved){
    const clean={swap:saved?.swap===true}
    const used=new Set()
    for(const name of Object.keys(actions)){
      // Preserve layouts made before the camera action existed, including
      // drivers who already assigned their right bumper to another action.
      let v=saved?.[name]
      if(name==='camera'&&v===undefined)v=[5,4,11,10,8,9,3,2,1,0].find(i=>!used.has(i))
      if((name==='weapon'||name==='fire')&&(v===undefined||used.has(v)))
        v=[standard[name],10,11,8,4,5,9,3,2,1,0,7,6].find(i=>!used.has(i))
      const button=Number.isInteger(v)&&v>=0&&(v<12||v>16&&v<32)
      const axis=typeof v==='string'&&/^[+-]([4-9]|1[0-5])$/.test(v)
      if(used.has(v)||!(button||axis))return {...standard,swap:false}
      used.add(v)
      clean[name]=v
    }
    return clean
  }
  // A binding has one owner per activity. Previous versions saved just one
  // map, using the ignition button for shifts, the horn and equipment.
  const race={gas:'Accelerate',brake:'Brake / reverse'}
  const tools={weapon:'Next weapon',fire:'Fire / drop'}
  const driving={engine:'Ignition',pit:'Pit strategy',jump:'Handbrake / boost',camera:'Camera',
    car:'Get out / resist',gear:'Actions',pause:'Pause',ride:'Accept pickup',radio:'Call police',...tools}
  const contexts={
    auto:{title:'Automatic',names:{...race,...driving,mix:'Sound mixer'}},
    manual:{title:'Manual & sequential',names:{...race,up:'Shift up',down:'Shift down',clutch:'Clutch',...driving}},
    foot:{title:'On foot',names:{gas:'Dash',brake:'Return to car',jump:'Jump / call medic',engine:'Use item',car:'Enter / steal',
      pit:'Helmet / receiver',fun:'Play ball',camera:'Wave flag',scoot:'Scooter',kart:'Go-kart',radio:'Photo / police',
      ride:'Ride / revive',gear:'Gear / Actions',pause:'Pause',...tools}},
    gear:{title:'Gear & music',names:{comet:'Comet / pad 1',rescue:'Rescue / pad 2',drill:'Practice / pad 3',spray:'Spray / pad 4',
      gas:'Rocket',jump:'Guitar',engine:'Drums',fun:'Solo / fill',gear:'Close Gear / Actions',pause:'Pause'}},
    kart:{title:'Kart, Comet & fleet',names:{...race,jump:'Jump / climb',engine:'Jet / horn / use',pit:'Flip',fun:'Serve ball',camera:'Camera',
      park:'Stunt Park',eject:'Eject',car:'Exit / resist',kart:'Park / leave',radio:'Call police',gear:'Actions',pause:'Pause',...tools}},
    role:{title:'Crew & commentary',names:{rolePrev:'Previous driver',roleNext:'Next driver',roleUse:'Radio / prep',
      camera:'Camera',gear:'Actions',pause:'Pause'}}
  }
  const validKey=v=>Number.isInteger(v)&&v>=0&&v<32&&v!==16||
    typeof v==='string'&&/^[+-]([4-9]|1[0-5])$/.test(v)
  function layouts(saved){
    const old=layout(saved),used=new Set(Object.values(old))
    const spare=(...ids)=>{
      const key=ids.find(id=>!used.has(id))
      used.add(key)
      return key
    }
    const extra=[10,11,4,8,5,3,2,1,0,7,6,9]
    const fun=spare(4,...extra),gear=spare(8,...extra)
    const base={...old,fun,gear,ride:15,radio:14,kart:13,scoot:12,park:12,eject:15,
      comet:12,rescue:15,drill:13,spray:14,rolePrev:14,roleNext:15,roleUse:0}
    const defaults={
      // Keep an explicitly moved automatic ignition. Never inherit the
      // old B default, even when another button was customized.
      auto:{...base,engine:old.engine===1?13:old.engine,mix:12},
      manual:{...base,up:old.engine,down:old.pit,clutch:fun,engine:13,pit:12}
    }
    const maps={}
    for(const [id,{names}] of Object.entries(contexts)){
      const source=saved?.[id],fallback=defaults[id]||base
      const map=maps[id]={swap:source?.swap===true||(!source&&old.swap)}
      const taken=new Set()
      // Keep valid custom choices, including when a future version adds
      // a new default that would otherwise overwrite an existing binding.
      for(const name of Object.keys(names)){
        const key=source?.[name]
        if(validKey(key)&&!taken.has(key)){map[name]=key;taken.add(key)}
      }
      for(const name of Object.keys(names))if(!(name in map)){
        const key=[fallback[name],0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15].find(k=>!taken.has(k))
        map[name]=key
        taken.add(key)
      }
    }
    return maps
  }
  function assign(map,action,binding){
    if(!Object.hasOwn(map,action)||action==='swap'||!validKey(binding))return
    const prior=Object.keys(map).find(a=>a!==action&&map[a]===binding)
    if(prior)map[prior]=map[action]
    map[action]=binding
    return prior
  }
  function axis(pad,i){return clip(pad?.axes?.[i],-1,1)}
  // An analog button's pressed flag can stay false through half its travel.
  // Extra signed axes are opt-in for drivers exposing triggers as axes.
  function value(pad,key){
    if(typeof key==='string'){
      const i=Number(key.slice(1))
      return !Number.isFinite(pad?.axes?.[i])?0:clip((1+axis(pad,i)*(key[0]==='-'?-1:1))*.5)
    }
    const button=pad?.buttons?.[key]
    return clip(typeof button==='number'?button:button?.value??(button?.pressed?1:0))
  }
  function trim(v,dead){return clip((v-dead)/(1-dead))}
  function vector(x,y,dead){
    const len=Math.hypot(x,y)
    const scale=len>dead?trim(len,dead)/len:0
    return {x:x*scale,y:y*scale}
  }
  function steering(x,p,v,sliding){
    // Preserve center and both end stops. Use the inverse of advancePlayer's
    // response curve, so zero curve really is linear at low speed.
    const u=trim(Math.abs(x),p.dead/100)
    if(!u)return 0
    const fast=clip((v-18)/62)
    const gain=p.sensitivity/100*(1-p.speed/100*fast*(sliding?.18:1))
    const bend=u*gain/(1+(gain-1)*u)
    const demand=bend*(1-p.curve/100*(1-bend))
    const turn=sliding?demand:(Math.sqrt(.55*.55+1.8*demand)-.55)/.9
    return Math.sign(x)*clip(turn)
  }
  function read(pad,map,settings,speed=0,sliding=false){
    const left=map.swap?2:0,right=2-left
    const x=axis(pad,left),y=axis(pad,left+1)
    const walk=vector(x,-y,settings.dead/100)
    const look=vector(axis(pad,right),axis(pad,right+1),Math.max(.13,settings.dead/100))
    const gas=trim(value(pad,map.gas),settings.trigger/100)
    const brake=trim(value(pad,map.brake),settings.trigger/100)
    const turn=steering(x,settings,speed,sliding)
    return {turn,gas,brake,walkX:walk.x,walkY:walk.y,look}
  }
  function combine(sample,walking,x,y,tx,ty){
    const turn=clip(x+tx,-1,1),pedal=clip(y+ty,-1,1)
    if(walking)return {turn:0,throttle:0,walkX:clip(turn+(sample?.walkX||0),-1,1),walkY:clip(pedal+(sample?.walkY||0),-1,1)}
    // The simulator has one signed pedal. Brake wins over simultaneous gas,
    // including mixed keyboard/gamepad input. Releasing both means coasting.
    const brake=Math.max(-pedal,sample?.brake||0)
    const throttle=brake>0?-brake:Math.max(pedal,sample?.gas||0)
    return {turn:turn||sample?.turn||0,throttle,walkX:0,walkY:0}
  }
  return {profile,limits,layout,layouts,contexts,assign,actions,keyName,playstation,value,axis,read,combine}
})()
if(typeof module!=='undefined')module.exports=PadInput

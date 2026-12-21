import {$,icon} from './icons.js';
import {speed,unit} from './setup.js';
import {terrainFor,wreckKeys} from './wreck.js';
import {start,crash} from './physics.js';
import {collide,testCar} from './traffic.js';

// This is a local playtest shortcut. The PIN only keeps it out of normal play.
// Never persist the PIN or the selected effects with a player's ride options.
let unlocked=false,side=1,mph=65,target='Rail';
const effects=Object.fromEntries(wreckKeys.map(k=>[k,true]));
const names={
  helmet:'Helmet',shoeL:'Left shoe',shoeR:'Right shoe',
  wheelFL:'Front left',wheelFR:'Front right',wheelRL:'Rear left',wheelRR:'Rear right',
  eject:'Over the rail',blast:'Board explosion'
};
const drop={space:'Open space',water:'Open water',slope:'Mountainside'};

export function openLab(course,dialog,run){
  if(unlocked)return editor(course,dialog,run);
  dialog('pin','Crash lab');
  $('content').innerHTML='<form id="labLock" autocomplete="off">'+
    '<label for="labCode">Enter test code</label>'+
    '<input id="labCode" type="password" inputmode="none" maxlength="3" autocomplete="off" aria-describedby="labError" placeholder="···">'+
    '<div id="labError" role="alert"></div><div id="numpad"></div></form>';
  const code=$('labCode'),pad=$('numpad');
  for(const key of ['1','2','3','4','5','6','7','8','9','erase','0','unlock']){
    const b=document.createElement('button');
    b.type=key==='unlock'?'submit':'button';
    b.innerHTML=key==='erase'?'⌫':key==='unlock'?icon('go'):key;
    if(key==='erase'||key==='unlock')b.setAttribute('aria-label',key==='erase'?'Delete digit':'Unlock');
    if(key!=='unlock')b.onclick=()=>{
      $('labError').textContent='';
      code.value=key==='erase'?code.value.slice(0,-1):(code.value+key).slice(0,3);
    };
    pad.append(b);
  }
  code.oninput=()=>{$('labError').textContent='';code.value=code.value.replace(/\D/g,'')};
  $('labLock').onsubmit=e=>{
    e.preventDefault();
    const ok=code.value==='123';
    code.value='';
    if(!ok){$('labError').textContent='Incorrect code';code.focus();return}
    unlocked=true;editor(course,dialog,run);
  };
  code.focus({preventScroll:true});
}

function editor(course,dialog,run){
  dialog('lab','Crash lab');
  $('content').innerHTML='<div class="labHero">'+icon('lab')+'<div><b>'+course.name+'</b><small>'+drop[terrainFor(course)]+' · Practice only</small></div><div id="labTarget"></div></div>'+
    '<div class="labHeader"><h3>Force effects</h3><button id="forceAll">All</button><button id="forceNone">None</button></div>'+
    '<div id="labGear"></div><div id="labWheels"></div><div id="labEvents"></div>'+
    '<h3>Speed &amp; impact side</h3><div class="labSetup"><div id="labPace"></div><div id="labSide"></div></div>'+
    '<button class="hot" id="launchTest">Run test '+icon('go')+'</button>';
  function picks(group,items,selected,choose){
    const refresh=()=>[...$(group).children].forEach((b,i)=>b.setAttribute('aria-pressed',String(selected(items[i]))));
    for(const item of items){
      const b=document.createElement('button');
      if(group==='labPace')b.textContent=speed(item/2.236936)+' '+unit();
      else if(group==='labTarget')b.textContent=item;
      else if(group==='labSide')b.textContent=item===1?'Right':'Left';
      else {
        b.textContent=names[item];b.dataset.effect=item;
        if(group==='labWheels')b.setAttribute('aria-label',names[item]+' wheel');
      }
      b.onclick=()=>{choose(item);refresh()};
      $(group).append(b);
    }
    refresh();
    return refresh;
  }
  const flip=k=>effects[k]=!effects[k],active=k=>effects[k];
  const rows=[
    picks('labGear',['helmet','shoeL','shoeR'],active,flip),
    picks('labWheels',['wheelFL','wheelFR','wheelRL','wheelRR'],active,flip),
    picks('labEvents',['blast','eject'],active,flip)
  ];
  $('labWheels').setAttribute('aria-label','Wheels');
  const toggle=on=>{for(const k of wreckKeys)effects[k]=on;rows.forEach(update=>update())};
  $('forceAll').onclick=()=>toggle(true);
  $('forceNone').onclick=()=>toggle(false);
  picks('labPace',[30,65,95],k=>mph===k,k=>mph=k);
  picks('labSide',[-1,1],k=>side===k,k=>side=k);
  picks('labTarget',['Rail','Car'],k=>target===k,k=>target=k);
  $('launchTest').onclick=run;
}

// Short, repeatable lead-in on the actual selected road. At contact use the
// exact same crash, rig and audio pipeline as a normal collision.
export function testRider(course){
  const v=mph/2.236936,car=target==='Car'?testCar(course):null;
  const r={...start(course),s:28,v,topSpeed:v,lean:side*.5,tuck:.72,pack:[],cars:car?[car]:[],
    heading:car?0:side*.22,vx:car?0:side*v*Math.sin(.22),wreckOverride:{...effects},test:true};
  approachImpact(r,course,0);
  return r;
}
export function approachImpact(r,course,dt){
  const delay=.74,car=r.cars[0];
  if(!r.crashed){
    r.time=Math.min(delay,r.time+dt);
    r.s=28+r.v*Math.cos(r.heading)*r.time;
    if(car){
      r.x=car.x+side*.62;
      car.s=r.s+car.length*.5+.35+(delay-r.time)*(r.v+car.v);
      if(r.time>=delay)collide(r,car);
      return;
    }
    r.x=side*(course.width*.5+.57)-r.vx*(delay-r.time);
    if(r.time>=delay)crash(r,'Test impact','rail',side);
  }else{
    r.time+=dt;
    if(car){car.s-=car.v*dt;car.v=Math.max(4,car.v-8*dt)}
  }
}

export function damageReport(events){
  const wheels=['wheelFL','wheelFR','wheelRL','wheelRR'].filter(k=>events[k]).length;
  const shoes=Number(events.shoeL)+Number(events.shoeR);
  const parts=[];
  if(events.blast)parts.push('Deck exploded');
  if(wheels)parts.push(wheels+' wheel'+(wheels>1?'s':''));
  if(events.helmet)parts.push('Helmet');
  if(shoes)parts.push(shoes===2?'Both shoes':events.shoeL?'Left shoe':'Right shoe');
  return parts.join(' · ');
}

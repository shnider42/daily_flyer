import {canStand} from './spill.js';
// A route notebook for untimed scouting. All positions come from the same
// centreline as the race, including the turn markers and the elevation trace.
const $=id=>document.getElementById(id);
const mod=(x,n)=>(x%n+n)%n;
export const courseKey=t=>String(t.id)+(t.revision?'-v'+t.revision:'');
export function turnLabel(turn){
 if(turn.number==='TV')return turn.name;
 const tag=turn.number==='IL'?'IL':'T'+turn.number;
 return /^turn \d/i.test(turn.name)?tag:tag+' · '+turn.name
}
export function upcoming(t,s,range){
 const turns=t.turns;
 if(!turns?.length)return '';
 const turn=turns.find(p=>p.s>=mod(s-24,t.length))||turns[0];
 const gap=mod(turn.s-s+24,t.length)-24;
 return gap>range?'':turnLabel(turn)+(gap>36?'   '+Math.round(gap/5)*5+' m':'')
}
function sections(t){
 if(t.turns?.length)return t.turns;
 return Array.from({length:4},(_,i)=>({s:t.length*(i+.5)/4,number:String(i+1),name:'Sector '+(i+1)}))
}
export function notebook(t,r,open,go){
 const stops=[{number:'S',name:t.id===2?'Tri-oval · Start':'Start / finish',s:0},...sections(t).filter(p=>p.s!==0)];
 const gap=p=>mod(p.s-r.s+20,t.length)-20;
 let selected=stops.findIndex(p=>gap(p)<180&&gap(p)>=-20);
 if(selected===-1)selected=stops.findIndex(p=>p.s>mod(r.s,t.length));
 if(selected===-1)selected=0;
 const elev=t.points.map(p=>p.y),bottom=Math.min(...elev),top=Math.max(...elev);
 const profile=Array.from({length:241},(_,i)=>[i*2,78-64*(t.at(i*t.length/240).y-bottom)/Math.max(1,top-bottom)].join(',')).join(' ');
 open('guidebook',t.name,
  '<div class="bookhead"><b>Track walk</b><span>'+(t.length/1609.344).toFixed(2)+' mi &nbsp; / &nbsp; '+Math.round((top-bottom)*3.28084)+' ft elevation change</span></div>'+
  '<svg class="heightChart" viewBox="0 0 480 84" role="img" aria-label="Elevation along the course"><polygon fill="#dfe5e7" points="0,80 '+profile+' 480,80"/><polyline points="'+profile+'" fill="none" stroke="#34414a" stroke-width="3"/><path id="markerLine" stroke="#e4251e" stroke-width="2"/><circle id="markerDot" fill="#e4251e" r="6" stroke="white" stroke-width="2"/></svg>'+
  '<div id="bookList">'+stops.map((p,i)=>'<button><b>'+(i?p.number:'S')+'</b><span>'+p.name+'</span></button>').join('')+'</div>'+
  '<p id="sectorNote"></p><button class="go" id="scoutHere"></button>');
 const list=Array.from($('bookList').children);
 function activate(i){
  selected=mod(i,list.length);
  list.forEach((el,j)=>el.setAttribute('aria-pressed',j===selected));
  const stop=stops[selected],x=4+472*stop.s/t.length,y=78-64*(t.at(stop.s).y-bottom)/Math.max(1,top-bottom);
  $('markerLine').setAttribute('d','M'+x+' 2V80');
  $('markerDot').setAttribute('cx',x);$('markerDot').setAttribute('cy',y);
  $('sectorNote').textContent=stop.name+' · '+(stop.s/1609.344).toFixed(2)+' mi from the line. Only your driver moves.';
  $('scoutHere').textContent=selected?'Start 65 m before '+(t.turns?'turn':'marker'):'Start at the line'
 }
 $('scoutHere').onclick=()=>go(stops[selected].s-(selected?65:0));
 list.forEach((el,i)=>el.onclick=()=>activate(i));
 activate(selected);
 return a=>{
  if(a==='accept')return $('scoutHere').click();
  const delta={up:-2,down:2,left:-1,right:1}[a];
  if(delta){activate(selected+delta);list[selected].scrollIntoView({block:'nearest'})}
 }
}
export function walkInterface(){
 const btn=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
 const pedal=document.querySelector('[data-input=gas]');
 const brake=document.querySelector('[data-input=brake]'),sprint=document.querySelector('[data-input=handbrake]');
 let previous='';
 return function show(c,scout,canLeave,showMode,manual){
  const r=c.rider,ride=r?.mode==='bike';
  const down=!!r?.fall,ready=canStand(r);
  const state=[r?.mode,r?.electric,down,ready,scout,canLeave,!!showMode,manual,!!c.dnf].join();
  if(state!==previous){
   previous=state;
   $('hud').classList.toggle('outside',!!r);
   $('hud').classList.toggle('scouting',!!scout);
   $('travel').hidden=!showMode||(!r&&!canLeave);
   $('hud').classList.toggle('down',down);
   $('hud').classList.toggle('powered',!!r?.electric);
   $('toggleRide').hidden=!r;
   $('toggleRide').disabled=down&&!ready;
   $('toggleRide').title=down?'Get up (X)':'Ride or dismount (B)';
   $('altRide').hidden=!r||down;
   $('altRide').title=ride?'Bail (X)':'Ride an e-bike (E)';
   $('altRide').classList.toggle('bail',ride);
   $('altSign').setAttribute('href',ride?'#bailIcon':'#electricIcon');
   btn('altText',ride?'Bail':'E-bike');
   $('chooseTurn').hidden=!scout||!r||down;
   $('returnText').textContent=r?(c.dnf?($('roomTag').hidden?'Results':'Spectate'):'Back to C4'):'Get out';
   btn('rideText',down?(ready?'Get up':'Sliding…'):ride?'Dismount':'Ride bike');
   $('rideSign').setAttribute('href',ride||down?'#walkIcon':'#bikeIcon');
   $('returnSign').setAttribute('href',r?(c.dnf?'#flag':'#carIcon'):'#walkIcon');
   $('shifts').hidden=!!r||!manual;
   $('recover').hidden=!!r;
   $('tuck').hidden=!ride;
   pedal.textContent=r?.electric?'Power':ride?'Pedal':r?'Walk':'Gas';
   brake.textContent=r&&!ride?'Back':'Brake';
   sprint.textContent=r?.electric?'Boost':ride?'Sprint':r?'Run':'E-brake';
  }
  if(!r){btn('unit','mph');return}
  if(down){
   btn('travelMode','Slide');btn('speed',String(Math.round(r.fall.travel*3.28084)));
   btn('unit','ft');btn('motionInfo','Impact');btn('reserve',r.fall.mph+' mph');
   return
  }
  btn('unit','mph');
  btn('tripMiles',(r.distance/1609.344).toFixed(2));
  btn('grade',(r.grade>.0049?'+':'')+Math.round(r.grade*100)+'%');
  btn('travelMode',r.electric?'E-bike':ride?'Bike':'Foot');
  btn('speed',String(Math.round(Math.hypot(r.speed,ride?0:r.side)*2.23694)));
  btn('motionInfo',r.electric?(r.sprint?'Boost':r.tuck?'Tucked':r.draft>.23?'Draft':r.assist>.01?'Motor':'Regen'):ride?(r.tuck?'Tucked':r.sprint?'Sprint':r.draft>.23?'Draft':r.cadence>2?Math.round(r.cadence)+' rpm':'Coast'):r.sprint?'Running':'On foot');
  btn('reserve',(r.spent?'Recover · ':'')+Math.round(r.energy*100)+'%');
  $('rev').style.width=r.energy*100+'%';
  $('rev').style.background=r.spent?'#ff694e':r.energy<.28?'#ffd05c':'#63dfc4';
 }
}

import {canStand} from './spill.js';
import {canExit} from './explore.js';
import {courseKey,notebook,upcoming,walkInterface} from './track-walk.js';
import {wallTest} from './wall-test.js';
import {tracks} from './tracks.js';
import {Race} from './sim.js';
import {liveries} from './car.js';
import {View} from './view.js';
import {Sound} from './audio.js';
import {Input} from './input.js';
import {RoomClient,RaceFeed,serverURL,savedRoom,localSlots} from './network.js';
import {roomForms,inviteCode,safe} from './rooms.js';
import {makeLab,condition,problem,damageReport} from './condition.js';
import {canService,repairSeconds} from './damage.js';
const $=id=>document.getElementById(id),write=(id,value)=>{let e=$(id);if(e.textContent!==String(value))e.textContent=value};
const click=(id,fn)=>$(id).onclick=fn;
const wrap=(a,n)=>(a+n)%n, two=x=>('0'+x).slice(-2);
const fmt=x=>x?Math.floor(x/60)+':'+two(Math.floor(x%60))+'.'+String(Math.floor(x*1000)%1000).padStart(3,'0'):'–:––.–––';
const load=(key,def)=>{try{return JSON.parse(localStorage.getItem('C4.1.'+key))??def}catch{return def}};
const store=(key,val)=>{try{localStorage.setItem('C4.1.'+key,JSON.stringify(val))}catch{}};
const choices=['Single race','Time trial','Cup series'],views=['Chase','Close','Hood','High'];
const cfg={car:0,track:0,mode:0,laps:2,ai:7,manual:false,assist:true,damage:true,difficulty:1,camera:0,sound:.6,touch:'auto',opacity:.62,quality:'auto',hints:true,ghost:true,...load('options',{})};
const save=()=>store('options',cfg),rec=load('records',{});
const sound=new Sound(),modal=$('modal'),sheet=$('sheet');
let view,phase='menu',track,race,car,ids,showing='',countdown=0,elapsed=0,lastFrame,recorded=[],replay=null,series,sessionBest,flash='',until=0,pausedAt=0,finished=[],lastLight=-1;
let lab,client=null,feed=null,roster=[],round=-1,stale=false,retiredAt=null,watching=0;
let trial=null,lastWreck=null,guideInput=null,resultsView=null;
let riderCamera=0,lastSpill=null;
const activeCamera=()=>race.cars[watching]?.rider?riderCamera:cfg.camera;
const showTravel=walkInterface();
const scouting=()=>!!trial?.walk;
const changeRide=(kind)=>{
 const r=car.rider;
 if(kind==='exit'&&!r&&!canExit(car))return toast('Stop the C4 to get out');
 if(kind!=='exit'&&!r)return toast('Get out first');
 if(kind!=='exit'&&r.fall&&!canStand(r))return;
 if(kind==='bike'&&!r.fall&&r.mode==='bike'&&r.speed>1.5)return toast('Brake to dismount');
 if(kind==='ebike'&&!r.fall&&r.mode==='bike')return toast('Dismount first');
 const command=kind==='exit'?(r?'return':'exit'):r.fall?'stand':
    kind==='bike'&&r.mode==='bike'?'walk':kind;
 input.clear();
 if(client)client.action(command);
 else if(race.driverAction(command)){
  if(resultsView&&command==='return'){
   phase='finish';sound.quiet();
   openSheet('finish',resultsView.title,'');sheet.replaceChildren(...resultsView.nodes);resultsView=null;
   return
  }
  view.yaw=undefined;view.dirty=true;hud()
 }
};
function exploreWreck(){
 // Freeze the classification and return to the original result sheet. A
 // short incident timer can finish before the shell has stopped sliding.
 for(let i=0;i<2400&&!canExit(car);i++)race.coast(car,1/120);
 if(!race.driverAction('exit'))return;
 resultsView={title:$('modalHead').querySelector('h2').textContent,nodes:[...sheet.childNodes]};
 resume();hud()
}
function chooseTurn(){
 if(!scouting()||!car.rider||car.rider.fall)return;
 phase='paused';input.clear();sound.quiet();
 guideInput=notebook(track,car.rider,openSheet,s=>{
  Object.assign(car.rider,{s,d:0,speed:0,side:0,lean:0,angle:0,steer:0,effort:0,grade:0,
   sprint:false,tuck:false,cadence:0,offroad:false,slipTime:0,assist:0});
  view.dirty=true;guideInput=null;resume()
 })
}
const launchTest=sample=>{trial=sample;begin()};
const wall=wallTest(openSheet,launchTest);
const severe=c=>c?.dnf&&Math.max(...(c.wear?.collapse||[0]))>.27;
const shots=c=>Math.round(Math.abs(c.roll||0)/Math.PI);
function wreckLabel(c){
 const w=c.wear;
 const labels=[];
 if(w.snag)labels.push('Wheel catch');
 if(w.entry&&w.entry!==w.mph)labels.push(w.entry+' mph entry');
 if(w.mph)labels.push(w.mph+' mph impact');
 const lost=w.wheels.filter(x=>x>=.98).length;
 if(shots(c))labels.push(c.lift>.22||Math.abs(Math.sin(c.roll))>.15?'Rolling':shots(c)%2?'On roof':(shots(c)/2)+'× roll');
 else if(lost&&!w.snag)labels.push(lost+(lost===1?' wheel lost':' wheels lost'));
 return labels.join(' · ')
}
const solo=()=>!client&&!trial&&cfg.mode===1,cup=()=>!client&&!trial&&cfg.mode===2;
function rememberWreck(){
 if(car?.wear?.hits&&!trial)lastWreck={wear:structuredClone(car.wear),damage:car.damage,dnf:car.dnf}
}
const forms=roomForms({open:openSheet,cfg,load,store,connect,leave:leaveRoom});
const input=new Input(action,()=>showing||phase,()=>!!car?.rider);
let noticeTimer;
function notice(s){
 const e=$('notice');e.hidden=false;e.textContent=s;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>e.hidden=true,1750)
}
function toast(s,seconds=1.7){flash=s;until=race.time+seconds}
function boot(){
 try{
  view=new View($('stage'),$('vista'));view.quality=cfg.quality;
  liveries.forEach(({name,number,base,accent},i)=>{
   const b=document.createElement('button');b.className='swatch';b.style.setProperty('--body',base);b.style.setProperty('--accent',accent);
   if([2,3,6].includes(i))b.style.color='#111822';
   b.title='#'+number+' '+name;b.setAttribute('aria-label',b.title);
   b.innerHTML='<b>'+number+'</b>';b.onclick=()=>setCar(i);$('liveries').append(b);
  });
  const link=new URL(location.href),walk=link.searchParams.get('walk');
  const route={lime:0,laguna:1,daytona:2,glen:3,boot:4}[walk||link.searchParams.get('track')];
  setCar(cfg.car);applySettings();setTrack(Number.isInteger(route)?route:cfg.track);$('start').disabled=false;
  lab=makeLab(view,()=>track,sound,launchTest,()=>lastWreck,wall.show);
  const invite=inviteCode(),seat=savedRoom();
  if(seat&&(!invite||seat.code===invite))connect({type:'resume',...seat});
  else if(invite)forms.entry(invite);
  else if(location.hash==='#wall-test'){
   lab.inspect();wall.show();
   history.replaceState(null,'',location.pathname+location.search);
  }
  else {
   if(walk&&Number.isInteger(route)){
    launchTest({walk:true});
    const corner=track.turns?.find(t=>t.number===link.searchParams.get('turn'));
    if(corner){car.rider.s=corner.s-65;car.rider.d=0}
    const electric=link.searchParams.get('ride')==='ebike';
    if(corner||electric){race.driverAction(electric?'ebike':'bike');hud()}
    link.searchParams.delete('walk');link.searchParams.delete('turn');link.searchParams.delete('ride')
   }
   if(Number.isInteger(route)){link.searchParams.delete('track');history.replaceState(null,'',link)}
  }
  requestAnimationFrame(loop)
 }catch(e){
  console.error(e);$('notice').hidden=false;write('notice','The 3D engine could not start. Enable WebGL and reload the game.');
 }
}
function setCar(i){
 cfg.car=wrap(i,8);const l=liveries[cfg.car];
 write('paintName','#'+l.number+'  ·  '+l.name);
 Array.from($('liveries').children).forEach((b,n)=>b.setAttribute('aria-pressed',n===cfg.car));
 view.setCar(cfg.car);lab?.refresh();view.showroom(0);save();
}
function mapOn(canvas,live){
 const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d'),sc=Math.min((w-52)/track.w,(h-52)/track.h);
 ctx.clearRect(0,0,w,h);ctx.lineJoin='round';ctx.lineCap='round';
 const dot=(p,r,c,outline='#141a1e')=>{ctx.fillStyle=c;ctx.beginPath();ctx.arc(w/2+p.x*sc,h/2+p.z*sc,r,0,Math.PI*2);ctx.fill();ctx.strokeStyle=outline;ctx.lineWidth=3;ctx.stroke()};
 ctx.beginPath();
 for(let i=0;i<track.length;i+=14){let {x,z}=track.points[i];ctx.lineTo(w/2+x*sc,h/2+z*sc)}
 ctx.closePath();ctx.strokeStyle='#11192399';ctx.lineWidth=live?16:21;ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=live?8:14;ctx.stroke();
 const p=track.at(0);
 if(live){
  const position=o=>{
   const q=track.at(o.s);
   return {x:q.x+Math.cos(q.heading)*o.d,z:q.z+Math.sin(q.heading)*o.d,yaw:q.heading+o.angle}
  };
  dot(p,8,'#27282a','#fff');
  for(let c of race.cars)if(c.id)dot(position(c),c.id===watching?13:8,c.dnf?'#777':client&&!roster[c.id].bot?'#73edff':'#ffcd57',c.id===watching?'#fff':'#141a1e');
  for(const c of race.cars)if(c.id&&c.rider)dot(position(c.rider),8,'#67edd3');
  if(car.rider)dot(position(car),11,'#0d151a','#fff');
  const me=position(car.rider||car);
  ctx.save();ctx.translate(w/2+me.x*sc,h/2+me.z*sc);ctx.rotate(me.yaw);
  ctx.beginPath();ctx.moveTo(0,-19);ctx.lineTo(13,13);ctx.lineTo(0,8);ctx.lineTo(-13,13);ctx.closePath();
  ctx.fillStyle=car.rider?'#27dfc2':'#ff2920';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.stroke();ctx.restore()
 }else dot(p,15,'#ee2524','#fff')
}
function setTrack(n){
 cfg.track=wrap(n,tracks.length);track=tracks[cfg.track];write('trackCount',two(track.id+1)+' / '+two(tracks.length));write('place',track.name);
 write('state',(track.id===4?'GP · The Boot':track.id===3?'Short course':track.state)+'   ·   '+(track.length/1609.344).toFixed(2)+' mi');
 mapOn($('outline'),false);view.setTrack(track);options()
}
function options(){
 write('mode',choices[cfg.mode]);write('laps',cfg.laps);write('grid',cfg.ai+' AI');write('pb',fmt(rec['tt'+courseKey(track)]));
 $('bots').hidden=solo();$('record').hidden=!solo();
 $('start').querySelector('span').textContent=['Start race','Start trial','Start cup'][cfg.mode];
 write('lapText',cup()?'Laps per race':'Laps');save()
}
const mode=d=>{cfg.mode=wrap(cfg.mode+d,3);options()};
const laps=d=>{cfg.laps=wrap(cfg.laps-1+d,10)+1;options()};
const grid=d=>{cfg.ai=wrap(cfg.ai-1+d,7)+1;options()};
click('modeLess',()=>mode(-1));click('modeMore',()=>mode(1));
click('lapLess',()=>laps(-1));click('lapMore',()=>laps(1));
click('lessAI',()=>grid(-1));click('moreAI',()=>grid(1));
click('prev',()=>setTrack(cfg.track-1));click('next',()=>setTrack(cfg.track+1));
click('onlineBtn',()=>{lab.close();forms.entry()});click('repair',()=>action('service'));
click('scout',()=>launchTest({walk:true}));
click('altRide',()=>action(car.rider?.mode==='bike'?'bail':'ebike'));
click('getOut',()=>action('exit'));click('toggleRide',()=>action('bike'));click('chooseTurn',()=>action('turns'));
click('start',()=>begin());click('soundBtn',()=>{cfg.sound=cfg.sound?0:.6;applySettings();notice(cfg.sound?'Sound on':'Sound off')});
click('setup',()=>settings());click('guide',()=>controls());click('pauseBtn',()=>pause());
click('endRun',()=>{if(phase==='race'&&trial?.wall&&!car.wallRun)finish()});
click('recover',()=>action('reset'));click('cam',()=>action('cam'));click('dismiss',()=>dismiss());
modal.oncancel=e=>{e.preventDefault();dismiss()};
function dismiss(){
 if(showing==='finish')return;
 if(showing==='lobby'||showing==='pending')return leaveRoom();
 if(showing==='pause'||showing==='guidebook')return resume();
 closeSheet();if(phase==='paused')pauseMenu();
}
function closeSheet(){showing='';modal.close()}
function openSheet(name,title,body){
 showing=name;modal.querySelector('h2').textContent=title;$('dismiss').hidden=name==='finish';sheet.innerHTML=body;
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
function applySettings(){
 $('soundBtn').querySelector('use').setAttribute('href',cfg.sound?'#sound':'#mute');
 $('soundBtn').setAttribute('aria-pressed',!!cfg.sound);
 sound.volume(cfg.sound);view.quality=cfg.quality;view.resize();save();
 $('touch').hidden=!(cfg.touch==='on'||(cfg.touch==='auto'&&(matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints)));
 $('touch').style.opacity=cfg.opacity;$('shifts').hidden=phase==='menu'?!cfg.manual:!!car?.rider||!race.manual
}
function settings(){
 const sel=(id,title,vals)=>'<label>'+title+'<select id="s-'+id+'">'+vals.map(([val,label])=>'<option '+(cfg[id]===val?'selected':'')+' value="'+val+'">'+label+'</option>').join('')+'</select></label>';
 const tog=[[true,'On'],[false,'Off']], slider=(id,label,min=0)=>'<label>'+label+'<input type="range" min="'+min+'" max="1" step=".05" id="s-'+id+'" value="'+cfg[id]+'"></label>';
 openSheet('settings','Settings',
  (phase==='menu'?sel('difficulty','AI pace',[[0,'Club'],[1,'Sport'],[2,'Pro']])+sel('manual','Transmission',[[false,'Automatic'],[true,'Manual']])+sel('assist','Stability control',tog)+sel('damage','Impact damage',tog)+sel('ghost','Time trial ghost',tog):'')+
  sel('camera','Camera',views.map((s,i)=>[i,s]))+sel('hints','Brake prompts',tog)+sel('quality','Graphics',[['auto','Auto'],['low','Performance'],['high','High'],['lite','Classic 3D']])+sel('touch','Touch controls',[['auto','Auto'],['on','On'],['off','Off']])+slider('opacity','Touch opacity',.25)+slider('sound','Volume')+
  '<button class="go" id="done">Done</button>');
 sheet.querySelectorAll('select,input').forEach(el=>el.oninput=()=>{
  let k=el.id.slice(2);cfg[k]=typeof cfg[k]==='boolean'?el.value==='true':typeof cfg[k]==='number'?+el.value:el.value;
  applySettings()
 });
 click('done',dismiss)
}
function controls(){
 openSheet('controls','Controls','<table><thead><tr><th>Action</th><th>Keys</th><th>Xbox</th></tr></thead><tbody>'+
 [['Steer','A / D','Left stick'],['Gas / brake','W / S','RT / LT'],['Handbrake','Space','A'],['Shift up / down','E / Q','B / X'],['Camera','C','Y'],['Look back','V','LB'],['Recover','R','View'],['Full repair','F','RB'],['Tires & fluids','T','D-pad down'],['Pause / menu','Esc','Menu'],['Track walk in garage','G','Left stick click'],['Exit / back to C4','G','D-pad up'],['Ride / dismount','B','D-pad right'],['E-bike on foot','E','RB'],['Bail / get up','X','B'],['Run / sprint / boost','Space','A'],['Tuck','Shift','X'],['Corners in Track walk','N','D-pad left']].map(row=>'<tr>'+row.map(str=>'<td>'+str+'</td>').join('')+'</tr>').join('')+
 '</tbody></table><p>Arrow keys also drive. Hold brake at a stop to reverse. In manual, shift up as the rev bar turns red.</p><p>On touchscreens, drag the left stick sideways and hold the pedals on the right. Use the camera and recovery buttons up top.</p><p>Stop to get out. Turn with the stick and walk with the pedals. A bike holds its heading when you let go of the stick. Steer through each bend and brake before sharp turns. On the bike hold Gas to pedal, release to coast, or hold Sprint to attack a climb. Tuck on descents. Brake to dismount. On foot choose E-bike for motor assist. Hold Boost for a burst of speed. Coast or brake to recharge. A hard hit, a slide or passing traffic can throw you off. Bail jumps off the bike. When the slide ends, choose Get up. Back to C4 returns you to the parked car. Time keeps running and only the car counts for scoring.</p><p>Use Track walk in the garage to scout an empty circuit. Corners lets you jump to an approach and see the elevation profile.</p><p>Recovery puts you back on track with damage intact. A quick stop changes tires and tops up fluids. Full repairs also fix the suspension, brakes, cooling and driveline. The crew cannot undo frame, body or internal engine damage. Open the race menu to compare costs. A severe impact or a seized engine ends your race.</p><p>In the garage press L or View for Crash test. Use the D-pad to change location and speed, Y to hit again, X to reset, Menu to drive and B to return. A opens Wall test. Select the approach with left and right, set speed with up and down and press A to run.</p><p>Open Multiplayer with O or X in the garage. In a shared race, AI drives while your menu is open unless you have parked.</p><p>In the garage, use left and right for tracks, up and down for laps, and the bumpers for liveries. Press A or Enter to race.</p><p>In Cup series, race all five layouts from your selected start. Points run from 10 for first to 1 for eighth.</p><button id="done" class="go">Done</button>');
 click('done',dismiss)
}
function action(a){
 if(showing){
  if(a==='back'||a==='pause'){dismiss();return}
  if(showing==='guidebook')return guideInput?.(a);
  if(showing==='wall')return wall.control(a);
  if(a==='accept'){
   if(showing==='pause')resume();
   else if(showing==='finish')$('again')?.click();
   else if(showing==='lobby')$('launch')?.click();
   else if(showing==='online')($('joinCode').value||!$('hostRoom')?$('joinRoom').requestSubmit():$('hostRoom').click());
   else if(showing!=='pending')dismiss();
  }
  return
 }
 if(phase==='menu'){
  if(lab.open){
   if(a==='prev'||a==='next')setCar(cfg.car+(a==='prev'?-1:1));
   else lab.control(a);
   return
  }
  if(a==='scout')return $('scout').click();
  if(a==='lab')return $('labBtn').click();
  if(a==='online')return $('onlineBtn').click();
  if(a==='left'||a==='right')setTrack(cfg.track+(a==='left'?-1:1));
  if(a==='up'||a==='down')laps(a==='up'?1:-1);
  if(a==='prev'||a==='next')setCar(cfg.car+(a==='prev'?-1:1));
  if(a==='mode')mode(1);
  if(a==='accept'&&!$('start').disabled)begin();
 }else if(phase==='race'){
  if(a==='pause'){pause();return}
  if(trial?.wall)return;
  if(a==='cam'){
   const onFoot=!!race.cars[watching]?.rider;
   if(onFoot)riderCamera=(riderCamera+1)%4;
   else{cfg.camera=(cfg.camera+1)%4;save()}
   toast(onFoot&&riderCamera===2?'Helmet view':views[activeCamera()]+' view',1);return
  }
  if(a==='turns')return chooseTurn();
  if(['exit','bike','ebike','bail'].includes(a)&&countdown<=0&&!watching&&!car.finishTime&&(!car.dnf||client||resultsView))return changeRide(a);
  if(car.rider)return;
  if(!['service','quick','reset','up','down'].includes(a)||countdown>0||car.dnf||car.finishTime||car.serviceTime>0)return;
  if(a==='quick'&&!canService(car,'quick')){toast(car.wear.wheels.some(v=>v>=.98)?'Tow required':'Tires and fluids OK');return}
  if(a==='service'&&!canService(car)){toast('No field repairs available');return}
  if(client)client.action(a);
  else if(a==='service'||a==='quick')race.service(car,a==='quick'?'quick':'full');
  else if(a==='reset'){if(!race.resetCar())return}
  else race.shift(a==='up'?1:-1);
  if(a==='reset'||a==='service'||a==='quick')view.yaw=undefined;
 }
}
function connect(first){
 lab.close();sound.unlock();
 const link=status=>{
  if(status==='online'){
   if(phase==='paused')client.controls({},true,true);
   return
  }
  if(phase==='menu'&&showing!=='pending')forms.pending(status==='reconnecting');
  if(phase==='finish'&&$('roomError'))write('roomError','Reconnecting…')
 };
 client=new RoomClient(serverURL(),{
  link,room:syncRoom,
  state:msg=>{
   if(!feed||msg.round!==round)return;
   const first=!feed.latest;
   feed.push(msg);
   if(first){
    countdown=feed.sample(performance.now(),client.ping).countdown;
    prepare();
    if(document.hidden)pause()
   }
   if(msg.phase==='results'&&phase!=='finish'){
    feed.sample(performance.now(),client.ping);
    view.run(race,0,cfg.camera,false);hud();onlineResults()
   }
  },
  error:message=>{
   if(client.closed){
    const code=client.code||first.code||'';
    leaveRoom();forms.entry(code,message)
   }else if($('roomError'))write('roomError',message);
   else if(phase==='race')toast(message)
  }
 });
 client.connect(first)
}
function resetOnlineTrack(){
 if(phase!=='menu'){
  rememberWreck();
  phase='menu';sound.quiet();input.clear();
  $('play').hidden=true;$('garage').hidden=false;view.garage()
 }
 feed=null;round=-1;stale=false;roster=[];
}
function leaveRoom(){
 client?.leave();client=null;
 closeSheet();resetOnlineTrack();sound.quiet();
 setCar(cfg.car);setTrack(cfg.track)
}
function syncRoom(room){
 if(room.phase==='lobby'){
  resetOnlineTrack();
  const me=room.players.find(p=>p.id===client.id);
  view.setCar(me.car);forms.lobby(client);return
 }
 const slots=localSlots(room.grid,client.id);
 if(!slots.length)return;
 roster=slots.map(i=>room.grid[i]);
 if(round===room.round&&feed){
  if(phase==='finish'&&room.phase==='results')onlineResults();
  return
 }
 resetOnlineTrack();
 round=room.round;roster=slots.map(i=>room.grid[i]);ids=roster.map(p=>p.car);
 const me=room.players.find(p=>p.id===client.id);
 track=tracks[room.settings.track];view.setCar(ids[0]);view.setTrack(track);
 race=new Race(track,{...room.settings,manual:me.manual,assist:me.assist,count:ids.length});
 car=race.cars[0];feed=new RaceFeed(race,slots);
}
function onlineTable(){
 return '<table><tr><th>Pos</th><th>Driver</th><th>Time</th></tr>'+
  race.order.map(c=>{
   const entry=roster[c.id],l=liveries[entry.car];
   const name=c.id===0?'You':entry.bot?l.name+' · AI':entry.name;
   const online=client.room.players.find(p=>p.id===entry.id);
   const result=c.dnf?'DNF':c.finishTime?fmt(c.finishTime):c.rider?(c.rider.fall?'Down':c.rider.electric?'E-bike':c.rider.mode==='bike'?'Cycling':'On foot'):c.serviceTime?'Repair '+Math.ceil(c.serviceTime)+'s':online&&!online.connected?'Rejoining':'Lap '+c.lap;
   return '<tr class="'+(!c.id?'me':'')+'"><td>'+c.position+'</td><td>#'+l.number+' '+safe(name)+'</td><td>'+result+'</td></tr>'
  }).join('')+'</table>'
}
function onlineResults(){
 rememberWreck();phase='finish';input.clear();sound.quiet();
 const ready=client.room.players.filter(p=>p.connected).length>=2;
 openSheet('finish',car.dnf?'DNF · '+(problem(car,true)||'Retired'):car.position===1?'Victory':'Finish · P'+car.position,
  '<p>'+track.name+' · Room '+client.code+' · Round '+round+'</p>'+onlineTable()+
  '<div class="resultLine"><span>Best lap</span><b>'+fmt(car.bestLap)+'</b></div>'+
  (car.damage>.01?damageReport(car):'')+
  '<p id="roomError" class="roomError" role="alert"></p>'+
  (client.host?'<button id="again" class="go" '+(ready?'':'disabled')+'>Rematch</button><button id="change" class="secondary">Back to lobby</button>':
   '<p>Waiting for the host to start a rematch or return to the lobby.</p>')+
  '<button id="quit" class="secondary">Leave room</button>');
 if(client.host){
  click('again',()=>client.send({type:'start'}));
  click('change',()=>client.send({type:'lobby'}))
 }
 click('quit',leaveRoom)
}
function begin(fresh=true){
 lab.close();
 if(fresh&&!trial)series={round:1,start:cfg.track,scores:new Array(cfg.ai+1).fill(0)};
 ids=Array.from({length:solo()||trial?1:cfg.ai+1},(_,i)=>(cfg.car+i)%8);
 race=new Race(track,{...cfg,count:ids.length,...(trial?{damage:true,laps:1}:{})});car=race.cars[0];
 if(scouting()){race.laps=999;race.driverAction('exit')}
 else if(trial?.wall)race.stageWall(trial.wall.mph,trial.wall.mode);
 else if(trial)Object.assign(car,structuredClone(trial));
 countdown=trial?.wall||scouting()?0:3;prepare()
}
function prepare(){
 closeSheet();input.clear();$('notice').hidden=true;retiredAt=null;
 lastSpill=null;resultsView=null;watching=0;$('hud').classList.remove('watching');
 $('roomTag').hidden=!client;$('shifts').hidden=!!car.rider||!race.manual;
 race.onImpact=s=>{view.impact(s,car.wear);sound.impact(s,car.wear);input.vibrate(s)};
 sound.unlock();sound.volume(cfg.sound);
 finished=[];sessionBest=false;recorded=[];
 replay=solo()&&cfg.ghost?load('ghost'+courseKey(track),null):null;
 $('garage').hidden=true;$('play').hidden=false;$('rank').hidden=solo()||!!trial;
 $('lights').innerHTML='';$('message').textContent='';until=0;flash='';
 view.grid(race,ids);view.run(race,0,activeCamera(),false);
 elapsed=0;phase='race';lastFrame=0;lastLight=-1;
 hud();
}
function pause(){
 if(phase!=='race')return;
 client?.controls({},true,true);pausedAt=race.time;phase='paused';input.clear();sound.quiet();pauseMenu()
}
let nextStandings=0;
function updatePause(){
 const service=!trial?.wall&&canService(car)&&race.damage&&countdown<=0;
 const time=client?race.time:pausedAt;
 write('pausedTime',time?fmt(time):'Grid');
 if(race.damage){
  const report=damageReport(car),panel=$('repairReport');
  if(panel.dataset.last!==report){panel.innerHTML=report;panel.dataset.last=report}
 }
 $('service').hidden=!service;
 const quick=service&&canService(car,'quick');
 $('quickService').hidden=!quick;
 $('pitOptions').hidden=!service;
 if(service){
  write('service',(car.wear.wheels.some(v=>v>=.98)?'Tow + repair':'Full repair')+' · '+repairSeconds(car)+'s');
  if(quick)write('quickService','Tires + fluids · '+repairSeconds(car,'quick')+'s');
  write('pitScope',quick?'Quick stops leave leaks and bent links. Full repairs fix both. Frame, skin and internal engine damage stay.':'Full repairs fix running gear and stop leaks. Frame, skin and internal engine damage stay.')
 }
 if(client){
  $('standings').innerHTML=onlineTable();
  nextStandings=performance.now()+500
 }
}
function pauseMenu(){
 const tag=scouting()?'Track walk':trial?.wall?'Wall test':trial?'Test drive':client?'Room '+client.code:cup()?'Round '+series.round+' of '+tracks.length:choices[cfg.mode];
 openSheet('pause',client?'Race in progress':'Paused','<p>'+track.name+' · '+tag+' · <span id="pausedTime"></span></p>'+
  (car.rider?'<p>'+(car.dnf?'Your result stands.':scouting()?'Untimed practice. Choose Corners to scout a turn.':'The race clock is running. Your C4 is parked.')+(car.rider.fall?' Choose Get up when you stop sliding.':car.rider.mode==='foot'?' Choose Ride bike or E-bike.':' Hold the throttle to ride, brake to dismount or bail at speed.')+'</p>':client?'<p>The race continues. AI drives for you while this menu is open.</p>':'')+
  '<div id="repairReport"></div><button class="go" id="resume">Resume</button>'+
  '<div id="pitOptions"><div><button class="secondary" id="quickService" hidden>Tires + fluids</button><button class="secondary" id="service" hidden>Full repair</button></div><p id="pitScope"></p></div>'+
  (!client&&!resultsView?'<button class="secondary" id="retry">'+(scouting()?'Restart track walk':'Restart race')+'</button>':'')+
  (car.rider?'<button class="secondary" id="returnCar">'+(car.dnf?'Back to results':'Back to C4')+'</button>':'')+
  '<button class="secondary" id="tune">Settings</button><button class="secondary" id="help">Controls</button><button class="secondary" id="quit">'+(client?'Leave room':trial&&!scouting()?'Back to crash test':'Return to garage')+'</button>'+
  '<div id="standings"></div>');
 updatePause();
 click('resume',resume);
 if($('retry'))click('retry',()=>begin(false));
 if($('returnCar'))click('returnCar',()=>{resume();action('exit')});
 click('service',()=>{resume();action('service')});
 click('quickService',()=>{resume();action('quick')});
 click('quit',client?leaveRoom:garage);click('tune',settings);click('help',controls)
}
function resume(){
 closeSheet();input.clear();client?.controls({},false,true);sound.unlock();sound.volume(cfg.sound);phase='race';lastFrame=0
}
function garage(){
 rememberWreck();closeSheet();sound.quiet();phase='menu';input.clear();$('play').hidden=true;$('garage').hidden=false;
 view.garage();if(cup())setTrack(series.start);
 const test=!!trial&&!scouting();trial=null;resultsView=null;options();
 if(test)lab.inspect(car)
}
window.addEventListener('blur',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
function lapEnd(){
 finished.push(car.lastLap);if(trial)return;
 if(car.lastInterrupted){recorded=[];toast('Lap excluded from personal best');return}
 const key=(solo()?'tt':'race')+courseKey(track);
 if(!rec[key]||car.lastLap<rec[key]){
  rec[key]=car.lastLap;store('records',rec);sessionBest=true;
  if(solo()&&recorded.length>2){replay=cfg.ghost?recorded:null;store('ghost'+courseKey(track),recorded)}
  toast('New best   '+fmt(car.lastLap),2.7)
 }else toast('Lap '+car.completed+'   '+fmt(car.lastLap),2.4);
 recorded=[];
}
function finish(){
 rememberWreck();phase='finish';sound.quiet();input.clear();
 if(trial?.wall){
  const info=trial.wall;
  openSheet('finish',car.dnf?problem(car):'Run complete',
    '<div class="runSummary"><b>'+info.title+'</b><span>'+wreckLabel(car)+'</span></div>'+damageReport(car)+
    '<button id="again" class="go">Run again</button><div class="wallChoices"><button id="changeRun" class="secondary">Change test</button><button id="quit" class="secondary">Inspect car</button></div>');
  click('again',()=>begin(false));click('quit',garage);
  click('changeRun',()=>{garage();wall.show()});return
 }
 if(trial){
  openSheet('finish',car.dnf?'DNF · '+problem(car,true):'Test complete',
   '<p>'+track.name+' · Test drive</p>'+damageReport(car)+
   '<button id="again" class="go">Repeat test</button><button id="quit" class="secondary">Back to crash test</button>');
  click('again',()=>begin(false));click('quit',garage);return
 }
 const next=cup()&&series.round<tracks.length;
 const points=[10,8,6,5,4,3,2,1];
 if(cup())for(let c of race.order)if(!c.dnf)series.scores[c.id]+=points[c.position-1];
 const ranking=cup()?race.order.slice().sort((a,b)=>series.scores[b.id]-series.scores[a.id]||a.position-b.position):race.order;
 const place=ranking.indexOf(car)+1;
 const title=car.dnf?'DNF · '+problem(car,true):solo()?(sessionBest?'New best lap':'Trial complete'):cup()&&!next?'Cup · P'+place:car.position===1?'Victory':'Race finish · P'+car.position;
 openSheet('finish',title,'<p>'+track.name+' · '+(cup()?'Round '+series.round+' of '+tracks.length+' · ':'')+(car.dnf?'Lap '+car.lap:fmt(car.finishTime))+'</p>'+(car.damage>.01?damageReport(car):'')+
  '<div class="resultLine"><span>Best lap</span><b>'+fmt(car.bestLap)+'</b></div>'+
  (solo()?finished.map((v,i)=>'<div class="resultLine"><span>Lap '+(i+1)+'</span><b>'+fmt(v)+'</b></div>').join(''):
   '<table><tr><th>'+(cup()?'Cup':'Pos')+'</th><th>Car</th><th>'+(cup()?'Race':'Gap')+'</th>'+(cup()?'<th>Pts</th>':'')+'</tr>'+
    ranking.map((c,i)=>{const l=liveries[ids[c.id]];return '<tr class="'+(!c.id?'me':'')+'"><td>'+(i+1)+'</td><td>#'+l.number+' '+(!c.id?'You':l.name)+'</td><td>'+(c.dnf?'DNF':cup()?'P'+c.position:c.finishTime?c.position===1?fmt(c.finishTime):'+'+(c.finishTime-race.order[0].finishTime).toFixed(2):car.dnf?'Lap '+c.lap:'+ '+Math.max(1,Math.round(car.s-c.s))+' m')+'</td>'+(cup()?'<td>'+series.scores[c.id]+'</td>':'')+'</tr>'}).join('')+'</table>')+
  '<button id="again" class="go">'+(next?'Next · '+tracks[(cfg.track+1)%tracks.length].name:cup()?'New cup':'Race again')+'</button><button id="quit" class="secondary">Garage</button>');
 if(car.dnf){
  $('again').insertAdjacentHTML('afterend','<button class="secondary" id="walkWreck">Get out · Walk or ride</button>');
  click('walkWreck',exploreWreck)
 }
 click('again',()=>{
  if(cup()){
   view.garage();
   if(next){series.round++;setTrack(cfg.track+1)}else setTrack(series.start);
  }
  begin(!next)
 });click('quit',garage)
}
function lights(){
 if(trial?.wall||scouting()){$('lights').replaceChildren();return}
 const node=$('lights');
 if(race.time>.75){if(node.firstChild)node.replaceChildren();return}
 if(countdown>3){
  write('lights',Math.ceil(countdown));return
 }
 const l=Math.min(3,Math.floor(3-countdown));
 if(l!==lastLight){lastLight=l;sound.beep(l===3);
  node.innerHTML=l===3?'GO!':[0,1,2].map(j=>'<em class="'+(j<=l?'on':'')+'"></em>').join('')}
}
function physics(dt,controls){
 elapsed+=dt;
 const step=1/120;
 while(elapsed>=step){
  elapsed-=step;
  if(countdown>0){
   countdown-=step;
  }else{
   race.step(step,controls);
   if(car.completed>finished.length)lapEnd();
   if(solo()&&!car.interrupted&&!car.rider&&car.started&&!car.finishTime&&recorded.length<12000&&car.lapTime>=recorded.length*.08){
    recorded.push([Math.round((car.s-car.completed*track.length)*100),Math.round(car.d*100),Math.round(car.angle*1000)])
   }
   if(car.finishTime)break
  }
 }

}
function hud(){
 const incident=severe(car)&&!car.rider&&!watching,staged=!!trial?.wall;
 $('hud').classList.toggle('incident',!!incident||staged);
 if(incident||staged){
  write('crashTitle',car.dnf?problem(car):trial.wall.title);
  write('crashDetail',car.wear.hits?wreckLabel(car):trial.wall.mph+' mph · Wall test')
 }
 $('endRun').hidden=!staged||car.wallRun;
 const rank='<span>Pos</span>'+car.position+'<small> / '+ids.length+'</small>';
 if($('rank').innerHTML!==rank)$('rank').innerHTML=rank;
 const lap=scouting()?'<span>Practice</span>C4':'<span>Lap</span>'+car.lap+'<small> / '+race.laps+'</small>';
 if($('lap').innerHTML!==lap)$('lap').innerHTML=lap;
 write('clockValue',car.lapTime?fmt(car.lapTime):'0:00.000');
 const rider=car.rider,subject=rider||car;
 const turn=(cfg.hints||rider)&&!staged?upcoming(track,subject.s,rider?210:Math.max(75,car.speed*3.25)):'';
 $('timing').classList.toggle('turnCue',!!turn);
 write('timing',turn||(scouting()?'TRACK WALK':rider?(car.dnf?'RETIRED':'C4 PARKED'):trial?'TEST DRIVE':'BEST   '+fmt(rec[(solo()?'tt':'race')+courseKey(track)])));
 mapOn($('map'),true);
 const focus=race.cars[watching];
 if(!rider){
 write('speed',Math.round(Math.abs(focus.speed)*2.23694));write('gear',focus.gear<0?'R':focus.gear);
 const rpm=countdown>0?sound.stagedRPM||focus.rpm:focus.rpm;
 $('rev').style.width=clamp01(rpm/6600)*100+'%';$('rev').style.background=rpm>5900?'#f23028':'#fff';
 condition(focus,race.damage,race.manual);
 }
 showTravel(car,scouting(),canExit(car),!watching&&!staged&&countdown<=0&&(!car.dnf||client||!!resultsView),race.manual);
 if(rider)$('repair').hidden=true;
 if(watching){
  $('repair').hidden=true;
  write('watching','Watching #'+liveries[ids[watching]].number+' '+roster[watching].name+' · P'+focus.position)
 }
 let status='';
 if(car.dnf&&!rider)status='DNF · '+problem(car,true);
 else if(car.finishTime)status='Finished · P'+car.position;
 else if(car.serviceTime>0)status=problem(car);
 if(client){
  const waiting=!client.ready||stale;
  write('roomTag',client.code+' · '+(waiting?'Reconnecting':client.ping+' ms'));
  if(!waiting&&(car.dnf||car.finishTime))status+=' · '+Math.ceil(Math.max(0,feed.end-race.time))+'s left';
  if(waiting)status='Connection interrupted';
 }
 $('failure').hidden=!status;write('failure',status);
 let msg=until>race.time?flash:'',warn=false;
 const i=wrap(Math.round((subject.s+Math.max(1,subject.speed)*.38)/race.profile.spacing)%race.profile.n,race.profile.n);
 if(rider){
  if(rider.fall){
   const f=rider.fall;
   if(!canStand(rider)){msg={traffic:'Car hit',wall:'Wall hit',bike:'Clipped wheels',slide:'Lost grip',bail:'Bail'}[f.kind]+' · '+f.mph+' mph';warn=true}
   else msg=''
  }else if(!msg&&rider.slipTime>.08){msg='Sliding';warn=true}
  else if(!msg&&rider.mode==='bike'&&Math.abs(Math.cos(rider.angle)+1)<.65&&rider.speed>2)msg='Wrong way';
  else if(!msg&&rider.offroad)msg='Off track';
  if(!msg&&!rider.fall&&rider.mode==='bike'&&cfg.hints&&rider.speed>race.profile.speeds[i]*.76){msg='Brake';warn=true}
 }else if(!msg&&countdown<=0){
  if(Math.abs(car.angle)>1.65&&Math.abs(car.speed)>1){msg='Wrong way';warn=true}
  else if(car.offroad){msg='Off track';warn=true}
  else if(cfg.hints&&car.speed>race.profile.speeds[i]*1.015){msg='Brake';warn=true}
  else if(race.manual&&car.rpm>6080&&car.gear<6)msg='Shift up';
  else if(!msg&&car.drafting)msg='Drafting';
  else if(!msg&&car.ghost)msg='Rejoining';
 }
 $('message').classList.toggle('warn',warn);write('message',status?'':msg)
}
function clamp01(x){return Math.max(0,Math.min(1,x))}
function ghostFrame(){
 if(car.rider||car.interrupted||!solo()||!replay||!car.started||car.lapTime<.3)return null;
 const t=car.lapTime/.08,index=Math.floor(t);if(index+1>=replay.length)return null;
 const a=replay[index],b=replay[index+1],f=t-index;
 const s=(a[0]*(1-f)+b[0]*f)*.01,d=(a[1]*(1-f)+b[1]*f)*.01;
 if(Math.abs(race.distance(s,car.s))>240||Math.hypot(race.distance(s,car.s),d-car.d)<2.4)return null;
 return {s,d,angle:a[2]*.001}
}
function loop(now){
 const raw=lastFrame?(now-lastFrame)/1000:0;lastFrame=now;
 let dt=Math.min(raw,view.software?.26:.1);input.poll();
 if(phase==='menu')view.showroom(dt);
 else if(phase==='paused'&&feed){
  const frame=feed.sample(now,client.ping);
  if(frame)countdown=frame.countdown;
  if(showing==='pause'&&now>=nextStandings)updatePause()
 }
 else if(phase==='race'){
  const controls=input.read();
  if(client){
   client.controls(controls);
   const frame=feed.sample(now,client.ping,controls);
   countdown=frame.countdown;stale=frame.stale;
   if(car.completed>finished.length)lapEnd();
   if((car.dnf||car.finishTime)&&!car.rider){
    retiredAt??=now;
    if(now-retiredAt>(severe(car)?5950:2900)){
     const follow=race.order.find(c=>!c.finishTime&&!c.dnf&&!roster[c.id].bot);
     if(follow&&follow.id!==watching){watching=follow.id;view.yaw=undefined;$('hud').classList.add('watching')}
    }
   }
  }else{
   if(countdown>0&&raw>.28)countdown=Math.max(.01,countdown-Math.min(1,raw-dt));
   const staged=trial?.wall;
   const slow=(severe(car)&&!car.rider&&car.wreckAge<.9)||car.rider?.fall?.age<.48;
   const cinematic=slow||staged&&car.wallRun;
   const delta=cinematic?Math.min(.135,raw*(slow?.39:.66)):
     (staged||severe(car)?Math.min(raw,.27):dt);
   dt=delta;physics(dt,staged?{}:controls)
  }
  const fall=car.rider?.fall;
  if(fall&&fall.seed!==lastSpill){
   lastSpill=fall.seed;
   if(fall.age<.6){view.impact(.65);input.vibrate(.72)}
  }
  lights();sound.tick(race,controls,dt,watching);
  if(countdown<=0||view.dirty||view.wasBack!==controls.back||view.lastCamera!==activeCamera()){
   view.run(race,dt,activeCamera(),controls.back,ghostFrame(),watching);
   view.dirty=false;view.wasBack=controls.back;view.lastCamera=activeCamera()
  }
  hud();
  if(race.time>.1)view.adaptive(raw);
  if(!client){
   if(car.dnf)retiredAt??=now;
   if(car.finishTime||car.dnf&&!car.rider&&(severe(car)?car.wreckAge>=5.35:now-retiredAt>2900)||
      trial?.wall&&!car.dnf&&race.time>=4.1)finish()
  }
 }
 requestAnimationFrame(loop)
}
boot()

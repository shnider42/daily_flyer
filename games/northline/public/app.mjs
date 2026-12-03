import {CAR_SPECS,createCar,vehicleStats,stepCar,resolveObstacles,resolveCarCollision,drivePath} from './physics.mjs';
import {createCity,createCircuit,renderWorld,drawCar,surfaceAt} from './world.mjs';
import {EVENTS,loadProfile,saveProfile,buyCar,selectCar,buyUpgrade,upgradeCost,completeEvent,isEventUnlocked} from './career.mjs';
import {EngineAudio} from './audio.mjs';
import {cityPathTo as planCityPursuit,lineClear as hasClearSight} from './pursuit.mjs';
import {DrivingInput} from './controls.mjs';
import {makeProgress,updateProgress,rankingProgress,nearestPathIndex,pointBehind} from './race-rules.mjs';
import {OnlineClient} from './online-client.mjs';
import {OnlineUI} from './online-ui.mjs';
import {OnlineDriving,PARKED_INPUT} from './online-driving.mjs';
import {onlineServerURL} from './online-config.mjs';

const $=id=>document.getElementById(id), clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const money=n=>Math.round(n).toLocaleString('en-US');
const formatTime=t=>{t=Math.max(0,t||0);return `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}.${String(Math.floor(t*100)%100).padStart(2,'0')}`;};
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const storage=loadProfile();
const settings=storage.settings;
Object.assign(settings,{...{opacity:.45,moveSize:104,buttonSize:56,rightInset:16,rightLift:28,moveDeadZone:.14,touchSensitivity:.85,handedness:'right',autoThrottle:false,night:false},...settings});
const worlds={city:createCity(),harbor:createCircuit('harbor'),ridge:createCircuit('ridge'),airfield:createCircuit('airfield')};
const canvas=$('game'),ctx=canvas.getContext('2d',{alpha:false}),mini=$('minimap').getContext('2d');
const audio=new EngineAudio();audio.setVolume(settings.volume);
let W=innerWidth,H=innerHeight,DPR=1,screen='home',state='menu',run=null,player=null,currentWorld=worlds.city;
let selectedGarage=storage.selectedCar,garageTab='cars',eventFilter='all',settingsReturn='menu',lastFrame=0,accumulator=0,time=0,hudTimer=0;
let toastTimer=0,shake=0,saveWarning=false,focusedBeforeModal=null,lastSavedDistance=0;
const camera={x:currentWorld.spawn.x,y:currentWorld.spawn.y,zoom:1};
const particles=[],skids=[];
const COLORS=['#e8d9af','#bd6045','#547f99','#7c9e82','#c2b16d','#becbd1'];
const driverNames=['M. Cruz','J. Park','R. Ellis','L. Costa','T. Morgan'];
const demo=createCar(CAR_SPECS[0],currentWorld.spawn.x,currentWorld.spawn.y,currentWorld.spawn.heading);
const input=new DrivingInput({enabled:()=>state==='driving'&&run?.countdown<=0&&(!run.online||onlineClient.connected&&!run.finished),onAction:handleAction,onUnlock:()=>audio.unlock(),getSettings:()=>settings});
let onlineDriving=null,onlineStatus={state:'disconnected',message:'Create a room or join a friend.',attempt:0},onlineResult=null;
const onlineUI=new OnlineUI({cars:CAR_SPECS,onAction:onlineAction,name:settings.onlineName||'Driver',car:settings.onlineCar||storage.selectedCar});
const onlineClient=new OnlineClient({url:onlineServerURL(),onRoom:receiveRoom,onSnapshot:receiveSnapshot,onStatus:receiveOnlineStatus,onError:error=>{toast(error.message);if(!run?.online&&!onlineClient.connected)onlineUI.setStatus({state:'error',message:error.message,attempt:0});},onResults:receiveOnlineResults,onSession:()=>renderOnline()});

function renderOnline(){onlineUI.render({room:onlineClient.room,playerId:onlineClient.id,status:onlineStatus,ping:onlineClient.ping,canResume:!!onlineClient.session});}
function onlineAction(action,data={}){
  if(action==='create'||action==='join'){
    if(!onlineServerURL()){toast('Online service is not configured for this copy yet.');onlineUI.setStatus({state:'error',message:'The online service is not available in this copy. Open the published game and try again.'});return;}
    settings.onlineName=String(data.name||'Driver').slice(0,18);settings.onlineCar=data.car;save();audio.unlock();onlineResult=null;onlineClient[action](data);return;
  }
  if(action==='resume'){onlineClient.resume();return;}
  if(action==='ready')onlineClient.ready(data.ready);
  if(action==='configure')onlineClient.configure(data.options);
  if(action==='car')onlineClient.selectCar(data);
  if(action==='start')onlineClient.start();
  if(action==='lobby'){onlineClient.returnLobby();return;}
  if(action==='leave'){leaveOnline();return;}
  if(action==='copy'){
    const code=onlineClient.room?.code||onlineClient.session?.code;if(!code)return;
    const url=new URL(globalThis.location.href);url.search='';url.hash='';url.searchParams.set('room',code);
    if(globalThis.navigator?.clipboard?.writeText)globalThis.navigator.clipboard.writeText(url.href).then(()=>toast('Room link copied. Send it to your friends.')).catch(()=>toast(`Room ${code} · Share this code with a friend.`));
    else toast(`Room ${code} · Share this code with a friend.`);
  }
}
function receiveRoom(room){
  if(room?.phase==='lobby'&&run?.online){onlineDriving=null;onlineResult=null;navigate('online',true);}
  renderOnline();
  if(run?.online&&state==='paused')updateOnlinePause();
  if(run?.online&&state==='results')configureResultButtons();
}
function receiveOnlineStatus(status){
  const changed=onlineStatus.state!==status.state;onlineStatus=status;renderOnline();
  if(run?.online&&changed){input.reset();input.layout();if(status.state!=='connected'){onlineDriving?.resetPrediction?.();audio.stop();showMessage(status.state==='reconnecting'?'RECONNECTING':'CONNECTION LOST',status.message,90);}else showMessage('CONNECTED','Back in the room.',1.4);}
  if(run?.online&&status.state==='error'&&state==='driving')pause();
  if(run?.online&&state==='paused')updateOnlinePause();
}
function leaveOnline(to='online'){
  onlineClient.leave();onlineDriving=null;onlineResult=null;navigate(to,true);
}
function receiveSnapshot(snapshot){
  const mine=snapshot.cars?.find(c=>c.id===onlineClient.id);if(!mine)return;
  if(!run?.online||run.id!==snapshot.roundId)startOnline(snapshot);
  if(!run?.online||!onlineDriving)return;
  const priorPhase=run.latest?.phase,priorLap=run.progress.laps,priorPenalty=run.penalty||0;
  onlineDriving.ingest(snapshot);player=onlineDriving.player;
  run.latest=snapshot;run.elapsed=snapshot.elapsed;run.countdown=snapshot.countdown;run.progress={...mine.progress};run.position=mine.position;run.penalty=mine.penalty||0;run.playerCount=snapshot.cars.length;run.finished=!!mine.progress?.finished;
  run.finishRemaining=snapshot.finishRemaining;run.racers=onlineDriving.racers;run.traffic=onlineDriving.traffic;
  if(priorPhase==='countdown'&&snapshot.phase==='racing'){showMessage('GO','Race together. Give each other room.',1.1);audio.cue('start');input.layout();}
  if(run.progress.laps>priorLap&&!run.finished){showMessage(`LAP ${run.progress.laps+1}`,'Server checkpoint confirmed',1.5);audio.cue('checkpoint');}
  if(run.penalty>priorPenalty)showMessage('+4 SECONDS','Recovered to the last confirmed checkpoint',1.8);
  if(run.finished&&!run.finishShown){run.finishShown=true;input.reset();showMessage('AT THE FLAG','Waiting for the other drivers to finish.',3);audio.cue('finish');input.layout();}
}
function startOnline(snapshot){
  const mine=snapshot.cars.find(c=>c.id===onlineClient.id);if(!mine)return;
  const mode=snapshot.mode,world=worlds[mode==='cruise'?'city':snapshot.track];if(!world)return;
  input.reset();audio.unlock();particles.length=0;skids.length=0;lastSavedDistance=0;shake=0;
  currentWorld=world;onlineDriving=new OnlineDriving(world,onlineClient.id);onlineDriving.ingest(snapshot);player=onlineDriving.player;
  const event={id:`online-${snapshot.roundId}`,kind:mode==='cruise'?'roam':'race',world:world.id,laps:snapshot.laps,title:mode==='cruise'?'Cruise with friends':`${world.name} · Online`,subtitle:mode==='cruise'?'ONLINE CITY CRUISE':'ONLINE CIRCUIT'};
  run={id:snapshot.roundId,online:true,event,route:world.racePath,elapsed:snapshot.elapsed,countdown:snapshot.countdown,lastCount:4,progress:{...mine.progress},racers:[],traffic:[],police:[],distance:0,phase:'go',collisions:0,position:mine.position,lapTime:0,bestLap:null,lapStart:0,messageTimer:0,resetCooldown:0,lastParticle:0,playerCount:snapshot.cars.length,penalty:mine.penalty||0,latest:snapshot};
  state='driving';$('screens').classList.add('hidden');$('masthead').classList.add('hidden');$('modalLayer').classList.add('hidden');$('hud').classList.remove('hidden');$('shade').classList.add('playing');
  $('hudMode').textContent=`${event.subtitle} · ${onlineClient.room?.code||onlineClient.session?.code||''}`;$('hudTitle').textContent=event.title;$('mapLabel').textContent=world.name.toUpperCase();$('timeLabel').textContent=mode==='cruise'?'DRIVE TIME':'RACE TIME';
  $('positionInfo').classList.toggle('hidden',mode==='cruise');$('lapInfo').classList.toggle('hidden',mode==='cruise');
  camera.x=player.x;camera.y=player.y;camera.zoom=desiredZoom();input.layout();updateHud();
  if(mode==='cruise')showMessage('THE CITY IS YOURS','Names above the cars identify your friends.',3);
}
function updateOnlinePause(){
  if(!run?.online)return;
  const host=onlineClient.room?.hostId===onlineClient.id;
  $('pauseContext').textContent=onlineStatus.state==='connected'?`Room ${onlineClient.room?.code||''} · Your car is parked. The online session keeps running.`:onlineStatus.message;
  $('restartButton').textContent=host?'End drive & return room to lobby':'Waiting for the host';$('restartButton').disabled=!host||!onlineClient.connected;
  $('resumeButton').disabled=!onlineClient.connected;
  if(onlineStatus.state==='error'){$('restartButton').textContent=onlineClient.session?'Reconnect to room':'Find a new room';$('restartButton').disabled=false;}
  $('leaveButton').textContent='Leave online room';
}
function configureResultButtons(){
  const online=!!run?.online,host=onlineClient.room?.hostId===onlineClient.id;
  $('againButton').textContent=online?(host?'Return room to lobby':'Waiting for the host'):'Drive it again';$('againButton').disabled=online&&!host;
  $('resultEvents').textContent=online?'Leave online room':'Event board';$('resultGarage').classList.toggle('hidden',online);
}
function receiveOnlineResults(packet){
  if(!run?.online||packet.roundId!==run.id)return;
  onlineResult=packet;state='results';input.reset();onlineClient.sendInput(PARKED_INPUT);audio.stop();input.layout();
  const mine=packet.results.find(r=>r.id===onlineClient.id),place=mine?.position||0;
  $('resultEyebrow').textContent=`ONLINE RESULTS · ROOM ${onlineClient.room?.code||''}`;
  $('resultHeading').innerHTML=mine?.finished?place===1?'First across<span>.</span>':`${['','1st','2nd','3rd','4th','5th','6th'][place]||place} at the flag<span>.</span>`:'Race complete<span>.</span>';
  $('resultContent').innerHTML=onlineUI.showResults(packet.results,onlineClient.id);configureResultButtons();openModal('resultPanel');
}

function save(){const r=saveProfile(storage);if(!r.ok&&!saveWarning){saveWarning=true;toast(r.message);}updateBank();}
function updateBank(){$('credits').textContent=money(storage.credits);$('soundButton').classList.toggle('muted',settings.volume===0);}
function toast(message){$('toast').textContent=message;$('toast').classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.add('hidden'),3800);}
function selectedSpec(){return CAR_SPECS.find(c=>c.id===storage.selectedCar)||CAR_SPECS[0];}
function carColor(spec){return settings[`paint_${spec.id}`]||spec.color;}

function carArt(spec,large=false){
  const c=carColor(spec),long=spec.kind==='muscle',roadster=spec.kind==='roadster',hatch=spec.kind==='hatch',gt=spec.kind==='gt';
  const roof=roadster?'M119 69 137 42 178 42 201 66':hatch?'M96 71 110 35 178 35 212 69':long?'M113 69 139 41 199 41 234 70':'M103 70 126 38 193 38 228 68';
  const body=long?'M34 70 112 64 234 66 288 71 302 85 298 108 25 108 24 85Z':gt?'M28 85 61 69 105 65 223 65 285 76 301 96 290 110 26 110Z':'M28 77 97 67 227 67 287 77 296 96 287 109 25 109 22 91Z';
  return `<svg viewBox="0 0 320 145" role="img" aria-label="${escapeHTML(spec.name)} side profile"><defs><linearGradient id="paint-${spec.id}-${large}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${c}"/><stop offset="1" stop-color="${c}" stop-opacity=".7"/></linearGradient></defs><ellipse cx="160" cy="123" rx="143" ry="9" fill="#071117" opacity=".45"/><path d="${roof}Z" fill="${c}" stroke="#1a3039" stroke-width="2"/><path d="${body}" fill="url(#paint-${spec.id}-${large})" stroke="#162a33" stroke-width="2"/><path d="${roadster?'M133 65 144 45 177 45 193 65':hatch?'M111 65 119 41 149 41 149 65Z M155 41 175 41 201 65 155 65':'M118 65 132 44 165 44 165 65Z M172 44 190 44 216 65 172 65'}Z" fill="#274653" stroke="#9aaeb0" stroke-width="1"/><path d="M31 84H287M93 107H227" stroke="#f8edce" stroke-opacity=".35" stroke-width="2"/><path d="M106 74v31M220 73v32" stroke="#263d44" stroke-opacity=".65"/><path d="M192 79h12" stroke="#e5e0ca" stroke-width="3"/><rect x="25" y="84" width="9" height="10" rx="2" fill="#bd5f42"/><rect x="280" y="82" width="12" height="9" rx="2" fill="#ede1ae"/><path d="M25 102h26m203 0h35" stroke="#182b32" stroke-width="5"/>${[76,246].map(x=>`<circle cx="${x}" cy="108" r="22" fill="#101a20"/><circle cx="${x}" cy="108" r="14" fill="#9aa9aa"/><circle cx="${x}" cy="108" r="10" fill="#3d535d"/><circle cx="${x}" cy="108" r="4" fill="#d2d7cf"/>${[0,1,2,3,4].map(i=>`<path d="M${x+Math.cos(i*1.256)*5} ${108+Math.sin(i*1.256)*5} L${x+Math.cos(i*1.256)*12} ${108+Math.sin(i*1.256)*12}" stroke="#bac4bf" stroke-width="2"/>`).join('')}`).join('')}${spec.kind==='rally'||gt?'<path d="M30 67h52v5H30z" fill="#253e46"/>':''}</svg>`;
}

function renderHome(){const spec=selectedSpec();$('homeCarArt').innerHTML=carArt(spec);$('homeCarName').textContent=spec.name;$('homeCarDetail').textContent=`${spec.year} · ${spec.drive} · ${vehicleStats(spec,storage.upgrades[spec.id]).power} hp`;demo.spec=spec;demo.color=carColor(spec);demo.stats=vehicleStats(spec,storage.upgrades[spec.id],storage.tuning[spec.id]);updateBank();}
function routeArt(world){const path=world.racePath;const minX=Math.min(...path.map(p=>p.x)),maxX=Math.max(...path.map(p=>p.x)),minY=Math.min(...path.map(p=>p.y)),maxY=Math.max(...path.map(p=>p.y));const scale=Math.min(240/(maxX-minX),100/(maxY-minY));const points=path.map(p=>`${12+(p.x-minX)*scale},${12+(p.y-minY)*scale}`).join(' ');return `<svg viewBox="0 0 265 125" aria-hidden="true"><polyline points="${points} ${points.split(' ')[0]}" fill="none" stroke="#9eacaa" stroke-width="12" stroke-linejoin="round"/><polyline points="${points} ${points.split(' ')[0]}" fill="none" stroke="#22353e" stroke-width="7" stroke-linejoin="round"/><circle cx="${12+(path[0].x-minX)*scale}" cy="${12+(path[0].y-minY)*scale}" r="5" fill="#f1ce68"/></svg>`;}
function renderEvents(){
  $('eventGrid').innerHTML=EVENTS.filter(e=>eventFilter==='all'||(eventFilter==='city'&&e.world==='city')||e.kind===eventFilter).map(e=>{
    const unlocked=isEventUnlocked(storage,e),record=storage.records[e.id],world=worlds[e.world];
    const info=e.kind==='race'?`${e.laps} LAPS · 6 DRIVERS`:e.kind==='license'?`BRONZE ${e.bronzeTime}s`:e.kind==='delivery'?`${e.timeLimit}s LIMIT`:e.kind==='getaway'?'ESCAPE THE PURSUIT':'NO TIMER · NO PRESSURE';
    return `<button class="event-card" data-event="${e.id}" ${unlocked?'':'aria-disabled="true"'}><div class="event-art">${routeArt(world)}<span class="event-type">${e.subtitle}</span><strong>${e.world==='city'?'THE STREETS':e.world.toUpperCase()}</strong>${record?.bestMedal?`<span class="record-badge">${record.bestMedal.toUpperCase()} LICENSE</span>`:record?.bestTime?`<span class="record-badge">PB ${formatTime(record.bestTime)}</span>`:''}</div><div class="event-body"><h3>${e.title}</h3><p>${e.description}</p><div class="event-meta"><span>${unlocked?info:`EARN ${e.licenseRequired.replace('license-','').toUpperCase()} LICENSE`}</span><strong>${e.reward?`CR ${money(e.reward)}`:'FREE DRIVE'}</strong></div></div></button>`;
  }).join('');
}
function renderGarage(){
  const spec=CAR_SPECS.find(c=>c.id===selectedGarage)||selectedSpec(),owned=storage.owned.includes(spec.id),upgrades=storage.upgrades[spec.id]||{},stats=vehicleStats(spec,upgrades,storage.tuning[spec.id]);
  $('garageCount').textContent=`${storage.owned.length} / ${CAR_SPECS.length} cars owned`;
  $('garageHero').innerHTML=`<div class="garage-visual"><span>${owned?'IN YOUR COLLECTION':'THE CLASSIFIEDS'} / ${spec.year}</span>${carArt(spec,true)}</div><div class="garage-description"><h3>${spec.name}</h3><span class="car-tag">${spec.drive}</span><span class="car-tag">${spec.class.toUpperCase()}</span><p class="description">${spec.description}</p><div class="specs"><div><strong>${stats.power}</strong><small>HORSEPOWER</small></div><div><strong>${money(stats.mass)}</strong><small>WEIGHT · KG</small></div><div><strong>${Math.round(stats.topSpeed*.32)}</strong><small>RATED KM/H</small></div></div><div class="garage-actions">${owned?spec.id===storage.selectedCar?'<span class="selected-label">● SELECTED FOR YOUR NEXT DRIVE</span>':`<button class="button primary" data-select-car="${spec.id}">Drive this car</button>`:`<button class="button primary" data-buy-car="${spec.id}" ${storage.credits<spec.price?'disabled':''}>Buy · CR ${money(spec.price)}</button><span class="setting-help">${storage.credits<spec.price?`CR ${money(spec.price-storage.credits)} to go`:''}</span>`}</div>${owned?`<div class="swatches" role="group" aria-label="Paint color">${['#e9d6a8','#c25338','#587e9f','#5b8273','#d7bb58','#d4e0d8','#3e4654'].map(c=>`<button class="swatch ${carColor(spec)===c?'selected':''}" data-paint="${c}" style="background:${c}" aria-label="Paint ${c}" title="Change paint"></button>`).join('')}</div>`:''}</div>`;
  document.querySelectorAll('[data-garage-tab]').forEach(b=>b.classList.toggle('active',b.dataset.garageTab===garageTab));
  if(garageTab==='cars')$('garageContent').innerHTML=`<div class="car-grid">${CAR_SPECS.map(c=>`<button class="car-card ${selectedGarage===c.id?'selected':''}" data-car="${c.id}"><span>${c.year} / ${c.drive}</span>${carArt(c)}<strong>${c.name}</strong><small>${storage.owned.includes(c.id)?c.id===storage.selectedCar?'Selected car':'Owned':`CR ${money(c.price)}`}</small></button>`).join('')}</div>`;
  if(garageTab==='upgrades'){
    const types=[['engine','Engine','More power and stronger acceleration.'],['tires','Tires','More grip when you ask the car to turn.'],['brakes','Brakes','Later braking, shorter stopping distance.'],['weight','Weight','Less mass to accelerate, stop, and turn.']];
    $('garageContent').innerHTML=`${owned?'':'<p class="setting-help">Buy this car to fit parts. Select a car you own to use the workshop.</p>'}<div class="workshop-grid">${types.map(([type,name,desc])=>{const level=upgrades[type]||0,cost=upgradeCost(storage,spec.id,type);return `<article class="upgrade"><h3>${name}</h3><p>${desc}</p><div class="upgrade-level" aria-label="Stage ${level} of 3">${[1,2,3].map(n=>`<i class="${level>=n?'on':''}"></i>`).join('')}</div><button class="button secondary" data-upgrade="${type}" ${!owned||cost===null||storage.credits<cost?'disabled':''}>${level===3?'Fully upgraded':cost!==null?`Stage ${level+1} · CR ${money(cost)}`:'Purchase car first'}</button></article>`;}).join('')}</div>`;
  }
  if(garageTab==='tuning'){
    const tune=storage.tuning[spec.id]||{balance:0,gearing:1};
    $('garageContent').innerHTML=owned?`<div class="tuning-panel"><p>Tuning is free. Change one thing, drive a lap, and feel what it does.</p><div class="setting-row"><label for="tuneBalance">Handling balance · stable to playful</label><output id="balanceValue">${tune.balance===0?'Neutral':tune.balance<0?'Stable':'Playful'}</output><input type="range" id="tuneBalance" data-tune="balance" min="-1" max="1" step=".1" value="${tune.balance}"></div><div class="setting-row"><label for="tuneGearing">Gearing · acceleration to top speed</label><output id="gearingValue">${tune.gearing.toFixed(2)}</output><input type="range" id="tuneGearing" data-tune="gearing" min=".8" max="1.2" step=".02" value="${tune.gearing}"></div><p>Short gearing helps tight streets. Long gearing gives the engine room on the airfield straights. A playful balance rotates more easily; a stable balance settles the car.</p><button class="button secondary" id="resetTune">Restore factory tune</button></div>`:'<p class="setting-help">Choose a car you own to adjust its setup.</p>';
  }
}

function navigate(to,keepRoom=false){
  if(!keepRoom&&(onlineClient.room||onlineClient.connected||['connecting','reconnecting'].includes(onlineStatus.state))){onlineClient.leave();onlineDriving=null;onlineResult=null;}
  input.reset();audio.stop();if(run&&!run.online&&state!=='menu'){storage.stats.distance+=run.distance-lastSavedDistance;lastSavedDistance=run.distance;save();}
  run=null;player=null;currentWorld=worlds.city;state='menu';screen=to;
  $('modalLayer').classList.add('hidden');$('hud').classList.add('hidden');$('masthead').classList.remove('hidden');$('screens').classList.remove('hidden');$('shade').classList.remove('playing');
  document.querySelectorAll('.screen').forEach(el=>el.classList.toggle('active',el.id===to));document.querySelectorAll('[data-nav]').forEach(b=>b.classList.toggle('active',b.dataset.nav===to));
  if(to==='home')renderHome();if(to==='events')renderEvents();if(to==='garage')renderGarage();if(to==='online')renderOnline();input.layout();
}

function startEvent(id){
  const event=EVENTS.find(e=>e.id===id);if(!event)return;
  if(!isEventUnlocked(storage,event)){toast(`Earn your ${event.licenseRequired.replace('license-','').toUpperCase()} license in Driving School to enter.`);return;}
  if(onlineClient.room||onlineClient.connected){onlineClient.leave();onlineDriving=null;}
  input.reset();audio.unlock();audio.setVolume(settings.volume);particles.length=0;skids.length=0;lastSavedDistance=0;shake=0;
  currentWorld=worlds[event.world];const world=currentWorld;
  const route=event.kind==='delivery'?world.jobRoutes[event.routeIndex||0].points:world.racePath;
  const s=event.kind==='roam'?{x:1100,y:1980,heading:0}:event.kind==='delivery'?{...route[0],heading:Math.atan2(route[1].y-route[0].y,route[1].x-route[0].x)}:world.spawn;
  const spec=selectedSpec();player=createCar(spec,s.x,s.y,s.heading,storage.upgrades[spec.id],storage.tuning[spec.id]);player.color=carColor(spec);
  run={id:globalThis.crypto?.randomUUID?.()||`run-${Date.now()}-${Math.random()}`,event,route,elapsed:0,countdown:event.kind==='roam'?0:3.3,lastCount:4,progress:makeProgress(route,event.kind!=='delivery'),racers:[],traffic:[],police:[],distance:0,phase:'go',collisions:0,position:event.kind==='race'?6:1,lapTime:0,bestLap:null,lapStart:0,messageTimer:0,escape:0,bust:0,heat:0,resetCooldown:0,lastParticle:0};
  if(event.kind==='race'){
    // Place the starting grid along the actual circuit, including its bends.
    const grid=pointBehind(route,150);player.x=grid.x;player.y=grid.y;player.heading=grid.heading;
    for(let i=0;i<5;i++){
      const gp=pointBehind(route,20+i*26),aiSpec=CAR_SPECS[event.world==='harbor'?i%2:event.world==='ridge'?[0,1,3,1,4][i]:[3,4,5,1,3][i]];
      const rival=createCar(aiSpec,gp.x-Math.sin(gp.heading)*(i%2?24:-24),gp.y+Math.cos(gp.heading)*(i%2?24:-24),gp.heading);
      rival.color=COLORS[(i+1)%COLORS.length];rival.aiTarget=0;rival.driver=driverNames[i];rival.progress=makeProgress(route);rival.pace=[.92,.9,.88,.86,.84][i];rival.lane=(i%2?1:-1)*(16+i*2);run.racers.push(rival);
    }
  }
  if(world.id==='city'){
    for(let i=0;i<12;i++){
      const path=world.trafficRoutes[i%world.trafficRoutes.length],index=Math.floor((i*.233%1)*path.length),p=path[index],next=path[(index+1)%path.length],heading=Math.atan2(next.y-p.y,next.x-p.x);
      const c=createCar(CAR_SPECS[i%3],p.x-Math.sin(heading)*26,p.y+Math.cos(heading)*26,heading);c.color=COLORS[i%COLORS.length];c.path=path;c.aiTarget=(index+1)%path.length;c.cruise=105+(i%4)*18;run.traffic.push(c);
    }
    if(event.kind==='getaway'){
      for(let i=0;i<2;i++){const gp=pointBehind(world.racePath,240+i*140),c=createCar(CAR_SPECS[3],gp.x,gp.y,gp.heading);c.police=true;c.color='#d5ddd8';c.path=world.racePath;c.aiTarget=gp.index??0;c.repath=0;run.police.push(c);}run.heat=1;
    }
  }
  state='driving';$('screens').classList.add('hidden');$('masthead').classList.add('hidden');$('modalLayer').classList.add('hidden');$('hud').classList.remove('hidden');$('shade').classList.add('playing');
  $('hudMode').textContent=event.subtitle;$('hudTitle').textContent=event.kind==='roam'?world.name:event.title;$('hudObjective').textContent=objective();$('mapLabel').textContent=world.name.toUpperCase();
  $('positionInfo').classList.toggle('hidden',event.kind!=='race');$('lapInfo').classList.toggle('hidden',!['race','license'].includes(event.kind));
  $('timeLabel').textContent=event.timeLimit?'TIME LEFT':event.kind==='roam'?'DRIVE TIME':'RACE TIME';
  camera.x=player.x;camera.y=player.y;camera.zoom=desiredZoom();input.layout();updateHud();
  if(event.kind==='roam')showMessage('YOUR CITY',input.touch?'Steer on the left. B for gas. A brakes and reverses.':'WASD or arrows to drive. Space to slide. Esc for events.',3.3);
}

function objective(){if(!run)return '';const e=run.event;
  if(run.online){
    if(onlineStatus.state!=='connected')return onlineStatus.message;
    if(run.finished)return `Finished · Other drivers have ${Math.max(0,Math.ceil(run.finishRemaining||0))}s to reach the flag.`;
    const ping=Number.isFinite(onlineClient.ping)?`${Math.round(onlineClient.ping)}ms · `:'';
    return `${ping}${e.kind==='roam'?`${run.playerCount} ${run.playerCount===1?'driver':'drivers'} in the city · Pause for room controls`:`${run.playerCount} drivers · Ordered checkpoints${run.penalty?` · +${run.penalty}s recovery penalty`:''}`}`;
  }
  if(e.kind==='roam')return 'Explore the harbor. Pause to find events or visit your garage.';
  if(e.kind==='delivery'){const total=Math.ceil(run.route.length/8);return `Follow the amber route · Checkpoint ${Math.min(total,Math.floor(run.progress.passed/8)+1)} / ${total}`;}
  if(e.kind==='getaway')return run.elapsed<(e.targetTime||45)?`Keep moving · Break contact after ${Math.ceil((e.targetTime||45)-run.elapsed)}s`:`Lose sight of the patrols · Clear for ${Math.floor(run.escape)} / 6s`;
  if(e.kind==='license')return `One timed lap · Bronze ${e.bronzeTime}s / Silver ${e.silverTime}s / Gold ${e.goldTime}s`;
  return 'Follow the circuit in order. All six cars run the same course.';
}
function showMessage(main,sub='',duration=2){$('centerMessage').innerHTML=`${escapeHTML(main)}${sub?`<small>${escapeHTML(sub)}</small>`:''}`;if(run)run.messageTimer=duration;}

function recover(){
  if(!run||!player||run.resetCooldown>0)return;
  if(run.online){if(!onlineClient.connected||run.finished)return;input.reset();onlineDriving?.resetPrediction();onlineClient.sendInput(PARKED_INPUT);onlineClient.recover();run.resetCooldown=2;return;}
  const path=run.route,loop=run.event.kind!=='delivery',index=run.event.kind==='roam'||run.event.kind==='getaway'?nearestPathIndex(path,player.x,player.y):(run.progress.target-1+path.length)%path.length;
  const p=path[index],next=path[(index+1)%path.length]||p;player.x=p.x;player.y=p.y;player.heading=Math.atan2(next.y-p.y,next.x-p.x);player.vx=0;player.vy=0;player.speed=0;player.yawRate=0;player.aiTarget=(index+1)%path.length;input.reset();run.resetCooldown=2;
  if(run.event.kind!=='roam'){run.elapsed+=4;showMessage('+4 SECONDS','Recovered to the route',1.4);}else showMessage('BACK ON THE ROAD','',1.2);
}
function handleAction(action){
  if(action==='pause'){if(!$('settingsPanel').classList.contains('hidden')&&!$('modalLayer').classList.contains('hidden')){closeSettings();return;}if(state==='driving')pause();else if(state==='paused')resume();return;}
  if(state!=='driving')return;
  if(action==='reset')recover();if(action==='camera'){settings.cameraZoom=settings.cameraZoom<1.05?1.25:settings.cameraZoom<1.35?1.5:.85;save();toast(`Camera ${Math.round(settings.cameraZoom*100)}%`);}
}
function openModal(id){focusedBeforeModal=document.activeElement;$('modalLayer').classList.remove('hidden');for(const el of $('modalLayer').children)el.classList.toggle('hidden',el.id!==id);queueMicrotask(()=>$(`${id}`).querySelector('button,input,select')?.focus());}
function pause(){if(state!=='driving')return;state='paused';input.reset();if(run?.online)onlineClient.sendInput(PARKED_INPUT);audio.stop();input.layout();$('resumeButton').disabled=false;$('restartButton').disabled=false;$('restartButton').textContent='Restart event';$('leaveButton').textContent='Return to event board';$('pauseContext').textContent=`${run.event.title} · ${formatTime(run.elapsed)}`;if(run.online)updateOnlinePause();openModal('pausePanel');save();}
function resume(){if(!run)return;state='driving';input.reset();$('modalLayer').classList.add('hidden');audio.unlock();input.layout();focusedBeforeModal?.blur();}
function openSettings(){
  settingsReturn=state;if(state==='driving'){state='paused';settingsReturn='paused';}input.reset();if(run?.online)onlineClient.sendInput(PARKED_INPUT);audio.stop();renderSettings();openModal('settingsPanel');input.layout();
}
function closeSettings(){save();if(run){state='paused';if(run.online)updateOnlinePause();openModal('pausePanel');}else{$('modalLayer').classList.add('hidden');state='menu';focusedBeforeModal?.focus();}input.layout();}

function slider(key,label,min,max,step,format='percent'){const v=settings[key];return `<div class="setting-row"><label for="setting-${key}">${label}</label><output id="value-${key}">${settingLabel(key,v,format)}</output><input id="setting-${key}" data-setting="${key}" data-format="${format}" type="range" min="${min}" max="${max}" step="${step}" value="${v}"></div>`;}
function settingLabel(key,v,format='percent'){return format==='pixels'?`${Math.round(v)} px`:format==='number'?Number(v).toFixed(2):`${Math.round(v*100)}%`;}
function toggle(key,label){return `<div class="setting-row"><label for="setting-${key}">${label}</label><input type="checkbox" id="setting-${key}" data-setting="${key}" ${settings[key]?'checked':''}></div>`;}
function selectSetting(key,label,options){return `<div class="setting-row"><label for="setting-${key}">${label}</label><select id="setting-${key}" data-setting="${key}">${options.map(([v,n])=>`<option value="${v}" ${settings[key]===v?'selected':''}>${n}</option>`).join('')}</select></div>`;}
function renderSettings(){
  $('settingsContent').innerHTML=`<div class="settings-section"><h3>Driving & display</h3>${toggle('automatic','Automatic gears (keyboard)')}${toggle('racingLine','Show route / racing line')}${toggle('night','Night driving')}${selectSetting('units','Speed units',[['kmh','Kilometers / hour'],['mph','Miles / hour']])}${slider('cameraZoom','Camera zoom',.65,1.6,.05)}${slider('hudOpacity','HUD opacity',.2,1,.05)}${slider('cameraShake','Impact shake',0,1,.05)}${selectSetting('graphics','Scenery detail',[['high','Full'],['low','Reduced']])}</div><div class="settings-section"><h3>Touch controls</h3>${selectSetting('touchMode','Show touch controls',[['auto','Automatic'],['on','Always'],['off','Off']])}${slider('opacity','Control opacity',.1,1,.05)}${slider('moveSize','Steering stick size',84,160,4,'pixels')}${slider('buttonSize','Action button size',44,80,2,'pixels')}${slider('rightInset','Distance from edge',0,64,4,'pixels')}${slider('rightLift','Control lift',8,120,4,'pixels')}${slider('moveDeadZone','Steering dead zone',.04,.4,.02)}${slider('touchSensitivity','Steering sensitivity',.2,2,.05)}${selectSetting('handedness','Steering side',[['right','Left stick / right pedals'],['left','Right stick / left pedals']])}${toggle('autoThrottle','Automatic throttle on touch')}<p class="setting-help">Touch driving uses automatic gears. Y at the top recovers the car. X is the handbrake, B is gas, and A brakes then reverses. Controls brighten while held. Larger layouts fit to your screen.</p><button class="button secondary" id="resetTouch">Reset touch controls</button></div><div class="settings-section"><h3>Sound</h3>${slider('volume','Engine & effects volume',0,1,.05)}<p class="setting-help">Engine tone follows the car and RPM. Tires, impacts, and event cues have their own sounds.</p></div><div class="settings-section"><h3>Keyboard</h3><table class="controls-table"><tr><td>Steer / accelerate / brake</td><td>WASD or arrows</td></tr><tr><td>Handbrake</td><td>Space</td></tr><tr><td>Manual upshift / downshift</td><td>E / Q</td></tr><tr><td>Recover car (+4s in events)</td><td>R</td></tr><tr><td>Cycle camera distance</td><td>C</td></tr><tr><td>Pause</td><td>Esc / P</td></tr></table><p class="setting-help">Hold brake after stopping to reverse. Lift the throttle before a sharp turn; use the handbrake briefly to rotate.</p></div><div class="settings-section"><h3>Your progress</h3><p class="setting-help">Garage, credits, licenses, and settings save in this browser. ${storage.stats.races} races · ${storage.stats.wins} wins · ${money(storage.stats.earnings)} credits earned.</p><button class="button secondary" id="exportSave">Export garage save</button><label class="button secondary import-label" for="importSave" style="display:inline-block;margin-top:10px;cursor:pointer">Import garage save</label><input type="file" id="importSave" accept="application/json,.json" class="hidden"></div>`;
}

function finish(finished,reason=''){
  if(!run||state!=='driving')return;state='results';input.reset();audio.stop();input.layout();
  configureResultButtons();
  const result=completeEvent(storage,run.event,{runId:run.id,finished,position:run.position,time:Math.max(.01,run.elapsed),damage:player.damage,clean:run.collisions===0});
  storage.stats.distance+=run.distance-lastSavedDistance;lastSavedDistance=run.distance;save();audio.cue(finished?'finish':'collision');
  $('resultEyebrow').textContent=run.event.subtitle;
  $('resultHeading').innerHTML=!finished?'Another run<span>?</span>':run.event.kind==='race'?run.position===1?'First across<span>.</span>':`${['','1st','2nd','3rd','4th','5th','6th'][run.position]} at the flag<span>.</span>`:run.event.kind==='license'?result.medal?`${result.medal[0].toUpperCase()+result.medal.slice(1)} earned<span>.</span>`:'A lap to build on<span>.</span>':'Job done<span>.</span>';
  $('resultContent').innerHTML=`${result.medal?`<span class="medal">${result.medal.toUpperCase()} · ${run.event.id.replace('license-','').toUpperCase()} LICENSE</span>`:''}<div class="result-stats"><div><strong>${formatTime(run.elapsed)}</strong><small>TOTAL TIME</small></div><div><strong class="reward">+ ${money(result.reward||0)}</strong><small>CREDITS EARNED</small></div><div><strong>${Math.round(player.damage)}%</strong><small>BODY DAMAGE</small></div><div><strong>${run.bestLap?formatTime(run.bestLap):run.collisions===0?'CLEAN':'FINISHED'}</strong><small>${run.bestLap?'BEST LAP':'DRIVING'}</small></div></div><p class="result-detail">${escapeHTML(reason||result.message)}${result.personalBest?' A new personal best.':''}${run.collisions===0&&player.damage<5&&finished&&run.event.kind!=='license'?' Clean driving bonus included.':''}</p>`;
  openModal('resultPanel');
}

function advanceRun(dt){
  if(run.countdown>0){run.countdown-=dt;const count=Math.ceil(run.countdown);if(count!==run.lastCount){run.lastCount=count;if(count>0){showMessage(String(count),run.event.kind==='race'?'Hold your line. Find your opening.':'Ready when the lights go out.',1);audio.cue('countdown');}else{showMessage('GO','',.9);audio.cue('start');}}return;}
  run.elapsed+=dt;run.messageTimer-=dt;run.resetCooldown=Math.max(0,run.resetCooldown-dt);if(run.messageTimer<=0)$('centerMessage').textContent='';
  if(run.event.timeLimit&&run.elapsed>=run.event.timeLimit){finish(false,run.event.kind==='getaway'?'The window closed. Create more distance before the clock runs out.':'Time ran out. Try a calmer entry and a faster exit from each corner.');return;}
  const control=input.read(),oldX=player.x,oldY=player.y;
  if(input.touch)control.automatic=true;
  player.automatic=control.automatic;
  stepCar(player,control,dt,surfaceAt(currentWorld,player.x,player.y));run.distance+=Math.hypot(player.x-oldX,player.y-oldY)*.32/3600;
  const impact=resolveObstacles(player,currentWorld.obstacles,currentWorld);if(impact>65)hit(impact);
  for(const rival of run.racers){
    const ai=drivePath(rival,run.route,{targetSpeed:Math.min(rival.stats.topSpeed*.83,player.stats.topSpeed*rival.pace),laneOffset:rival.lane});
    stepCar(rival,ai,dt,surfaceAt(currentWorld,rival.x,rival.y));resolveObstacles(rival,currentWorld.obstacles,currentWorld);
    updateProgress(rival.progress,rival,run.route,{radius:currentWorld.trackWidth*.48,laps:run.event.laps});
    if(rival.progress.finished&&!rival.finishedAt)rival.finishedAt=run.elapsed;
    const impact=resolveCarCollision(player,rival);if(impact>60)hit(impact);
  }
  for(let i=0;i<run.racers.length;i++)for(let j=i+1;j<run.racers.length;j++)resolveCarCollision(run.racers[i],run.racers[j]);
  for(const car of run.traffic){
    let targetSpeed=car.cruise;
    for(const other of [player,...run.traffic])if(car!==other){const dx=other.x-car.x,dy=other.y-car.y,forward=dx*Math.cos(car.heading)+dy*Math.sin(car.heading),side=Math.abs(-dx*Math.sin(car.heading)+dy*Math.cos(car.heading));if(forward>0&&forward<90&&side<30)targetSpeed=forward<40?0:Math.min(targetSpeed,65);}
    stepCar(car,drivePath(car,car.path,{targetSpeed,laneOffset:26}),dt,surfaceAt(currentWorld,car.x,car.y));resolveObstacles(car,currentWorld.obstacles,currentWorld);const impact=resolveCarCollision(player,car);if(impact>60)hit(impact);
  }
  if(run.event.kind==='getaway'){updatePursuit(dt);if(state!=='driving')return;}
  if(['race','license','delivery'].includes(run.event.kind)){
    const priorLap=run.progress.laps,prior=run.progress.passed;
    const result=updateProgress(run.progress,player,run.route,{loop:run.event.kind!=='delivery',radius:run.event.kind==='delivery'?72:currentWorld.trackWidth*.48,laps:run.event.laps||1});
    if(run.progress.laps>priorLap){const lapTime=run.elapsed-run.lapStart;run.bestLap=run.bestLap?Math.min(run.bestLap,lapTime):lapTime;run.lapStart=run.elapsed;if(!run.progress.finished)showMessage(`LAP ${run.progress.laps+1}`,`${formatTime(lapTime)} · ${run.event.laps-run.progress.laps} to go`,1.8);audio.cue('checkpoint');}
    if(run.event.kind==='delivery'&&Math.floor(run.progress.passed/8)>Math.floor(prior/8))audio.cue('checkpoint');
    if(run.event.kind==='race'){
      const score=rankingProgress(run.progress,player,run.route);run.position=1+run.racers.filter(c=>c.finishedAt||rankingProgress(c.progress,c,run.route)>score).length;
    }
    if(run.progress.finished){finish(true);return;}
  }
  if(player.skidding&&Math.abs(player.speed)>50){
    const back=-player.length*.28,side=player.width*.36;for(const s of [-1,1])skids.push({x:player.x+Math.cos(player.heading)*back-Math.sin(player.heading)*side,y:player.y+Math.sin(player.heading)*back+Math.cos(player.heading)*side,a:player.heading,age:0});
    if(time-run.lastParticle>.04){particles.push({x:player.x-Math.cos(player.heading)*18,y:player.y-Math.sin(player.heading)*18,vx:-player.vx*.12+(Math.random()-.5)*15,vy:-player.vy*.12+(Math.random()-.5)*15,life:.6,max:.6,size:4,color:'#cad0bd'});run.lastParticle=time;}
  }
  if(skids.length>1400)skids.splice(0,skids.length-1400);
  audio.update(player,dt);
}

function advanceOnline(dt){
  if(!onlineDriving||!run?.online)return;
  const driving=state==='driving'&&onlineClient.connected&&run.countdown<=0&&!run.finished;
  const control=driving?{...input.read(),automatic:true}:PARKED_INPUT;
  const seq=['countdown','racing'].includes(run.latest?.phase)?onlineClient.sendInput(control):null;
  onlineDriving.advance(control,dt,seq,{predict:onlineClient.connected});
  player=onlineDriving.player;run.racers=onlineDriving.racers;run.traffic=onlineDriving.traffic;
  if(onlineClient.connected&&run.latest?.phase==='racing')run.elapsed+=dt;
  run.resetCooldown=Math.max(0,run.resetCooldown-dt);run.messageTimer-=dt;
  if(run.messageTimer<=0)$('centerMessage').textContent='';
  if(run.latest?.phase==='countdown'&&onlineClient.connected){
    run.countdown=Math.max(0,run.countdown-dt);const count=Math.max(1,Math.ceil(run.countdown));
    if(count!==run.lastCount){run.lastCount=count;showMessage(String(count),'The whole room starts together.',1.2);audio.cue('countdown');}
  }
  if(driving){
    if(player.skidding&&Math.abs(player.speed)>50){
      const back=-player.length*.28,side=player.width*.36;for(const s of [-1,1])skids.push({x:player.x+Math.cos(player.heading)*back-Math.sin(player.heading)*side,y:player.y+Math.sin(player.heading)*back+Math.cos(player.heading)*side,a:player.heading,age:0});
      if(skids.length>1400)skids.splice(0,skids.length-1400);
    }
    audio.update(player,dt);
  }
}

function hit(impact){if(time-(run.lastHit||0)<.28)return;run.lastHit=time;run.collisions++;shake=Math.min(10,impact*.02)*settings.cameraShake;audio.cue('collision');for(let i=0;i<7;i++)particles.push({x:player.x,y:player.y,vx:(Math.random()-.5)*160,vy:(Math.random()-.5)*160,life:.3,max:.3,size:2,color:'#edc77d'});}
function updatePursuit(dt){
  const streets=currentWorld.trafficRoutes;
  let closest=Infinity;
  for(const cop of run.police){
    cop.repath-=dt;const distance=Math.hypot(cop.x-player.x,cop.y-player.y);closest=Math.min(closest,distance);
    // Replan along connected road segments; no direct steering through buildings.
    if(cop.repath<=0){cop.path=cityPathTo(cop,player);cop.aiTarget=1;cop.aiFinished=false;cop.repath=1.4;}
    let ai=drivePath(cop,cop.path,{targetSpeed:Math.min(260,player.stats.topSpeed*.7),laneOffset:-12,loop:false});
    if(distance<180&&lineClear(cop,player)){const diff=Math.atan2(Math.sin(Math.atan2(player.y-cop.y,player.x-cop.x)-cop.heading),Math.cos(Math.atan2(player.y-cop.y,player.x-cop.x)-cop.heading));ai={throttle:1,brake:0,steer:clamp(diff*2.5,-1,1)};}
    stepCar(cop,ai,dt,surfaceAt(currentWorld,cop.x,cop.y));resolveObstacles(cop,currentWorld.obstacles,currentWorld);const impact=resolveCarCollision(cop,player);if(impact>65)hit(impact);
  }
  const sight=run.police.some(c=>Math.hypot(c.x-player.x,c.y-player.y)<420&&lineClear(c,player));
  run.heat=sight?Math.min(1,run.heat+dt*.6):Math.max(0,run.heat-dt*.15);
  run.escape=!sight&&run.elapsed>=(run.event.targetTime||45)?run.escape+dt:0;
  run.bust=closest<62&&Math.abs(player.speed)<25?run.bust+dt:Math.max(0,run.bust-dt*2);
  if(run.bust>3.5){finish(false,'Boxed in. Keep the car moving and use side streets to break contact.');return;}
  if(run.escape>=6){finish(true,'You broke contact and kept the delivery crew out of trouble.');}
}
function lineClear(a,b){return hasClearSight(currentWorld,a,b);}
function cityPathTo(from,to){return planCityPursuit(currentWorld,from,to);}

function desiredZoom(){const base=input.touch?(W>H?1.03:.87):1.3;return base*settings.cameraZoom;}
function updateCamera(dt){
  const focus=player||demo,speed=player?Math.hypot(player.vx,player.vy):150;
  const targetZoom=player?desiredZoom()*(1-Math.min(speed/900,.18)):.94;
  camera.zoom+=(targetZoom-camera.zoom)*(1-Math.exp(-2.5*dt));
  let tx=focus.x+(player?player.vx*.32:-W*.16/camera.zoom),ty=focus.y+(player?player.vy*.32:0);
  const viewW=W/camera.zoom,viewH=H/camera.zoom;tx=clamp(tx,viewW*.22,currentWorld.width-viewW*.22);ty=clamp(ty,viewH*.22,currentWorld.height-viewH*.22);
  camera.x+=(tx-camera.x)*(1-Math.exp(-5*dt));camera.y+=(ty-camera.y)*(1-Math.exp(-5*dt));
}
function render(dt){
  updateCamera(dt);ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle='#172a33';ctx.fillRect(0,0,W,H);ctx.save();
  const sx=shake?(Math.random()-.5)*shake:0,sy=shake?(Math.random()-.5)*shake:0;shake*=.86;
  ctx.translate(W*.5+sx,H*.5+sy);ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);
  const view={x:camera.x-W/(2*camera.zoom),y:camera.y-H/(2*camera.zoom),width:W/camera.zoom,height:H/camera.zoom};
  renderWorld(ctx,currentWorld,view,{time,night:settings.night,quality:settings.graphics});
  if(run){
    ctx.save();ctx.strokeStyle='rgba(15,24,26,.4)';ctx.lineWidth=3.5;ctx.lineCap='round';for(const s of skids){if(s.x<view.x||s.x>view.x+view.width||s.y<view.y||s.y>view.y+view.height)continue;ctx.beginPath();ctx.moveTo(s.x,s.y);ctx.lineTo(s.x+Math.cos(s.a)*8,s.y+Math.sin(s.a)*8);ctx.stroke();}ctx.restore();
    if(settings.racingLine&&['race','license','delivery'].includes(run.event.kind))drawRoute(view);
    if(['race','license','delivery'].includes(run.event.kind))drawGate();
    for(const c of [...run.traffic,...run.racers,...run.police])if(c.x>view.x-80&&c.x<view.x+view.width+80&&c.y>view.y-80&&c.y<view.y+view.height+80)drawCar(ctx,c,{time,headlights:settings.night});
    drawCar(ctx,player,{time,headlights:settings.night,selected:true});
    // Clear player marker lives above the roof, never in front of the road.
    ctx.save();ctx.translate(player.x,player.y-35);ctx.fillStyle='#f1ce68';ctx.beginPath();ctx.moveTo(-5,-6);ctx.lineTo(5,-6);ctx.lineTo(0,0);ctx.fill();ctx.restore();
    if(run.online)for(const c of [player,...run.racers]){
      if(c.x<view.x-80||c.x>view.x+view.width+80||c.y<view.y-80||c.y>view.y+view.height+80)continue;
      const label=`${c===player?'YOU · ':''}${c.driver||'Driver'}${c.connected===false?' · reconnecting':''}`;
      ctx.save();ctx.translate(c.x,c.y-49);ctx.scale(1/camera.zoom,1/camera.zoom);ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      const width=ctx.measureText(label).width+16;ctx.fillStyle='#10212be6';ctx.fillRect(-width/2,-10,width,20);ctx.fillStyle=c===player?'#f1ce68':'#e2ebe8';ctx.fillText(label,0,0);ctx.restore();
    }
    for(const p of particles){ctx.globalAlpha=p.life/p.max*.6;ctx.fillStyle=p.color;ctx.beginPath();ctx.arc(p.x,p.y,p.size+(p.max-p.life)*8,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
  }else{drawCar(ctx,demo,{time,headlights:settings.night});}
  ctx.restore();
  if(settings.night){ctx.fillStyle='rgba(10,20,44,.15)';ctx.fillRect(0,0,W,H);}
  if(run&&hudTimer<=0){updateHud();drawMinimap();hudTimer=.08;}
}

function drawRoute(view){
  const path=run.route,closed=run.event.kind!=='delivery';ctx.save();ctx.beginPath();ctx.moveTo(path[0].x,path[0].y);for(let i=1;i<path.length;i++)ctx.lineTo(path[i].x,path[i].y);if(closed)ctx.closePath();
  ctx.strokeStyle=run.event.kind==='delivery'?'#ecc56e77':'#b8d3c83b';ctx.lineWidth=5;ctx.setLineDash([12,22]);ctx.stroke();ctx.setLineDash([]);
  const base=run.progress.target;for(let n=1;n<=5;n++){const index=(base+n*3)%path.length;if(!closed&&index<base)continue;const p=path[index],next=path[(index+1)%path.length];if(!next||p.x<view.x-30||p.x>view.x+view.width+30||p.y<view.y-30||p.y>view.y+view.height+30)continue;const a=Math.atan2(next.y-p.y,next.x-p.x);ctx.save();ctx.translate(p.x,p.y);ctx.rotate(a);ctx.strokeStyle=n<3?'#edcf8599':'#d0e1d04d';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-5,-8);ctx.lineTo(4,0);ctx.lineTo(-5,8);ctx.stroke();ctx.restore();}ctx.restore();
}
function drawGate(){
  const path=run.route,interval=run.event.kind==='delivery'?8:12,target=Math.min(path.length-1,Math.ceil(run.progress.target/interval)*interval),p=path[target],next=path[(target+1)%path.length],prev=path[(target-1+path.length)%path.length];
  if(!p)return;const a=Math.atan2(next.y-prev.y,next.x-prev.x),width=run.event.kind==='delivery'?108:currentWorld.trackWidth*.8;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(a);ctx.fillStyle='#f1ce6817';ctx.fillRect(-15,-width/2,30,width);ctx.strokeStyle='#f1ce6888';ctx.lineWidth=2;ctx.setLineDash([8,8]);ctx.beginPath();ctx.moveTo(0,-width/2);ctx.lineTo(0,width/2);ctx.stroke();ctx.setLineDash([]);for(const side of [-1,1]){ctx.fillStyle='#edca75';ctx.fillRect(-4,side*width/2-5,8,10);ctx.fillStyle='#18323a';ctx.fillRect(-2,side*width/2-1,4,3);}ctx.restore();
}
function drawMinimap(){
  const w=300,h=250,pad=18,scale=Math.min((w-pad*2)/currentWorld.width,(h-pad*2)/currentWorld.height),ox=(w-currentWorld.width*scale)/2,oy=(h-currentWorld.height*scale)/2;
  mini.clearRect(0,0,w,h);mini.save();mini.translate(ox,oy);mini.scale(scale,scale);mini.lineCap='round';mini.lineJoin='round';
  for(const road of currentWorld.roads){mini.beginPath();mini.moveTo(road.points[0].x,road.points[0].y);road.points.slice(1).forEach(p=>mini.lineTo(p.x,p.y));if(road.closed)mini.closePath();mini.lineWidth=road.width;mini.strokeStyle='#90a6a366';mini.stroke();}
  if(run.event.kind!=='roam'&&run.event.kind!=='getaway'){mini.beginPath();mini.moveTo(run.route[0].x,run.route[0].y);run.route.slice(1).forEach(p=>mini.lineTo(p.x,p.y));if(run.event.kind!=='delivery')mini.closePath();mini.lineWidth=20;mini.strokeStyle='#e7c36a';mini.stroke();const target=run.route[run.progress.target];if(target){mini.fillStyle='#f9e7a7';mini.beginPath();mini.arc(target.x,target.y,38,0,Math.PI*2);mini.fill();}}
  for(const c of run.racers){mini.fillStyle='#cfdbd8';mini.beginPath();mini.arc(c.x,c.y,25,0,Math.PI*2);mini.fill();}for(const c of run.police){mini.fillStyle=Math.floor(time*5)%2?'#e2796a':'#8bc1e8';mini.beginPath();mini.arc(c.x,c.y,35,0,Math.PI*2);mini.fill();}
  mini.translate(player.x,player.y);mini.rotate(player.heading);mini.fillStyle='#f1ce68';mini.strokeStyle='#14242c';mini.lineWidth=16;mini.beginPath();mini.moveTo(55,0);mini.lineTo(-31,-32);mini.lineTo(-17,0);mini.lineTo(-31,32);mini.closePath();mini.stroke();mini.fill();mini.restore();
}
function updateHud(){if(!run||!player)return;const e=run.event,speed=Math.abs(player.speed)*.32*(settings.units==='mph'?.621371:1);$('speed').textContent=Math.round(speed);$('speedUnit').textContent=settings.units==='mph'?'MPH':'KM/H';$('gear').textContent=player.reversing?'R':player.gear;$('rpmBar').style.width=`${clamp(player.rpm/7400*100,0,100)}%`;$('rpmBar').style.background=player.rpm>6500?'#e58c60':'var(--accent)';$('drivingStatus').textContent=player.skidding?'TIRES SLIDING':surfaceAt(currentWorld,player.x,player.y)<1?'OFF THE ASPHALT':`${Math.round(player.damage)}% DAMAGE · ${player.automatic!==false?'AUTO':'MANUAL'}`;
  $('timer').textContent=formatTime(e.timeLimit?e.timeLimit-run.elapsed:run.elapsed);$('position').innerHTML=`${run.position}<span>/ ${run.online?run.playerCount:6}</span>`;$('lap').innerHTML=`${Math.min(run.progress.laps+1,e.laps||1)}<span>/ ${e.laps||1}</span>`;$('hudObjective').textContent=objective();
  document.documentElement.style.setProperty('--hud-opacity',settings.hudOpacity);
}

function resize(){W=innerWidth;H=innerHeight;DPR=Math.min(devicePixelRatio||1,settings.graphics==='low'?1:1.75);canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);input.reset();input.layout();}
function frame(timestamp){
  const dt=Math.min(.05,lastFrame?(timestamp-lastFrame)/1000:1/60);lastFrame=timestamp;time+=dt;hudTimer-=dt;
  if(state==='driving'||run?.online){
    accumulator+=dt;let steps=0;while(accumulator>=1/60&&steps<4){if(run?.online)advanceOnline(1/60);else if(state==='driving')advanceRun(1/60);accumulator-=1/60;steps++;}
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.life<=0)particles.splice(i,1);}
  }else{accumulator=0;if(state==='menu'){stepCar(demo,drivePath(demo,worlds.city.racePath,{targetSpeed:155}),dt,1);resolveObstacles(demo,worlds.city.obstacles,worlds.city);}}
  render(dt);requestAnimationFrame(frame);
}

document.addEventListener('click',event=>{
  const el=event.target.closest('button');if(!el)return;
  if(el.dataset.nav){navigate(el.dataset.nav);return;}
  if(el.dataset.filter){eventFilter=el.dataset.filter;document.querySelectorAll('[data-filter]').forEach(b=>b.classList.toggle('active',b===el));renderEvents();return;}
  if(el.dataset.event){startEvent(el.dataset.event);return;}
  if(el.dataset.car){selectedGarage=el.dataset.car;renderGarage();return;}
  if(el.dataset.garageTab){garageTab=el.dataset.garageTab;renderGarage();return;}
  if(el.dataset.buyCar){const r=buyCar(storage,CAR_SPECS.find(c=>c.id===el.dataset.buyCar));toast(r.message);if(r.ok){audio.unlock().then(()=>audio.cue('purchase'));save();renderGarage();}return;}
  if(el.dataset.selectCar){const r=selectCar(storage,el.dataset.selectCar);toast(r.message);save();renderGarage();return;}
  if(el.dataset.upgrade){const r=buyUpgrade(storage,selectedGarage,el.dataset.upgrade);toast(r.message);if(r.ok){audio.unlock().then(()=>audio.cue('purchase'));save();renderGarage();}return;}
  if(el.dataset.paint){settings[`paint_${selectedGarage}`]=el.dataset.paint;save();renderGarage();return;}
  switch(el.id){
    case'driveCity':startEvent('free-drive');break;
    case'settingsButton':case'pauseSettings':openSettings();break;
    case'closeSettings':closeSettings();break;
    case'soundButton':settings.volume=settings.volume>0?0:.35;audio.setVolume(settings.volume);save();toast(settings.volume>0?'Sound on':'Sound off');break;
    case'pauseButton':pause();break;case'resumeButton':resume();break;
    case'restartButton':case'againButton':if(run?.online){if(onlineStatus.state==='error'){if(onlineClient.session)onlineClient.resume();else leaveOnline();}else onlineClient.returnLobby();}else if(run)startEvent(run.event.id);break;
    case'leaveButton':case'resultEvents':if(run?.online)leaveOnline();else navigate('events');break;
    case'resultGarage':selectedGarage=storage.selectedCar;navigate('garage');break;
    case'resetTune':storage.tuning[selectedGarage]={balance:0,gearing:1};save();renderGarage();toast('Factory tune restored.');break;
    case'resetTouch':Object.assign(settings,{opacity:.45,moveSize:104,buttonSize:56,rightInset:16,rightLift:28,moveDeadZone:.14,touchSensitivity:.85,handedness:'right',autoThrottle:false});input.reset();input.layout();save();renderSettings();toast('Touch controls restored.');break;
    case'exportSave':{const blob=new Blob([JSON.stringify(storage,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='northline-garage.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);toast('Garage save exported.');break;}
  }
});
document.addEventListener('input',event=>{
  const el=event.target;
  if(el.dataset.setting){input.reset();const key=el.dataset.setting;settings[key]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;const output=$(`value-${key}`);if(output)output.textContent=settingLabel(key,settings[key],el.dataset.format);if(key==='volume'){audio.setVolume(settings.volume);audio.unlock().then(()=>audio.cue('checkpoint'));}if(key==='graphics')resize();input.layout();document.documentElement.style.setProperty('--hud-opacity',settings.hudOpacity);save();}
  if(el.dataset.tune){storage.tuning[selectedGarage]||={balance:0,gearing:1};storage.tuning[selectedGarage][el.dataset.tune]=Number(el.value);if(el.dataset.tune==='balance')$('balanceValue').textContent=+el.value===0?'Neutral':+el.value<0?'Stable':'Playful';else $('gearingValue').textContent=Number(el.value).toFixed(2);save();}
});
document.addEventListener('change',async event=>{
  if(event.target.id!=='importSave')return;const file=event.target.files?.[0];if(!file)return;
  try{if(file.size>500000)throw new Error('That save is too large.');const data=JSON.parse(await file.text());if(data.version!==1||!Array.isArray(data.owned))throw new Error('This is not a Northline garage save.');const {normalizeProfile}=await import('./career.mjs');const next=normalizeProfile(data);Object.assign(storage,next);Object.assign(settings,next.settings);storage.settings=settings;save();selectedGarage=storage.selectedCar;input.reset();input.layout();renderSettings();toast('Garage imported.');}catch(error){toast(error.message||'Could not read that save.');}
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!$('modalLayer').classList.contains('hidden')){event.preventDefault();event.stopPropagation();if(!$('settingsPanel').classList.contains('hidden'))closeSettings();else if(state==='paused')resume();}
  if(event.key==='Tab'&&!$('modalLayer').classList.contains('hidden')){const panel=[...$('modalLayer').children].find(el=>!el.classList.contains('hidden'));const nodes=[...panel.querySelectorAll('button:not(:disabled),input:not([type=file]),select,[tabindex="0"]')];if(!nodes.length)return;const first=nodes[0],last=nodes.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
});
addEventListener('resize',resize);addEventListener('blur',()=>{if(state==='driving')pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&state==='driving')pause();});
addEventListener('pagehide',()=>{if(run?.online)onlineClient.sendInput(PARKED_INPUT);if(run&&!run.online){storage.stats.distance+=run.distance-lastSavedDistance;lastSavedDistance=run.distance;}saveProfile(storage);});

resize();renderHome();navigate('home');$('loading').classList.add('hidden');requestAnimationFrame(frame);
if(globalThis.location?.search){const code=new URLSearchParams(globalThis.location.search).get('room');if(code&&/^[A-Z0-9]{6}$/i.test(code)){onlineUI.prefillCode(code.toUpperCase());navigate('online');}}

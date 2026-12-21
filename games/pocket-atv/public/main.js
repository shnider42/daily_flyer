import {arm,chaseBot,explosive,fallen,job,riderless,rise,runOver,service,shock,swap,upkeep} from './mayhem.js'
import {runFoot,hitFoot} from './foot.js'
import {controller} from './controller.js'
import {combine} from './gamepad.js'
import {banks,titles} from './stunts.js'
import {trainAt,meetTrain,chaseTrain} from './rail.js'
import {yardStep} from './yard-ride.js'
import {tracks,createWorld,makeRings,throughRing,rideMode,isRace} from './world.js'
import {createRider,respawn,botControl,step,blast,bump} from './physics.js'
import {View} from './view.js'
import {Network} from './net.js'
import {AudioEngine} from './audio.js'
import {songs,playlist} from './music.js'
import {$,icons,controls,control,release,map} from './ui.js'

const paints=['#ff4d1c','#00a1ff','#bae82d','#ffcd17','#bb71ff','#ff4681','#eaeef4']
const modes={
 free:['Free ride','Hunt eight hidden jump rings or ride beyond the boundary for a surprise.','free'],
 race:['Circuit','Two laps through the gold gates. Race five rivals solo or your friends online.','flag'],
 style:['Freestyle','Land as many tricks as you can in two minutes. Chain moves for a bonus.','style'],
 mayhem:['Total Chaos','Unlimited free roam. Ride with three unruly rivals solo, or start a room with friends. Mines and remote fuses enabled.','bolt'],
 chaos:['Chaos','Two laps with hard contact and explosive mines. Drop one to shake off a rival.','mine']
}
const prefs={classic:true,sfx:.74,music:0,mute:false,track:0,mode:'free',color:paints[0],name:'',quality:'auto',cam:0,opacity:.85,auto:false,bests:{}}
function save(){try{localStorage.setItem('pocket-atv-1',JSON.stringify(prefs))}catch{}}
try{Object.assign(prefs,JSON.parse(localStorage.getItem('pocket-atv-1')))}catch{}
const query=new URLSearchParams(location.search)
const destination=tracks.findIndex(t=>t.name.toLowerCase().replaceAll(' ','-')===query.get('map'))
if(destination>=0){
  prefs.track=destination;prefs.mode=query.get('mode')==='mayhem'?'mayhem':'free'
}
const audio=new AudioEngine()
function mix(){
  audio.levels(prefs.mute?0:prefs.sfx,prefs.mute?0:prefs.music)
  if(prefs.mute)audio.ctx?.suspend().catch(()=>{})
}
mix()
document.addEventListener('pointerdown',()=>{if(!prefs.mute)audio.unlock()},{capture:true})
const courses=tracks.map((_,i)=>createWorld(i))
let view,world,hero,game=null,dialog='',timer,noticeUntil=0,previous=0,acc=0
let invite=new URLSearchParams(location.search).get('room')?.toUpperCase().replace(/[^A-Z2-9]/g,'').slice(0,5)||''
const net=new Network(onNetwork)
let audioHint=false
function wake(){
  if(prefs.mute)return
  audio.unlock()
  if(!audioHint&&audio.ctx?.state==='suspended'&&pad.active){
    audioHint=true
    setTimeout(()=>{if(audio.ctx?.state==='suspended'&&!prefs.mute)toast('Tap the game or press a key to enable audio')},400)
  }
}
document.body.classList.toggle('classic',prefs.classic)
const pad=controller({classic:()=>prefs.classic,dialog:()=>dialog,game:()=>game,action,panel,toast,wake})
function menu(){
  world=courses[prefs.track];view.load(world);view.reset();view.setRings([])
  hero={id:'home',name:'',slot:0,color:prefs.color,s:createRider(world)}
  if(world.open)Object.assign(hero.s,{x:0,z:-1205,y:world.height(0,-1205),yaw:0,steer:-.38,roll:.03})
  else Object.assign(hero.s,{x:0,z:-1.7,y:world.height(0,-1.7),steer:-.45,roll:.05})
  $('#home').hidden=false;$('#play').hidden=true
  $('#where').textContent=tracks[prefs.track].name;$('#what').textContent=modes[prefs.mode][0]
}
function frame(t){
  pad.poll(t)
  const ms=t-previous;previous=t
  const dt=Math.max(0,Math.min(.18,ms/1000))
  if(!game){
    if(!dialog&&t-(view.lastMenu||0)>48){
      view.draw([hero],hero.s,[],-1,Math.min(.1,(t-(view.lastMenu||0))/1000),true);view.lastMenu=t
    }
  }else if(!dialog||game.online)runFrame(dt,ms)
  requestAnimationFrame(frame)
}
function init(){
  icons()
  try{
    view=new View($('#screen'),prefs)
    menu()
    view.draw([hero],hero.s,[],-1,0,true)
    $('#loading').hidden=true
    requestAnimationFrame(frame)
  }catch(err){
    console.error(err)
    $('#loading p').textContent='Unable to start 3D. Enable WebGL 2 and reload.'
  }
}

const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function fmt(t) {
  const tenths=Math.round(Math.max(t,0)*10)
  return Math.floor(tenths/600)+':'+((tenths%600)/10).toFixed(1).padStart(4,'0')
}
const cta=(id,title,gold=false)=>'<button class="cta '+(gold?'gold':'')+'" data-act="'+id+'">'+title+'</button>'
const swatches=()=>'<div class="swatches">'+paints.map((p,i)=>'<button style="--paint:'+p+'" class="'+(prefs.color===p?'selected':'')+'" aria-label="'+['Orange','Blue','Lime','Yellow','Violet','Pink','White'][i]+'" data-act="paint" data-value="'+p+'"></button>').join('')+'</div>'
function toast(text){
  clearTimeout(timer);$('#toast').textContent=text;$('#toast').hidden=false
  timer=setTimeout(()=>$('#toast').hidden=true,3000)
}
function panel(key,title,html,back='back'){
  release();dialog=key
  if($('#toast').textContent.includes(' controller · '))$('#toast').hidden=true
  if(!game?.online)audio.frame(null)
  const el=$('#panel');el.dataset.dialog=key
  el.innerHTML='<header><h2 id="title">'+title+'</h2><button class="close" aria-label="Close" data-act="'+back+'" data-icon="close"></button></header>'+html
  icons(el);$('#overlay').hidden=false;el.scrollTop=0
}
function close(){
  $('#overlay').hidden=true;dialog='';$('#panel').innerHTML='';previous=performance.now();acc=0;release()
}
function back(){
  if(dialog==='padText')return multiplayer()
  if(dialog==='controller')return settings()
  if(dialog==='results'||dialog==='lobby')return home()
  if(dialog==='connecting')net.leave()
  if(dialog==='pause'||dialog==='overview'||!game)close()
  else pause()
}
function home(){
  net.leave();game=null;invite='';close();audio.frame(null)
  if(location.search)history.replaceState(null,'',location.pathname)
  menu()
}
function choose(k){
  const isTrack=k==='course',selected=isTrack?prefs.track:prefs.mode
  const entries=isTrack?tracks.map((r,i)=>[i,r.name,r.open?'2.6 km × 2.6 km · Open terrain with one moving freight train':r.region+'   ·   '+(courses[i].length/1000).toFixed(2)+' km circuit']):
    Object.entries(modes).filter(([id])=>rideMode(prefs.track,id)===id).map(([id,m])=>[id,m[0],
      !world.open?m[1]:id==='chaos'?'Free roam with mines and heavier collisions. No laps or time limit.':id==='free'?'Explore the yard, chase the freight train or launch over the tracks.':m[1],m[2]])
  panel(k,isTrack?'Terrain':'Ride mode',entries.map(([id,name,desc,icon])=>
    '<button class="choice '+(selected===id?'selected':'')+'" data-act="choose" data-value="'+id+'">'+(isTrack?'<canvas width="256" height="256"></canvas>':'<i data-icon="'+icon+'"></i>')+'<span><b>'+name+'</b><small>'+desc+'</small></span></button>').join(''))
  if(isTrack)$('#panel').querySelectorAll('canvas').forEach((c,i)=>map(c,courses[i]))
}
function slider(id,label,min=0){
  return '<div class="row"><span><b>'+label+'</b><small id="val'+id+'">'+Math.round(prefs[id]*100)+'%</small></span><input aria-label="'+label+'" type="range" data-setting="'+id+'" min="'+min+'" max="100" value="'+Math.round(prefs[id]*100)+'"></div>'
}
function settings(){
  panel('settings','Settings',(!game?'<h3>ATV paint</h3>'+swatches():'')+
    '<div class="row"><b>Controls</b><select id="scheme" aria-label="Control scheme"><option value="classic">Classic</option><option value="pocket">Pocket Racing</option></select></div>'+
    '<button class="row padOpen" data-act="controller"><i data-icon="pad"></i><b>Controller</b><small id="padStatus"></small><i data-icon="go"></i></button>'+
    '<div class="row"><b>Graphics</b><select id="quality" aria-label="Graphics">'+['auto','eco','high'].map((k,i)=>'<option value="'+k+'" '+(prefs.quality===k?'selected':'')+'>'+['Auto','Economy','High'][i]+'</option>').join('')+'</select></div>'+
    '<div class="row"><span><b>Automatic throttle</b><small>Touch and keyboard only.</small></span><button class="link" id="auto" data-act="auto">'+(prefs.auto?'On':'Off')+'</button></div>'+
    slider('opacity','Controls',25)+slider('sfx','Engine & effects')+slider('music','Music')+
    '<div class="row"><b>Mute all audio</b><button class="link" id="mute" data-act="mute">'+(prefs.mute?'On':'Off')+'</button></div>'+
    '<div class="row"><b>Graphics & network</b><button class="link" data-act="report">Details</button></div>'+
    '<p id="report" hidden></p>'+cta('back','Done',true))
  pad.status()
  $('#scheme').value=prefs.classic?'classic':'pocket'
  $('#scheme').onchange=e=>{
    prefs.classic=e.target.value==='classic'
    document.body.classList.toggle('classic',prefs.classic)
    release();pad.reload();save()
  }
  $('#quality').onchange=e=>{prefs.quality=e.target.value;save();view.resize()}
}
function music(){
  const ext=' target="_blank" rel="noopener noreferrer" '
  panel('music','Music',slider('music','Switchback · Original instrumental')+
    '<div class="row"><span><b>Mute game audio</b><small>Use this while playing music in another app.</small></span><button class="link" id="mute" data-act="mute">'+(prefs.mute?'On':'Off')+'</button></div>'+
    '<h3>Off-road classics · 2001</h3><p>Open the playlist in Spotify, start playback and return to the game. Individual songs open in your music app. Versions and availability vary.</p>'+
    '<a class="cta gold" href="'+playlist+'"'+ext+'>Spotify playlist<i data-icon="go"></i></a>'+
    songs.map(s=>'<div class="row"><span><b>'+s.title+'</b><small>'+s.artist+(s.bonus?' · Bonus track':'')+(s.spotifyNote?' · Spotify '+s.spotifyNote:'')+'</small></span><span class="links"><a href="'+s.spotify+'"'+ext+'>Spotify</a>'+(s.applePreviewOnly?'':'<a href="'+s.url+'"'+ext+'>Apple</a>')+'</span></div>').join(''))
}
function classicHelp(){
  const rows=['↑','↗','→','↘','↓','↙','←','↖'].map((dir,i)=>
    '<tr><td>'+dir+'</td><td>'+banks[0][i][1]+'</td><td>'+banks[1][i][1]+'</td></tr>').join('')
  return `<h3>Preload · ↓ then ↑</h3>
    <p>Hold gas. Pull the left stick down for about half a second as you climb. <strong>Snap it up at the lip</strong>, then let it center. A full meter and a late flick give the biggest jump. On flat ground the same move bunny-hops.</p>
    <h3>Ride</h3><p>Steer sideways and lean forward or back with the left stick or D-pad. <strong>× / A</strong> gives gas. <strong>□ / X</strong> brakes. Hold both to reverse. Hold <strong>L1 / LB</strong> to rev the clutch, then release for a burst. Both bumpers reset your ATV.</p>
    <h3>Stunts</h3><p>In the air, hold a stunt button and point the stick. Switch directions for a combo. <strong>Let go before landing.</strong> Lean without a stunt button to flip. Steer to twist the quad.</p>
    <table><thead><tr><th>Stick</th><th>△ / Y · 1</th><th>○ / B · 2</th></tr></thead><tbody>${rows}</tbody></table>
    <h3>Touch</h3><p>Use the same stick motion. Slide from Gas to a stunt. Slide from Brake to Gas for reverse, or from Clutch to Gas to rev. Drag the open view to look around, pull down to look back or hold still for the air camera. Drag vertically at the right edge to zoom, or hold Clutch and drag to change distance.</p>
    <h3>Controller</h3><p>Pan with the right stick. Hold R1 / RB and move it vertically to zoom, or L1 / LB to change distance. Hold L2 / LT for rear view or R2 / RT for the air camera. Select / View cycles cameras. Start / Menu pauses.</p>
    <p>Click the left stick for nitro, the right to bail or ride. Adjust the layout in Settings → Controller. Choose Pocket Racing in Settings for trigger throttle.</p>
    <h3>Keyboard</h3><p>W / S for gas and brake. Use the arrow keys for the stick, including ↓ then ↑. A / D also steer. Z / X choose stunts. Shift holds the clutch, Space fires nitro, M drops a mine, R resets and Esc pauses.</p>
    <p>C cycles cameras, V looks back, F follows a jump. I / J / K / L pan. Hold U or Shift with I / K for zoom or distance.</p>`
}
function help(){
  panel('help','How to ride',`
    <h3>Bail &amp; ride</h3><p>Tap <strong>Bail</strong>, click the right stick or press B on the keyboard. Bail under throttle at speed to send the ATV ahead. Follow the orange arrow back and use the same control to ride.</p>
    <p>After a crash, stay down as long as you want. Press Gas to ride again or choose Walk to get up on foot. If the ATV burns out, you’ll get up on foot either way.</p>
    <h3>On foot</h3><p>Use the left stick or WASD. Move close to a damaged ATV to <strong>Repair</strong> it. If it’s wrecked or far away, <strong>Call</strong> for a replacement. Stand still until it arrives.</p>
    <p>${prefs.classic?'Y / △ jumps, B / ○ dives, LS / L3 sprints and LB / L1 repairs or calls.':'A / × jumps, LB / L1 dives, X / □ sprints and D-pad right repairs or calls.'} On keyboard use Space, X, Shift and T.</p>
    <h3>Total Chaos</h3><p>No clock, no laps. Dodge three rivals solo or start a room with friends. Tap <strong>Mine</strong> to set a trap. Tap <strong>Fuse</strong> twice to blow up your own ATV and get clear before the blast. Both tools also work in Chaos races.</p>
    <p>${prefs.classic?'Hold RB / R1 and click the right stick for a mine or click the left stick twice for the fuse.':'D-pad up drops a mine. Tap D-pad left twice for the fuse.'} On keyboard use M or double-tap G.</p>
    ${prefs.classic?classicHelp():`
    <h3>Steer & slide</h3><p>Hold <strong>Gas</strong> and drag the left stick sideways to steer. Pull down for a wheelie. Hold <strong>Brake</strong> to reverse. Press both pedals to drift.</p>
    <h3>Jumps & tricks</h3><p>Hold <strong>Pop</strong> to compress the suspension. Release at the lip. In the air, hold <strong>Trick</strong> for no hands, add left or right for a nac, or pull down for a Superman.</p>
    <p>For a flip, move the stick up or down in the air without holding Trick. <strong>Release before touchdown</strong> to level out. Land tricks to refill nitro.</p>
    <h3>Controller</h3><p>Connect a controller and press a button to wake it. Open <strong>Settings → Controller</strong> to test the sticks, tune steering or change buttons.</p>
    <p>Steer and lean with the left stick. Look with the right stick, or pull it down for rear view. RT / R2 accelerates. LT / L2 brakes and reverses after a short hold. LB / L1 drifts. RB / R1 changes the camera.</p>
    <p>A / × controls Pop and Trick. X / □ fires nitro. Click the right stick to bail or ride. Hold Y / △ to reset. View / Share opens the Train Yard map. D-pad down opens Music. Menu / Options pauses.</p>
    <p>Keyboard · W/S pedals, A/D steer, Q/E lean, Space pop, Shift nitro. Change to Classic in Settings for all 16 stunts.</p>`}
    <h3>Train Yard</h3><p>Follow the yellow engine on the map. Run straight ahead to beat it or use the ramps on either side. Pause and select <strong>Meet the train</strong> to move near its next pass. Tap the minimap to see the whole yard.</p><p>To ride a flatbed, match its speed at about 51 mph and ${prefs.classic?'preload alongside it':'release a charged Pop alongside it'}. Aim slightly toward the train.</p>
    <p>For a rolling start, choose <strong>Chase the train</strong>. You have two seconds to get set. Hold gas and pull down together, then flick up after a short beat. Line up the yellow arrows to make the next roof.</p>
    <p>Choose <strong>Coyote Keep</strong> for a run at the castle. Start charging after the first landing and flick on cyan near the second lip. Look for another way through the arches.</p>
    <h3>Find your line</h3><p>Outside races, open Pause to line up a signature jump. Look for Press Box at Midnight Nationals, Runway 09 at Breaker Dunes or Ski Flying at Frostbite Pass. Pull down on orange, flick up on lime.</p><p>On each circuit in Free Ride or Freestyle, fly through all eight cyan rings for 500 points and a full nitro tank per ring. In a race, hit each gold gate in order. The arrow points to the next one.</p>
    <p>Use the camera icon for a closer or wider view. Cross the outer boundary to send your ATV and rider flying back separately. Pause to reset your position or turn on automatic throttle.</p>
    <h3>With friends</h3><p>Choose terrain and mode, then open <strong>Multiplayer</strong>. Create a room and send the link. The host starts the ride for everyone.</p>
    `+cta('back','Got it',true))
}
function multiplayer(){
  panel('multi','Multiplayer','<label for="name">Rider name</label><input autocomplete="off" id="name" maxlength="16" placeholder="Rider" value="'+esc(prefs.name)+'"><h3>ATV paint</h3>'+swatches()+
    '<h3>Join a friend</h3><div class="line"><input id="code" maxlength="5" aria-label="Room code" placeholder="Room code" autocomplete="off" autocorrect="off" autocapitalize="characters" value="'+invite+'">'+cta('join','Join',!!invite)+'</div>'+
    '<h3>Host up to 6 riders</h3><p>'+tracks[prefs.track].name+' · '+modes[prefs.mode][0]+'</p>'+cta('create','Create room',!invite))
  $('#name').oninput=e=>{prefs.name=e.target.value;save()}
  $('#code').oninput=e=>{invite=e.target.value=e.target.value.toUpperCase().replace(/[^A-Z2-9]/g,'')}
  $('#code').onkeydown=e=>{if(e.key==='Enter')action('join')}
}
const host=()=>net.room?.host===net.id
function lobby(){
  const r=net.room
  game=null;audio.frame(null);$('#play').hidden=true;$('#home').hidden=false
  const setup=host()&&r.phase==='lobby'?'<div class="line room-settings"><select id="roomTrack" aria-label="Room terrain">'+tracks.map((t,i)=>'<option value="'+i+'" '+(i===r.track?'selected':'')+'>'+t.name+'</option>').join('')+'</select><select id="roomMode" aria-label="Room mode">'+Object.keys(modes).filter(k=>rideMode(r.track,k)===k).map(k=>'<option value="'+k+'" '+(k===r.mode?'selected':'')+'>'+modes[k][0]+'</option>').join('')+'</select></div>':'<p>'+tracks[r.track].name+' · '+modes[r.mode][0]+'</p>'
  panel('lobby','Private room','<div class="line"><strong class="number" id="roomCode">'+r.code+'</strong><button class="link" data-act="share">Share link</button></div>'+setup+'<h3>Riders · '+r.players.length+' / 6</h3>'+
    r.players.map(p=>'<div class="row"><b><i class="dot" style="--paint:'+p.color+'"></i>'+esc(p.name)+(p.id===net.id?' (you)':'')+'</b><span>'+(!p.online?'Reconnecting':p.id===r.host?'Host':'Ready')+'</span></div>').join('')+
    (host()?cta('start','Start ride',true):'<p>Waiting for the host to start.</p>')+cta('home','Leave room'),'home')
}
document.addEventListener('change',e=>{
  if(e.target.id==='roomTrack'||e.target.id==='roomMode')net.setup(+$('#roomTrack').value,$('#roomMode').value)
})
async function share(){
  const url=location.origin+'/?room='+net.room.code
  try{
    if(navigator.share)await navigator.share({title:'Pocket ATV',text:'Join my Pocket ATV ride',url})
    else{await navigator.clipboard.writeText(url);toast('Invite link copied')}
  }catch(e){if(e.name!=='AbortError')prompt('Copy the invite link',url)}
}
function destinations(atlas=false){
  if(game.race)return ''
  const routes=world.open?cta('chase','Chase the train',atlas)+cta('keep','Coyote Keep')+cta('meet','Meet the train')+cta(atlas?'resume':'overview',atlas?'Resume':'Yard map'):
    world.spots?.length?cta('spot',world.spots[0].name):''
  return routes?'<div class="destinations">'+routes+'</div>':''
}
function travel(k){
  if(!game||game.race||game.ended)return
  const s=game.players[0].s,clock=game.online?net.elapsed:game.elapsed
  let spot
  if(k==='chase'||k==='meet'){
    if(!world.open)return
    spot=(k==='chase'?chaseTrain:meetTrain)(clock,s.slot)
  }else{
    const line=world.open?{x:0,z:808,yaw:0}:world.spots?.[0]
    if(!line)return
    const {x,z,yaw}=line,lane=[0,-2.9,2.9][s.slot%3],back=5*Math.floor(s.slot/3)
    spot={x:x+lane*Math.cos(yaw)-back*Math.sin(yaw),z:z+lane*Math.sin(yaw)+back*Math.cos(yaw),yaw}
  }
  respawn(s,world)
  // Give the rider time to move a thumb back from the menu. The train
  // keeps moving in room time, and the very first ride input ends pacing.
  game.armed=0
  game.pacing=k==='chase'?2.25:0
  Object.assign(s,spot,{y:world.height(spot.x,spot.z),grade:0,bank:0,pitch:0,roll:0,railTime:clock})
  view.snap=true;close()
  message(({keep:'Ramp 2 · Flick on cyan',spot:'↓ Orange   ↑ Lime',chase:'Gas + ↓ then ↑',meet:'Beat the train'})[k],k==='chase'?2.25:2)
}
function pause(){
  if(!game)return
  if(game.ended)return results()
  const online=game.online
  panel('pause',online?'Ride menu':'Paused',
    (online?'<div class="line"><b>Room '+net.room.code+' · Ride continues</b><button class="link" data-act="share">Share link</button></div>':'')+
    cta('back','Resume',true)+destinations()+cta('reset',game.race?'Reset at last gate':'Return to start')+
    '<div class="line"><button class="link" data-act="help">How to ride</button><button class="link" data-act="music">Music</button><button class="link" data-act="settings">Settings</button></div>'+
    (!online?cta('solo','Restart ride'):host()?cta('lobby','Regroup everyone'):'')+cta('home',online?'Leave room':'Main menu'))
}
function results(){
  const g=game, r=net.room, mine=g.online?net.me:g.players[0]
  const riders=(r?.players||g.players).slice().sort((a,b)=>a.rank-b.rank)
  const waiting=r?.phase==='playing'
  const best=prefs.bests[g.mode+g.track]
  panel('results',g.race?'Finish':'Time’s up',
    '<strong class="number">'+(g.race?(mine.finish==null?'DNF':'P'+mine.rank+' · '+fmt(mine.finish)):mine.score+' PTS')+'</strong>'+
    '<p>'+tracks[g.track].name+' · '+modes[g.mode][0]+(best!=null?' · Best '+(g.race?fmt(best):best+' pts'):'')+'</p>'+
    riders.map(p=>'<div class="row"><b><i class="dot" style="--paint:'+p.color+'"></i>'+p.rank+'. '+esc(p.name)+(r&&p.id===net.id?' (you)':'')+'</b><span>'+(g.race?(p.finish!=null?fmt(p.finish):r?.phase==='ended'?'DNF':'Lap '+p.lap):p.score+' pts')+'</span></div>').join('')+
    (waiting?'<p>Other riders are still on the course.</p>':'')+
    (g.online?(host()?(!waiting?cta('start','Rematch',true):'')+cta('lobby','Regroup everyone'):'<p>Waiting for the host.</p>'):cta('solo','Ride again',true))+
    cta('home',g.online?'Leave room':'Main menu'),'home')
}
function action(k,b){
  if(!prefs.mute){audio.unlock();audio.event('click')}
  switch(k){
    case 'solo':startRide(false);break
    case 'multi':multiplayer();break
    case 'modes':case 'course':choose(k);break
    case 'choose':if(dialog==='course'){
      prefs.track=+b.dataset.value
      prefs.mode=rideMode(prefs.track,prefs.mode)
      if(location.search.includes('map='))history.replaceState(null,'',location.pathname)
    }else prefs.mode=b.dataset.value
      save();close();menu();break
    case 'paint':prefs.color=b.dataset.value;save();hero.color=prefs.color
      for(const el of document.querySelectorAll('.swatches button'))el.classList.toggle('selected',el===b)
      break
    case 'settings':settings();break
    case 'controller':pad.panelOpen();break
    case 'music':music();break
    case 'mute':case 'auto':
      prefs[k]=!prefs[k];save();b.textContent=prefs[k]?'On':'Off'
      if(!prefs.mute)audio.unlock()
      mix();break
    case 'report':{
      const d=view.report(),p=$('#report');p.hidden=!p.hidden
      p.textContent=[d.gpu,d.quality+' '+d.viewport.join('×')+' @ '+d.dpr,'Buffer '+d.buffer.join('×'),d.calls+' calls',d.triangles+' triangles',d.fps?d.fps+' FPS · p95 '+d.p95+' ms':'Ride for frame stats',net.room?net.ping+' ms ping':''].join(' · ')
      break
    }
    case 'help':help();break
    case 'back':back();break
    case 'home':home();break
    case 'create':case 'join':{
      const args={name:prefs.name.trim(),color:prefs.color,mode:prefs.mode,track:prefs.track,code:invite}
      if(k==='join'&&invite.length!==5)return toast('Enter the five-character room code')
      panel('connecting','Connecting','<p>Joining the ride…</p>'+cta('back','Cancel'))
      net[k](args);break
    }
    case 'share':share();break
    case 'start':net.start();break
    case 'lobby':net.lobby();break
    case 'pause':pause();break
    case 'camera':prefs.cam=(prefs.cam+1)%3;save();toast(['Chase','Wide','Close'][prefs.cam]);break
    case 'overview':if(game&&world.open){
      panel('overview','Train Yard','<canvas id="atlas" width="768" height="768"></canvas><p>Yellow marks the train. Blue marks your ATV. Orange arrows show takeoffs.</p>'+destinations(true),'resume')
      drawAtlas()
    }break
    case 'resume':close();break
    case 'meet':case 'chase':case 'keep':case 'spot':travel(k);break
    case 'reset':if(game){
      const g=game,p=g.players[0],next=g.online?net.me.next:p.next
      g.pacing=g.armed=0
      respawn(p.s,world,g.race?(next+world.gates.length-1)%world.gates.length:0)
      view.snap=true;close()
    }break
    case 'mine':if(game&&explosive(game.mode))drop(game.players[0]);break
    case 'interact':case 'up':case 'jump':case 'dive':case 'service':case 'arm':{
      if(!game||game.ended||dialog)return
      const s=game.players[0].s
      if(fallen(s)){
        rise(s,world,k==='interact',emit)
        view.snap=true
        break
      }
      if(k==='up')break
      if(k==='interact'){
        game.pacing=0
        if(!swap(s,world,control.gas||pad.sample?.gas||game.throttle,emit)){
          if(s.foot&&!s.foot.tumble)message(s.fire?'Get clear!':!s.hp?'Call a new ATV':'Move closer to ride',.86)
        }
      }
      if((k==='jump'||k==='dive')&&s.foot&&!s.foot.tumble)game[k]=true
      if(k==='service'&&s.foot&&!service(s,emit))message(s.repairWait?'Ready in '+Math.ceil(s.repairWait)+'s':'Stand on firm ground',.9)
      if(k==='arm'&&explosive(game.mode)&&s.hp&&game.elapsed>=0){
        if(game.armed>game.elapsed){game.armed=0;arm(s,emit)}
        else{game.armed=game.elapsed+2;message('Again to light fuse',1.8)}
      }
      break
    }
  }
}
document.addEventListener('input',e=>{
  const k=e.target.dataset.setting
  if(!k)return
  prefs[k]=+e.target.value/100;$('#val'+k).textContent=e.target.value+'%'
  if(k!=='opacity'){
    if(prefs.mute){prefs.mute=false;$('#mute').textContent='Off';audio.unlock()}
    mix()
  }
  save();$('#play').style.setProperty('--alpha',prefs.opacity)
})
document.addEventListener('visibilitychange',()=>{
  release();acc=0;previous=performance.now()
  if(document.hidden&&game&&!game.online&&!dialog)pause()
})
function onNetwork(event,data){
  if(event==='status'&&game?.online&&data==='reconnecting'){
    release();audio.frame(null);set(hud.link,'Reconnecting…')
  }
  if(event==='room'){
    if(data.phase==='lobby'||(!game&&data.phase==='ended'))lobby()
    else if(game?.online&&game.ended)results()
  }
  if(event==='start')startRide(true)
  if(event==='end'&&game?.online)finish()
  if(event==='error'){
    if(!net.room){
      game=null;audio.frame(null);menu();multiplayer()
    }
    toast(data)
  }
  if(event==='blast'&&game?.online){
    if(data.victim===net.id)mineImpact(game.players[0].s,data.target,emit)
    if(dist(game.players[0].s.foot||game.players[0].s,data)<42){view.event('mine',data);audio.event('mine')}
  }
}

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const botNames=['You','Juno','Knox','Ash','Mako','Kit']
function player(slot,member){
  return {slot,id:member?.id??slot,name:member?.name||botNames[slot],
    color:member?.color||(slot?paints.filter(c=>c!==prefs.color)[slot-1]:prefs.color),
    s:createRider(world,slot),lap:1,rank:slot+1,next:1,passed:0,finish:null,score:0,mineAt:-20}
}
function startRide(online){
  close();clearTimeout(timer);$('#toast').hidden=true
  const {track,mode}=online?net.room:prefs
  world=courses[track];view.load(world);view.reset()
  const race=isRace(track,mode),me=online?net.me:null
  const players=[player(me?.slot||0,me)]
  if(!online&&(race||mode==='mayhem'))for(let i=1;i<(race?6:4);i++)players.push(player(i))
  for(const p of players){p.s.human=p===players[0];p.s.chaos=explosive(mode)}
  document.body.classList.toggle('classic',prefs.classic)
  $('#play').classList.remove('onFoot','fallen')
  game={players,track,mode,online,race,elapsed:online?net.elapsed:mode==='free'||mode==='mayhem'?0:-3,ended:false,mines:[],next:1,count:'',mapTime:0}
  game.rings=race?[]:makeRings(world);game.found=0
  game.cars=world.open?trainAt(game.elapsed):null
  $('#map').classList.toggle('yard',!!world.open)
  view.setRings(game.rings)
  $('#home').hidden=true;$('#play').hidden=false;$('#bomb').hidden=$('#arm').hidden=!explosive(mode)
  $('#play').style.setProperty('--alpha',prefs.opacity)
  $('#riders').replaceChildren();$('#gate').hidden=!race
  for(const id of ['notice','count','float','stat','clock','link'])$('#'+id).textContent=''
  if(mode==='free'&&!online)message(world.open?'Train Yard':'Free ride',1.3)
  if(mode==='mayhem'&&!online)message('Total Chaos',1.3)
  if(online)syncRiders()
  view.draw(players,players[0].s,[],race?1:-1,0,false,game.elapsed)
  previous=performance.now();acc=0
}
function syncRiders(){
  const g=game,local=g.players[0],entries=[local]
  for(const m of net.room.players){
    const mine=m.id===net.id
    if(!mine&&(!m.online||m.finish!=null))continue
    const p=mine?local:g.players.find(p=>p.id===m.id)||player(m.slot,m)
    if(!mine){p.s=net.remote(m.id)||p.s;entries.push(p)}
    for(const k of ['next','lap','rank','finish','score'])p[k]=m[k]
  }
  g.players=entries;g.mines=net.mines
}
function message(label,sec=1){
  $('#notice').classList.toggle('long',label.length>14)
  $('#notice').textContent=label;noticeUntil=performance.now()+sec*1000
}
function emit(type,label,pts=0){
  audio.event(type,game.players[0].s,label)
  pad.feedback(type,game.players[0].s)
  view.event(type,game.players[0].s)
  if(['bail','stand','mount','repair','blocked','fall','work','explode'].includes(type))message(label,1.1)
  if(type==='ignite')message(game.players[0].s.foot?'Run!':'Bail out!',1.15)
  if(type==='crash')message('Wipeout · '+label,1.8)
  if(type==='launch')message('Out of bounds!',1.1)
  if(type==='preload')message(label,.55)
  if(type==='deck')message('On board!',1.2)
  if(type==='land'&&pts)message((label.length>28?label.split(' + ').length+'-move combo':label)+'  +'+pts,1.4)
}
function drop(p){
  const g=game,s=p.s.foot||p.s
  if(s.tumble||s.down||s.hp===0)return
  if(g.elapsed<0||g.elapsed-p.mineAt<5.1||s.crash||s.air||s.deck||g.ended)return
  const x=s.x-Math.sin(s.yaw)*1.9,z=s.z+Math.cos(s.yaw)*1.9
  const m={owner:p.id,x,z,y:world.height(x,z),expires:g.elapsed+15}
  if(g.online)net.mine(m)
  else g.mines.push(m)
  p.mineAt=g.elapsed
  if(p===g.players[0])message('Mine armed',.7)
}
function mineImpact(s,target,send){
  if(target==='foot'&&s.foot)hitFoot(s,s.foot.vx*.65,s.foot.vz*.65,17,send)
  else blast(s,send)
}
function hazards(g){
  const local=g.players[0]
  for(let i=g.mines.length-1;i>=0;i--){
    const m=g.mines[i]
    if(!g.online&&m.expires<=g.elapsed){g.mines.splice(i,1);continue}
    for(const p of g.players){
      const s=p.s
      if(p.finish!=null||m.owner===p.id||g.online&&p!==local)continue
      const close=b=>b&&!b.safety&&!b.crash&&!b.tumble&&!b.down&&b.hp!==0&&Math.abs(b.y-m.y)<2.2&&dist(b,m)<2.25
      const foot=close(s.foot)
      if(!foot&&!close(s))continue
      if(g.online)net.hit(m.id,foot?'foot':'quad')
      else{
        if(dist(local.s.foot||local.s,m)<48){audio.event('mine');view.event('mine',m)}
        mineImpact(s,foot?'foot':'quad',p===local?emit:undefined)
        if(m.owner===local.id)message('Caught '+p.name+'!',1)
        g.mines.splice(i,1)
      }
      break
    }
  }
}
function progress(g,p){
  if(!g.race||p.s.crash||p.s.foot||!p.s.hp||p.finish!=null||dist(p.s,world.gates[p.next])>10)return
  p.passed++
  if(p.passed===world.gates.length*2){p.finish=g.elapsed;return}
  p.next=(p.next+1)%world.gates.length
  if(p.next===1)p.lap=2
}
function finish(){
  const g=game,me=g.online?net.me:g.players[0]
  if(!g.ended){
    g.ended=true;audio.frame(null);audio.event('finish')
    const key=g.mode+g.track,v=g.race?me.finish:me.score
    const best=prefs.bests[key]
    if(v!=null&&(best==null||(g.race?v<best:v>best))){prefs.bests[key]=v;save()}
  }
  results()
}
function emptyEvents(k,label,pts){
  if(k==='damage'||k==='ignite'||k==='bump')emit(k,label,pts)
}
const tick=1/60
function simulate(g,input){
  if(!g.online)g.elapsed+=tick
  const list=g.players,local=list[0],chaos=explosive(g.mode),me=local.s
  const t=g.elapsed-(g.online?Math.max(0,acc-tick):0)
  if(g.elapsed<0){
    if(me.foot)runFoot(me,input,world,tick,emit,t)
    return
  }
  upkeep(me,world,tick,emit)
  const drive=me.foot||!me.hp&&!me.fire?riderless(me):input
  const events=me.foot?emptyEvents:emit
  if(world.open){
    const s=local.s
    if(g.pacing){
      g.pacing=Math.max(0,g.pacing-tick)
      if(!g.pacing||s.crash||s.contact||input.brake||input.boost||input.action||input.clutch||
        Math.abs(input.steer)>.08||Math.abs(input.lean)>.1||control.gas||pad.sample?.gas){
        g.pacing=0
        if(!s.crash)message('Gas + ↓ then ↑',.65)
      }
    }
    if(g.pacing)Object.assign(s,chaseTrain(t,s.slot),{railTime:t})
    else yardStep(s,drive,world,tick,events,t)
  }else step(me,drive,world,tick,events)
  if(me.foot)runFoot(me,input,world,tick,emit,t)
  if(!me.foot&&me.hp)for(const r of g.rings){
    if(!throughRing(local.s,r))continue
    r.found=true;g.found++;local.s.nitro=1;local.s.empty=false;local.s.score+=500
    message(g.found===8?'All rings!  +500':'Ring '+g.found+'/8  +500',1.35)
    audio.event(g.found===8?'finish':'gate')
  }
  local.score=local.s.score
  for(let i=1;i<list.length;i++){
    const p=list[i],s=p.s
    if(p.finish!=null)continue
    if(!g.online){
      upkeep(s,world,tick)
      if(!s.hp&&!s.fire&&!s.boom&&!s.crash){
        respawn(s,world,g.race?(p.next+world.gates.length-1)%world.gates.length:0)
      }
      const goal=me.foot||me
      const ai=g.mode==='mayhem'?chaseBot(s,goal,world,g.elapsed,p.slot):botControl(s,world,p.next,p.slot)
      if(world.open)yardStep(s,ai,world,tick,()=>{},t)
      else step(s,ai,world,tick)

      if(chaos&&g.elapsed>6&&s.speed>16&&g.elapsed-p.mineAt>12+p.slot*2&&
          list.some(q=>q!==p&&q.finish==null&&dist(s,q.s)<22&&
            (s.x-q.s.x)*Math.sin(s.yaw)-(s.z-q.s.z)*Math.cos(s.yaw)>5))drop(p)
    }
    for(let j=0;j<(g.online?1:i);j++){
      const q=list[j]
      if(q.finish!=null)continue
      if(q.s.foot)runOver(q.s,s,emit)
      bump(q.s,s,chaos,j===0?(q.s.foot?emptyEvents:emit):undefined)
      if(!g.online)bump(s,q.s,chaos)
    }
  }
  // A boom lasts long enough to reach remote riders across a dropped snapshot.
  for(const source of list){
    if(source.s.boom>0&&!source.burst){
      for(const target of g.online?[local]:list)shock(source.s,target.s,target===local?emit:undefined)
    }
    source.burst=source.s.boom>0
  }
  if(chaos)hazards(g)
  if(!g.online&&g.race){
    for(const p of list)progress(g,p)
    const gap=p=>dist(p.s,world.gates[p.next])
    list.slice().sort((a,b)=>(a.finish??Infinity)-(b.finish??Infinity)||b.passed-a.passed||gap(a)-gap(b)).forEach((p,i)=>p.rank=i+1)
  }
}
const hud=Object.fromEntries('speed nitro stat clock map gate link riders count notice float pop bomb boost loadBar padReverse preloadTip arm exit locate condition stateHint clutch gas brake stunt1 stunt2 play'.split(' ').map(k=>[k,$('#'+k)]))
const set=(el,text)=>{if(el.textContent!==text)el.textContent=text}
function drawAtlas(){
  const el=$('#atlas')
  if(el&&game)map(el,world,game.players,game.players[0].s,-1,[],game.cars)
}
function statusHud(g,s){
  const f=s.foot,down=fallen(s),burn=s.fire>0,chaos=explosive(g.mode)
  if(g.walking!==!!f||g.scheme!==prefs.classic){
    g.walking=!!f;g.scheme=prefs.classic
    document.body.classList.toggle('classic',prefs.classic||!!f)
    hud.play.classList.toggle('onFoot',!!f)
    for(const [k,ride,walk] of [['stunt1','Stunt 1','Jump'],['stunt2','Stunt 2','Dive'],['boost','Nitro','Sprint'],['brake','Brake','Back'],['gas','Gas','Run']]){
      set(hud[k].lastElementChild,f?walk:ride)
    }
  }
  hud.play.classList.toggle('fallen',down)
  hud.condition.hidden=s.hp===100
  hud.condition.firstElementChild.style.transform='scaleX('+s.hp/100+')'
  hud.condition.classList.toggle('bad',s.hp<35)
  hud.arm.disabled=!s.hp||down||g.elapsed<0
  const confirmFuse=!hud.arm.disabled&&g.armed>g.elapsed
  set(hud.arm.lastElementChild,confirmFuse?'Again':'Fuse')
  hud.arm.classList.toggle('hot',confirmFuse)
  set(hud.exit.lastElementChild,down?(s.down&&s.hp?'Walk':'Get up'):f?'Ride':'Bail')
  hud.exit.classList.toggle('hot',burn&&!f)
  hud.exit.disabled=!!(!down&&(f?f.tumble:s.crash))
  const task=job(s)
  hud.clutch.disabled=!!f&&(!task||!!s.service||!!s.repairWait)
  set(hud.clutch.lastElementChild,f?s.repairWait?Math.ceil(s.repairWait)+'s':task||'Repair':'Clutch')
  hud.locate.hidden=!f||down
  hud.gate.hidden=!g.race||!!f
  if(f){
    const d=Math.hypot(f.x-s.x,f.y-s.y,f.z-s.z)
    const a=Math.atan2(s.x-f.x,f.z-s.z)-view.yaw
    hud.locate.firstElementChild.style.transform='rotate('+a+'rad)'
    set(hud.locate.lastElementChild,(s.hp?'ATV ':'Wreck ')+Math.ceil(d)+' m')
  }
  const label=down?(s.down&&s.hp?'Gas to ride':'Press to get up'):
    burn?(f?'Get clear':'Bail')+' · '+s.fire.toFixed(1)+'s':
    s.service?(s.delivery?'Delivery':'Repair')+' · '+s.service.toFixed(1)+'s':
    f&&!s.hp&&!s.boom?'Call a new ATV':s.ghost>0?'Ghost ride':s.hp<100&&s.hp>0?'ATV '+s.hp+'%':''
  set(hud.stateHint,label)
  hud.stateHint.hidden=!label
  hud.stateHint.classList.toggle('danger',burn||down)
  if(chaos){
    const b=f||s,wait=Math.ceil(5.1-(g.elapsed-g.players[0].mineAt))
    hud.bomb.disabled=wait>0||!!b.deck||!!b.air||g.elapsed<0||!!b.crash||!!b.tumble||down
    set(hud.bomb.lastElementChild,wait>0?wait+'s':'Mine')
  }
}
function updateHud(g,p,s,now){
  const {race,mode,elapsed}=g,c=Math.ceil(-elapsed)
  const n=c>0?String(c):elapsed<.8&&(mode!=='free'||g.online)?'GO!':''
  if(n!==g.count){
    set(hud.count,n);g.count=n
    if(n)audio.event(c>0?'count':'go')
  }
  statusHud(g,s)
  const body=s.foot||s
  set(hud.padReverse,body.speed<-.5?'R':'')
  set(hud.speed,String(Math.round(Math.abs(body.speed)*2.237)))
  hud.nitro.style.transform='scaleX('+s.nitro+')'
  set(hud.stat,race?'P'+p.rank+'/'+(net.room?.players.length||g.players.length)+'   ·   LAP '+p.lap+'/2':s.score.toLocaleString('en-US')+' PTS')
  set(hud.clock,mode==='style'?fmt(120-Math.max(0,elapsed)):world.open?(body.deck?'On board':'Train '+Math.round(dist(g.cars[0],body))+' m'):mode==='mayhem'?'Total Chaos':mode==='free'?'Rings '+g.found+'/8':fmt(elapsed))
  if(now>noticeUntil)set(hud.notice,'')
  const loading=s.preload>0&&!s.kick&&!s.crash
  hud.preloadTip.hidden=!!s.foot||!prefs.classic||s.air>0||s.crash>0||loading||elapsed>11||elapsed<0||g.pacing||g.learned
  if(s.kick)g.learned=true
  hud.loadBar.hidden=!loading
  if(loading){
    hud.loadBar.firstElementChild.style.transform='scaleX('+s.preload+')'
    hud.loadBar.classList.toggle('full',s.preload>.9)
  }
  set(hud.float,s.foot||s.launched||n?'':loading?(s.spring?'Loaded':'↑ Snap  '+Math.round(s.preload*100)+'%'):
    s.air>.19?((s.trick?titles[s.trick]+' · ':'')+s.air.toFixed(1)+'s'):s.clutch?'Clutch':s.charge>.1?'Pop '+Math.round(s.charge*100)+'%':s.drifting?'Drift':'')
  set(hud.pop.lastElementChild,s.air>.06?'Trick':'Pop')
  hud.pop.classList.toggle('charging',s.charge>.85)
  hud.boost.disabled=!s.foot&&(s.empty||!s.nitro)
  if(g.online){
    const lead=!race&&g.players.length>1?'P'+p.rank+'/'+g.players.length+' · ':''
    set(hud.link,net.status==='online'?lead+net.room.code+' · '+net.ping+' ms':'Reconnecting…')
  }
  if(race){
    if(g.next!==p.next){
      audio.event('gate');g.next=p.next
      if(p.next===1)message('Final lap',1.5)
    }
    const gate=world.gates[p.next],yaw=Math.atan2(gate.x-s.x,s.z-gate.z)
    hud.gate.firstElementChild.style.transform='rotate('+(yaw-view.yaw)+'rad)'
    set(hud.gate.lastElementChild,Math.ceil(dist(s,gate))+' M')
  }
  if(now>g.mapTime){
    map(hud.map,world,g.players,s,race?p.next:-1,g.rings,g.cars)
    if(dialog==='overview')drawAtlas()
    g.mapTime=now+75
  }
  for(let i=1;i<g.players.length;i++){
    const q=g.players[i]
    let tag=hud.riders.children[i-1]
    if(!tag){tag=document.createElement('span');hud.riders.append(tag)}
    const other=q.s.foot||q.s
    const ahead=(other.x-body.x)*Math.sin(view.yaw)-(other.z-body.z)*Math.cos(view.yaw)
    const xy=ahead>-2.3&&dist(other,body)<78&&view.project(q.s)
    tag.hidden=!xy||q.finish!=null
    if(!tag.hidden){
      set(tag,q.name);tag.style.setProperty('--paint',q.color)
      tag.style.transform='translate('+xy[0]+'px,'+xy[1]+'px) translate(-50%,-100%)'
    }
  }
  while(hud.riders.children.length>=g.players.length)hud.riders.lastChild.remove()
}
function runFrame(dt,ms){
  const g=game
  if(g.ended){
    if(g.online&&net.room?.phase==='playing'&&dialog==='results'){
      const key=net.room.players.map(p=>[p.id,p.finish,p.lap,p.rank].join('/')).join()
      if(g.resultKey!==key){
        const y=$('#panel').scrollTop
        results();$('#panel').scrollTop=y;g.resultKey=key
      }
    }
    return
  }
  if(g.online&&net.status!=='online')return
  if(g.online){g.elapsed=net.elapsed;syncRiders()}
  const p=g.players[0],s=p.s
  const input=combine(control,dialog?null:pad.sample,!dialog&&!s.foot&&!s.down&&prefs.auto&&pad.allowAuto,prefs.classic)
  if(!dialog&&s.foot){
    input.boost=input.boost||control.sprint
    input.jump=g.jump
    input.dive=g.dive
  }
  g.throttle=input.gas
  acc=Math.min(.2,acc+dt)
  while(acc>=tick){simulate(g,input);input.flick=control.flick=input.jump=input.dive=g.jump=g.dive=false;acc-=tick}
  if(g.online&&p.finish==null)net.send(s)
  if(p.finish!=null||(!g.online&&g.mode==='style'&&g.elapsed>=120)){finish();return}
  if(!document.hidden&&!dialog)view.adapt(ms)
  if(world.open)g.cars=trainAt(g.elapsed)
  view.draw(g.players.filter(q=>q.finish==null),s,g.mines,g.race?p.next:-1,dt,false,g.elapsed,input.look)
  updateHud(g,p,s,performance.now())
  pad.hud(s,g,input)
  for(const rider of g.players)rider.s.uid=rider.id
  audio.frame(s,input,g.players.slice(1).map(p=>p.s),dt)
  if(world.open)audio.train(g.cars,s)
}
controls(action,()=>prefs.classic)
init()
if(invite.length===5)multiplayer()

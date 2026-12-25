(()=>{
'use strict'
const $=x=>document.getElementById(x),field=$('room'),c=field.getContext('2d'),panel=$('sheet'),calls=[...document.querySelectorAll('[data-play]')],live=document.querySelector('.live')
const gold='#ffda54',ink='#121631',colors=['#6bcdff','#ff7057']
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
let coarse=matchMedia('(pointer:coarse)').matches||innerWidth<741
let s=League.session(),wall=Cellar.build(),t=0,confetti=[],floats=[],rumble=0,noticeUntil=0,lastUI='',lastNoise=-1,sticks=[{},{}],held={},padKeys=[],padActive=false,joy=null,walk=null,endedAt=-1,showEnd=false,modeChoice=false
let muted=false,ctx=null,burstNoise=null
try{muted=localStorage.getItem('indoor.mute')==='true'}catch{}
function audio(){
 if(muted)return
 try{
 if(!ctx){
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return
  ctx=new Audio()
  burstNoise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.45),ctx.sampleRate)
  let a=burstNoise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
 }
 if(ctx.state==='suspended')ctx.resume()
 }catch{}
}
function fx(f,end,len,volume=.05,kind='sine',delay=0){
 if(!ctx||muted)return
 let when=ctx.currentTime+delay,amp=ctx.createGain(),node
 if(kind==='noise'){
  node=ctx.createBufferSource();node.buffer=burstNoise
  let filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=f;node.connect(filter);filter.connect(amp)
 }else{
  node=ctx.createOscillator();node.type=kind;node.frequency.setValueAtTime(f,when);node.frequency.exponentialRampToValueAtTime(end,when+len);node.connect(amp)
 }
 amp.gain.setValueAtTime(.00001,when);amp.gain.linearRampToValueAtTime(volume,when+.005);amp.gain.exponentialRampToValueAtTime(.00001,when+len)
 amp.connect(ctx.destination);node.start(when);node.stop(when+len+.01)
}
function blip(){audio();fx(360,420,.06,.04,'square')}
function soundUI(){
 $('sound').setAttribute('aria-label',muted?'Turn on game sounds':'Mute game sounds')
 $('sound').title=muted?'Unmute':'Mute'
 $('waves').setAttribute('d',muted?'M15 8l7 8m0-8-7 8':'M15 8l2 2v4l-2 2m3-12 4 4v8l-4 4')
}
$('sound').onclick=()=>{muted=!muted;try{localStorage.setItem('indoor.mute',muted)}catch{}soundUI();blip()}
soundUI()
function marks(){
 Kids.portrait($('big').getContext('2d'),0,0,0)
 Kids.portrait($('lil').getContext('2d'),1,0,0)
 let l=$('logo').getContext('2d')
 l.fillStyle='#fff5d2';l.fillRect(5,6,14,2);l.fillRect(1,10,15,2);l.fillStyle='#e89832';l.fillRect(5,14,13,2)
 let icon=[
'..............nnnnnnn',
'..........nnnnbbbwwwn',
'........nnbbbbttwwwwn',
'......nnbbtttttowwwtn',
'.....nwwtttowtttttttn',
'...nnwwwwttwwowttttbn',
'..nbbbwwwtowwwtttrbbn',
'.nbbtttowwwowtttrbbn.',
'nbbtttowowtwwttrbbbn.',
'nbttttttwtttttrbbbn..',
'nttttttttttttrbbbn...',
'nbtttwtttttrbbbn.....',
'nbbtwwwttrbbbn.......',
'nbbbwwwbbbbnn........',
'nnnbbwwbnnn..........',
'...nnnnn.............']
 let pal={n:'#111226',b:'#8b372c',t:'#da652f',w:'#fff8dc',o:'#ffb655',r:'#ad4227'}
 icon.forEach((line,y)=>[...line].forEach((ch,x)=>{if(pal[ch]){l.fillStyle=pal[ch];l.fillRect(x+12,y+3,1,1)}}))
 for(let i=0;i<15;i++)$('volume').append(document.createElement('i'))
}
function chalk(which,lit,def){
 let a=calls[which].querySelector('canvas').getContext('2d')
 a.clearRect(0,0,28,20)
 const white=lit?gold:'#cde2ff',start=lit?gold:'#72befe'
 function dot(x,y){a.fillStyle=start;a.fillRect(x-2,y-1,5,3);a.fillRect(x-1,y-2,3,5)}
 function segment(x,y,u,v){a.fillStyle=white;let n=Math.max(Math.abs(u-x),Math.abs(v-y));for(let j=0;j<=n;j++)a.fillRect(Math.round(x+(u-x)*j/n),Math.round(y+(v-y)*j/n),2,2)}
 if(def){
  for(let i=0;i<3;i++){let x=i*9+4;segment(x,4,x,14);dot(x,[4,10,15][which])}
 }else{
  let y=[11,4,3][which];dot(3,16);segment(4,15,which?11:8,which?15:11);segment(which?11:8,which?15:11,which===2?11:22,y)
  if(which===2){segment(11,y,22,y);segment(18,0,22,3);segment(22,3,18,7)}
  else{segment(17,y-(which===1?0:4),22,y);segment(22,y,22-(which?0:4),y+5)}
 }
}
function update(){
 let def=!s.local&&s.side===1,playing=s.phase==='live'||s.phase==='dead'
 let current=[s.phase,s.side,s.down,s.play,s.shade,s.mode,s.local,s.calls,s.passed,padActive,coarse,s.warning,!!s.air,s.kids[0].cool>.05].join('/')
 if(current!==lastUI){
  lastUI=current
  $('score0').textContent=s.score[0];$('score1').textContent=s.score[1]
  $('hRole').textContent=s.local?'P1':s.side?'Defense':'You'
  $('aRole').textContent=s.local?'P2':s.side?'Offense':'CPU'
  $('down').textContent=['','1st','2nd','3rd','4th'][s.down]+' & Goal'
  $('target').textContent=s.mode===3?'Last stop':s.mode===2?'The Catch':s.mode===1&&s.score[0]===0?'The Drive':s.mode===1?'Overtime':'First to 14'
  const opts=def?['Deep','Middle','Blitz']:['Run','Slant','Bomb']
  calls.forEach((el,i)=>{
   let on=(def?s.shade:s.play)===i;el.querySelector('span').textContent=opts[i];el.classList.toggle('chosen',on);el.setAttribute('aria-pressed',String(on));el.disabled=s.rules.pass&&i===0
   chalk(i,on,def)
  })
  let snapKey=padActive?'A':s.local&&s.side?'Enter':'Space'
  $('snap').innerHTML=(s.phase==='over'?'Result':def?'Ready':s.play?'Snap & pass':'Snap ball')+' <kbd>'+snapKey+'</kbd>'
  $('deck').hidden=playing;live.hidden=!playing
  let p=s.kids[0],q=$('quip')
  if(playing){
   $('pass').hidden=s.side===1||s.passed
   $('burst').disabled=p.cool>.05||s.phase==='dead'
   $('burst').textContent=p.cool>.05?'Wait':s.side?'Dive':'Burst'
   $('pass').textContent='Throw'
   const move=padActive?'Left stick':s.local?'WASD':'WASD or arrows'
   $('liveText').textContent=s.local?'P1 · WASD / Space     P2 · Arrows / Enter':move+' to move   ·   '+(padActive?'A':'Space')+(s.side?' to dive':' to burst')+(s.passed||s.side?'':'   ·   '+(padActive?'X':'E')+' to throw')
   q.textContent=s.phase==='dead'?s.recap:s.air?(s.side?'Cut off the landing spot for an interception.':'You’re the receiver now. Race to the ring!'):s.side?'Tag Lil Bro before he reaches the blue end zone.':'Run to the red end zone. Watch those poles!'
   if(s.local&&s.phase==='live')q.textContent=League.names[s.side]+' has the ball. '+(s.side?'Go left!':'Go right!')+'  P1 throws with E. P2 throws with /.'
  }else{
   let hints=['“You’re the whole team. I’m the whole other team.”','“The couch is out. The pole is definitely in.”','“That was a first down in a real stadium.”','“You do the crowd. I’ll do the announcer.”','“If Dad asks, we’re folding laundry.”','“Last play of the Super Bowl. Again.”','“No replays. We don’t have a camera.”']
   let lead=s.warning?'One more crash…':def?'On defense':s.rules.pass?'Catch it in red':s.local?'P'+(s.side+1)+' · Go '+(s.side?'left':'right'):s.play?'You throw and catch':'Score on the right'
   let msg=s.warning?'Keep it down. They heard that upstairs.':s.rules.pass?'Try a bomb. Aim for the top of the red end zone.':def?'Tag him before he reaches blue.':s.play?(coarse?'Tap the rug to aim.':'Click the rug to aim.'):s.calls?(s.calls===1?'Wait until he charges, then throw over his head.':hints[s.calls%hints.length]):coarse?'Drag the stick after the snap. Stay quiet!':padActive?'Move with the left stick. A to burst.':'Move with WASD or arrows. Keep it down!'
   q.textContent='';let b=document.createElement('b');b.textContent=lead+'. ';q.append(b,document.createTextNode(msg))
  }
 }
 let amount=Math.round(s.noise)
 if(amount!==lastNoise){
  let n=$('volume');n.setAttribute('aria-valuenow',amount)
  Array.from(n.children).forEach((el,i)=>el.style.background=i<Math.ceil(amount*.15)?(i<7?'#6ce79f':i<11?gold:'#ff7156'):'')
  $('warn').textContent=s.warning?'Warned':amount>=40?'Careful':'Quiet'
  $('warn').style.color=s.warning?'#ff8367':amount>=40?gold:'#71e2ad'
  lastNoise=amount
 }
}
function popup(title,details='',duration=1.1){
 const el=$('notice');noticeUntil=t+duration;el.hidden=false;el.textContent=title
 if(details){let d=document.createElement('small');d.textContent=details;el.append(d)}
}
function fxText(p,word,color=gold){floats.push({x:p.x,y:p.y,word,color,ttl:.72})}
function events(){
 for(let e of s.events){
  switch(e.kind){
  case 'snap':fx(260,130,.087,.07,'triangle');fx(1120,250,.095,.036,'noise');break
  case 'throw':fx(1800,100,.25,.028,'noise');break
  case 'catch':fx(220,75,.14,.11);fxText(e.p,'GOT IT!');break
  case 'step':fx(113,64,.058,.013);break
  case 'burst':fx(410,110,.19,.037,'noise');break
  case 'bump':fx(155,41,.28,.16,'triangle');fx(840,50,.19,.11,'noise');fxText(e.pos,e.what==='support pole'?'CLANG!':'THUD!','#ff9760');rumble=4;break
  case 'warn':popup('“Keep it down!”','Footsteps upstairs…',2);for(let d of [0,.23,.48])fx(140,55,.18,.145,'triangle',d);break
  case 'tag':fx(124,54,.19,.125);fx(620,130,.16,.1,'noise');rumble=2;break
  case 'drop':fx(240,65,.31,.045,'triangle');break
  case 'td':
   for(let j=0;j<72;j++)confetti.push({x:e.p.x,y:e.p.y,vx:(Math.random()-.5)*245,vy:-80-Math.random()*133,r:Math.random(),ttl:1+Math.random(),color:[gold,colors[0],colors[1],'#fff3cf','#73e0ba'][j%5]})
   fx(1300,400,.43,.14,'noise');fx(300,730,.2,.045,'triangle');break
  case 'caught':fx(205,61,.42,.09,'triangle');rumble=5;break
  }
 }
 s.events=[]
}
function label(x,y,str,color,size=9){
 c.font=size+'px Cellar, monospace';c.textAlign='center';c.textBaseline='middle'
 c.lineWidth=2;c.strokeStyle=ink;c.strokeText(str,x,y+1);c.fillStyle=color;c.fillText(str,x,y)
}
function guide(){
 let p=s.kids[s.side],d=League.sign(s.side),def=s.side&&!s.local
 let q=s.play&&!def?League.receiveSpot(s):{x:League.clamp(p.x+d*102,49,511),y:p.y-14}
 let x=p.x,y=p.y,dy=q.y-y,dx=q.x-x,n=Math.hypot(dx,dy)
 let col=def?'#ffb19a':gold
 if(n<20)return
 for(let j=16+((t*13)%8);j<n-6;j+=8){
   let f=j/n,u=Math.round(x+dx*f),v=Math.round(y+dy*f-(s.play||def?0:6)*Math.sin(Math.PI*f))
   c.fillStyle='#4034397a';c.fillRect(u-2,v,5,3)
   c.fillStyle=col;c.fillRect(u-2,v-1,5,2)
 }
 if(s.play&&!def)ring(q,col)
 else{
  c.fillStyle=col
  for(let j=0;j<8;j++){let z=j;c.fillRect(Math.round(q.x)-d*j,q.y-z,2,3);c.fillRect(Math.round(q.x)-d*j,q.y+z,2,3)}
 }
}
function ring(q,col){
 let r=Math.round(10+Math.sin(t*6))
 c.strokeStyle=col;c.lineWidth=2;c.beginPath();c.ellipse(q.x,q.y,r,r*.7,0,0,Math.PI*2);c.stroke()
 c.fillStyle=col;c.fillRect(q.x-3,q.y-1,7,2);c.fillRect(q.x-1,q.y-3,2,6)
}
function marker(p){
 let ready=s.phase==='ready',a=p.team?colors[1]:gold
 let x=Math.round(p.x),y=Math.round(p.y)-24+Math.round(Math.sin(t*4))
 if(ready)label(x,y-7,s.local?'P'+(p.team+1):p.team?'CPU':'YOU',a,10)
 for(let i=0;i<5;i++){c.fillStyle=ink;c.fillRect(x-5+i,y+i,11-i*2,3);c.fillStyle=a;c.fillRect(x-4+i,y+i,9-i*2,1)}
}
function draw(dt){
 c.imageSmoothingEnabled=false;c.save()
 if(rumble>.3&&!reduced)c.translate(Math.round((Math.random()-.5)*rumble),Math.round((Math.random()-.5)*rumble))
 rumble*=Math.exp(-dt*10);c.drawImage(wall,0,0)
 // Tiny highlights on the TV, and the light coming on over the stairs.
 if(Math.sin(t*3)>.1){c.fillStyle='#b2ebff12';c.fillRect(27,43,40,23)}
 if(s.warning){c.fillStyle='#ffc94c3a';c.fillRect(289,215,82,45);label(330,236,'SHHH!',gold,10)}
 if(s.phase==='ready')guide()
 if(s.air)ring(s.air.to,gold)
 if(s.target)ring(s.target,'#cbeaff')
 let o=s.kids[s.side]
 if(s.phase==='ready'||s.phase==='live'){
  c.strokeStyle=s.side?'#ff8772':'#8edcff';c.lineWidth=1.6;c.beginPath();c.ellipse(o.x,o.y+10,14,5,0,0,Math.PI*2);c.stroke()
 }
 for(let k of [...s.kids,...Cellar.objects.filter(f=>f.pole)].sort((a,b)=>a.y-b.y)){
   if(k.pole){Cellar.post(c,k);continue}
   let owns=(s.phase==='dead'||s.phase==='over')?(s.lastTag==='td'?k.pose==='cheer':s.lastTag==='pick'?k.pose==='cheer':false):s.side===k.team&&!s.air
   if(k.burst>0){
     for(let j=0;j<4;j++){c.fillStyle=colors[k.team];c.fillRect(Math.round(k.x-k.bx*(14+Math.random()*9)),Math.round(k.y-k.by*14-7+4*j),4,1)}
   }
   Kids.draw(c,{...k,t,run:s.phase==='live'?k.run:0,ball:owns},1.25)
 }
 if(s.phase==='ready'||s.phase==='live')s.kids.forEach(marker)
 if(s.air){
   let a=s.air,{x,y}=a.point,f=a.elapsed/a.flight
   c.fillStyle='#291b295e';c.fillRect(x-4,y,8,3)
   Kids.football(c,x,y-6-Math.sin(f*Math.PI)*34,t*11,1.4)
 }
 floats=floats.filter(m=>(m.ttl-=dt)>0)
 for(let f of floats)label(League.clamp(f.x,26,534),f.y-36-(.72-f.ttl)*26,f.word,f.color,11)
 confetti=confetti.filter(m=>(m.ttl-=dt)>0)
 for(let f of confetti){f.x+=f.vx*dt;f.vy+=dt*297;f.y+=f.vy*dt;c.fillStyle=f.color;c.fillRect(Math.round(f.x),Math.round(f.y),3,2)}
 c.restore()
}
function resetControls(){
 held={};joy=null;walk=null;sticks=[{},{}];s.target=null
 $('knob').style.transform=''
}
function closeMenu(){
 panel.close();resetControls();field.focus({preventScroll:true})
 if(s.phase==='over')showEnd=false
}
function showMenu(name){
 resetControls()
 let page=$('page')
 page.replaceChildren()
 if(!panel.open)panel.showModal()
 panel.querySelector('h2').textContent=name
 return page
}
function button(parent,title,action,style='',info=''){
 let el=document.createElement('button');el.className=style;el.textContent=title
 if(info){let d=document.createElement('span');d.textContent=info;el.append(d)}
 el.onclick=()=>{blip();action()};parent.append(el);return el
}
function help(){
 let page=showMenu('House rules')
 page.innerHTML='<p><b>Four downs to score.</b> Blue attacks the right end zone. Red attacks the left. Get tagged and the ball stays at that spot. Score seven per touchdown. First to 14 wins.</p><p><b>You’re every player.</b> Run, or call a slant or a bomb. Tap the rug to aim before snapping a pass. You switch to receiver automatically. Beat your brother to the ring or risk a pick.</p><p><b>Stay quiet.</b> Hitting poles, diving and bursting make noise. Let it fade between plays. Fill the meter and both of you get sent upstairs.</p><p><b>Touch</b> · Drag the stick to move. Tap Burst to sprint or Dive to tackle. On defense, pick a starting position before tapping Ready.</p><p><b>Keyboard</b> · WASD or arrows to move, Space to snap, burst or dive, E to throw. Hold Shift for quiet steps. Choose a play with 1, 2 or 3. Esc pauses.</p><p><b>Two players</b> · P1 uses WASD, Space and E. P2 uses arrows, Enter and /. The offense calls the play and snaps. Use two controllers or one for P2 with keys or touch for P1.</p><p><b>Controller</b> · Left stick to run. Shoulder buttons change the play. A snaps, bursts or dives. X throws. Menu pauses.</p>'
 button(page,'Got it',closeMenu,'gold')
 page.scrollTop=0
}
function start(mode,local){
 s=League.session(mode,local);endedAt=-1;modeChoice=local;floats=[];confetti=[];lastUI='';lastNoise=-1;showEnd=false;noticeUntil=0;$('notice').hidden=true;closeMenu();update()
}
function modes(){
 let page=showMenu('Game modes')
 page.innerHTML='<p>Pick a game to start over. Close this menu to keep playing.</p>'
 let r=document.createElement('div');r.className='row';page.append(r)
 button(r,'Solo',()=>{modeChoice=false;modes()},modeChoice?'':'gold')
 button(r,'2 players',()=>{modeChoice=true;modes()},modeChoice?'gold':'')
 let desc=document.createElement('p')
 desc.textContent=modeChoice?'Play side by side on a shared keyboard, two controllers, or touch and a controller.':'Play your brother on the computer, or make up a different ending to a football classic.'
 page.append(desc)
 League.modes.forEach((m,i)=>{
  if(modeChoice&&i>0)return
  button(page,m.name,()=>start(i,modeChoice),'opt'+(i===s.mode&&modeChoice===s.local?' on':''),m.desc)
 })
}
function pause(){
 if(panel.open){closeMenu();return}
 if(s.phase==='over'){end();return}
 let page=showMenu('Timeout')
 page.innerHTML='<p><b>'+s.rules.name+'</b> · '+(s.local?'Two players':'Solo')+'</p><p>'+s.rules.desc+'</p>'
 button(page,'Resume',closeMenu,'gold')
 button(page,'House rules',help)
 button(page,'Game modes',()=>{modeChoice=s.local;modes()})
 button(page,'Restart game',()=>start(s.mode,s.local))
}
function end(){
 showEnd=false;let page=showMenu(s.result)
 page.innerHTML='<p><b>Big Bro '+s.score[0]+' &nbsp;·&nbsp; '+s.score[1]+' Lil Bro</b></p><p>'+s.recap+'</p><p>'+s.calls+' '+(s.calls===1?'snap':'snaps')+' · '+Math.round(s.noise)+'% noise</p>'
 button(page,'Play again',()=>start(s.mode,s.local),'gold')
 button(page,'Game modes',()=>{modeChoice=s.local;modes()})
}
$('help').onclick=help;$('pause').onclick=pause;$('mode').onclick=()=>{modeChoice=s.local;modes()}
panel.querySelector('.close').onclick=closeMenu
panel.oncancel=e=>{e.preventDefault();closeMenu()}
function choose(n){if(s.phase!=='ready')return;blip();League.play(s,n);update();field.focus({preventScroll:true})}
calls.forEach((b,i)=>b.onclick=()=>choose(i))
function cycle(delta){
 let old=s.side&&!s.local?s.shade:s.play
 let n=(old+delta+3)%3
 if(!n&&s.rules.pass)n=delta>0?1:2
 choose(n)
}
function input(i){
 let g=sticks[i],axes=i||!s.local
 let x=+(!!(axes&&held.ArrowRight||!i&&held.KeyD))-+(!!(axes&&held.ArrowLeft||!i&&held.KeyA))
 let y=+(!!(axes&&held.ArrowDown||!i&&held.KeyS))-+(!!(axes&&held.ArrowUp||!i&&held.KeyW))
 if(!x&&!y){
   if(i===0&&joy){x=joy.x;y=joy.y}
   else if(g.x||g.y){x=g.x;y=g.y}
 }
 if(i===0&&(x||y))s.target=null
 return {x,y,soft:!i&&!!held.ShiftLeft}
}
function action(i){
 if(panel.open)return
 audio()
 if(s.phase==='over'){end();return}
 if(s.phase==='ready'){
  if(s.local&&s.side!==i)return
  League.snap(s);$('notice').hidden=true;update();return
 }
 League.burst(s,i,input(i))
}
function pass(i){
 if(s.phase!=='live'||s.side!==i||panel.open)return
 let v=input(i),p=s.kids[i]
 League.throwBall(s,1,{x:p.x+League.sign(i)*80,y:p.y+v.y*49})
}
$('snap').onclick=()=>action(s.local?s.side:0)
$('burst').onpointerdown=e=>{e.preventDefault();action(0)}
$('pass').onpointerdown=e=>{e.preventDefault();pass(0)}
$('burst').onclick=e=>{if(!e.detail)action(0)}
$('pass').onclick=e=>{if(!e.detail)pass(0)}
addEventListener('keydown',e=>{
 let k=e.code
 if(panel.open)return
 if(e.metaKey||e.altKey||e.ctrlKey)return
 if(k==='Escape'||k==='KeyP'){e.preventDefault();if(!e.repeat)pause();return}
 if(!['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','Space','Enter','KeyE','Slash','Digit1','Digit2','Digit3'].includes(k))return
 if((k==='Enter'||k==='Space')&&document.activeElement?.matches('button:focus-visible')&&s.phase!=='live')return
 e.preventDefault();if(e.repeat)return
 padActive=false;held[k]=true
 if(k==='Space')action(0)
 if(k==='Enter')action(s.local?1:0)
 if(k==='KeyE')pass(0)
 if(k==='Slash'&&s.local)pass(1)
 if(k.startsWith('Digit'))choose(Number(k[5])-1)
})
addEventListener('keyup',e=>{delete held[e.code]})
addEventListener('blur',()=>{resetControls();if(!panel.open&&s.phase==='live')pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!panel.open&&s.phase==='live')pause()})
const pad=$('pad')
function drag(e){
 if(!joy||e.pointerId!==joy.id)return
 let r=pad.getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2
 let d=Math.hypot(x,y)||.01,m=Math.min(r.width*.31,d)
 $('knob').style.transform='translate('+x*m/d+'px,'+y*m/d+'px)'
 joy.x=d>5?x/d:0;joy.y=d>5?y/d:0
}
pad.onpointerdown=e=>{e.preventDefault();pad.setPointerCapture(e.pointerId);joy={id:e.pointerId};drag(e)}
pad.onpointermove=drag
pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{if(joy?.id===e.pointerId){joy=null;$('knob').style.transform=''}}
function point(e){
 let r=field.getBoundingClientRect()
 return {x:(e.clientX-r.left)*560/r.width,y:(e.clientY-r.top)*280/r.height}
}
field.onpointerdown=e=>{
 if(s.phase==='over'){end();return}
 let q=point(e)
 if(s.phase==='ready'&&(!s.side||s.local)){
  let dx=(q.x-s.spot)*League.sign(s.side)
  if(dx>15){League.play(s,dx>91?2:1);s.aimPoint=q;update();blip()}
 }else if(s.phase==='live'&&League.free(q)){field.setPointerCapture(e.pointerId);walk=e.pointerId;s.target=q}
}
field.onpointermove=e=>{if(walk===e.pointerId&&s.phase==='live'){let q=point(e);if(League.free(q))s.target=q}}
field.onpointerup=field.onpointercancel=()=>{walk=null}
function controllers(){
 if(!navigator.getGamepads)return
 let gs
 try{gs=Array.from(navigator.getGamepads()).filter(Boolean)}catch{return}
 sticks=[{},{}]
 gs.slice(0,s.local?2:1).forEach((g,j)=>{
   let i=s.local&&gs.length===1?1:j
   let pushed=g.buttons.map(b=>b.pressed),before=padKeys[g.index]||[],tap=n=>pushed[n]&&!before[n]
   let x=(+!!pushed[15])-(+!!pushed[14])||g.axes[0]||0,y=(+!!pushed[13])-(+!!pushed[12])||g.axes[1]||0
   if(Math.hypot(x,y)>.19){sticks[i]={x,y};padActive=true}
   if(pushed.some(Boolean))padActive=true
   if(tap(9))pause()
   else if(panel.open){
    let buttons=Array.from(panel.querySelectorAll('button'))
    if(tap(1))closeMenu()
    else if(tap(12)||tap(13)||tap(14)||tap(15))buttons[(buttons.indexOf(document.activeElement)+(tap(12)||tap(14)?-1:1)+buttons.length)%buttons.length]?.focus()
    else if(tap(0))document.activeElement?.click()
   }else{
    if(!s.local||s.side===i){if(tap(4))cycle(-1);if(tap(5))cycle(1)}
    if(tap(0))action(i)
    if(tap(2))pass(i)
   }
   padKeys[g.index]=pushed
 })
}
function resize(){
 coarse=matchMedia('(pointer:coarse)').matches||innerWidth<741
 Cellar.night($('sky'))
}
let prev=0,bank=0
function frame(now){
 let dt=Math.min(.065,(now-prev)/1000);prev=now
 controllers()
 if(!panel.open){
  t+=dt;bank+=dt
  let was=s.phase,ins=[input(0),input(1)]
  while(bank>=1/120){League.tick(s,ins,1/120);bank-=1/120}
  events()
  if(s.phase!==was||s.phase==='over'&&!showEnd&&s.calls>0&&endedAt<0){
   if(s.phase==='dead'){popup(s.result,s.warning&&s.noise>=61?'“I can hear you two down there!”':s.recap,1.28);resetControls()}
   if(s.phase==='ready'){$('notice').hidden=true;resetControls()}
   if(s.phase==='over'){showEnd=true;endedAt=t;popup(s.result,s.recap,1.5);resetControls()}
  }
  if(showEnd&&t-endedAt>1.52)end()
  if(t>=noticeUntil)$('notice').hidden=true
  update();draw(dt)
 }
 requestAnimationFrame(frame)
}
marks();resize();addEventListener('resize',resize)
document.fonts.load('16px Cellar').then(()=>{wall=Cellar.build()})
update();requestAnimationFrame(frame)
})()

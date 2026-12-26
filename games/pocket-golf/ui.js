import {pros} from './golfer.js'
import {courses} from './courses.js'
import {names,clubs,dist,modes,maxDistance,slope} from './physics.js'
import {score,diff,isCup,standings,result,sum,puttFeet} from './round.js'
export const $=id=>document.getElementById(id)
const paths={
  next:'M9 5l7 7-7 7',prev:'M15 5l-7 7 7 7',down:'M5 9l7 7 7-7',
  arrow:'M4 12h16m-7-7 7 7-7 7',wind:'M12 21V3m-7 7 7-7 7 7',
  flag:'M6 21V3l13 4-13 5M3 21h7',cup:'M7 4h10v5a5 5 0 01-10 0zM7 6H3q0 6 5 6m9-6h4q0 6-5 6m-4 2v6m-5 0h10',
  range:'M22 12a10 10 0 11-20 0 10 10 0 0120 0M17 12a5 5 0 11-10 0 5 5 0 0110 0M12 12h.01',
  gear:'M12 8a4 4 0 100 8 4 4 0 000-8M9 4l1-2h4l1 2 2 1 3 .1 2 4-2 2v2l2 2-2 4-3-.1-2 1-1 2h-4l-1-2-2-1-3 .1-2-4 2-2v-2L2 9l2-4 3 .1z',
  help:'M22 12a10 10 0 11-20 0 10 10 0 0120 0M9 9a3 3 0 116 0c0 3-3 2-3 5m0 3h.01',
  close:'M5 5l14 14M19 5 5 19',pause:'M8 5v14M16 5v14',cam:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 11-8 0 4 4 0 018 0',
  card:'M4 3h16v18H4zM4 9h16M4 15h16M10 9v12',hand:'M4 21h16v-3q-8-6-16 0zM16 8a4 4 0 11-8 0 4 4 0 018 0',
  tune:'M3 7h8m5 0h5M3 17h4m5 0h9M16 7a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0M12 17a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0',
  replay:'M4 10a8 8 0 118 10M4 4v6h6',check:'M4 12l5 5 11-11',stat:'M4 20v-6m8 6V5m8 15V9',
  plus:'M5 12h14M12 5v14',ball:'M19 9a7 7 0 11-14 0 7 7 0 0114 0M8 18q4 3 8 0m-4 2v2'
}
export const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
export const btn=(act,label,cls='',name='')=>'<button class="'+cls+'" data-do="'+act+'" '+(name?'aria-label="'+name+'"':'')+'>'+label+'</button>'
const small=(act,k,name)=>btn(act,icon(k),'square',name)
const ends=(a,b)=>'<span>'+a+'</span><span>'+b+'</span>'
export const row=(act,k,label,title,more='')=>btn(act,icon(k)+'<span><small>'+label+'</small>'+title+'</span>'+more+icon('next'),'row')
const number=n=>('0'+n).slice(-2)
export const yardage=(s,n)=>s.club===13?(n*3).toFixed(1)+' ft':(n<30?n.toFixed(1):Math.round(n))+' yd'
export const length=n=>n<20?(3*n).toFixed(1)+' ft':Math.round(n)+' yd'
export const lieTitle=l=>({sand:'Bunker',tee:'Tee box',ob:'Out of bounds',green:'Green',rough:'Rough',fairway:'Fairway',water:'Water',fringe:'Fringe'}[l])
export const courseName=h=>courses[h.ci]?.name||'Driving range'
const badge=p=>'<b class="dot" style="--shirt:'+p.color+'">'+icon('hand')+'</b>'
export const options=(label,act,labels,index)=>'<div class="pick"><h4>'+label+'</h4><div class="choices">'+labels.map((v,i)=>btn(act+':'+i,v,i===index?'on':'')).join('')+'</div></div>'
const stats=(...items)=>'<div class="stats">'+items.map(([label,val])=>'<span><small>'+label+'</small>'+val+'</span>').join('')+'</div>'
export function hub(p,saved){
  const c=courses[p.course],player=p.roster[0],pro=pros[player.idx]
  $('hud').hidden=true;$('home').hidden=false
  $('home').innerHTML=`<header><img src="crest.svg" alt=""><strong>DFE <em>Sports</em></strong><nav>${small('stats','stat','Career')}${small('help','help','How to play')}${small('settings','gear','Settings')}</nav></header>
    <div id="title"><h1>Pocket <i>Golf</i></h1><small>WORLD TOUR &nbsp; • &nbsp; ${courses.length} COURSES</small></div>
    <div id="menu">
    <div class="selection">${row('courses','flag','Course',c.name)}
    ${row('players','hand','Golfer',p.roster.length===1?pro.name+'  ·  '+(player.left?'LH':'RH'):p.roster.length+' local players')}
    ${row('round','tune','Round',p.count+' hole'+(p.count===1?'':'s')+'  ·  Start on '+number(p.start+1))}</div>
    ${saved?btn('resume',icon('replay')+'Resume · '+courses[saved.order[saved.index][0]].name+' #'+(saved.order[saved.index][1]+1),'resume'):''}
    ${btn('play','Tee off '+icon('arrow'),'primary large')}
    <div class="duo">${btn('tour',icon('cup')+'Majors')}${btn('range',icon('range')+'Driving range')}</div>
    </div>
    <aside><small>${c.location}</small><b>${c.name}</b><span>Hole ${number(p.start+1)} &nbsp; / &nbsp; Par ${c.holes[p.start].par} &nbsp; / &nbsp; ${c.holes[p.start].yards} yd</span></aside>`
}
export function panel(title,body,wide=false,close='close'){
  const m=$('modal');if(m.hidden)document.activeElement?.blur();m.hidden=false;m.className=wide?'wide':''
  const el=m.firstElementChild
  el.innerHTML='<header><h2>'+title+'</h2>'+(close?small(close,'close','Close'):'')+'</header><div class="content">'+body+'</div>';el.scrollTop=0
}
export const close=()=>{$('modal').hidden=true}
export function catalog(p){
  panel('Select a course','<p>Original interpretations · Championship tees</p><div class="coursegrid">'+courses.map((c,i)=>btn('course:'+i,
    '<div class="stripe terrain-'+c.style+'">'+icon(i<4?'cup':'flag')+'</div><span><small>'+(c.major||c.style)+'</small><b>'+c.name+'</b><span>'+c.location+'</span><small>Par '+c.par+' &nbsp; · &nbsp; '+c.yards.toLocaleString()+' yd</small></span>',p.course===i?'on':'' )).join('')+'</div>',true)
}
export function roster(p,sel){
  const player=p.roster[sel],pro=pros[player.idx]
  panel('Choose your golfer',`<div class="pick"><div class="choices">${p.roster.map((a,i)=>btn('tab:'+i,'P'+(i+1),i===sel?'on':'')).join('')}${p.roster.length<4?btn('add',icon('plus')+'Player'):''}${p.roster.length>1?btn('remove','Remove'):''}</div></div>
    <div class="profile">${badge(pro)}<div><b>${pro.name}</b><small>${pro.country} · ${pro.style}</small></div>${options('','hand',['RH','LH'],+player.left)}</div>
    ${stats(['Power',pro.power],['Accuracy',pro.accuracy],['Spin',pro.spin],['Putting',pro.putting])}
    ${btn('apply','Play as '+pro.name+' '+icon('check'),'primary')}
    <p>${pros.length} original tour players. Choose a golfer for each player and pass the device after each hole.</p>
    <div class="progrid">${pros.map((a,i)=>btn('pro:'+i,badge(a)+'<span>'+a.name+'<small>'+a.country+' · '+(a.left?'LH':'RH')+' · '+a.style+'</small></span>',i===player.idx?'on':'')).join('')}</div>`,true)
}
export function setup(p){
  const c=courses[p.course],h=c.holes[p.start]
  panel('Set up a round',`<h3>${c.name}</h3>
    ${options('Holes','count',['1','3','6','9','18'],[1,3,6,9,18].indexOf(p.count))}
    <h4>Start on hole ${number(p.start+1)} · Par ${h.par} · ${h.yards} yd</h4>
    <div class="holes">${c.holes.map((a,i)=>btn('start:'+i,i+1,i===p.start?'on':'')).join('')}</div>
    <p>${h.name} ${p.start+p.count>18?'· Play wraps around to hole 1.':''}</p>
    ${conditions(p)}${btn('apply','Ready '+icon('check'),'primary')}`)
}
export const conditions=p=>options('Wind','wind',['Calm','Breeze','Gusty'],p.wind)+options('Ground','turf',['Soft','Normal','Firm'],p.turf)
export const views=['Wide','Chase','Greenside']
export function mixer(p){
  const slider=(key,title,sample)=>'<div class="mixLine"><label for="'+key+'">'+title+'</label><b id="'+key+'Value">'+p[key]+'%</b>'+btn('listen:'+sample,'Test','','Test '+title)+'<input id="'+key+'" type="range" min="0" max="100" step="'+(key==='airVolume'||key==='rollVolume'?1:5)+'" value="'+p[key]+'" style="--val:'+p[key]+'%"></div>'
  panel('Sound',options('Game audio','sound',['Off','On'],+p.sound)+
    (p.sound?slider('clubVolume','Clubs & ball','strike')+slider('rollVolume','Ball roll','roll')+slider('crowdVolume','Gallery','gallery')+slider('airVolume','Course birds','brook')+'<p>At 0%, the course stays silent between shots.</p>':'')+
    btn('settings','Done','primary'),false,'settings')
}
export function settings(p,inGame){
  panel('Preferences',options('Button swing','swing',['2-click','3-click','One tap'],p.swing)+
    '<p class="helper">'+['Set power with the slider. Start the swing, then time contact.','Start, lock power, then strike at center. The slider only marks a distance.','Set power and aim, then tap for centered contact.'][p.swing]+'</p>'+
    btn('controller','Controller · '+(p.stick?'Right stick':'Buttons only')+icon('next'),'mixLink line')+
    options('Shot guide','guide',['Off','Aim line','Preview'],p.guide)+
    '<p class="helper">'+['Read the terrain without a guide.','The line shows your aim and level distance. Read the wind, slope and roll.','Preview shows the path of a centered strike at the marked power.'][p.guide]+'</p>'+options('Shot camera','follow',views,p.follow)+
    options('Distant ball size','ballSize',['True scale','Small','Large'],p.ballSize)+
    '<p class="helper">'+['True scale can be hard to see on long shots. Try a trail below.','Keeps the ball visible in flight and smaller as it lands.','Keeps the original larger ball visible at a distance.'][p.ballSize]+'</p>'+
    options('Ball tracker','tracker',['Off','Trail','Trail + dot'],p.tracker)+options('Playback speed','rate',['1×','1.6×','2.5×'],p.rate)+options('Graphics','quality',['Battery','High'],p.quality)+btn('mixer','Sound · '+(p.sound?'Mix & volume':'Muted')+icon('next'),'mixLink line')+btn('close','Done','primary'))
}
export function tour(p){
  panel('Major circuit','<p>Take '+pros[p.roster[0].idx].name+' through all four championships against a simulated field of '+(pros.length-1)+' golfers. Lowest total relative to par wins.</p>'+courses.slice(0,4).map((c,i)=>'<div class="leg"><b>'+number(i+1)+'</b><span>'+c.major+'<small>'+c.name+'</small></span></div>').join('')+'<br>'+btn('sprint','Signature 12 '+icon('arrow'),'primary')+btn('cup','Full circuit · 72 holes','line'))
}
export function guide(){
  panel('How to play',`<h3>1. Pick your landing spot</h3><p>Drag to aim. Tap the map twice to set a line and distance, or tap the angle between the arrows to face the flag. The starting line favors the fairway or middle of the green. Club distances assume level ground and still air. Allow for wind, elevation and the run after landing.</p>
    <h3>2. Mark your power</h3><p>In 3-click mode the slider places your own reference on the meter. Tap to start, tap again to lock power as the bar fills, then tap when the returning needle crosses the center. The amber zone beyond 100% adds distance and makes a clean strike harder. Cancel with ×, Esc or B.</p>
    <h3>3. Time contact</h3><p>An early strike goes left for a right-hander and right for a left-hander. A late strike goes the other way. Watch the timing on the result card. In 2-click mode the slider sets power and you time contact. One tap gives clean contact at the power you set.</p>
    <h3>Right-stick swing</h3><p>Pull the right stick down to lift the club. The depth of the pull sets power. Push straight up through center to strike. A crooked path costs distance or bends the shot. On the path display, gold shows the backswing and lime shows the return. Release to center or press B to cancel. Hold RT at full pull for extra power except on putts. A still uses your button swing.</p>
    <h3>Work the ball</h3><p>Tap the club to open the bag and Shape to pick a shot, curve or spin. Draws turn left for right-handers. Fades turn right. Lefties reverse both. Backspin checks the ball. Low drives run farther on firm fairways and downhill.</p>
    <h3>Read a putt</h3><p>Choose the putter range in Shape. Pace is how far the ball would roll on a normal level green. Give it more uphill and less downhill. The slope arrow shows the downhill side and the average cross slope. White dots show local changes. Aim above the break. Too much speed can carry the ball across the cup.</p>
    <h3>Camera and guides</h3><p>The camera cycles through address, landing area, overhead and pin. Switch between Wide, Chase and Greenside during a shot. In Preferences you can change the distant ball size and turn on a trail or tracking dot. Preview shows the predicted path at your chosen power. Aim line shows only direction and stock distance.</p>
    <h3>Scoring</h3><p>Water adds one stroke and drops near the crossing. Out of bounds adds one and returns you to the previous lie. The hole ends at par + 5. Local players finish the hole in turn. Progress is saved on this device after each shot.</p>
    <h3>Keyboard &amp; Xbox</h3><p>← → or left stick aim · ↑ ↓ or stick Y set your mark or power · Q/E or bumpers change club · Hold LT for fine adjustments · Space or A swings · C or Y cycles camera · X opens Shape · M opens map · Esc or Start pauses. D-pad selects controls and B backs out.</p>
    ${btn('close','Got it','primary')}`)
}
export function bag(s){
  panel('Club selection','<div class="bag">'+clubs.map((c,i)=>btn('club:'+i,'<strong>'+c+'</strong><span>'+names[i]+'<small>'+Math.round(maxDistance({...s,mode:'Full',club:i})*(i===13?3:1))+(i===13?' ft roll':' yd carry')+'</small></span>',s.club===i?'on':'' )).join('')+'</div>')
}
export function shape(s){
  panel('Shape the shot',options('Shot type','mode',modes(s.club),modes(s.club).indexOf(s.mode))+
    (s.club===13?'<p>Pace gives the distance on a level, normal green. Use less power downhill or on firm turf. The grid shows slope and the dots run downhill.</p>'+options('Putter range','puttMax',puttFeet.map(n=>n+' ft'),puttFeet.indexOf(Math.round(s.puttMax*3))):
    '<h4>Curve <b id="curvelabel">'+curve(s)+'</b></h4><input id="curve" type="range" min="-100" max="100" step="5" value="'+s.shape*100+'" aria-label="Curve"><div class="ends">'+ends('Draw '+(s.left?'→':'←'),'Fade '+(s.left?'←':'→'))+'</div><h4>Spin <b id="spinlabel">'+spinText(s)+'</b></h4><input id="spin" type="range" min="-100" max="100" step="5" value="'+s.spin*100+'" aria-label="Spin"><div class="ends">'+ends('Roll out','Backspin')+'</div>')+
    '<div id="estimate"></div>'+btn('close','Set shot '+icon('check'),'primary')+btn('reset','Reset shot','line'))
}
export const curve=s=>s.shape?(s.shape<0?'Draw ':'Fade ')+Math.round(Math.abs(s.shape)*100)+'%':'Straight'
export const spinText=s=>s.spin?(s.spin<0?'Run ':'Check ')+Math.round(Math.abs(s.spin)*100)+'%':'Neutral'
export function estimate(s,shot){
  const putt=s.club===13
  const ref=stats(['Power',Math.round(s.power*100)+'%'],[putt?'Pace':'Stock carry',yardage(s,maxDistance(s)*s.power)],putt?['Turf',s.firm<1?'Firm':s.firm>1?'Soft':'Normal']:['Spin',shot.spin+' rpm'])
  $('estimate').innerHTML=s.guide===2?stats(['Carry',length(shot.carry)],['Total',length(shot.total)],['Spin',shot.spin+' rpm']):ref
}
export function scorecard(r,done=false){
  const tour=isCup(r),player=r.players[r.who]
  let html='<p>'+r.order.length+(r.order.length===1?' hole · ':' holes · ')+(tour?'Major circuit':courses[r.order[0][0]].name)+'</p>'
  const perRow=r.type==='sprint'?3:9
  for(let j=0;j<r.order.length;j+=perRow){
    if(tour&&(j===0||r.order[j][0]!==r.order[j-1][0]))html+='<small>'+courses[r.order[j][0]].name+'</small>'
    const seq=r.order.slice(j,j+perRow),holes=seq.map(([c,h])=>courses[c].holes[h])
    const line=(title,list,total,cl='')=>'<tr class="'+cl+'"><th>'+title+'</th>'+list.map(t=>'<td>'+t+'</td>').join('')+'<th>'+total+'</th></tr>'
    html+='<table>'+line('Hole',seq.map(pair=>pair[1]+1),'Σ')+line('Par',holes.map(h=>h.par),sum(holes.map(h=>h.par)))+r.players.map((p,i)=>line(r.players.length>1?'P'+(i+1):'You',seq.map((_,k)=>p.scores[j+k]||'·'),sum(p.scores.slice(j,j+9))||'–','marks')).join('')+'</table>'
  }
  html+=stats(['Shots',sum(player.scores)+(done?0:r.strokes)],['Putts',player.putts],['Penalties',player.penalties])
  if(tour||r.players.length>1){
    html+='<h3>Leaderboard</h3>'
    standings(r).forEach((a,i)=>{html+='<div class="board '+(a.user?'self':'')+'"><span>'+number(i+1)+'</span><b>'+a.name+'</b><span>Thru '+a.holes+'</span><strong>'+diff(a.score)+'</strong></div>'})
  }
  return html
}
export function career(stats){
  panel('Career',statsBlock(stats)+'<p>Solo records and round history are stored on this device.</p>'+stats.history.map(x=>'<div class="leg"><span>'+x.name+'<small>'+x.player+' · '+x.holes+' holes</small></span><b>'+diff(x.score)+'</b></div>').join(''))
}
function statsBlock(s){return stats(['Rounds',s.rounds],['Holes',s.holes],['Birdies',s.birdies])+stats(['Aces',s.aces],['Eagles+',s.eagles],['Long drive',Math.round(s.longest)+' yd'])}
export function rangeStats(shots){
  const avg=key=>Math.round(sum(shots.map(a=>a[key]))/(shots.length||1))
  return stats(['Shots',shots.length],['Avg carry',avg('carry')+' yd'],['Best total',Math.round(Math.max(0,...shots.map(a=>a.total)))+' yd'])+'<p>Choose Fairway under Target to compare runout. Your last 20 shots appear below.</p>'+shots.slice(-20).reverse().map(x=>'<div class="board practice"><strong>'+x.club+'</strong><div><b>'+length(x.carry)+' carry · '+x.run.toFixed(1)+' yd run</b><small>'+x.surface+' · '+x.turf+' · '+x.power+'% · '+x.spin+' rpm</small></div><span>'+length(x.total)+' total<br>'+length(x.off)+' off</span></div>').join('')
}
export {stats,number}

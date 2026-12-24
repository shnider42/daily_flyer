import {makeAtlas} from './atlas.js';
import {collect} from './trips.js';
import {createWorld} from './play.js';
import {icon} from './art.js';
import {animals,habitats,courses,ranks,prizes,traits,skills,clamp,upper,read,fresh,tick,day,pet,care,discover,teach,award,ready,relatives,breed,invite,adopt} from './life.js';
import {saveKey,backupKey,maxBytes,parseSave,replaceSave} from './transfer.js';
const $=id=>document.getElementById(id);
let pendingSave;
let s,world,problem=false,menu='',timer,wasMusic=false,oldHud='',oldPrompt='',actionBlock=0,showBack=false;
try{s=read(localStorage.getItem(saveKey))}catch{s=fresh();problem=true}
try{world=createWorld(s,$('land'),arrived)}
catch(e){$('boot').textContent='Dewdrop Garden needs a browser with WebGL 2 enabled.';throw e}
const atlas=makeAtlas(world);
const curr=()=>pet(s);
const esc=t=>String(t).replace(/[<>&"']/g,v=>'&#'+v.charCodeAt(0)+';');
function note(text,ms=2600){clearTimeout(timer);$('note').textContent=text;$('note').hidden=false;timer=setTimeout(()=>$('note').hidden=true,ms)}
function save(){
 if(problem)return;
 try{localStorage.setItem(saveKey,JSON.stringify(s))}
 catch{problem=true;note('Storage unavailable. This session won’t be saved.',6500)}
}
function sound(){
 let a=$('song');a.volume=.21;
 if(document.hidden||!s.music){a.pause();wasMusic=false;return}
 if(!wasMusic){wasMusic=true;a.play().catch(()=>wasMusic=false)}
}
addEventListener('pointerdown',sound);addEventListener('keydown',sound);
const btn=(a,v,cls='',disabled=false)=>'<button class="btn '+cls+'" data-a="'+a+'" '+(disabled?'disabled':'')+'>'+v+'</button>';
const tile=(a,img,title,sub,cls='',off=false)=>'<button class="tile '+cls+'" data-a="'+a+'" '+(off?'disabled':'')+'>'+img+'<span>'+title+'<small>'+sub+'</small></span></button>';
const pic=(p,cl='')=>'<img class="'+cl+'" alt="" src="'+world.portrait(p)+'">';
const animalPic=a=>'<img alt="" src="'+world.portrait(null,a.id)+'">';
const row=t=>'<div class="row">'+t+'</div>';
const group=t=>'<div class="group">'+t+'</div>';
const bar=(label,n,color,max=99)=>'<div class="bar">'+label+'<progress max="'+max+'" style="--c:'+color+'" value="'+n+'"></progress>'+Math.round(n)+'</div>';
const food=p=>p.food<28?'Hungry':p.food>78?'Full':'Content';
const isTrip=()=>world.area>=0;
const pending=()=>Object.values(s.friends).reduce((a,b)=>a+b,0);
const capacity=()=>s.pets.length>=32;
const readyText=p=>!p.born?'Egg':ready(p)?'Ready to pair':p.bond<20?'Needs '+(20-p.bond)+' bond':'Train a skill to 24';
const skyColor=['#b2ffbf','#54cb62'],pink=['#ffd9f5','#fe86b7'],blue=['#c8efff','#3eb3f8'],cream=['#fffed1','#ffca5a'],purple=['#f9e2ff','#ba91f2'];
function shortcut(a,i,t,[c,d],n){
 return '<button class="shortcut" data-a="'+a+'"><i style="--color:'+c+';--end:'+d+'">'+icon(i)+'</i><em>'+t+'</em>'+(n?'<b>'+n+'</b>':'')+'</button>'
}
function round(a,i,t){return '<button data-a="'+a+'" class="round">'+icon(i)+'<em>'+t+'</em></button>'}
$('menu').innerHTML=icon('gear');
function hud(force=false){
 const p=curr(),area=world.area,found=world.things?.filter(o=>o.found).length||0;
 const stamp=[s.current,p.name,p.food<28,p.born,p.bond,s.fruit,s.stars,area,found,pending(),day(s)].join('|');
 if(force||stamp!==oldHud){
  oldHud=stamp;$('portrait').src=world.portrait(p);$('name').textContent=p.born?p.name:'Egg';
  $('hearts').innerHTML=p.born?[0,1,2,3,4].map(i=>icon('heart',p.bond>20*i?'':'dim')).join(''):'Tap to hatch';
  $('fruit').innerHTML=icon('fruit')+s.fruit;$('stars').innerHTML=icon('star')+s.stars;
  $('placeName').textContent=habitats[area]||'Dewdrop Garden';
  $('day').innerHTML=area<0?icon('sun')+'Day '+day(s):icon('leaf')+found+' / '+world.things.length+' found';
  $('dock').innerHTML=area<0?shortcut('explore','explore','Explore',skyColor)+shortcut('train','train','Train',blue,pending())+shortcut('style','style','Style',pink)+shortcut('race','race','Races',cream)+shortcut('nest','nest','Nursery',purple):
    shortcut('home','home','Garden',skyColor)+shortcut('train','train','Train',blue,pending())+shortcut('style','style','Style',pink)+shortcut('explore','explore','Islands',cream);
 }
 const {type}=world.near(),prompt=[type,area,p.born,p.food<28,world.held,wish].join();
 if(force||prompt!==oldPrompt){
  oldPrompt=prompt;let lead={find:['paw','Find'],home:['home','Return'],drop:['lift','Set down'],hatch:['nest','Hatch'],pet:['paw','Pet'],pick:['fruit','Pick'],swim:['swim','Swim'],nest:['nest','Nursery']}[type];
  $('buttons').innerHTML=round('primary',...lead)+(isTrip()?round('jump','ball','Jump'):world.held?round('pet','paw','Pet'):round('lift','lift','Lift'))+(p.born?round('feed','fruit','Feed'):round('cycle','leaf','Switch'));
  $('extra').innerHTML=!isTrip()&&type==='pet'&&p.food<28&&!wish?'<button class="cream" data-a="feed">'+icon('fruit')+esc(p.name)+' is hungry</button>':''
 }
}
let focusIndex=-1;
function panel(key,title,html,preserve=false){
 const el=$('sheet'),scroll=preserve?el.scrollTop:0;reset();focusIndex=-1;
 $('note').hidden=true;menu=key;$('hud').inert=true;$('meet').inert=true;
 el.classList.toggle('atlas',key==='atlas');
 el.innerHTML='<header><h1 id="heading">'+title+'</h1><button data-a="back" aria-label="Close" class="cream">'+icon('close')+'</button></header><div id="content">'+html+'</div>';
 $('shade').hidden=false;el.scrollTop=scroll;
}
function close(){menu='';$('hud').inert=false;$('meet').inert=false;$('shade').hidden=true;$('sheet').innerHTML='';reset();hud(true)}
function back(){
 if(menu==='pauseRace'){close();return}
 if(menu==='finish'){returnFromMeet();return}
 if(menu==='help'||menu==='import'){settings();return}
 if(menu==='named'){journal();return}
 if(menu==='partners'){nursery();return}
 close()
}
function faces(){
 return '<div class="group faces">'+s.pets.map(p=>'<button data-a="select:'+p.uid+'" class="'+(p.uid===s.current?'on':'')+'">'+pic(p)+'<span>'+esc(p.born?p.name:'Egg')+'</span></button>').join('')+'</div>'
}
function journal(){
 const p=curr();
 if(!p.born){panel('profile','A new egg',faces()+row(pic(p,'big')+'<p>Choose Hatch to welcome a new friend. You can name them after they hatch.</p>')+btn('hatch','Hatch','action'));return}
 let details='<h2>'+esc(p.name)+'</h2><p>'+upper(p.alignment)+' · '+food(p)+'<br>'+upper(p.pattern)+' coat · '+upper(p.talent)+' talent<br>'+p.wins+' wins in '+p.races+' races</p>';
 const look=p.stage?(p.stage===2?'Enhanced · ':'')+traits[skills.indexOf(p.dominant)]:'Train a skill to 24 for the first visible change.';
 panel('profile','Garden journal',(!isTrip()?faces():'')+row(pic(p,'big')+'<div>'+details+'</div>')+
 bar('Bond',p.bond,'#ff7295',100)+bar('Food',p.food,'#ffb540',100)+
 skills.map((k,i)=>bar(upper(k),p.stats[k],['#8bd049','#35c6fc','#b595fa','#ff8557','#ffc422'][i])).join('')+
 '<p>'+look+(p.stage===1?'. The next change comes at 55.':'')+'</p>'+
 (p.parents.length?'<p>Parents · '+p.parents.map(i=>esc(pet(s,i).name)).join(' &amp; ')+'</p>':'')+
 group(btn('name','Rename')+btn('style','Style','alt')+btn('train','Train','action')))
}
function walkTo(item){
 close();world.hike(item)
}
function showAtlas(){
 const a=world.avatar;
 const routes=world.chart.landmarks.map((p,i)=>'<button class="point" data-a="walk:'+i+'"><b>'+(i+1)+'</b>'+esc(p.name)+'<small>'+Math.round(Math.hypot(p.x-a.x,p.z-a.z))+' m</small></button>').join('');
 panel('atlas',(habitats[world.area]||'Dewdrop Garden')+' map',
  '<div class="mapPane"><span class="north">N</span><canvas id="trailChart" width="800" height="800" aria-label="Tap a point on the map to walk there"></canvas>'+
  '<p><i class="self"></i>You'+(isTrip()?'<i></i>Animal<i class="gem"></i>Chest':'')+'</p></div><div class="routes">'+
  '<p>Tap the map or choose a trail stop. Steer to take over.</p>'+
  (world.path?btn('stop','Stop walking','alt'):'')+routes+'</div>');
 atlas.open($('trailChart'),walkTo)
}
function explore(){
 if(!curr().born)return journal();
 panel('explore','Explore with '+esc(curr().name),'<p>Each island has 24 animals and 6 chests. Use Find to walk to the nearest one, or tap the map to choose a route.</p>'+
 habitats.map((name,i)=>{
  const list=animals.filter(a=>a.area===i),known=list.filter(a=>a.id in s.friends).length;
  const found=s.trips?.[i]?.found.length||0;
  return tile('go:'+i,animalPic(list[0]),name,list.map(a=>upper(a.id)).join(' · ')+'<br>'+known+' / 4 species · '+(found===30?'Complete · Start again':found?'Resume · '+found+' / 30 found':'New trail'),['on','','alt'][i])
 }).join(''))
}
function school(){
 const p=curr();if(!p.born)return journal();
 const found=animals.filter(a=>a.id in s.friends).sort((a,b)=>s.friends[b.id]-s.friends[a.id]);
 let html='<p>A lesson trains one skill and fits the matching part. Change it anytime in Style. Extra lessons cost one fruit.</p>';
 if(!isTrip())html+=row(btn('fetch',icon('ball')+' Fetch · Run')+btn('swim',icon('swim')+' Swim'));
 if(!found.length)html+=tile('explore',icon('explore'),'Meet your first animal','Explore one of three islands.','on');
 for(const a of found){
  const n=s.friends[a.id];
  html+=tile('learn:'+a.i,animalPic(a),upper(a.id)+' · '+upper(a.skill)+' '+p.stats[a.skill],a.label+' · '+(n?n+' free lesson'+(n===1?'':'s'):'1 fruit'),n?'on':'',!n&&!s.fruit);
 }
 panel('train','Train '+esc(p.name),html)
}
function style(preserve=false){
 const p=curr();if(!p.born)return journal();
 let options=animals.filter(a=>a.id in s.friends);
 if(!preserve)showBack=false;
 let html=row('<img class="preview" alt="" src="'+world.portrait(p,null,showBack)+'"><div><p>Tap a part to wear or remove it.</p><br>'+btn('turn','Turn around','alt')+'</div>');
 for(const slot of ['ears','hands','back','tail']){
  let choices=options.filter(a=>a.slot===slot);if(!choices.length)continue;
  html+='<h2>'+upper(slot)+'</h2>'+group(choices.map(a=>btn('part:'+a.i,a.label,p.parts[slot]===a.id?'on':'')).join(''))
 }
 if(!options.length)html+=tile('explore',icon('explore'),'Find animal parts','Every new animal unlocks a part.','on');
 html+='<h2>Race prizes</h2>'+(s.hats.length?group(s.hats.map(h=>btn('hat:'+h,upper(h),h===p.hat?'on':'')).join('')):'<p>Finish a race for an accessory.</p>');
 panel('style','Style '+esc(p.name),html+btn('close','Done','action'),preserve)
}
function races(){
 const p=curr();if(!p.born)return journal();
 panel('race','Race day','<p>Cheer up to three times to boost '+esc(p.name)+'. Strong bonds make boosts last longer. A podium earns a bow and a win earns a crown.</p>'+
 courses.map((title,i)=>tile('start:'+i,icon(['leaf','swim','race'][i]),title,
 ['Easy · Run and Power','Intermediate · Swim and Stamina','Advanced · All five skills'][i]+'<br>Finish for a '+prizes[i]+(p.best[i]?' · Best '+p.best[i].toFixed(2)+' s':''),['on','alt',''][i])).join('')+
 (p.food<35?btn('feed','Feed before racing','action'):''))
}
function nursery(){
 const p=curr();
 panel('nest','Nursery',faces()+'<p>Tap a friend to bring them into the garden. Up to five can play outside together. Others rest here.</p>'+
 '<h2>'+esc(p.born?p.name:'New egg')+' · '+readyText(p)+'</h2>'+
 (!p.born?btn('hatch','Hatch egg','action'):'')+
 '<p>Pair two unrelated friends with 20 bond and a skill at 24 each. An egg inherits colors, markings and a talent. Pairing costs two race stars.</p>'+
 btn('partners','Choose parents · 2 '+icon('star'),'action',!ready(p)||capacity())+
 btn('adopt','Adopt an unrelated egg · 5 '+icon('star'),'alt',s.stars<5||capacity())+
 (capacity()?'<p>The nursery is full.</p>':'')+
 (p.born?btn('profile','View journal'):''))
}
function partners(){
 const p=curr(),others=s.pets.filter(q=>q.uid!==p.uid);
 panel('partners','Pair with '+esc(p.name),'<p>A pair can pass on hidden markings. A mix of spots and stripes can reveal stars.</p>'+
 others.map(q=>tile('breed:'+q.uid,pic(q),esc(q.name),relatives(q,p)?'Close relative':ready(q)?upper(q.pattern)+' · '+upper(q.talent)+' · 2 stars':readyText(q),'',!ready(q)||relatives(q,p)||s.stars<2)).join('')+(s.stars<2?btn('race','Race for stars','action'):''))
}
function exportSave(){
 const file=new Blob([JSON.stringify(s)],{type:'application/json'});
 const link=document.createElement('a');
 link.href=URL.createObjectURL(file);link.download='Dewdrop-Garden-Day-'+day(s)+'.json';
 document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
async function loadSave(file){
 try{
  if(file&&file.size>maxBytes)throw Error();
  const data=file?await file.text():localStorage.getItem(backupKey);
  if(menu!=='menu')return;
  pendingSave=parseSave(data);
  panel('import','Replace this garden?','<p>Day '+day(pendingSave)+' · '+pendingSave.pets.length+' friends · '+pendingSave.stars+' stars</p>'+
   '<p>Your garden on this device will be kept as the previous save until the next import.</p>'+
   btn('menu','Cancel')+btn('replace','Replace garden','action'))
 }catch{note('Couldn’t read this save. Your garden is unchanged.',4500)}
}
function settings(){
 pendingSave=null;
 let canRestore=false;
 try{canRestore=!problem&&!!localStorage.getItem(backupKey)}catch{}
 panel('menu','Garden menu',btn('help','How to play','action')+btn('music','Music '+(s.music?'on':'off'),s.music?'on':'')+
 btn('quality',s.quality===1?'Graphics · Full':'Graphics · Battery saver')+btn('center','Reset camera')+
 '<p>'+(problem?'Storage unavailable. This session is temporary.':'Progress saves automatically in this browser. Your friends rest while you’re away.')+'</p>'+
 group(btn('export','Export save')+btn('import','Import save','',problem))+
 '<input id="saveFile" type="file" accept=".json,application/json" hidden>'+
 (canRestore?btn('restore','Restore previous save'):'')+btn('close','Keep playing','alt'))
 $('saveFile').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)loadSave(file)}
}
function help(){
 panel('help','How to play','<h2>In the garden</h2><p>Drag the stick or tap the ground to walk. Drag the view to turn and pinch to zoom. Tap a friend to switch, then pet, feed or lift them. Pick fruit by the trees. Carry a friend into the pond and set them down for a swim.</p>'+
 '<h2>Growing up</h2><p>Tap a request above your friend for extra bond. Petting and feeding encourage Sun alignment, which builds trust. Training and races encourage Moon alignment, which helps your friend keep up on walks. Small changes appear at 24 and 55 in the strongest skill. Tap the portrait to see progress.</p>'+
 '<h2>Adventure</h2><p>Follow the trails or open the round map and pick a destination. Use Find to reach the nearest animal or chest. Your progress on each island is saved. Collect all 30 and revisit for another trip. Use Train to learn a skill. Finish a race for stars and prizes. Visit the nursery to hatch eggs and pair friends.</p>'+
 '<h2>Keyboard</h2><p>WASD or arrows move. Space acts, Shift jumps, Q switches, F feeds and L lifts. J opens the journal. M opens the map. E explores, T trains, R races, N opens the nursery. Esc pauses or goes back.</p>'+
 '<h2>Controller</h2><p>Use both sticks to move and look. A acts or confirms, B jumps or goes back, X feeds, Y lifts. Bumpers switch pets. Press the left stick to answer a request and the right stick to open the map. D-pad opens activities or navigates menus. Left trigger opens the journal, right trigger opens the nursery. Menu pauses.</p>')
}
function switchTo(p){
 world.putDown();invite(s,p);world.switchPet();save();hud(true)
}
function change(type,fn,id){
 const p=curr(),old=[p.stage,p.dominant,p.alignment],text=fn();
 if(!text){note(!s.fruit?'Pick fruit at a tree or find a chest.':p.name+' is full.');return}
 const answered=askedBy===p.uid&&(wish===type||wish==='fetch'&&type==='celebrate');
 if(answered){p.bond=clamp(p.bond+3);wish='';askedBy=-1;nextWish=s.seconds+36}
 world.perform(type,id);
 const gain=p.stage&&(old[0]!==p.stage||p.dominant!==old[1])?traits[skills.indexOf(p.dominant)]:'';
 note(text+(answered?' · +3 extra bond':'')+(gain?' · '+gain:'')+(old[2]!==p.alignment?' · '+upper(p.alignment):''),gain?3700:2350);
 thought(type==='feed'?'fruit':type==='pet'?'heart':'star');save();hud(true)
}
function arrived(type,item){
 const p=curr();
 if(type==='blocked'){note('No clear path. Try a spot nearby.');return}
 if(type==='lift'||type==='drop'){world.perform(type);hud();return}
 if(type==='fetch'){world.perform(type);return}
 if(type==='return')type='fetch';
 if(['pet','feed','hatch','swim','fetch'].includes(type)){
  change(type==='fetch'?'celebrate':type,()=>care(s,p,type));return
 }
 if(type==='teach'){const a=animals[item.i];change(type,()=>teach(s,p,a.i),a.id);return}
 if(type==='find'&&item&&!item.found){
  collect(s,world.area,item);world.sparks(item);
  const area=world.area;
  if(item.i===4){
   s.fruit=Math.min(99,s.fruit+5);if(!s.seen.includes(area))s.seen.push(area);
   note('Treasure found!  +5 fruit')
  }else{
   let a=animals[area*4+item.i],first=discover(s,a.i);
   note((first?'New friend!  ':'')+upper(a.id)+' · '+upper(a.skill)+' lesson ready',2900)
  }
  if(s.trips[area].found.length===world.things.length){
   s.stars+=3;note(habitats[area]+' complete!  +3 stars',3900)
  }
  save();hud(true)
 }
}
function go(id){
 world.travel(id);close();save();atlas.update(performance.now());
 if(id>=0)note(s.trips[id].found.length?'Back on the trail!':'Tap the map or use Find.',2000)
}
let meeting=-1;
function start(id){
 close();$('hud').hidden=true;$('meet').hidden=false;meeting=id;world.meetStart(id);reset()
}
function raceHud(r){
 const a=$('status');
 if(!a.querySelector('progress'))a.innerHTML='<span></span><progress max="1"></progress><span></span>';
 a.firstChild.textContent=r.countdown?'Start':ranks[r.rank-1];a.children[1].value=r.progress;a.lastChild.textContent=r.section;
 $('count').textContent=r.countdown|| (r.time<.56?'Go!':'');
 $('cheer').textContent=r.boosting?'Boost!':'Cheer  × '+r.cheers;$('cheer').disabled=!!r.countdown||!r.cheers||r.boosting||r.progress>=1;
 if(r.done&&!menu){
  const p=curr(),g=award(s,p,meeting,r.rank,r.time);
  save();
  let html=row(pic(p,'big')+'<div><h2>'+courses[meeting]+'</h2><p>'+ranks[r.rank-1]+' place · +'+g.stars+' stars'+(g.items.length?'<br>New · '+g.items.map(upper).join(', '):'')+'</p></div>');
  html+=r.results.map((v,i)=>'<div class="split" style="'+(v.player?'color:#16785a':'')+'"><span>'+ranks[i]+'　'+esc(v.name)+'</span><span>'+v.time.toFixed(2)+' s</span></div>').join('');
  panel('finish','Race results',html+row(btn('again','Race again')+btn('exit','Garden','action')))
 }
}
function returnFromMeet(){world.meetEnd();$('meet').hidden=true;$('hud').hidden=false;close();world.travel(-1);hud(true)}
function act(command){
 if(!command)return;const [a,v]=command.split(':'),n=Number(v),p=curr();sound();
 if(a==='back')return back();
 if(a==='close')return close();
 if(a==='exit')return returnFromMeet();
 if(a==='again'){world.meetEnd();return start(meeting)}
 if(a==='leave')return panel('pauseRace','Race paused',btn('close','Resume','action')+btn('exit','Leave race'));
 if(a==='cheer')return world.cheer();
 if(a==='menu')return settings();
 if(a==='export')return exportSave();
 if(a==='import')return $('saveFile').click();
 if(a==='restore')return loadSave();
 if(a==='replace'&&menu==='import'&&pendingSave){
  try{replaceSave(localStorage,s,pendingSave)}
  catch{return note('Couldn’t save on this device. Your garden is unchanged.',4500)}
  s=pendingSave; // pagehide saves again on reload
  location.reload();return
 }
 if(a==='music'){s.music=!s.music;sound();save();return settings()}
 if(a==='quality'){s.quality=s.quality===1?.75:1;world.resize();world.tick(0,0,0,true);save();return settings()}
 if(a==='center'){close();world.center();return}
 if(a==='help')return help();
 if(a==='name'){
  panel('named','Name your friend',row('<input id="edit" maxlength="12" aria-label="New name" value="'+esc(p.name)+'">'+btn('rename','Save','action')));
  $('edit').focus();$('edit').select();return
 }
 if(a==='rename'){
  const val=$('edit').value.trim();if(!val)return note('Enter a name first.');
  p.name=val.slice(0,12);save();hud();return journal()
 }
 if(a==='select'){switchTo(pet(s,n));if(menu==='nest')return nursery();return journal()}
 if(a==='profile')return journal();
 if(a==='train')return school();
 if(a==='style')return style();
 if(a==='race')return races();
 if(a==='nest')return nursery();
 if(a==='atlas')return showAtlas();
 if(a==='walk')return walkTo(world.chart.landmarks[n]);
 if(a==='stop'){world.stop();return close()}
 if(a==='explore')return explore();
 if(a==='go')return go(n);
 if(a==='home')return go(-1);
 if(a==='start')return start(n);
 if(a==='partners')return partners();
 if(a==='breed'||a==='adopt'){
  world.putDown();const egg=a==='adopt'?adopt(s):breed(s,p,pet(s,n));
  if(!egg)return note('Check the pairing requirements.');
  save();go(-1);world.sparks();note('A new egg! Tap Hatch to meet your friend.');return
 }
 if(a==='turn'){showBack=!showBack;return style(true)}
 if(a==='part'||a==='hat'){
  if(a==='part'){const t=animals[n];if(!(t.id in s.friends))return;p.parts[t.slot]=p.parts[t.slot]===t.id?null:t.id;showBack=['tail','back'].includes(t.slot)}
  else if(s.hats.includes(v))p.hat=p.hat===v?null:v;
  world.updateTeam();save();hud(true);return style(true)
 }
 if(a==='cycle'){
  if(isTrip())return journal();
  const i=(s.team.indexOf(s.current)+1)%s.team.length;
  switchTo(pet(s,s.team[i]));return
 }
 if(a==='primary'){
  const q=world.near();
  if(q.type==='find')return world.command('find',q.item);
  
  if(q.type==='pick'){
   const time=s.picked[q.index];
   if(time!=null&&s.seconds-time<45)return note('Fruit ripens in '+Math.ceil(45-(s.seconds-time))+' s');
   s.picked[q.index]=s.seconds;s.fruit=Math.min(s.fruit+3,99);save();world.sparks();note('Picked 3 fruit');return
  }
  return act(q.type)
 }
 if(a==='jump')return world.jump();
 if(a==='learn'){close();arrived('teach',{i:n});return}
 if(['hatch','pet','lift','drop','feed','swim','fetch'].includes(a)){
  if(!p.born&&!['hatch','lift','drop'].includes(a))return act('hatch');
  if(a==='hatch'&&p.born)return;
  if(a==='feed'&&!s.fruit)return note('Pick fruit near a tree or find a treasure chest.');
  if(a==='feed'&&p.food>=99.5)return note(p.name+' is full.');
  if(a==='lift'&&world.held)return act('drop');
  if(menu)close();
  if(performance.now()<actionBlock)return;
  actionBlock=performance.now()+320;
  if(a==='swim'||a==='fetch')world.putDown();
  world.command(a);return
 }
}
const keys=new Set(),stick={x:0,z:0},pad={x:0,z:0},touches=new Map();let stickId=null,prevButtons=[],lastTap=0;
function reset(){
 keys.clear();stick.x=stick.z=pad.x=pad.z=0;stickId=null;touches.clear();$('nub').style.transform=''
}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-a]');if(btn&&!btn.disabled)act(btn.dataset.a);
 else if(e.target===$('shade'))back()
});
function selectButton(delta,go=false){
 const bs=[...$('content').querySelectorAll('button:not(:disabled)')];if(!bs.length)return;
 focusIndex=focusIndex<0?0:(focusIndex+delta+bs.length)%bs.length;
 bs.forEach((b,i)=>b.classList.toggle('focus',i===focusIndex));
 bs[focusIndex].scrollIntoView({block:'nearest'});if(go)bs[focusIndex].click()
}
const keymap={KeyM:'atlas',Space:'primary',KeyF:'feed',KeyQ:'cycle',KeyL:'lift',KeyJ:'profile',KeyR:'race',KeyN:'nest',KeyT:'train',KeyE:'explore',KeyC:'style',Escape:'menu',ShiftLeft:'jump',ShiftRight:'jump'};
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 const k=e.code;
 if(menu){
  if(k==='Escape'||(k==='KeyM'&&menu==='atlas')){e.preventDefault();back();return}
  if(e.target.id==='edit'){if(k==='Enter')act('rename');return}
  if(k.startsWith('Arrow')){e.preventDefault();selectButton(['ArrowLeft','ArrowUp'].includes(k)?-1:1)}
  if(k==='Enter'&&!e.target.closest('button')){e.preventDefault();selectButton(0,true)}
  return
 }
 if(k==='Space'||k.startsWith('Arrow'))e.preventDefault();
 keys.add(k);if(e.repeat)return;
 if(world.racing){if(k==='Space')world.cheer();if(k==='Escape')act('leave');return}
 if(isTrip()&&['KeyR','KeyN','KeyL'].includes(k))return;
 act(keymap[k])
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',reset);
addEventListener('resize',()=>{world.resize();if(menu)world.tick(0,0,0,true)});
addEventListener('pagehide',save);
document.addEventListener('visibilitychange',()=>{reset();save();sound()});
for(let event of ['gesturestart','gesturechange','gestureend','dblclick','contextmenu'])document.addEventListener(event,e=>{if(e.target.tagName!=='INPUT')e.preventDefault()},{passive:false});
const joy=$('joystick');
function steer(e){
 if(e.pointerId!==stickId)return;
 let rect=joy.getBoundingClientRect(),x=e.clientX-rect.x-rect.width*.5,z=e.clientY-rect.y-rect.height*.5,range=rect.width*.34;
 const d=Math.max(range,Math.hypot(x,z));stick.x=x/d;stick.z=z/d;
 $('nub').style.transform='translate('+stick.x*range+'px,'+stick.z*range+'px)'
}
joy.onpointerdown=e=>{if(stickId!==null)return;stickId=e.pointerId;joy.setPointerCapture(stickId);steer(e)};
joy.onpointermove=steer;joy.onlostpointercapture=joy.onpointercancel=joy.onpointerup=e=>{if(stickId===e.pointerId){stickId=null;stick.x=stick.z=0;$('nub').style.transform=''}};
const land=$('land');
land.onpointerdown=e=>{
 if(menu||world.racing)return;
 const {clientX:x,clientY:y,pointerId:id}=e;touches.set(id,{x,y,drag:0});land.setPointerCapture(id);
 if(touches.size>1)touches.forEach(o=>o.drag=100)
};
land.onpointermove=e=>{
 const t=touches.get(e.pointerId);if(!t)return;
 const dx=e.clientX-t.x,dy=e.clientY-t.y;t.drag+=Math.hypot(dx,dy);
 if(touches.size>1){
  let other=[...touches.values()].find(o=>o!==t);
  const d=Math.hypot(t.x-other.x,t.y-other.y),nd=Math.hypot(e.clientX-other.x,e.clientY-other.y);
  if(d>4&&nd>4)world.zoom(d/nd);
 }else if(t.drag>5)world.turn(dx*.008,-dy*.012);
 t.x=e.clientX;t.y=e.clientY
};
land.onpointercancel=e=>touches.delete(e.pointerId);
land.onpointerup=e=>{
 let t=touches.get(e.pointerId);touches.delete(e.pointerId);if(!t||t.drag>9||menu||world.racing)return;
 let obj=world.tap(e.clientX,e.clientY);
 if(obj?.id!==undefined){
  if(obj.id!==s.current)switchTo(pet(s,obj.id));
  else act(world.held?'drop':curr().born?'pet':'hatch')
 }else if(obj?.item)world.command('find',obj.item);
 else if(performance.now()-lastTap<280)world.jump();
 lastTap=performance.now()
};
land.onwheel=e=>{e.preventDefault();world.zoom(Math.exp(e.deltaY*.001))};
function controller(dt){
 let gamepad;try{gamepad=Array.from(navigator.getGamepads?.()||[]).find(Boolean)}catch{}
 if(!gamepad){pad.x=pad.z=0;prevButtons=[];return}
 const axis=i=>Math.abs(gamepad.axes[i])>.17?gamepad.axes[i]:0;
 const buttons=gamepad.buttons.map(b=>b.pressed);
 pad.x=axis(0);pad.z=axis(1);
 if(!menu&&!world.racing)world.turn(-axis(2)*dt*2.7,axis(3)*dt*2.8);
 for(let i=0;i<buttons.length;i++)if(buttons[i]&&!prevButtons[i]){
  if(menu){
   if(i===0)selectButton(0,true);if(i===1||i===9)back();
   if(i>=12&&i<=15)selectButton(i===12||i===14?-1:1);
  }else if(world.racing){if(!i)world.cheer();if(i===9)act('leave')}
  else{
   let a=['primary','jump','feed',isTrip()?'home':'lift','cycle','cycle','profile',isTrip()?'explore':'nest','','menu' ,'','','explore',isTrip()?'home':'race','train','style'][i];
   if(i===10&&!$('request').hidden)act(wish);else if(i===11)act('atlas');else if(a)act(a)
  }
 }
 prevButtons=buttons
}
let thoughtUntil=0,wish='',askedBy=-1,nextWish=s.seconds+17;
function wants(p){
 if(world.area>=0||world.held||!p.born||(!world.canAct&&!wish)||askedBy!==p.uid&&askedBy!==-1||s.seconds>nextWish+13){
  if(wish||s.seconds>nextWish+13){wish='';askedBy=-1;nextWish=s.seconds+32}
 }else if(s.seconds>nextWish&&!wish){
  wish=p.food<52?'feed':Math.random()<.34?'pet':p.talent==='swim'?'swim':'fetch';askedBy=p.uid;
 }
 const el=$('request');el.hidden=!wish||s.seconds<=nextWish;
 if(el.hidden)return;
 if(el.dataset.a!==wish){
  el.dataset.a=wish;
  const [image,label]={feed:['fruit','Feed me'],pet:['heart','Pet me'],fetch:['ball','Play fetch'],swim:['swim','Go swimming']}[wish];
  el.innerHTML=icon(image)+label;
 }
}
function thought(i){$('thought').innerHTML=icon(i);thoughtUntil=performance.now()+1750}
let before=performance.now(),nextSave=0;
function frame(now){
 let dt=clamp((now-before)/1000,0,world.racing?.34:.135);before=now;controller(dt);
 if(!document.hidden&&!menu){
  if(!world.racing){
   tick(s,dt);
   if(now>nextSave){save();nextSave=now+9000}
   let x=stick.x+pad.x+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
   let z=stick.z+pad.z+Number(keys.has('KeyS')||keys.has('ArrowDown'))-Number(keys.has('KeyW')||keys.has('ArrowUp'));
   world.tick(dt,x,z);hud();atlas.update(now);
   const m=world.marker();wants(curr());
   const request=$('request');
   if(!request.hidden){
    request.hidden=!m.visible||m.y<146;
    request.style.transform='translate('+clamp(m.x,84,innerWidth-84)+'px,'+(m.y-26)+'px)'
   }
   $('pointer').hidden=!m.visible||now<thoughtUntil;
   $('pointer').style.transform='translate('+m.x+'px,'+(m.y-14)+'px)';
   $('thought').hidden=now>=thoughtUntil;$('thought').style.transform='translate('+(m.x-18)+'px,'+(m.y-23)+'px)'
  }else raceHud(world.tick(dt,0,0))
 }
 requestAnimationFrame(frame)
}
world.tick(.016,0,0);hud(true);atlas.update(performance.now()+100);$('boot').hidden=true;$('game').hidden=false;
if(problem)note('Couldn’t read storage. Progress won’t be saved.',6000);
requestAnimationFrame(frame);

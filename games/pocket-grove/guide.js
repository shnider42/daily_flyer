import {icon,petIcon} from './icons.js';
import {traits} from './logic.js';
import {breed,breedBlock,swap,guestMate} from './heritage.js';
import {regions,wildlife,shape,stats,marks,coats,lesson,equip,prizes,goldTime} from './progression.js';

const capWord=s=>s.charAt(0).toUpperCase()+s.slice(1);
const hues=['#ff8613','#23c2fa','#b77cf8','#8dd546','#ff6e99','#5ddbbf','#ff7951','#fff4d8'];
const coat=p=>'<i class="swatch" style="background:'+hues[p.color]+'"></i>'+coats[p.color]+' · '+capWord(p.pattern);
const card=(id,text,cls='',disabled=false)=>'<button class="'+cls+'" data-do="'+id+'"'+(disabled?' disabled':'')+'>'+text+'</button>';
const label=id=>wildlife[id]?.part||prizes[id];
const detail=p=>coat(p)+' · '+stats[p.skill]+' affinity';
const prizeNote=won=>won.length?'<p class="reward">Unlocked '+won.map(id=>prizes[id]).join(' & ')+'!</p><button data-do="prizes" class="full">Try on prizes</button>':'';
export {prizeNote};
export function guide(ctx){
 const {state:s,pet,esc,panel,opt,primary,save,hud,close,note,begin,preview,refresh,brook,profile,home,resetSlot}=ctx;
 const portrait=p=>petIcon(p);
 const title=p=>esc(p.name);
 const tabs=active=>'<div class="tabs">'+[['map','Explore'],['guide','Train'],['style','Style']].map(([key,name])=>card(key,name,key===active?'primary':'')).join('')+'</div>';
 function map(){
  const cards=regions.map(({name,wild},i)=>{
   const found=wild.filter(id=>s.friends.includes(id)).length;
   const friends=wild.map(id=>s.friends.includes(id)?wildlife[id].name:'???');
   return card('visit-'+i,'<span>'+name+'<small>'+friends.join(' · ')+'</small></span><b>'+found+'/2</b>','zone biome'+i);
  }).join('');
  panel('Trail map',tabs('map')+'<p>Walk up to animals to learn a skill and collect their parts. Look for berries along the way.</p>'+cards);
 }
 function guidebook(){
  let p=pet();
  const group=regions.map(({name,wild},i)=>'<h3>'+name+'</h3>'+wild.map(id=>{
   const a=wildlife[id],known=s.friends.includes(id);
   if(!known)return card('visit-'+i,'<span>Find '+a.name+'<small>'+a.part+' · '+stats[a.stat]+'</small></span>'+icon('map'),'lesson locked');
   return card('train-'+id,'<span>'+a.name+'<small>'+stats[a.stat]+' '+Math.floor(p[a.stat])+' → '+Math.min(100,Math.floor(p[a.stat]+7))+' · '+(a.nature>0?'Gentle':'Bold')+'</small></span><b>1 '+icon('berry')+'</b>','lesson',!s.berries);
  }).join('')).join('');
  panel('Field guide',tabs('guide')+'<p>Train '+title(p)+' for one berry, or visit the animals for a free lesson. You have '+s.berries+' berries.</p>'+group);
 }
 function reveal(id,result,met){
  const p=pet(),a=wildlife[id],worn=p.parts[a.slot]===id,m=shape(p);
  const action=met?'continue':'guide';
  panel(result.first?'New friend!':a.name+' lesson',
    '<div class="reveal">'+portrait(p)+'<span>'+title(p)+' & '+a.name+'</span></div>'+
    '<p>'+a.lesson+'</p><div class="reward">'+stats[a.stat]+(result.gain>0?' +'+Math.ceil(result.gain):' max')+' · '+Math.floor(p[a.stat])+'/100 · '+(a.nature>0?'Gentle':'Bold')+' lesson</div>'+
    (result.changed?'<p>'+m.alignment+(m.tier?' · '+marks[m.focus]+' '+(m.tier===2?'II':'I'):'')+'</p>':'')+
    '<div class="studio"><canvas id="portrait" width="380" height="340" aria-label="New part preview"></canvas><div><h3>'+a.part+(result.first?' unlocked!':worn?' equipped':'')+'</h3>'+
    '<small>'+(worn?'Already wearing this.':'Swap anytime in Style.')+'</small></div></div>'+
    '<div class="pair">'+(worn?'':primary('wear-'+id+'-'+action,'Wear now'))+card(action,met?'Keep exploring':'Back to training')+'</div>');
  preview(a.slot==='tail'?1:0,{...p.parts,[a.slot]:id});
 }
 function encounter(id){
  const result=lesson(s,id,true);save();refresh();reveal(id,result,true);
 }
 function wardrobe(angle=0){
  const p=pet(),m=shape(p);
  const choice=(id,active)=>card('equip-'+id,(active?'✓ ':'')+label(id),active?'worn':'');
  const parts=['ears','tail','feet'].map(slot=>{
   const options=s.friends.filter(id=>wildlife[id].slot===slot);
   return options.length?'<div class="gear"><strong>'+capWord(slot)+'</strong>'+options.map(id=>choice(id,p.parts[slot]===id)).join('')+'</div>':'';
  }).join('');
  const awards=s.prizes.map(id=>choice(id,p.prize===id)).join('');
  panel('Style',tabs('style')+'<div class="studio"><canvas id="portrait" width="380" height="340" aria-label="Outfit preview"></canvas><div><h3>'+title(p)+'</h3>'+coat(p)+'<small>'+m.alignment+(m.tier?' · '+marks[m.focus]:'')+'</small>'+card('turn','Turn around')+'</div></div>'+
    (parts?'<small>Tap a worn part to take it off.</small>'+parts:opt('map','map','Discover parts','Meet animals on the trails.'))+
    (awards?'<h3>Competition prizes</h3><div class="awards">'+awards+'</div>':opt('compete','cup','Win accessories','Finish a competition to earn one.')));
  preview(angle);
 }
 function pair(guest=false){
  const [a,b]=guest?[pet(),guestMate(s)]:s.pets,block=breedBlock(s,guest);
  const bio=p=>'<div class="bio">'+portrait(p)+'<span>'+title(p)+' · '+(p.born?'Bond '+Math.floor(p.bond):'Egg')+'<small>'+detail(p)+'</small></span></div>';
  const family=s.reserve.map((p,i)=>[p,i]).reverse().map(([p,i])=>opt('choose-'+i,p.born?traits[p.species].icon:'egg',title(p)+(p.born?'':' · Egg'),'Gen '+p.generation+' · '+detail(p))).join('');
  panel('Nursery',(s.nextId>2?'<div class="tabs">'+card('nest','Garden pair',guest?'':'primary')+card('guest','Guest mate',guest?'primary':'')+'</div>':'<h3>Garden pair</h3>')+
    bio(a)+bio(b)+'<small>Bond 15 each · 4 berries per egg · You have '+s.berries+'</small>'+
    (block?'<p class="hint">'+block+'</p>':card(guest?'breed-guest':'breed','Make egg','primary full'))+
    (s.reserve.length?'<h3>Resting here · '+s.reserve.length+'</h3><small>Choose who to bring into the garden.</small>'+family:'<p>Eggs inherit color, markings and a training affinity. Hidden traits can show up in the next generation.</p>'));
 }
 function choose(i,newEgg=false){
  const p=s.reserve[i];
  panel(newEgg?'A new egg!':'Garden swap','<div class="reveal">'+icon(p.born?traits[p.species].icon:'egg')+'<span>'+title(p)+' · Gen '+p.generation+'</span></div><p>'+detail(p)+'</p>'+
    (p.parents.length?'<p>Parents · '+p.parentNames.map(esc).join(' & ')+'</p>':'')+
    '<h3>Bring '+title(p)+' into the garden</h3><p>Choose who rests in the nursery. Everyone keeps their progress.</p>'+
    s.pets.map((q,index)=>opt('swap-'+i+'-'+index,traits[q.species].icon,'Rest '+title(q))).join('')+card('nest','Back to nursery'));
 }
 function compete(){
  const p=pet();
  panel('Compete',opt('brook','race','Brook Dash','Cheer your pet through a stadium race. Finish for a ribbon.')+
   opt('rush','swim','Ring Rush','Steer through six rings at Ripple Bay. Finish for goggles.')+
   '<p>Win Brook Dash or finish Ring Rush in '+goldTime+' seconds to unlock the gold crown.</p>'+
   '<div class="reward">'+title(p)+' · Run '+Math.floor(p.run)+' · Swim '+Math.floor(p.swim)+'</div>'+
   (p.ringBest?'<p>Ring Rush best · '+p.ringBest.toFixed(2)+'s</p>':'')+opt('style','shine','Style','Wear your prizes and animal parts.'));
 }
 function act(id){
  const [key,arg,extra]=id.split('-');
  switch(key){
   case 'map':map();break;
   case 'visit':close();begin(+arg);break;
   case 'guide':guidebook();break;
   case 'train':{
    const result=lesson(s,arg);
    if(result){save();refresh();reveal(arg,result,false)}
    break;
   }
   case 'wear':equip(s,arg,false);refresh();save();close();note(label(arg)+' equipped!');if(extra==='guide')guidebook();break;
   case 'continue':close();break;
   case 'style':wardrobe();break;
   case 'turn':preview();break;
   case 'equip':{
    const y=document.getElementById('panel').scrollTop;
    equip(s,arg);save();refresh();wardrobe(wildlife[arg]?.slot==='tail'?1:0);
    document.getElementById('panel').scrollTop=y;break;
   }
   case 'nest':pair();break;
   case 'guest':pair(true);break;
   case 'breed':{
    const egg=breed(s,Math.random,arg==='guest');
    if(egg){save();hud();choose(s.reserve.length-1,true)}
    else pair(arg==='guest');
    break;
   }
   case 'choose':choose(+arg);break;
   case 'swap':
    if(swap(s,+extra,+arg)){
     close();resetSlot(+extra);save();hud();
     note(pet().born?'Welcome back, '+pet().name+'!':'Tap Hatch egg to meet '+pet().name+'!');
    }
    break;
   case 'compete':compete();break;
   case 'brook':brook();break;
   case 'rush':close();begin(1,true);break;
   case 'profile':profile();break;
   case 'trailHome':close(true);home();break;
   default:return false;
  }
  return true;
 }
 return {act,encounter};
}

import {Race} from './sim.js';
import {canService,repairSeconds,brakeLoss} from './damage.js';

const $=id=>document.getElementById(id);
const corners=['Front left','Front right','Rear left','Rear right'];
const short=['FL','FR','RL','RR'];
const zones=['Nose',...corners.slice(0,2),'Left door','Right door',...corners.slice(2),'Rear'];
const angles=[-2.52,-2.03,2.03,-1.57,1.57,-.92,.92,.55];
const normals=[[1,0],[.54,-.84],[.54,.84],[0,-1],[0,1],[-.54,-.84],[-.54,.84],[-1,0]];
const peak=a=>Math.max(...a);
const pc=v=>Math.round(100*v)+'%';
const level=x=>x>=.6?'severe':x>=.24?'worn':x>.025?'scuffed':'sound';
const worst=a=>a.indexOf(peak(a));
export function problem(c,compact=false){
 const w=c.wear;
 if(!w)return '';
 if(c.serviceTime>0)return (c.serviceKind==='quick'?'Quick stop':'Repairs')+' · '+Math.ceil(c.serviceTime)+'s';
 if(c.dnf)return w.failure||'Retired';
 const wheel=peak(w.wheels),side=i=>(compact?short:corners)[i];
 if(w.oil>.66)return 'Low oil pressure';
 if(w.temp>.68)return 'Overheating';
 if(wheel>=.98)return side(worst(w.wheels))+' wheel lost';
 if(peak(w.axle)>=.98)return 'Half-shaft broken';
 if(peak(w.brakes)>=.8)return (worst(w.brakes)<2?'Front':'Rear')+' brakes lost';
 if(wheel>=.6)return side(worst(w.wheels))+' flat';
 if(w.oilLeak>.1)return 'Oil leak';
 if(w.engine>.25)return 'Power loss';
 if(w.radiator>.15)return 'Coolant leak';
 if(peak(w.axle)>.25)return 'Half-shaft damage';
 if(peak(w.brakes)>.18)return 'Uneven braking';
 if(peak(w.suspension)>.085)return side(worst(w.suspension))+(compact?' alignment':' suspension');
 if(peak(w.frame)>.045)return 'Bent uniframe';
 if(w.hood>.25)return 'Loose clamshell';
 if(peak(w.skin)>.09)return 'Composite cracks';
 if(peak(w.bumper)>.045)return 'Bumper impact';
 return ''
}
function tires(v){
 return v>=.98?'Lost':v>=.6?'Flat':v>=.28?'Cut':v>.065?'Scuffed':'OK'
}
function advice(w){
 if(w.failure){
  const lost=w.wheels.filter(x=>x>=.98).length;
  const parts=[w.failure];
  if(w.fire&&w.failure!=='Engine fire')parts.push('fire');
  if(lost)parts.push(lost+' wheel'+(lost===1?'':'s')+' lost');
  if(w.roof>.15)parts.push('roof crushed');
  return parts.join(' · ')
 }
 if(w.wheels.some(x=>x>=.98))return 'Tow required. A tire change cannot replace the hub.';
 if(peak(w.axle)>=.98)return 'No drive. The rear half-shaft must be replaced.';
 if(peak(w.brakes)>=.8)return 'Hydraulic circuit out. Allow extra braking distance.';
 if(w.temp>.65||w.oil>.52)return 'Lift off and stop for repairs before the V8 seizes.';
 if(peak(w.suspension)>.38)return 'Bent links rub through fresh tires. Repair the suspension.';
 if(w.oilLeak>.025)return 'The leak continues after a top-up. Watch oil pressure.';
 if(w.radiator>.04)return 'Full throttle raises coolant temperature. Lift to cool.';
 if(peak(w.brakes)>.15)return 'Brake pull toward the stronger side under load.';
 if(peak(w.suspension)>.09)return worst(w.suspension)<2?'The front wheels pull the steering off center.':'Rear toe changes which way the car tracks.';
 if(peak(w.frame)>.045)return 'The uniframe stays bent for the rest of this race.';
 if(peak(w.bumper)>.04)return 'A second hit here reaches the structure sooner.';
 return w.hits?'Surface damage only.':'Choose a speed and hit location to load the car.'
}
// A plan view of the eight composite sections and four wheel stations.
// Each section uses the same value as its 3D counterpart.
function diagram(w){
 const paths=['M13 14Q60 -1 107 14L103 34H17Z',
 'M13 18L17 37H58V77L17 87V29Z','M107 18L103 37H62V77L103 87V29Z',
 'M17 90L31 86V150L17 155Z','M103 90L89 86V150L103 155Z',
 'M17 158L31 153L41 184L58 188V200H15Z','M103 158L89 153L79 184L62 188V200H105Z',
 'M15 203H105L106 218Q60 229 14 218Z'];
 const paint=x=>x>=.82?'#f54d38':x>=.55?'#ff932f':x>.11?'#ffd274':x>.018?'#a3afa9':'#62767a';
 const glass=i=>w.glass[i]>.17?paint(w.glass[i]):'#263b44';
 return '<svg viewBox="0 0 120 230" class="planView" aria-label="Impact diagram, front at top" role="img">'+
 '<path fill="#35434a" d="M17 14H103V220H17Z"/>'+
 paths.map((d,i)=>'<path d="'+d+'" fill="'+paint(w.skin[i])+'" stroke="'+(w.hits&&i===w.zone?'#fff':'#111e23')+'" stroke-width="2"><title>'+zones[i]+' · '+pc(w.skin[i])+'</title></path>').join('')+
 '<path d="M23 88Q60 73 97 88L84 110H36Z" fill="'+glass(0)+'"/><path d="M34 115H86V146H34Z" fill="#718388"/><path d="M34 151H86L76 182H44Z" fill="'+glass(1)+'"/>'+
 w.wheels.map((x,i)=>{
  const a=i%2?102:3,y=i<2?45:157;
  return '<rect x="'+a+'" y="'+y+'" width="15" height="32" rx="3" fill="'+(x>=.98?'#151c22':paint(Math.max(x,w.suspension[i])))+'" stroke="'+(x>=.98?'#ff5038':'#15252a')+'" stroke-width="2"/>'+
   (x>=.98?'<path d="M'+a+' '+y+'l15 32m0 -32l-15 32" stroke="#fc5839" stroke-width="2"/>':'')
 }).join('')+'</svg>'
}
function readings(w){
 const collapse=peak(w.collapse||[0]);
 const frame=peak(w.frame),body=peak(w.skin),susp=peak(w.suspension),axle=peak(w.axle);
 const brakes=peak(w.brakes),core=peak(w.bumper),glass=peak(w.glass);
 const end=i=>i===0?'Front':'Rear';
 const list=[
  ['Body',body,collapse>=.9?'Stripped':body>=.9?'Broken away':body>=.65?'Torn open':body>=.35?'Split':body>.12?'Cracked':'Marked'],
  ['Bumper core',core,core>.94?'Spent':pc(core)+' used'],
  ['Steel frame',w.failure==='Uniframe failure'?1:frame,collapse>.6?'Torn apart':frame>=.93||w.failure==='Uniframe failure'?'Failed':short[worst(w.frame)]+' set'],
  ['Glass',glass,w.glass[1]>=.8&&w.glass[0]>=.8?'Shattered':w.glass[1]>=.8?'Hatch gone':end(worst(w.glass))+' cracks'],
  ['Hood mounts',w.hood,w.collapse?.[0]>.48?'Torn off':w.hood>.5?'Lifted':'Loose'],
  ['Links',susp,susp>=.97?'Sheared':short[worst(w.suspension)]+' bent'],
  ['Rack',w.collapse?.[0]>.5?1:Math.abs(w.rack),w.collapse?.[0]>.5?'Destroyed':w.rack<0?'Pulls left':'Pulls right'],
  ['Spring',peak(w.springs),peak(w.springs)>=.97?'Fractured':end(worst(w.springs))+' sag'],
  ['Half-shaft',axle,axle>=.98?'Broken':(worst(w.axle)?'RR':'RL')+' bent'],
  ['Brakes',brakes,brakeLoss(w,0)===1&&brakeLoss(w,2)===1?'Both out':brakes>=.8?(worst(w.brakes)<2?'Front':'Rear')+' out':short[worst(w.brakes)]+' weak'],
  ['Radiator',w.radiator,pc(w.radiator)+' leak'],
  ['Oil system',Math.max(w.oilLeak,w.oil),w.oil>.55?'Starved':w.oil>.04?pc(w.oil)+' lost':'Leak'],
  ['V8',w.engine,w.engine>=1?(collapse>.48?'Destroyed':'Seized'):pc(w.engine)+' wear'],
  ['Heat',w.temp,Math.round(190+98*w.temp)+' °F']
 ];
 return list.map(([title,x,value],i)=>{
  const ok=x<(i===2?.045:.025);
  return '<div class="reading '+(ok?'sound':level(x))+'"><span>'+title+'</span><b>'+(ok?'OK':value)+'</b></div>'
 }).join('')
}
export function damageReport(c){
 if(!c?.wear)return '';
 const w=c.wear;
 return '<section class="diagnostic">'+
  '<div class="strikeInfo"><b>'+(w.hits?'Hit '+w.hits+' · '+zones[w.zone]:'No impacts')+'</b><span>'+(w.hits?w.mph+' mph impact':'C4')+'</span></div>'+
  '<div class="diagBody">'+diagram(w)+'<div class="readings">'+readings(w)+'</div></div>'+
  '<div class="tyres">'+w.wheels.map((x,i)=>'<span class="'+level(x)+'" title="'+corners[i]+'"><b>'+short[i]+'</b> '+tires(x)+'</span>').join('')+'</div>'+
  (w.hits?'<p class="pitNote">'+advice(w)+'</p>':'')+'</section>'
}
let previous='',lastHelp='';
export function condition(c,enabled,manual){
 const w=c.wear,help=enabled?problem(c,true):'';
 const text=help||((manual?'Manual':'Auto')+(enabled?' · V8':' · No damage'));
 if(text!==lastHelp){
  $('condition').textContent=text;$('condition').classList.toggle('warning',!!help&&!c.serviceTime);lastHelp=text
 }
 const show=enabled&&!!w&&c.damage>.008&&!c.finishTime&&c.serviceTime<=0;
 $('wearStrip').hidden=!show;
 if(show){
  const wheels=w.wheels.map((v,i)=>Math.max(v,w.suspension[i],i>1?w.axle[i-2]:0));
  const items=[...wheels,Math.max(brakeLoss(w,0),brakeLoss(w,2)),Math.max(w.oil,w.oilLeak),Math.max(w.radiator,w.temp)];
  const status=items.map(level).join();
  if(status!==previous){
   $('wearStrip').innerHTML=items.map((v,i)=>'<span class="'+level(v)+'">'+[...short,'BRK','OIL','RAD'][i]+'</span>').join('');previous=status
  }
 }
 const running=enabled&&!!w&&!!(w.temp||w.oilLeak||w.engine>.09||w.radiator>.05)&&!c.dnf&&!c.finishTime&&!c.serviceTime;
 $('fluids').hidden=!running;
 if(running){
  const psi=Math.round(Math.min(62,23+c.rpm*.008)*(1-w.oil)*(1-.36*w.engine));
  const temp=Math.round(190+98*w.temp),label='OIL '+psi+' PSI   ·   '+temp+' °F';
  if($('fluids').textContent!==label)$('fluids').textContent=label;
  $('fluids').classList.toggle('critical',psi<19||w.temp>.67)
 }
 const repair=$('repair');repair.hidden=!enabled||!canService(c);
 if(!repair.hidden){
  const label=(peak(w.wheels)>=.98?'Tow':'Repair')+' · '+repairSeconds(c)+'s';
  if(repair.lastElementChild.textContent!==label)repair.lastElementChild.textContent=label
 }
}
// Slider edits always replace just the last impact, even when revisiting a
// saved wreck. Hit again commits it and adds a new one at the same settings.
export function makeLab(view,getTrack,sound,drive,getLast,wall){
 let open=false,speed=40,target=1,current,base=null;
 const lab=$('lab'),tool=$('labBtn').querySelector('svg');
 const sample=c=>({wear:structuredClone(c.wear),damage:c.damage,dnf:c.dnf});
 function draw(impact=false,adjustCamera=false){
  const r=new Race(getTrack(),{count:1,damage:true}),c=r.cars[0];
  if(base)Object.assign(c,sample(base));
  const [front,side]=normals[target];
  if(adjustCamera){view.angle=angles[target];view.upright=.27;view.speed=0}
  if(speed>0&&!c.dnf)r.hit(c,speed/2.23694,front,side);
  if(impact&&speed>0){sound.unlock();sound.impact(Math.min(speed/65,1),c.wear)}
  current=c;view.previewDamage(c);
  $('diagnostics').innerHTML=damageReport(c);
  $('impactResult').textContent=(c.dnf?'DNF · ':'')+(problem(c)||'No significant damage');
  $('testSpeed').textContent=speed+' mph';$('force').value=speed;$('hitWhere').value=target;
  $('moreHit').disabled=c.dnf||speed<5;$('driveLab').disabled=c.dnf;
  $('clearHits').disabled=!base&&!speed;
  $('force').disabled=$('hitWhere').disabled=!!base?.dnf
 }
 function close(){
  if(!open)return;
  open=false;view.angle=-2.205;view.upright=.235;view.speed=0;
  view.previewDamage(null);sound.quiet();
  $('labBtn').textContent='Crash test';$('labBtn').prepend(tool);
  $('setupCard').hidden=false;lab.hidden=true;view.resize()
 }
 function enter(loaded=null){
  if(open){close();return}
  open=true;base=loaded?sample(loaded):null;speed=base?0:40;target=base?.wear.zone??1;
  $('setupCard').hidden=true;lab.hidden=false;
  $('labBtn').textContent='Garage';$('labBtn').prepend(tool);
  lab.innerHTML='<div class="labHead"><h2>Crash test</h2><button id="lastCar">Last wreck</button></div>'+
   '<label>Hit location<select id="hitWhere">'+zones.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')+'</select></label>'+
   '<label>Impact speed <b id="testSpeed"></b></label><input id="force" aria-label="Impact speed in mph" type="range" min="0" max="200" step="5">'+
   '<div class="hitActions"><button id="moreHit">Hit again</button><button id="clearHits">Reset damage</button></div>'+
   '<div id="impactResult"></div><div id="diagnostics"></div>'+
   '<div class="driveActions"><button id="driveLab">Test drive</button><button class="go" id="wallLab">Wall test</button></div>';
  $('lastCar').hidden=!getLast();
  $('lastCar').onclick=()=>{base=sample(getLast());speed=0;target=base.wear.zone;draw(false,true)};
  $('force').oninput=e=>{speed=+e.target.value;draw()};
  $('force').onchange=()=>draw(true);
  $('hitWhere').onchange=e=>{target=+e.target.value;draw(true,true)};
  $('moreHit').onclick=()=>{base=sample(current);draw(true)};
  $('clearHits').onclick=()=>{base=null;speed=0;draw()};
  $('wallLab').onclick=wall;
  $('driveLab').onclick=()=>{const saved=sample(current);close();drive(saved)};
  view.resize();draw(false,true)
 }
 $('labBtn').onclick=()=>enter();
 function control(a){
  if(!open)return;
  if(a==='back'||a==='lab')return close();
  const button={accept:'wallLab',pause:'driveLab',mode:'moreHit',online:'clearHits'}[a];
  if(button)return $(button).click();
  if(base?.dnf)return;
  if(a==='up'||a==='down'){
   speed=Math.max(0,Math.min(200,speed+(a==='up'?5:-5)));draw(true)
  }else if(a==='left'||a==='right'){
   target=(target+zones.length+(a==='left'?-1:1))%zones.length;draw(true,true)
  }
 }
 return {close,control,refresh:()=>{if(open)draw()},get open(){return open},inspect:enter}
}

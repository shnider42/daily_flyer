import {Race} from './sim.js';
import {canService,repairSeconds} from './damage.js';

const $=id=>document.getElementById(id);
const wheels=['Front left','Front right','Rear left','Rear right'];
const pct=x=>Math.round(100*x)+'%';
const panelNames=['front','rear','left','right'];
const worstBody=w=>panelNames.reduce((a,b)=>w[a]>=w[b]?a:b);
const classFor=x=>x>=.6?'severe':x>=.24?'worn':x>.025?'scuffed':'sound';
const short=['FL','FR','RL','RR'];
export function problem(c,compact=false){
 const w=c.wear;
 if(!w)return '';
 if(c.serviceTime>0)return 'Service · '+Math.ceil(c.serviceTime)+'s';
 const peak=Math.max(...w.wheels);
 const pos=w.wheels.indexOf(peak),corner=compact?short[pos]:wheels[pos];
 if(w.fire)return 'Engine fire';
 if(w.wheels.filter(x=>x>=.98).length>1)return 'Suspension failure';
 if(c.dnf&&w.temp>=.7)return 'Engine overheated';
 if(c.dnf&&w.engine>=.9)return 'Engine failure';
 if(c.dnf)return 'Retired';
 if(w.temp>.67)return 'Overheating';
 if(peak>=.98)return corner+' wheel lost';
 if(peak>=.6)return corner+' flat';
 if(w.engine>.25)return 'Power loss';
 if(w.radiator>.04)return 'Coolant leak';
 if(peak>.15)return compact?corner+' alignment':corner+' suspension';
 if(w[worstBody(w)]>.05)return 'Body damage';
 return ''
}
function detail(title,value,description){
 return '<div class="component"><b>'+title+'</b><div class="bar"><div class="'+classFor(value)+'" style="width:'+pct(value)+'"></div></div><span>'+description+'</span></div>'
}
function wheelsLabel(x){
 return x>=.98?'Lost':x>=.6?'Flat':x>=.15?'Bent':x>.02?'Scuffed':'OK'
}
export function damageReport(c){
 if(!c?.wear)return '';
 const w=c.wear;
 const components=[
  ['Body',Math.max(w.front,w.rear,w.left,w.right)],
  ['Engine',w.engine],['Radiator',w.radiator],['Heat',w.temp]];
 return '<section class="diagnostic"><div class="tyres">'+w.wheels.map((x,i)=>
  '<span class="'+classFor(x)+'" title="'+wheels[i]+'"><b>'+short[i]+'</b> '+wheelsLabel(x)+'</span>').join('')+
  '</div><div class="components">'+components.map(([name,value])=>detail(name,value,value>.005?pct(value):'OK')).join('')+'</div></section>'
}

let previous='',lastHelp='';
export function condition(c,enabled,manual){
 const w=c.wear,help=enabled?problem(c,true):'';
 const text=help||((manual?'Manual':'Auto')+(enabled?' · '+pct(1-c.damage)+' health':' · No damage'));
 const warning=!!help&&!c.serviceTime;
 if(text!==lastHelp){
  $('condition').textContent=text;$('condition').classList.toggle('warning',warning);lastHelp=text
 }
 const show=enabled&&!!w&&c.damage>.008&&!c.finishTime&&c.serviceTime<=0;
 $('wearStrip').hidden=!show;
 if(show){
  const items=[...w.wheels,w.engine,w.radiator,w.temp];
  const status=items.map(classFor).join();
  if(status!==previous){
   $('wearStrip').innerHTML=items.map((v,i)=>'<span class="'+classFor(v)+'">'+[...short,'ENG','RAD','°'][i]+'</span>').join('');previous=status
  }
 }
 const repair=$('repair');repair.hidden=!enabled||!canService(c)||c.damage<.008;
 if(!repair.hidden){
  const label='Repair · '+repairSeconds(c)+'s';
  if(repair.lastElementChild.textContent!==label)repair.lastElementChild.textContent=label
 }
}
export function makeLab(view,getTrack,sound){
 let open=false,speed=50,target=1;
 const lab=$('lab');
 const targets=[
  ['Nose',1,0,-2.205],['Front left',.54,-.84,-2.03],['Front right',.54,.84,2.03],
  ['Left door',0,-1,-1.57],['Right door',0,1,1.57],['Rear left',-.54,-.84,-.92],['Rear right',-.54,.84,.92],['Rear',-1,0,.6]
 ];
 function draw(impact=false,adjustCamera=false){
  const r=new Race(getTrack(),{count:1,damage:true}),c=r.cars[0];
  const [,front,side,angle]=targets[target];
  if(adjustCamera){view.angle=angle;view.upright=.27;view.speed=0}
  r.hit(c,speed/2.23694,front,side);
  if(impact){sound.unlock();sound.impact(Math.min(speed/65,1))}
  view.previewDamage(c,0);
  $('diagnostics').innerHTML=damageReport(c);
  $('impactResult').textContent=(c.dnf?'DNF · ':'')+(problem(c)||'No significant damage');
  $('testSpeed').textContent=speed+' mph';
 }
 function close(){
  if(!open)return;
  open=false;view.angle=-2.205;view.upright=.235;view.speed=0;
  view.previewDamage(null,0);sound.quiet();
  $('labBtn').textContent='Crash test';$('labBtn').prepend(tool);
  $('setupCard').hidden=false;lab.hidden=true;
  view.resize()
 }
 const tool=$('labBtn').querySelector('svg');
 function enter(){
  if(open){close();return}
  open=true;$('setupCard').hidden=true;lab.hidden=false;
  $('labBtn').textContent='Garage';$('labBtn').prepend(tool);
  lab.innerHTML='<h2>Crash test</h2><p>Preview a single impact. Your race car stays intact.</p>'+
   '<label>Hit location<select id="hitWhere">'+targets.map(([name],i)=>'<option value="'+i+'" '+(i===target?'selected':'')+'>'+name+'</option>').join('')+'</select></label>'+
   '<label>Impact speed <b id="testSpeed"></b></label><input id="force" aria-label="Impact speed in mph" type="range" min="0" max="110" step="5" value="'+speed+'">'+
   '<div id="impactResult"></div><div id="diagnostics"></div><button class="go" id="backLab">Back to garage</button>';
  $('force').oninput=e=>{speed=+e.target.value;draw()};
  $('force').onchange=()=>draw(true);
  $('hitWhere').onchange=e=>{target=+e.target.value;draw(true,true)};
  $('backLab').onclick=close;view.resize();draw(true,true)
 }
 $('labBtn').onclick=enter;
 return {close,refresh:()=>{if(open)draw()},get open(){return open}}
}

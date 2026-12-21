import {opening} from './physics.js';
import {$,icon} from './icons.js';
export const defaults={
  courseId:'plunge',mode:'race',rivals:4,skill:'sport',stance:'regular',suit:'#ed512d',deck:'#20444e',wheels:'balanced',trucks:.5,assist:.7,
  steering:'floating',touch:'auto',lefty:false,buttons:1,opacity:.5,lift:0,travel:54,dead:.06,curve:1.28,sensitivity:1,
  camera:'chase',zoom:1,quality:'auto',renderer:'auto',motion:matchMedia('(prefers-reduced-motion: reduce)').matches?0:.6,
  wind:.54,wheelsVolume:.66,effects:.69,muted:false,vibrate:true,
  hints:true,units:'mi',autoRecover:false,nav:true,hud:true,traffic:true
};
export const modes={
 race:['Pack race','flag','Draft behind AI riders and beat them to the line.'],
 time:['Time trial','clock','Set the quickest time. Compare your pace with your best run at each quarter.'],
 slide:['Slide jam','slide','Link long slides on pavement. Bank as much slide distance as possible before the finish.'],
 free:['Free ride','mountain','Explore without a clock. Take your time and experiment with your setup.']
};
// V1 stored the old metric default even on an unrelated preference edit.
// Apply the MPH default once, preserving all other choices and records.
const saved=read('options',{});
// The opening challenge comes first once. From here on, remember a course
// by name rather than shifting the selection whenever a new map is added.
delete saved.route;
// Older saves copied every default, even when a player only changed hills.
// Migrate those values once. Subsequent saves keep all player overrides.
if(!saved.bailVersion){
  if(saved.autoRecover===true)delete saved.autoRecover;
  if(saved.traffic===false)delete saved.traffic;
  if(saved.opacity===.82)delete saved.opacity;
}
export const settings={...defaults,...saved,unitsVersion:2,raceVersion:1,bailVersion:1};
// Introduce racing once for riders on the previous default. Keep solo modes
// selectable and remember the next choice, including time trial.
if(!saved.raceVersion&&saved.mode==='time')settings.mode='race';
if(!Object.hasOwn(modes,settings.mode))settings.mode=defaults.mode;
if(![2,4,6].includes(settings.rivals))settings.rivals=defaults.rivals;
if(!['easy','sport','pro'].includes(settings.skill))settings.skill=defaults.skill;
if(saved.unitsVersion!==2)settings.units=defaults.units;
export const records=read('runs',{});
export function read(key,base){
  try{return {...base,...JSON.parse(localStorage.getItem('downhill.v1.'+key))}}catch{return {...base}}
}
export function save(key,obj){
  try{localStorage.setItem('downhill.v1.'+key,JSON.stringify(obj));return true}catch{return false}
}
export const time=t=>{const cs=Math.round(t*100);return Math.floor(cs/6000)+':'+((cs%6000)/100).toFixed(2).padStart(5,'0')};
export const speed=v=>Math.round(v*(settings.units==='km'?3.6:2.236936));
export const unit=()=>settings.units==='km'?'km/h':'mph';
export const length=(m,large=false)=>settings.units==='km'?(large?(m/1000).toFixed(2)+' km':Math.round(m)+' m'):(large?(m/1609.344).toFixed(2)+' mi':Math.round(m*3.28084)+' ft');
export const turnDistance=m=>settings.units==='mi'?Math.ceil(m*3.28084/10)*10+' ft':length(Math.ceil(m/5)*5);
const groups={
 Rider:[
   ['traffic','Uphill traffic'],
   ['stance','Front foot',{regular:'Left · Regular',goofy:'Right · Goofy'}],
   ['suit','Leathers','colors',{'Vermilion':'#ed512d','Bumblebee':'#ffb427','Turquoise':'#17aeae','Plum':'#a560ce','Bone':'#e7e1cf'}],
   ['deck','Deck','colors',{'Deep sea':'#20444e','Cherry':'#e53746','Sky':'#36b0f4','Citrus':'#f8bb28','Orchid':'#ad71db'}],
   ['wheels','Wheels',{grip:'Grip',balanced:'Balanced',slide:'Slide'}],
   ['trucks','Truck response',0,1,.05],['assist','Steer assist',0,1,.05],
   ['autoRecover','Auto recovery'],['vibrate','Gamepad vibration']
 ],
 Touch:[
   ['touch','Touch overlay',{auto:'Auto',show:'Always',hide:'Hidden'}],
   ['steering','Steering',{floating:'Floating stick',fixed:'Fixed stick',arrows:'Buttons'}],
   ['lefty','Swap hands'],['travel','Stick travel',24,110,2,'px'],['buttons','Button size',.75,1.3,.05],
   ['lift','Control height',0,1,.05],['opacity','Opacity',.2,1,.05],
   ['sensitivity','Sensitivity',.5,1.65,.05],['dead','Dead zone',0,.3,.01],['curve','Steering curve',.7,2,.05,'×']
 ],
 View:[
   ['camera','Camera',{chase:'Chase',low:'Road level',wide:'Wide'}],
   ['zoom','Zoom',.75,1.3,.05],['motion','Camera motion',0,1,.05],
   ['renderer','Renderer',{auto:'Auto',webgl:'3D',canvas:'Lightweight'}],
   ['quality','Graphics',{auto:'Auto',low:'Battery saver',high:'High detail'}],
   ['units','Units',{mi:'MPH · miles',km:'KM/H · metric'}],['nav','Turn cues'],['hud','Instruments'],['hints','Control hints']
 ],
 Audio:[
   ['muted','Mute all'],['wind','Wind',0,1,.05],['wheelsVolume','Wheels',0,1,.05],['effects','Ambience & hits',0,1,.05]
 ]
};
const hint={
 Rider:'Grip wheels hold a tighter line. Slide wheels break loose earlier. Looser trucks turn faster. More assist follows the bend and steadies the board.',
 Touch:'A floating stick starts where you touch. Increase travel for finer turns. A curve above 1× softens small movements on touch and controller.',
 View:'Auto uses 3D on supported GPUs and can switch to Lightweight if frames stay slow. Choose 3D to keep full scenery. Riding physics stay the same.',
 Audio:'Listen for the change in wheel noise as grip runs out. On iPhone, check Silent Mode if audio is quiet.'
};
const fmt=(n,suffix)=>suffix==='px'?n+'px':suffix?n.toFixed(2)+suffix:Math.round(n*100)+'%';
export function preferences(tab,changed,backend,done){
  const tabs=$('tabs'),content=$('content'),p=settings;
  tabs.innerHTML=Object.keys(groups).map(k=>'<button class="'+(k===tab?'on':'')+'">'+k+'</button>').join('');
  for(const btn of tabs.children)btn.onclick=()=>preferences(btn.textContent,changed,backend,done);
  content.innerHTML='';
  for(const [id,name,type,max,step,suffix] of groups[tab]){
    const el=document.createElement(type==='colors'?'div':'label');el.className='row';
    el.innerHTML='<span>'+name+'</span>';
    if(type==='colors'){
      const wrap=document.createElement('div');wrap.className='swatches';
      for(const [label,col] of Object.entries(max)){
        const b=document.createElement('button');
        b.className='swatch'+(p[id]===col?' on':'');b.style.background=col;b.ariaLabel=label+' '+name;
        b.setAttribute('aria-pressed',String(p[id]===col));
        b.onclick=()=>{p[id]=col;changed(id);for(const x of wrap.children){x.classList.toggle('on',b===x);x.setAttribute('aria-pressed',String(x===b))}};
        wrap.append(b);
      }
      el.append(wrap);
    }else{
      const choice=typeof type==='object',bool=type===undefined;
      const field=document.createElement(choice?'select':'input');field.id='set-'+id;
      if(choice){
        for(const [key,label] of Object.entries(type))field.add(new Option(label,key));
        field.value=p[id];
      }else if(bool){field.type='checkbox';field.checked=p[id]}
      else{field.type='range';field.min=type;field.max=max;field.step=step;field.value=p[id]}
      el.append(field);
      const out=document.createElement('output');
      if(!bool&&!choice){el.append(out);out.value=fmt(p[id],suffix)}
      field.oninput=()=>{
        p[id]=bool?field.checked:choice?field.value:field.valueAsNumber;
        if(!bool&&!choice)out.value=fmt(p[id],suffix);
        changed(id);
      };
    }
    content.append(el);
  }
  const explain=document.createElement('p');explain.textContent=hint[tab];content.append(explain);
  if(tab==='View'){
    const info=document.createElement('small');info.className='sub';
    const refresh=()=>info.textContent=backend()+' · '+$('world').width+' × '+$('world').height+' drawing buffer';
    refresh();content.append(info);
    for(const k of ['renderer','quality'])$('set-'+k).onchange=()=>requestAnimationFrame(refresh);
  }
  const reset=document.createElement('button');reset.className='flat';reset.textContent='Reset '+tab.toLowerCase()+' settings';
  reset.onclick=()=>{for(const [id] of groups[tab])p[id]=defaults[id];changed();preferences(tab,changed,backend,done)};
  content.append(reset);
  const confirm=document.createElement('button');confirm.className='hot';confirm.textContent='Done';confirm.onclick=done;
  content.append(confirm);content.scrollTop=0;
}
export function instructions(){
  return '<h3>Pack race</h3><p>Tap the ride style by your stance or press M on the keyboard or Y on a controller before you start. Pick two, four or six AI rivals, or ride solo. Follow close behind a rider for less drag. Pull out of their wake to pass. A hard hit can take both riders down.</p>'+
  '<h3>Uphill traffic</h3><p>Traffic starts on. To switch it off, tap the car on the main menu or use Setup under Rider while paused. Cars approach at different speeds. Stay right on straights and watch for cars moving to the blue side of a fork. The green shortcut stays clear of cars.</p>'+
  '<h3>Bail</h3><p>Tap <b>Bail</b> or press <b>B</b> on a keyboard or controller to jump off at any speed. Each jump can throw you and your board in different directions. A bail counts as a fall. Speed and angle affect what comes loose and whether you go over the rail.</p>'+
  '<h3>New descents</h3><p>Tap the course name, press C or use D-pad up on the menu. Choose <b>New 5</b> to see the gold goals. Move left and right to change tabs. Complete the goal and finish without falling in any ride style to earn gold.</p>'+
  '<p>On <b>Storm Chaser</b>, windsocks and arrows show which way the wind blows. Lean into the wind or tuck to reduce drift. Release Tuck before braking for the hairpins.</p>'+
  '<h3>Split routes</h3><p>Tap the course name, then <b>Splits</b>. Steer into the green shortcut or the wider blue lane before the divider. Both rejoin farther down. Watch for rivals at the merge.</p>'+
  '<h3>The Plunge</h3><p>The first hill opens at a 50% grade. Brake at the orange poles. Aim for about <b>'+speed(opening.entrySpeed)+' '+unit()+'</b> before the sharp left. Release your slide before turning.</p>'+
  '<p>After your first fall you can go straight to <b>Brienz Pass</b>, retry the drop or get up where you fell. Tap the course name on the main menu to return anytime.</p>'+
  '<h3>Extreme descents</h3><p>Tap the course name, then <b>Extreme</b>. After each steep drop, start braking at the orange poles. With hints on, the speed shown is your target for the next turn. Finish without a fall to earn a clean run mark.</p>'+
  '<h3>Use both thumbs</h3><p><b>Carve</b> with small left or right drags on the steering side. Lift to straighten. The hill pulls you downhill even with no input.</p>'+
  '<p>Tap <b>Push</b> for one kick at any speed or hold for repeated kicks. Each kick adds less as you get faster. Hold <b>Tuck</b> to cut drag. It also kicks off from a slow roll. Slide your thumb between the two buttons without lifting.</p>'+
  '<p>Hold <b>Brake</b> to drag a foot. Braking and sliding take priority over kicking.</p>'+
  '<p>Above <b>'+speed(5)+' '+unit()+'</b>, steer and tap <b>Slide</b> to drift through a bend. Release before the gold ring fills to carry speed. Hold longer and the board turns farther sideways to slow you down. Let the wheels grip again between slides.</p>'+
  '<p>Regular puts your left foot forward, goofy puts your right foot forward. Switching stance swaps heelside and toeside.</p>'+
  '<h3>Read the bend</h3><p>The arrow shows the bend ahead. Orange warns of a fast approach. The bar under your speed shows grip in use. If the board runs wide, ease off Tuck and slow down before you reach the rail.</p>'+
  '<p>After a fall, tap <b>Get up</b>, press R or use A on a controller. Auto recovery starts off. Enable it in Setup under Rider. The timer keeps running until you pause. Recovery puts you back in the center, '+length(4)+' uphill.</p>'+
  '<h3>Other controls</h3><p><b>Keyboard</b> · A/D or arrows to steer, E to push, W to tuck, S to brake, Space to slide, B to bail, C for camera, R to recover, Esc to pause.</p>'+
  '<p><b>Controller</b> · Left stick to steer, X to push, RT to tuck, LT to brake, A to slide or recover, B to bail, Y for camera, Menu to pause.</p>'+
  '<p>Use '+icon('settings').replace('<svg','<svg style="display:inline-block;vertical-align:middle"')+' for gear, controls, camera and audio. Personal bests stay in this browser.</p>';
}

import {tasks,id,day,blank,samples,evaluate,ordered,logVisit,snapshot,changes,checkBackup,compared} from './journal.mjs';
import {latestVisit,addDays} from './plan.mjs';
import {getWeather,weatherLabel} from './weather.mjs';
import {icon,sky,plant} from './art.mjs';
import {fieldMap} from './map.mjs';
const $=s=>document.querySelector(s), main=$('main'), modal=$('#modal');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=(d,opts={month:'short',day:'numeric'})=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',...opts});
const longDate=d=>date(d,{weekday:'long',month:'long',day:'numeric'});
const full=d=>date(d,{day:'numeric',month:'short',year:'numeric'});
const stamp=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const btn=(a,label,glyph='',cls='',data='')=>`<button type="button" class="${cls}" data-a="${a}" ${data}>${glyph?icon(glyph):''}${label}</button>`;
const ib=(a,title,glyph,cls='')=>btn(a,'',glyph,'square '+cls,`aria-label="${title}" title="${title}"`);
const key='plantplot.journal.v1';
let demo=true, data, locked=false, saved, toastTimer;
function banner(msg){$('#persistence').hidden=false;$('#persistence').textContent=msg}
try{
  saved=localStorage.getItem(key);
  if(saved){data=checkBackup(JSON.parse(saved));demo=false}
}catch{
  locked=true;
  banner('Storage is unavailable or the journal could not be read. Changes are temporary. Export a backup before leaving.');
}
data??=samples();
function store(next){
  if(!demo&&!locked){
    try{
      if(localStorage.getItem(key)!==saved){banner('This journal changed in another tab. Reload before editing.');popup('Reload before editing.');return false}
      const raw=JSON.stringify(next);
      localStorage.setItem(key,raw);saved=raw;
    }catch{popup('Could not save. Check browser storage and try again.');return false}
  }
  data=next;
  return true;
}
function popup(message){
  const n=$('#notice');clearTimeout(toastTimer);
  (modal.open?modal:document.body).append(n);n.textContent=message;n.hidden=false;
  toastTimer=setTimeout(()=>n.hidden=true,4000);
}
const pages={overview:['grid','Overview'],schedule:['calendar','Schedule'],catchup:['history','Catch up']};
const route=()=>Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'overview';
let view='map',filter='',map,editor,selected='',openPlot='',expanded=false,pendingImport,editData;
const weather=new Map(),waiting=new Set(),loaded=new Set();
const coord=p=>p.lat.toFixed(2)+','+p.lon.toFixed(2);
const wx=p=>weather.get(coord(p));
const all=()=>ordered(data.plots.map(p=>evaluate(p,wx(p))));
const find=k=>data.plots.find(p=>p.id===k);
const rowFor=k=>all().find(p=>p.id===k);
const shown=()=>all().filter(p=>(p.name+' '+p.task+' '+p.area).toLowerCase().includes(filter.toLowerCase().trim()));
const selectedPlot=()=>rowFor(selected)||all()[0];
const tag=p=>`data-id="${p.id}"`;
const matchDate=(d,t)=>d===t?'Today':d===addDays(t,1)?'Tomorrow':date(d);
const when=p=>p.state==='late'?'Overdue':p.state==='now'?'Today':matchDate(p.suggested,p.today);
const empty=()=>`<div class="empty">${plant('Planting')}<h2>Where did you work?</h2><p>Pin a location and choose when to return.</p>${btn('add','Add your first plot','plus','primary')}</div>`;
function row(p,detail=false){
  const sub=p.basis==='Review'?'Check weather':p.adjusted&&!p.override&&p.state!=='soon'?'Try '+(p.suggested===p.today?'today':p.suggested===addDays(p.today,1)?'tomorrow':date(p.suggested)):p.state==='late'?date(p.target):p.adjusted&&!p.override?'Forecast':p.override?'Booked':'';
  return `<button class="plotrow" data-a="plot" ${tag(p)}>
    ${plant(p.task)}
    <span class="names"><strong>${esc(p.name)}</strong><small>${esc(p.task)}${detail?' · '+esc(p.area||p.lat.toFixed(4)+', '+p.lon.toFixed(4)):p.last?' · Last '+date(p.last.date):' · First visit'}</small>${detail?`<small>${p.adjusted?'Due '+date(p.due)+' · ':''}${esc(p.reason)}</small>`:''}</span>
    <span class="when ${p.state}"><span class="badge">${when(p)}</span>${sub?`<small>${sub}</small>`:''}</span>${icon('right',17)}
  </button>`;
}
function legend(rows){
  return [['late','Overdue'],['now','Today'],['soon','Upcoming']].map(([k,v])=>`<span class="${k}"><i></i>${v} <b>${rows.filter(p=>p.state===k).length}</b></span>`).join('');
}
function header(){
  $('nav').innerHTML=Object.entries(pages).map(([k,[i,label]])=>`<a href="#${k}" ${route()===k?'aria-current="page"':''}>${icon(i)}${label}</a>`).join('');
  $('#top').innerHTML=ib('settings','Journal settings','settings')+btn('log', 'Log visit','plus','lime');
}
function controls(){
  return `<div class="maptools">${ib('expand',expanded?'Close full map':'Full map',expanded?'x':'expand')}${ib('fit','Fit all plots','fit')}</div>
  <div class="zooms">${ib('in','Zoom in','plus')}${ib('out','Zoom out','minus')}</div>`;
}
function render(){
  map?.destroy();map=null;
  header();
  const page=route();
  const title=page==='overview'?'My plots':pages[page][1];
  const tools=page==='overview'?`<div class="segment">${btn('map','<span>Map</span>','map',view==='map'?'active':'','aria-label="Map view"')}${btn('list','<span>List</span>','list',view==='list'?'active':'','aria-label="List view"')}</div>${btn('add','Add plot','plus','primary')}`
    :page==='schedule'?btn('add','Add plot','plus','primary'):btn('caught','Mark caught up','check','primary');
  main.innerHTML=`<section class="mast"><div><div class="title"><h1>${title}</h1>${demo?btn('sample','Sample plots'+icon('down',14),'','sample'):''}</div><div class="dateline">${longDate(day())}</div></div><div class="actions">${tools}</div></section>
  ${page==='overview'?`<div class="board ${view}">
    <section id="geobox" class="panel ${expanded?'expanded':''}" aria-label="Plot locations">
      ${view==='map'?'<div id="field"></div>':''}
      <label class="search">${icon('search',21)}<input type="search" value="${esc(filter)}" placeholder="Search plots" aria-label="Search plots"></label>
      ${view==='map'?controls():'<div id="list"></div>'}
    </section>
    <aside class="panel next"><div class="panelhead"><h2>Up next</h2><a href="#schedule">View schedule ${icon('arrow',17)}</a></div>
    <div id="queue"></div><div id="legend"></div></aside>
  </div><section id="forecast" class="panel" aria-label="Local forecast"></section>`:'<section class="subpage"></section>'}`;
  if(page==='overview'){
    if(view==='map'){
      map=fieldMap($('#field'),{sample:demo,initial:shown(),pick:(lat,lon,point)=>{
        const node=document.createElement('button');node.className='primary';node.innerHTML=icon('plus')+'Add plot here';
        node.onclick=()=>{map.map.closePopup();editPlot(null,{lat,lon})};
        L.popup({closeButton:false}).setLatLng(point).setContent(node).openOn(map.map);
      },onMarker:group=>group.length===1?detail(group[0].id):show('At this location',group.map(p=>row(p)).join(''))});
    }
    $('.search input').oninput=e=>{filter=e.target.value;update(true)};
  }
  update(true);refresh();
}
function update(refit=false){
  const rows=all();
  if(route()==='overview'){
    const list=shown();
    const nothing=rows.length?'<p class="muted pad">No matching plots.</p>':empty();
    if(view==='list')$('#list').innerHTML=list.map(p=>row(p,true)).join('')||nothing;
    if(map)map.points(list.map(p=>({...p,icon:icon(p.task,20)})),refit);
    const focus=list.find(p=>p.id===selected)||list[0];
    const insight=focus&&list.length<3?`<section class="callout preview">
      <small>${focus.override?'Booked return':focus.basis==='Review'?'Check conditions':'Next visit'} · ${esc(focus.name)}</small>
      <h3>${longDate(focus.suggested)}</h3>
      <p>${focus.adjusted?'Routine date '+date(focus.due)+'. ':''}${esc(focus.reason)}</p>
      ${btn('plot','Review visit '+icon('arrow',15),'','text',tag(focus))}
    </section>`:'';
    $('#queue').innerHTML=list.length?list.slice(0,5).map(p=>row(p)).join('')+insight:nothing;
    $('#legend').innerHTML=legend(list);
    forecast();
  }else if(route()==='schedule'){
    let key='';
    $('.subpage').innerHTML=rows.length?`<div class="panel schedule">${rows.map(p=>{
      const next=p.state==='late'?'Overdue':p.state==='now'?'Due today':p.target<=addDays(p.today,7)?'Next seven days':'Later';
      const head=key===next?'':`<h2>${next}</h2>`;key=next;
      return head+row(p,true);
    }).join('')}</div>`:empty();
  }else catchup(rows);
  if(openPlot&&modal.open&&find(openPlot))fillDetails(openPlot);
}
function catchup(rows){
  const c=data.caught, updates=changes(rows,c);
  const visits=rows.flatMap(p=>p.visits.map(v=>({...v,p}))).sort((a,b)=>b.date.localeCompare(a.date)||b.logged-a.logged);
  const fresh=visits.filter(v=>!c||v.logged>c.at);
  $('.subpage').innerHTML=`<div class="history">
    <section class="panel"><h2>${c?'Since your last check':'First check-in'}</h2>
    <p class="muted">${c?'Reviewed '+stamp(c.at)+'. ':'Mark this page caught up to track changes. '}${fresh.length} new visit${fresh.length===1?'':'s'}.</p>
    ${updates.map(({row:p,past,type})=>`<button class="plotrow" data-a="plot" ${tag(p)}>${plant(p.task)}<span class="names"><strong>${esc(p.name)}</strong><small>${type} · ${past&&type==='Return changed'?date(past.date)+' → ':''}${date(p.suggested)}</small><small>${esc(p.reason)}</small></span>${icon('right')}</button>`).join('')||'<p class="quiet">No schedule changes.</p>'}
    </section><section class="panel"><h2>Visit history</h2>${visits.map(v=>`<button class="entry" data-a="plot" ${tag(v.p)}><small>${full(v.date)}${v.logged>c?.at?' · New':''}</small><strong>${esc(v.p.name)} · ${v.task}</strong><span>${esc(v.notes)}</span>${v.expected?'<small>'+compared(v)+'</small>':''}</button>`).join('')||'<p class="quiet">No visits yet.</p>'}</section>
  </div>`;
}
function refresh(force=false){
  const batch=[...new Map(data.plots.map(p=>[coord(p),p])).values()].filter(p=>!waiting.has(coord(p))&&(force||!loaded.has(coord(p))));
  for(const p of batch)waiting.add(coord(p));
  if(batch.length&&route()==='overview')forecast();
  async function worker(){
    while(batch.length){
      const p=batch.shift(),key=coord(p);
      try{
        const w=await getWeather(p.lat,p.lon,{force});
        weather.set(key,w);
        for(const item of data.plots)if(coord(item)===key)item.zone=w.timezone;
      }catch{weather.set(key,null)}
      loaded.add(key);waiting.delete(key);
      update();
    }
  }
  for(let i=0;i<Math.min(4,batch.length);i++)worker();
}
const degrees=v=>Number.isFinite(v)?Math.round(v)+'°':'–';
const precip=d=>Number.isFinite(d.prob)?Math.round(d.prob)+'%':'–';
const amount=n=>(n/25.4).toFixed(2)+' in';
const outlook=(w,p)=>w?.days.filter(d=>d.date>=p.today).slice(0,7)||[];
function forecast(){
  const p=selectedPlot(),box=$('#forecast');
  if(!p){box.hidden=true;return}
  box.hidden=false;
  const w=wx(p),busy=waiting.has(coord(p)),days=outlook(w,p);
  const past=w?.days.filter(d=>d.date<p.today&&Number.isFinite(d.rain))||[];
  const rain=past.length===7?'<small class="rain">'+icon('rain',14)+' '+amount(past.reduce((s,d)=>s+d.rain,0))+' past 7 days</small>':'';
  const now=w?.current,condition=Number.isFinite(now?.code)?weatherLabel(now.code):'';
  const head=`<div class="current">
    <button data-a="weatherPlots" class="location">${icon('pin',17)}<strong>${esc(p.name)}</strong>${icon('down',16)}</button>
    <div class="temp">${degrees(now?.temp)}${Number.isFinite(now?.temp)?'<sup>F</sup>':''}<small>${esc(condition)}</small></div>
    </div>`;
  box.innerHTML=head+`<div class="future"><div class="panelhead"><h2>7-day outlook</h2>${rain}${ib('refresh','Refresh weather','refresh',busy?'busy':'')}</div>
    ${days.length?`<div class="days">${days.map((d,i)=>`<button data-a="weather" data-date="${d.date}" title="${date(d.date)} · ${weatherLabel(d.code)}"><b>${i?date(d.date,{weekday:'short'}):'Today'}</b>${sky(d.code)}<strong>${degrees(d.high)} <em>${degrees(d.low)}</em></strong><small>${icon('rain',13)}${precip(d)}</small></button>`).join('')}</div>`
      :`<p class="quiet">${busy||!loaded.has(coord(p))?'Checking local conditions…':'Weather unavailable. Your saved schedule still works.'}</p>`}
    </div><div class="source">${w?source(w):''}${btn('weather','Weather details '+icon('right',15))}</div>`;
}
function source(w){
  return `<span>${w.stale?'Cached · ':''}<a href="${w.source==='NWS'?'https://www.weather.gov/':'https://open-meteo.com/'}" target="_blank" rel="noopener">${esc(w.source)}</a> · ${stamp(w.fetchedAt)}${w.days.some(d=>d.partial)?' · Today covers remaining hours':''}</span>`;
}
function weatherDetails(d){
  const p=selectedPlot(),w=wx(p);
  if(!w){show('Weather unavailable','<p>Return dates follow your saved schedule until the forecast is back.</p>'+btn('retry','Try again','refresh','primary'));return}
  const past=w.days.filter(x=>x.date<p.today&&Number.isFinite(x.rain));
  show('Weather outlook',`<h3>${esc(p.name)}</h3><p class="muted">${source(w)}</p>
   <p>${past.length?'<b>'+amount(past.reduce((s,x)=>s+x.rain,0))+'</b> estimated precipitation over the past '+past.length+' days, including snow water equivalent.':'Recent precipitation totals unavailable.'}</p>
   <div class="callout"><b>${p.task} · ${date(p.suggested)}</b><p>${esc(p.reason)}</p></div>
   ${w.days.filter(x=>x.date>=p.today).map(x=>`<div class="weatherrow ${x.date===d?'chosen':''}">${sky(x.code)}<span><b>${date(x.date,{weekday:'short',month:'short',day:'numeric'})}</b><small>${Number.isFinite(x.code)?weatherLabel(x.code):'NWS outlook'} · ${precip(x)} precip.</small></span>
    <span><b>${degrees(x.high)} / ${degrees(x.low)}</b><small>${Number.isFinite(x.wind)?Math.round(x.wind)+' mph':'–'}${Number.isFinite(x.rain)?' · '+amount(x.rain):''}</small></span></div>`).join('')}<p class="muted">Daily highs and lows in °F, peak wind and precipitation chance. Times on the forecast follow the plot’s time zone.</p>`);
}

function cleanup(){
  editor?.destroy();editor=null;openPlot='';
  if($('#notice'))document.body.append($('#notice'));
}
function close(){cleanup();modal.close()}
modal.addEventListener('cancel',cleanup);
function show(title,body,wide=false){
  cleanup();modal.className=wide?'wide':'';
  modal.innerHTML=`<div class="modalHead"><h2 id="modalTitle">${esc(title)}</h2>${ib('close','Close','x')}</div><div class="modalbody">${body}</div>`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function detail(k){
  if(!find(k))return;
  selected=k;
  show(find(k).name,'');openPlot=k;fillDetails(k);if($('#forecast'))update();
}
function fillDetails(k){
  const p=rowFor(k),w=wx(p),visits=[...p.visits].sort((a,b)=>b.date.localeCompare(a.date)||b.logged-a.logged);
  const coords=p.lat.toFixed(5)+', '+p.lon.toFixed(5);
  $('.modalbody').innerHTML=`<div class="place">${plant(p.task)}<div><strong>${p.task} every ${p.interval} day${p.interval===1?'':'s'}</strong>
    <small>${esc(p.area||coords)}</small></div>${btn('edit','Edit','edit','outline',tag(p))}</div>
    <div class="lines">${btn('center','Show on map','pin','text',tag(p))}<a class="text" href="https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}" rel="noopener noreferrer" target="_blank">${icon('nav')}Directions</a></div>
    <section class="callout"><div class="lines"><div><small>Routine due</small><h3>${full(p.due)}</h3></div>${icon('arrow')}<div><small>${p.override?'Booked':p.basis==='Review'?'Check conditions':'Suggested return'}</small><h3>${full(p.suggested)}</h3></div></div>
    <p>${esc(p.reason)}</p><small>${p.basis==='Manual'?'Manual date':w?source(w):waiting.has(coord(p))?'Checking conditions…':'Schedule only'}</small>
    <div class="lines">${btn('book',p.override?'Change booking':'Set return date','calendar','text',tag(p))}${btn('weather','Forecast','cloud','text')}</div></section>
    ${btn('log','Log visit','plus','primary full',tag(p))}
    ${p.suggested>=p.today&&p.basis!=='Review'?btn('calendar','Calendar file · '+full(p.suggested),'save','text cal',tag(p)):''}
    <h3 class="sub">Visit history</h3>
    ${visits.map(v=>`<div class="entry"><small>${full(v.date)}</small><strong>${v.task}</strong><span>${esc(v.notes)}</span>${v.expected?'<small>'+compared(v)+'</small>':''}${btn('visitEdit','Edit visit','','text',tag(p)+' data-v="'+v.id+'"')}</div>`).join('')||'<p class="muted">No completed visits yet.</p>'}`;
}
function commitPlot(p,message){
  const exists=!!find(p.id);
  const before=demo;
  if(!exists&&demo)demo=false;
  const journal=before&&!exists?blank():data;
  const next={...journal,plots:exists?journal.plots.map(q=>q.id===p.id?p:q):[...journal.plots,p]};
  if(!store(next)){demo=before;return}
  selected=p.id;filter='';
  close();expanded=false;render();detail(p.id);
  popup(message+(demo?' · Sample only':''));
}
function calendar(p){
  const d=p.suggested<p.today?p.today:p.suggested;
  const iso=s=>s.replaceAll('-','');
  const now=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const title=(p.task+' · '+p.name).replace(/[\\;,]/g,c=>'\\'+c).replace(/[\r\n]/g,' ');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Daily Flyer//Plant Plot//EN','BEGIN:VEVENT',
    'UID:'+p.id+'-'+iso(d)+'@plant-plot','DTSTAMP:'+now,'DTSTART;VALUE=DATE:'+iso(d),'DTEND;VALUE=DATE:'+iso(addDays(d,1)),
    'SUMMARY:'+title,'END:VEVENT','END:VCALENDAR',''];
  const encoder=new TextEncoder();
  const folded=lines.map(line=>{
    let out='',len=0;
    for(const c of line){
      const size=encoder.encode(c).length;
      if(len+size>75){out+='\r\n ';len=1}
      out+=c;len+=size;
    }
    return out;
  });
  download(folded.join('\r\n'),'plant-plot-'+d+'.ics','text/calendar;charset=utf-8');
}
function booking(p){
  show('Set return date',`<form><p>${esc(p.name)} · ${p.task}</p>
    <label>Return on<input type="date" min="1900-01-01" max="2199-12-31" required name="date" value="${p.override||rowFor(p.id).suggested}"></label>
    <p class="muted">This date stays fixed until you log the next ${p.task.toLowerCase()} visit or switch back to suggestions.</p>
    <button class="primary full">Save date</button>${p.override?btn('unbook','Use suggested date','','text',tag(p)):''}</form>`);
  $('dialog form').onsubmit=e=>{e.preventDefault();commitPlot({...p,override:e.target.elements.date.value},'Return date set')};
}
function taskOptions(active){
  return Object.keys(tasks).map(t=>`<option ${active===t?'selected':''}>${t}</option>`).join('');
}
function log(p,v){
  if(!p)return editPlot();
  const init=rowFor(p.id);
  show(v?'Edit visit':'Log visit',`<form>
    ${demo?'<div class="hint">Sample journal · These changes are temporary. '+btn('add','Add your own plot','','text')+'</div>':''}
    <label>Plot<select name="plot" ${v?'disabled':''}>${data.plots.map(q=>`<option value="${q.id}" ${q.id===p.id?'selected':''}>${esc(q.name)}</option>`).join('')}</select></label>
    <div class="split"><label>Work performed<select name="task">${taskOptions(v?.task||p.task)}</select></label>
    <label>Visit date<input name="date" type="date" min="1900-01-01" max="${init.today}" value="${v?.date||init.today}" required></label></div>
    <label>Notes<textarea name="notes" maxlength="1500" rows="4" placeholder="What did you do? What needs attention next time?">${esc(v?.notes)}</textarea></label>
    <p class="muted" id="consequence"></p>
    <button class="primary full">${v?'Save changes':'Save visit'}</button>
    ${v?btn('deleteVisit','Remove visit','','danger',tag(p)+' data-v="'+v.id+'"'):''}
    </form>`);
  const form=$('dialog form'),f=form.elements;
  function revised(){
    const current=find(f.plot.value);
    const visit={task:f.task.value,date:f.date.value,notes:f.notes.value.trim(),id:v?.id||id(),logged:Date.now()};
    if(v){
      if(v.date===visit.date&&v.task===visit.task)visit.expected=v.expected;
      return {...current,visits:current.visits.map(old=>old.id===v.id?visit:old)};
    }
    return logVisit(current,visit,data.caught);
  }
  function preview(){
    if(!form.checkValidity())return;
    const r=revised(),info=evaluate(r,wx(r));
    $('#consequence').textContent=(r.task!==f.task.value?'This is extra work. ':'')+'Next '+r.task.toLowerCase()+' visit · '+full(info.suggested)+'. '+info.reason;
  }
  f.plot.onchange=()=>{const q=rowFor(f.plot.value);f.task.value=q.task;f.date.value=f.date.max=q.today;preview()};
  f.task.onchange=f.date.onchange=preview;preview();
  form.onsubmit=e=>{e.preventDefault();commitPlot(revised(),v?'Visit edited':'Visit logged')};
}
function editPlot(p=null,place=null){
  const initial=p||place;

  show(p?'Edit plot':'Add plot',`<form class="editor">
    ${demo&&!p?'<p class="hint">Your first plot starts a private journal in this browser. Sample plots will disappear.</p>':''}
    <label>Plot name<input name="plotName" required maxlength="80" placeholder="e.g. Front lawn" value="${esc(p?.name)}"></label>
    <div class="lochead"><strong>Location</strong>${btn('gps','Use my location','locate','text')}</div>
    <div class="searchline"><input type="search" name="query" placeholder="Search address, landmark or town" aria-label="Address search">${ib('lookup','Search locations','search','outline')}</div>
    <div id="results" aria-live="polite"></div>
    <div class="pickmap"><div id="picker"></div><div class="zooms">${ib('pickIn','Zoom in','plus')}${ib('pickOut','Zoom out','minus')}</div></div>
    <div class="lochead"><small id="pinstate">Tap the map to place a pin.</small>${btn('coords','Coordinates','','text')}</div>
    <div class="split" id="coordinates" hidden><label>Latitude<input name="lat" type="number" step="any" min="-85" max="85"></label><label>Longitude<input name="lon" type="number" step="any" min="-180" max="180"></label></div>
    <label>Location label <small>(optional)</small><input name="area" maxlength="140" value="${esc(p?.area)}" placeholder="Street, neighborhood or section"></label>
    <div class="split"><label>Recurring task<select name="task">${taskOptions(p?.task||'Mowing')}</select></label>
    <label>Repeat every (days)<input type="number" name="interval" inputmode="numeric" required min="1" max="365" value="${p?.interval||7}"></label></div>
    ${!p?'<label class="checkbox"><input type="checkbox" name="done"> I already worked here</label>':''}
    <label id="anchor"><span>First visit</span><input type="date" name="anchor" min="1900-01-01" max="2199-12-31" value="${p?.anchor||day()}" required></label>
    <label id="firstnotes" hidden>Visit notes<textarea name="notes" maxlength="1500" rows="2"></textarea></label>
    <p id="editnote" class="muted"></p>
    <div class="formbottom"><button class="primary full">${p?'Save changes':'Save plot'}</button></div>${p?btn('delete','Delete plot','','danger',tag(p)):''}
  </form>`,true);
  const form=$('dialog form'),f=form.elements;
  function position(lat,lon,move=true){
    if(!form.isConnected||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>85||Math.abs(lon)>180)return;
    f.lat.value=lat.toFixed(6);f.lon.value=lon.toFixed(6);
    editor.pin(lat,lon);
    if(move)editor.map.setView([lat,lon],17);
    $('#pinstate').textContent=lat.toFixed(5)+', '+lon.toFixed(5)+' · Tap to move';
    delete $('#results').dataset.ticket;
    $('#results').replaceChildren();
  }
  const focus=initial||(!demo&&selectedPlot());
  editor=fieldMap($('#picker'),{sample:demo&&!p&&!place,start:focus?[focus.lat,focus.lon]:null,pick:(lat,lon)=>position(lat,lon,false)});
  if(initial)position(initial.lat,initial.lon);
  function tip(){
    const prior=p&&latestVisit({...p,task:f.task.value});
    $('#anchor').hidden=!!prior;f.anchor.disabled=!!prior;
    $('#anchor span').textContent=f.done?.checked?'Last visit':'First visit';
    $('#firstnotes').hidden=!f.done?.checked;
    f.anchor.max=f.done?.checked?day():'2199-12-31';
    $('#editnote').textContent=prior?'Repeats from your last visit on '+full(prior.date)+'.'+(p.override?' Your booking is kept unless the task changes.':''):'Weather can shift a suggested return by a few days.';
  }
  f.task.onchange=()=>{f.interval.value=tasks[f.task.value];tip()};
  if(f.done)f.done.onchange=tip;
  tip();
  f.lat.onchange=f.lon.onchange=()=>{if(f.lat.value&&f.lon.value)position(+f.lat.value,+f.lon.value)};
  f.query.oninput=()=>{delete $('#results').dataset.ticket;$('#results').replaceChildren()};
  f.query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();lookup()}};
  form.onsubmit=e=>{
    e.preventDefault();
    if(!f.plotName.value.trim()){f.plotName.focus();popup('Name this plot first.');return}
    if(!f.lat.value||!f.lon.value){$('#picker').scrollIntoView({block:'center'});popup('Choose a location or tap the map to drop a pin.');return}
    const q={id:p?.id||id(),name:f.plotName.value.trim(),area:f.area.value.trim(),lat:+f.lat.value,lon:+f.lon.value,task:f.task.value,interval:+f.interval.value,anchor:f.anchor.value,visits:p?.visits||[]};
    if(p&&coord(q)===coord(p))q.zone=p.zone;
    if(p&&q.task===p.task)q.override=p.override;
    if(f.done?.checked)q.visits.push({id:id(),date:q.anchor,task:q.task,notes:f.notes.value.trim(),logged:Date.now()});
    commitPlot(q,p?'Plot updated':'Plot saved');
  };
  editData={form,position};
}
async function lookup(){
  const {form,position}=editData,f=form.elements,q=f.query.value.trim(),results=$('#results');
  if(q.length<2){results.textContent='Enter a place or address.';return}
  const ticket=id();results.dataset.ticket=ticket;
  results.textContent='Looking up places…';
  let options=[],failed=false;
  try{
    const r=await fetch('https://photon.komoot.io/api/?limit=5&lang=en&q='+encodeURIComponent(q),{signal:AbortSignal.timeout(16000)});
    if(!r.ok)throw Error('Place lookup failed');
    options=(await r.json()).features.map(({geometry:{coordinates:[lon,lat]},properties:o})=>({
      lat,lon,label:[...new Set([o.name,[o.housenumber,o.street].filter(Boolean).join(' '),o.city,o.state,o.country].filter(Boolean))].join(', ')
    }));
  }catch{failed=true}
  if(!form.isConnected||ticket!==results.dataset.ticket)return;
  if(!options.length)try{
    const r=await fetch('https://geocoding-api.open-meteo.com/v1/search?count=5&name='+encodeURIComponent(q),{signal:AbortSignal.timeout(9500)});
    if(!r.ok)throw Error('City lookup failed');
    options=((await r.json()).results||[]).map(o=>({lat:o.latitude,lon:o.longitude,label:[o.name,o.admin1,o.country].filter(Boolean).join(', ')}));
  }catch{failed=true}
  if(!form.isConnected||ticket!==results.dataset.ticket)return;
  results.textContent=options.length?'':failed?'Search unavailable. Retry, use GPS or tap the map.':'No results. Try a town, use GPS or tap the map.';
  for(const {lat,lon,label} of options){
    const button=document.createElement('button');button.type='button';button.textContent=label;
    button.onclick=()=>{position(lat,lon);f.area.value=label.slice(0,140);f.query.value=''};
    results.append(button);
  }
}
function gps(){
  const {form,position}=editData,node=$('#results');
  if(!navigator.geolocation){node.textContent='GPS unavailable. Drop a pin or search.';return}
  const ticket=id();node.dataset.ticket=ticket;
  node.textContent='Locating…';
  navigator.geolocation.getCurrentPosition(({coords})=>{
    if(form.isConnected&&node.dataset.ticket===ticket){position(coords.latitude,coords.longitude);node.textContent='GPS accuracy about '+Math.round(coords.accuracy)+' m. Adjust the pin if needed.'}
  },()=>{if(node.dataset.ticket===ticket)node.textContent='Location unavailable. Search or place a pin instead.'},{enableHighAccuracy:true,timeout:10000});
}


function settings(){
  show('Journal settings',`<h3>${demo?'Sample plots':'Your journal'}</h3>
   <p>${demo?'Explore seven fictional Boston-area plots. Sample edits last until you reload. Add your first plot to start your own journal.':'Plots, visit notes and check-ins stay in this browser. Other devices won’t see them. Clearing site data removes your journal.'}</p>
   ${demo?btn('add','Add your own plot','plus','primary'):btn('export','Export backup','save','primary')}
   ${btn('import','Import backup','','outline')}
   <p class="muted">Backups contain exact locations and notes. Store them somewhere private.</p>
   <h3 class="sub">How return dates work</h3>
   <p>Each plot tracks one recurring task. Only that task restarts its interval. Record other work at the same pin, or create a second plot there for a separate schedule.</p>
   <p>Plant Plot checks for rain, wind and temperature conflicts on the due date and up to three days later. Watering checks can move a day earlier in dry heat. Suggestions are rules of thumb. Check the soil and site conditions before doing the work.</p>
   <h3 class="sub">Location and weather</h3>
   <p>GPS runs only when requested. Map providers receive the viewed area. A location search sends your search text to Photon and, if needed, Open-Meteo. Weather requests use coordinates rounded to two decimals. Directions open the pin in Google Maps.</p>
   <p class="muted">Forecasts from <a href="https://open-meteo.com/">Open-Meteo</a>, adapted under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> for noncommercial use. US fallback from <a href="https://www.weather.gov/">NWS</a>. Search by <a href="https://photon.komoot.io/">Photon</a> and GeoNames via Open-Meteo. Map data from <a href="https://openfreemap.org/">OpenFreeMap</a>, <a href="https://openmaptiles.org/">OpenMapTiles</a> and <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>. <a href="https://www.openstreetmap.org/fixthemap">Report a map issue</a>.</p>`);
}
function download(raw=JSON.stringify(data,null,2),filename='plant-plot-'+day()+'.json',type='application/json'){
  const blob=new Blob([raw],{type});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
$('#file').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  try{
    if(file.size>5000000)throw Error();
    pendingImport=checkBackup(JSON.parse(await file.text()));
    show('Import journal?',`<p>Replace the current journal with ${pendingImport.plots.length} plots from this backup? Export your current data first if you want to keep it.</p>${btn('restore','Replace journal','','primary')}${btn('close','Cancel','','outline')}`);
  }catch{popup('Choose a valid Plant Plot JSON backup up to 5 MB.')}
};
function toggleExpand(){
  expanded=!expanded;
  const el=$('#geobox');el.classList.toggle('expanded',expanded);
  $('.maptools button').outerHTML=ib('expand',expanded?'Close full map':'Full map',expanded?'x':'expand');
  map.map.invalidateSize();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;
  const {a,id:k,v}=b.dataset,p=find(k);
  switch(a){
    case 'close':close();break;
    case 'sample':case 'settings':settings();break;
    case 'list':case 'map':view=a;expanded=false;render();break;
    case 'in':map.map.zoomIn();break;
    case 'out':map.map.zoomOut();break;
    case 'pickIn':editor.map.zoomIn();break;
    case 'pickOut':editor.map.zoomOut();break;
    case 'fit':update(true);break;
    case 'expand':toggleExpand();break;
    case 'plot':detail(k);break;
    case 'add':editPlot();break;
    case 'edit':editPlot(p);break;
    case 'coords':$('#coordinates').hidden=!$('#coordinates').hidden;break;
    case 'lookup':lookup();break;
    case 'gps':gps();break;
    case 'log':log(p||find(selected)||find(all()[0]?.id));break;
    case 'visitEdit':log(p,p.visits.find(item=>item.id===v));break;
    case 'calendar':calendar(rowFor(k));break;
    case 'book':booking(p);break;
    case 'unbook':commitPlot({...p,override:undefined},'Using suggested date');break;
    case 'delete':show('Delete plot?',`<p>Remove ${esc(p.name)} and all ${p.visits.length} visits from this journal?</p>${btn('confirmDelete','Delete plot','','danger',tag(p))}${btn('plot','Cancel','','outline',tag(p))}`);break;
    case 'confirmDelete':
      if(store({...data,plots:data.plots.filter(q=>q.id!==k)})){close();selected='';render();popup('Plot removed')}
      break;
    case 'deleteVisit':show('Remove visit?',`<p>The schedule will use the previous visit or original start date.</p>${btn('confirmVisit','Remove visit','','danger',tag(p)+' data-v="'+v+'"')}${btn('plot','Cancel','','outline',tag(p))}`);break;
    case 'confirmVisit':commitPlot({...p,visits:p.visits.filter(q=>q.id!==v)},'Visit removed');break;
    case 'center':
      close();filter='';view='map';expanded=false;
      if(route()!=='overview')history.replaceState(null,'','#overview');
      render();map.map.setView([p.lat,p.lon],17);$('#field').scrollIntoView({block:'center'});break;
    case 'weatherPlots':show('Weather location',all().map(q=>btn('select',esc(q.name),q.id===selectedPlot().id?'check':'pin','choice',tag(q))).join(''));break;
    case 'select':selected=k;close();update();break;
    case 'weather':weatherDetails(b.dataset.date);break;
    case 'retry':close();refresh(true);break;
    case 'refresh':refresh(true);break;
    case 'caught':
      if(store({...data,caught:snapshot(all())})){update();popup(demo?'Sample check-in saved until reload':'Caught up through now')}
      break;
    case 'export':download();break;
    case 'import':$('#file').click();break;
    case 'restore':{
      const was=demo;demo=false;
      if(!store(pendingImport)){demo=was;break}
      selected='';filter='';pendingImport=null;close();render();popup('Journal imported');break;
    }
  }
});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&expanded&&!modal.open)toggleExpand()});
window.addEventListener('hashchange',()=>{close();expanded=false;filter='';window.scrollTo(0,0);render()});
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue!==saved)banner('Journal changed in another tab. Reload to see those changes.')});
function tick(){if(!document.hidden){if($('.dateline'))$('.dateline').textContent=longDate(day());loaded.clear();update();refresh()}}
setInterval(tick,30*60*1000);
document.addEventListener('visibilitychange',tick);
render();

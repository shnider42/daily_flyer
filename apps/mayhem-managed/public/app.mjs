import { accountClient, accessView } from './access.mjs';
import { workspaceStore } from './cloud.mjs';
import { projectBoardState, updateTask, changeTaskStatus, saveProject, setTaskToday, setTaskArchived } from './project-board.mjs';
import { newProjectView, renderProjectBoard, taskEditorFields, parseTaskDetails } from './project-ui.mjs';
import { areas, channels, providers, labels, stages, metrics, blank, today, coverage, evidence, totals, editRecord, savePersona, remove, verify, validateBackup, maturity } from './account.mjs';
import { parseTaskSource } from './source-inputs.mjs';
import { readPublicIssue } from './github-issue.mjs';
import { readGoogleConnection, readGoogleSpend, spendPreview, applySpend } from './google-spend.mjs';
import { connectorCatalog, renderConnections, connectorDetails } from './connections.mjs';
import { getSourceGuide, renderSourceGuide, renderSourceStart } from './source-guides.mjs';
import { renderSourceReview, renderSourceWarnings, reviewSourceEdits, candidateRecord } from './source-review.mjs';
import { mountSourceWorkshop } from './source-workshop.mjs';
import { holidayMarkets, loadHolidays } from './holidays.mjs';
import { readReport, reviewReport } from './report-import.mjs';
import { chartNames, chartSettings, dashboardCharts, dashboardKey, preferences, readPreferences } from './dashboard.mjs';
import { example } from './seed.mjs';
import { esc, icon, initials, dateText, money } from './ui.mjs';

const $=s=>document.querySelector(s);
const nav=[
  ['overview','grid','Overview'],['audit','audit','Persona audit'],['campaigns','megaphone','Campaigns'],
  ['projects','board','Project board'],['calendar','calendar','Calendar'],['notes','note','Notebook'],['sources','source','Sources']
];
const titles={overview:'Account overview',audit:'Persona audit',campaigns:'Campaign ledger',projects:'Project board',calendar:'Calendar',notes:'Notebook',sources:'Sources & connections',settings:'Workspace settings'};
const key='dfe.mayhemmanaged.1.';
let mode='access', account, rawState, storageError='', dashboard=readPreferences(), personFilter='', month=new Date(), preview=[], importInfo;
let reportTable, reportRows, reportCampaign, importDraft, practiceSession;
let sourceFilter='all', googleStatus, sourceActivity={}, sourceRequests={};
let page=route();
let projectView=newProjectView(), projectDrag=null;
const dialog=$('#dialog');
const statusNames={reviewed:'Reviewed',linked:'Linked',gap:'Gap'};
function route(){const p=location.hash.slice(1);return Object.hasOwn(titles,p)?p:'overview';}
let client, remote, identity, revision, epoch=0, access='loading', notice='', writing=false;
function wipeBoard(){
  ++epoch; projectView=newProjectView(); projectDrag=null; account=undefined; revision=null; rawState=null; storageError=''; personFilter='';
  preview=[]; importInfo=reportRows=reportCampaign=reportTable=importDraft=undefined;
  sourceFilter='all';googleStatus=undefined;sourceActivity={};sourceRequests={};
  closeDialog(); $('#dialogContent').innerHTML=''; $('#toast').textContent='';
}
function gate(view, message=''){
  mode='access'; access=view; notice=message; render();
}
function loadExample(){
  wipeBoard(); mode='example';
  try {
    rawState=localStorage.getItem(key+'example');
    account=rawState?validateBackup(JSON.parse(rawState)):example();
  } catch {account=example();storageError='Your saved example could not be read.';}
  go('overview');
}
async function loadPrivate(){
  wipeBoard(); const token=epoch;
  gate('loading');
  try {
    const row=await remote.load(identity.id);
    if(token!==epoch)return;
    if(!row){gate('setup');return;}
    account=validateBackup(row.document); revision=row.revision; mode='cloud'; render();
  } catch {if(token===epoch)gate('load-error');}
}
function hasLegacy(){try {return Boolean(localStorage.getItem(key+'client'));} catch {return false;}}
async function authChanged(event, session){
  if(!session){
    if(!identity && mode==='example')return;
    if(!identity && ['signin','signup','forgot'].includes(access))return;
    sessionStorage.removeItem('mm.recovery.user');identity=null;wipeBoard();gate('signin',notice);return;
  }
  if(session.user.is_anonymous || !session.user.email_confirmed_at){
    identity=null;wipeBoard();gate('signin','Verify your email before opening a workspace.');return;
  }
  if(event==='PASSWORD_RECOVERY')sessionStorage.setItem('mm.recovery.user',session.user.id);
  if(sessionStorage.getItem('mm.recovery.user')===session.user.id){
    identity=session.user;wipeBoard();gate('recovery');return;
  }
  if(identity?.id===session.user.id)return;
  identity=session.user;await loadPrivate();
}
async function startAuth(){
  try {
    client=accountClient();
    if(!client){gate('offline');return;}
    remote=workspaceStore(client);
    notice=sessionStorage.getItem('mm.logout.notice')||'';sessionStorage.removeItem('mm.logout.notice');
    const callbackError=new URLSearchParams(location.hash.slice(1)).get('error') || new URLSearchParams(location.search).get('error');
    if(callbackError){history.replaceState(null,'',location.pathname);notice='This email link could not be used. Request a new one.';}
    client.auth.onAuthStateChange((event,session)=>{setTimeout(()=>authChanged(event,session).catch(fail),0);});
    const {error}=await client.auth.initialize();
    if(error && !identity && mode==='access')gate('signin','This session or email link could not be opened. Sign in or request another link.');
  } catch {wipeBoard();gate('offline');}
}
async function persist(action, replace=false){
  if(storageError && !replace)throw Error(storageError);
  if(!account || !['example','cloud'].includes(mode))throw Error('Open a workspace first.');
  if(writing)throw Error('A change is being saved. Please wait.');
  const next=structuredClone(account);
  const result=action(next);
  const document=replace?result:next;
  if(mode==='cloud'){
    const token=epoch;
    writing=true;
    try {
      const row=await remote.save(identity.id,revision,document);
      if(token!==epoch)throw Error('The active workspace changed.');
      revision=row.revision; account=validateBackup(row.document);
    } finally {writing=false;}
  }else{
    if(localStorage.getItem(key+'example')!==rawState){loadExample();throw Error('The example changed in another tab. Reopen the form.');}
    const serialized=JSON.stringify(document);
    localStorage.setItem(key+'example',serialized);rawState=serialized;account=document;storageError='';
  }
}
async function createPrivate(document){
  if(writing || !identity || access!=='setup')throw Error('Reload to open the current workspace.');
  writing=true;const token=epoch;
  try{
    const row=await remote.create(document);if(token!==epoch)return;
    account=validateBackup(row.document);revision=row.revision;mode='cloud';go('overview');
  }finally{writing=false;}
}
function go(p){closeDialog();document.body.classList.remove('menu-open');if(route()===p){page=p;render();}else location.hash=p;}
window.addEventListener('hashchange',()=>{page=route();personFilter='';closeDialog();document.body.classList.remove('menu-open');render();window.scrollTo(0,0);});
window.addEventListener('storage',e=>{
  if(e.key===dashboardKey || e.key===null) {
    dashboard=readPreferences();
    if(e.key===dashboardKey){if(page==='overview')render();return;}
  }
  if(mode==='example' && (e.key===null || e.key===key+'example'))loadExample();});
function toast(message){const el=$('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),3300);}
const action=(key,content,cls='btn',attrs='')=>`<button type="button" class="${cls}" data-action="${key}" ${attrs}>${content}</button>`;
const add=(kind,label='Add '+labels[kind].toLowerCase(),attrs='')=>action('new',icon('plus',16)+esc(label),'btn primary',`data-kind="${kind}" ${attrs}`);
const person=id=>account.personas.find(p=>p.id===id);
const rec=id=>account.records.find(r=>r.id===id);
const pName=id=>person(id)?.name||'Account-wide';
const records=kind=>account.records.filter(r=>r.kind===kind);
const initialTag=(p,i=account.personas.findIndex(x=>x.id===p?.id))=>`<span class="initial c${Math.max(0,i)%4}">${esc(initials(p?.name||account.name))}</span>`;
const option=(value,label,selected)=>`<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label)}</option>`;
function openDialog(title,body,wide=false){
  clearPractice();
  $('#dialogContent').innerHTML=`<header class="modalhead"><h2>${esc(title)}</h2>${action('close',icon('x'),'iconbtn','aria-label="Close dialog"')}</header><div class="dialogbody">${body}<p id="formError" role="alert" hidden></p></div>`;
  dialog.setAttribute('aria-label',title);dialog.classList.toggle('wide',wide);
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  (dialog.querySelector('[autofocus]')||dialog.querySelector('.modalhead button')).focus();
}
function clearPractice(){practiceSession?.dispose();practiceSession=undefined;}
function closeDialog(){clearPractice();if(dialog.open)dialog.close();}
dialog.addEventListener?.('close',()=>{if(!dialog.open)clearPractice();});
function fail(err){const message=err?.message||'The change could not be saved.';if(mode==='access'&&!dialog.open&&$('#accessNotice')){$('#accessNotice').textContent=message;return;}if(dialog.open && $('#formError')){const el=$('#formError');el.textContent=message;el.hidden=false;el.scrollIntoView({block:'nearest'});}else toast(message);}
function render(){
  document.body.classList.toggle('access', mode==='access');
  if(mode==='access'){
    document.title='Client access · MayhemManaged';
    $('#sidebar').innerHTML=$('#bar').innerHTML='';
    $('#main').innerHTML=accessView(access,{notice,email:identity?.email,legacy:access==='setup'&&hasLegacy()});return;
  }
  document.title=titles[page]+' · MayhemManaged';
  const navlink=([id,i,t])=>`<a class="navitem ${page===id?'active':''}" href="#${id}" ${page===id?'aria-current="page"':''}>${icon(i)}<span>${t}</span></a>`;
  $('#sidebar').innerHTML=`<div class="brand"><img src="./mark.svg" width="36" height="36" alt=""><span>Mayhem<strong>Managed</strong></span></div>
    <div class="railaccount">${action('workspace',`<span class="clientmark">${esc(initials(account.name))}</span><span class="acctlabel"><small>CLIENT WORKSPACE</small><strong>${esc(account.name)}</strong></span>${icon('down',14)}`,'clientbtn','aria-label="Switch client workspace"')}</div>
    <nav aria-label="Main navigation"><div class="navlabel">Workspace</div>${nav.slice(0,2).map(navlink).join('')}<div class="navlabel second">Operations</div>${nav.slice(2).map(navlink).join('')}</nav>
    <div class="railbottom">${navlink(['settings','settings','Settings & backup'])}<div class="railfoot"><i></i> Personal workspace</div></div>`;
  $('#bar').innerHTML=`<div class="crumb">${action('menu',icon('menu'),'iconbtn mobilemenu','aria-label="Open navigation"')}<span class="baricon">${icon('brief',16)}</span><span>${esc(account.name)}</span><span class="slash">/</span><b>${nav.find(n=>n[0]===page)?.[2]||'Settings'}</b></div><div class="barend">${mode==='example'?action('workspace','<i></i> Example account','exampletag'):''}${mode==='example'?action('account-entry',identity?'My workspace':'Sign in','btn'):action('sign-out','Sign out','btn')}<span class="barline"></span>${action('workspace',icon('users',16),'avatar','aria-label="Account options"')}</div>`;
  const views={overview,audit:auditPage,campaigns:campaignPage,projects:projectPage,calendar:calendarPage,notes:notesPage,sources:sourcesPage,settings:settingsPage};
  $('#main').innerHTML=(storageError?`<p class="notice">${esc(storageError)}</p>`:'')+views[page]();
}
function heading(title,sub,tools=''){
  return `<div class="pagehead"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><div class="headtools">${tools}</div></div>`;
}
const panelTitle=(title,sub='',tool='')=>`<div class="panelhead"><div><h2>${esc(title)}</h2>${sub?`<p>${esc(sub)}</p>`:''}</div>${tool}</div>`;
const linkBtn=(p,label)=>`<a href="#${p}" class="textbtn">${esc(label)} ${icon('arrow',15)}</a>`;
const empty=(title,body,btn='')=>`<div class="empty"><strong>${esc(title)}</strong><p>${esc(body)}</p>${btn}</div>`;
function overview(){
  const c=coverage(account), n=c.total?Math.round(c.covered/c.total*100):0;
  const gap=c.cells.find(x=>x.state==='gap')||c.cells.find(x=>x.state==='linked');
  const focus=gap?`<div class="focuslabel"><span class="signal"></span> NEXT AUDIT ACTION</div><h3>${gap.state==='gap'?'Missing evidence':'Review evidence'} <span>·</span> ${esc(gap.area.label)}</h3><p>${esc(gap.persona.name)} &nbsp;·&nbsp; ${esc(gap.area.prompt)}</p>${action('cell','Open audit '+icon('arrow',15),'focusbtn',cellAttrs(gap.persona.id,gap.area.key))}`:
    `<div class="focuslabel"><span class="signal"></span> NEXT AUDIT ACTION</div><h3>${c.total?'All evidence reviewed':'Define your first persona'}</h3><p>${c.total?'Revisit the evidence as campaigns and outcomes change.':'Start with the customer this account needs to reach.'}</p>${c.total?linkBtn('audit','Open audit'):add('persona','Add persona')}`;
  return heading('Account overview',account.objective||'Your campaign results, account gaps and upcoming work.',action('picker',icon('plus',17)+' New entry','btn primary'))+
   `<section class="coverageband"><div class="covermain"><div class="coverlabel">${icon('target',19)} Persona coverage</div><div class="covervalue">${n}<span>%</span></div><div class="meter" aria-hidden="true"><i style="width:${n}%"></i></div><p><b>${c.covered} of ${c.total}</b> persona checks have evidence</p></div><div class="focus">${focus}</div></section>`+
    performance(c)+auditTable(false)+`<div class="twocol">${agendaPanel()}${maturityPanel()}</div>`;
}
function performance(audit){
  const period=dashboard.period, end=today(), start=period?today(1-period):'';
  const rows=records('result').filter(r=>r.date<=end && r.date>=start);
  const m=totals(rows);
  const cards=[['spend','Ad spend','coin'],['leads','Leads','users'],['sales','Sales','bag'],['revenue','Revenue','trend']];
  return `<section class="performance"><div class="sectionline"><h2>Performance snapshot</h2><div class="plot-tools"><label class="period">${icon('calendar',14)}<select id="period" aria-label="Reporting period">${[[7,'Last 7 days'],[30,'Last 30 days'],[90,'Last 90 days'],[0,'All time']].map(([v,l])=>option(v,l,period)).join('')}</select></label>${action('chart-settings',icon('settings',15)+' Customize','btn plot-settings','aria-label="Customize dashboard"')}</div></div><div class="metricgrid">${cards.map(([k,l,i])=>{
    const {value,count}=m[k],formatted=value===null?'—':k==='spend'||k==='revenue'?money(value):value.toLocaleString('en-US');
    const foot=k==='revenue' && m.roas!==null?m.roas.toFixed(2)+'× paired ROAS':count===0?'Awaiting results':count+' reported '+(count===1?'entry':'entries');
    return `<div class="metric"><div class="metricname"><span class="metricicon">${icon(i,16)}</span>${l}</div><strong>${formatted}</strong><small>${foot}${count>0&&count<rows.length?' · partial':''}</small></div>`;
  }).join('')}</div>${dashboardCharts(account,rows,audit,dashboard)}</section>`;
}
function cellAttrs(p,k){return `data-persona="${esc(p)}" data-kind="${k}"`;}
const stateGlyph=s=>icon(s==='reviewed'?'check':s==='linked'?'linked':'gap',14);
function auditTable(full){
 const c=coverage(account);
 if(!c.total)return `<section class="panel">${panelTitle('Persona coverage')}${empty('Who are you trying to reach?','Add a persona to open five account checks.',add('persona','Add first persona'))}</section>`;
 return `<section class="panel matrixpanel">${panelTitle(full?'Coverage by persona':'Persona audit',full?'Select any check to inspect its evidence.':'Coverage across five areas of the account.',full?add('persona'):linkBtn('audit','Full audit'))}<div class="scrolltable"><table class="matrix"><thead><tr><th>Customer persona</th>${areas.map(a=>`<th scope="col"><span class="matrixlabel">${a.label}</span><span class="matrixicon" title="${a.label}">${icon(a.icon,15)}</span></th>`).join('')}</tr></thead><tbody>${account.personas.map((p,i)=>`<tr><th><button class="personbtn" data-action="edit" data-id="${esc(p.id)}" data-kind="persona">${initialTag(p,i)}<span>${esc(p.name)}</span></button></th>${c.cells.filter(x=>x.persona.id===p.id).map(x=>`<td>${action('cell',stateGlyph(x.state),'cellmark '+x.state,cellAttrs(p.id,x.area.key)+` aria-label="${esc(p.name)} · ${x.area.label} · ${statusNames[x.state]}" title="${statusNames[x.state]}"`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="legend">${Object.entries(statusNames).map(([s,n])=>`<span><i class="cellmark ${s}">${stateGlyph(s)}</i>${n}</span>`).join('')}<small>${c.reviewed} / ${c.total} reviewed</small></div></section>`;
}
function auditPage(){return heading('Persona audit','Check what supports each audience, then turn gaps into work.')+auditTable(true)+personaOutcomes()+maturityPanel();}
function maturityPanel(){
 const items=maturity(account);
 return `<section class="panel">${panelTitle('Account foundations','What this account can demonstrate.',`<span class="countchip">${items.filter(r=>r[1]).length} / ${items.length}</span>`)}<div class="foundations">${items.map(([name,ok,p])=>`<a href="#${p}"><i class="cellmark ${ok?'reviewed':'gap'}">${stateGlyph(ok?'reviewed':'gap')}</i><span>${name}</span><small>${ok?'Recorded':'Missing'}</small>${icon('chev',13)}</a>`).join('')}</div></section>`;
}
function scheduled(){return account.records.filter(r=>r.date && ['task','event','campaign'].includes(r.kind) && (r.kind!=='task'||(r.status!=='done'&&!r.dayboard?.archived))).sort((a,b)=>a.date.localeCompare(b.date)||a.title.localeCompare(b.title));}
function agendaPanel(){
 const next=scheduled().filter(r=>r.date>=today()).slice(0,4);
 return `<section class="panel">${panelTitle('Coming up','Next dated work and touchpoints.',linkBtn('calendar','Calendar'))}${next.length?`<div class="agenda">${next.map(r=>`<button class="agendarow" data-action="edit" data-id="${esc(r.id)}"><span class="dateblock"><small>${dateText(r.date,{month:'short'})}</small><b>${dateText(r.date,{day:'numeric'})}</b></span><span><strong>${esc(r.title)}</strong><small>${labels[r.kind]} · ${esc(pName(r.persona))}</small></span>${icon('chev',14)}</button>`).join('')}</div>`:empty('Calendar is clear','Schedule a review or add a due date to a task.',add('event'))}</section>`;
}
function personSelect(){return `<label class="filter">Persona <select id="personFilter">${option('','All personas',personFilter)}${account.personas.map(p=>option(p.id,p.name,personFilter)).join('')}</select></label>`;}
const visible=kind=>records(kind).filter(r=>!personFilter||r.persona===personFilter);
const smallBadge=t=>`<span class="badge">${esc(t)}</span>`;
const editBtn=r=>action('edit',esc(r.title),'recordlink',`data-id="${esc(r.id)}"`);
function campaignPage(){
 const rows=visible('campaign'), results=visible('result').sort((a,b)=>b.date.localeCompare(a.date));
 return heading('Campaign ledger','Track offers, channels and reported outcomes for this client.',(mode==='cloud'?action('google-spend','Read Google Ads'):'')+(records('campaign').length?action('reportimport',icon('download',15)+' Import results','btn'):'')+add('campaign'))+`<section class="panel">${panelTitle('Campaigns','',personSelect())}${rows.length?`<div class="scrolltable"><table class="datatable"><thead><tr><th>Campaign</th><th>Channel</th><th>Persona</th><th>Status</th><th>Results</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${editBtn(r)}</td><td>${esc(r.channel)}</td><td>${esc(pName(r.persona))}</td><td>${smallBadge(r.status)}</td><td>${action('new',icon('plus',13)+' Log','textbtn','data-kind="result" data-campaign="'+esc(r.id)+'"')}</td></tr>`).join('')}</tbody></table></div>`:empty('No campaigns in this view','Record an offer and the audience it serves.',add('campaign'))}</section>
 ${channelPerformance(results)}<section class="panel">${panelTitle('Result entries','Enter incremental totals for each reporting date in USD.',records('campaign').length?add('result','Log result'):'')}${results.length?`<div class="scrolltable"><table class="datatable"><thead><tr><th>Entry / campaign</th><th>Date</th><th>Spend</th><th>Leads</th><th>Sales</th><th>Revenue</th></tr></thead><tbody>${results.map(r=>`<tr><td>${editBtn(r)}<small class="subline">${esc(rec(r.campaign)?.title)}</small></td><td>${dateText(r.date)}</td>${metrics.map(k=>`<td>${r[k]===null?'—':['spend','revenue'].includes(k)?money(r[k]):r[k]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:empty('No reported outcomes yet','Log campaign spend, leads, sales or revenue. Unknown figures can stay blank.')}</section>`;
}
function projectPage(){
 return heading('Project board','Organize client work with projects, priorities and clear next actions.',action('github-issue','From GitHub')+action('import',icon('download',16)+' Import tasks','btn')+add('task'))+
  renderProjectBoard(account,projectView,{persona:personFilter,personaSelect:personSelect(),today:today()});
}
function projectDialog(id=''){
 const state=projectBoardState(account),project=state.projects.find(p=>p.id===id);
 const list=state.projects.length?`<div class="project-manager-list">${state.projects.map(p=>action('project-edit',esc(p.name),'btn',`data-id="${esc(p.id)}"`)).join('')}</div>`:'';
 openDialog(project?'Edit project':'Manage projects',(!project?list:'')+`<form id="projectForm" data-id="${esc(project?.id||'')}">${field('Project name','name',project?.name||'','text',true,'maxlength="200" autofocus')}${field('Context and next outcome','description',project?.description||'','textarea',false,'maxlength="10000"')}${field('Project link','url',project?.url||'','url',false,'placeholder="https://…"')}${formFoot(project?'Save project':'Create project')}</form>`);
}
function calendarPage(){
 const y=month.getFullYear(),m=month.getMonth(),first=(new Date(y,m,1).getDay()+6)%7,days=new Date(y,m+1,0).getDate();
 const monthKey=y+'-'+String(m+1).padStart(2,'0');
 const entries=scheduled().filter(r=>r.date.startsWith(monthKey)&&(!personFilter||r.persona===personFilter));
 return heading('Calendar','Campaign launches, due dates and client touchpoints.',action('holidays','Find holidays')+action('ics',icon('download',15)+' Export .ics','btn')+add('event'))+
  `<section class="panel"><div class="panelhead calhead"><h2>${dateText(monthKey+'-01',{month:'long',year:'numeric'})}</h2><div class="tools">${action('prevmonth',icon('back',15),'iconbtn','aria-label="Previous month"')}${action('thismonth','Today','btn small')}${action('nextmonth',icon('chev',15),'iconbtn','aria-label="Next month"')}</div></div><div class="calgrid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<span class="weekday">${d}</span>`).join('')}${Array.from({length:first},()=>'<div class="calblank"></div>').join('')}${Array.from({length:days},(_,i)=>{const d=monthKey+'-'+String(i+1).padStart(2,'0'),items=entries.filter(r=>r.date===d);return `<button class="calday ${d===today()?'istoday':''}" data-action="day" data-date="${d}" aria-label="${dateText(d)}, ${items.length} scheduled"><b>${i+1}</b>${items.slice(0,2).map(r=>`<span>${esc(r.title)}</span>`).join('')}${items.length>2?`<small>+${items.length-2}</small>`:''}</button>`;}).join('')}</div></section><section class="panel">${panelTitle('Month agenda','',personSelect())}${recordList(entries,'No scheduled work this month','Add an event or date a task or campaign.')}</section>`;
}
function recordList(rows,title,body){
 return rows.length?`<div class="recordlist">${rows.map(r=>`<div class="listrow"><span class="recordicon">${icon(areas.find(a=>a.key===r.kind)?.icon||'source',18)}</span><div>${editBtn(r)}<small class="subline">${[r.date&&dateText(r.date),r.category||r.provider||r.channel||labels[r.kind],pName(r.persona)].filter(Boolean).map(esc).join(' · ')}</small></div>${r.url?`<a class="iconbtn" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open source for ${esc(r.title)}">${icon('external',15)}</a>`:''}</div>`).join('')}</div>`:empty(title,body);
}
function notesPage(){
 const rows=visible('note').sort((a,b)=>(b.date||'').localeCompare(a.date||''));
 return heading('Notebook','Keep customer observations, decisions and the lessons behind the next test.',add('note'))+`<div class="sectionline"><h2>Client notes</h2>${personSelect()}</div>${rows.length?`<div class="notegrid">${rows.map(r=>`<article class="notecard"><div class="notetop">${smallBadge(r.category)}<small>${dateText(r.date)}</small></div><h2>${editBtn(r)}</h2><p>${esc(r.body)}</p><div class="notefoot">${icon('users',15)} ${esc(pName(r.persona))}</div></article>`).join('')}</div>`:empty('Start the client notebook','Write down an observation, a decision or the result of a test.',add('note'))}`;
}
function sourcesPage(){
 return heading('Sources & connections','Choose where the information comes from. We will show you what to provide and what it becomes.',add('source','Save a reference'))+
   renderSourceStart({accountName:account.name})+
   renderConnections({account,mode,googleStatus,activity:sourceActivity,filter:sourceFilter})+
   `<section class="panel">${panelTitle('Saved references','Original briefs, project links and message threads. Saving a link does not connect its API.',personSelect())}${recordList(visible('source'),'No sources in this view','Save a brief, document or message thread beside the work.')}</section>`;
}
function sourceSteps(current){
 return `<ol class="source-flow" aria-label="Import progress">${['Choose source','Review data','Save selected'].map((label,i)=>`<li ${current===i+1?'aria-current="step"':''}><small>${i+1}</small>${label}</li>`).join('')}</ol>`;
}
function recordSourceActivity(provider,status,message,count,kind='api'){
 const previous=sourceActivity[provider];
 const at=new Date().toISOString();
 const lastRead=kind==='api'?{status,at,message}:previous?.lastRead;
 sourceActivity[provider]={status,message,at,count,kind,lastRead,lastSuccessAt:kind==='api'&&status==='success'?at:previous?.lastSuccessAt};
 if(page==='sources' && account)render();
}
function beginSourceRead(provider,message){
 if(sourceRequests[provider])throw Error('A request to this source is already running. Wait for it to finish before trying again.');
 const request={previous:sourceActivity[provider]};
 sourceRequests[provider]=request;
 recordSourceActivity(provider,'loading',message);
 return request;
}
function finishSourceRead(provider,request){
 if(sourceRequests[provider]!==request)return;
 delete sourceRequests[provider];
 if(sourceActivity[provider]?.status==='loading'){
   if(request.previous)sourceActivity[provider]=request.previous;
   else delete sourceActivity[provider];
   if(page==='sources' && account)render();
 }
}
function finishSourceSave(form,message,destination=''){
 const current=form.isConnected && dialog.open;
 if(current)closeDialog();
 if(current && destination)go(destination);else render();
 toast(message);
}
function sourceDetails(provider){
 const entry=connectorCatalog.find(c=>c.id===provider);
 if(!entry)return;
 openDialog(entry.name,renderSourceGuide(provider)+`<details class="source-input-extras"><summary>Connection status and technical details</summary>${connectorDetails(provider,{mode,googleStatus,activity:sourceActivity})}</details>`,true);
}
function sourceExample(provider){
 const entry=connectorCatalog.find(c=>c.id===provider);if(!entry)return;
 openDialog('Try '+entry.name, '<div id="sourceWorkshop"></div>',true);
 practiceSession=mountSourceWorkshop($('#sourceWorkshop'),{provider,onUseWorkspace:startSource});
}
function startSource(provider){
 switch(provider){
 case 'google-ads':return googleConnectionDialog();
 case 'github':return githubDialog();
 case 'holidays':return holidayDialog();
 case 'meta-ads':return reportDialog('Meta Ads');
 case 'linkedin-ads':return reportDialog('LinkedIn Ads');
 case 'built-in':return reportDialog('Built-in');
 case 'clickup':case 'slack':case 'teams':case 'smartread':return importDialog(provider);
 case 'drive':return editor('source',{}, {provider:'Google Drive',sourceGuide:'drive'});
 default:return sourceDetails(provider);
 }
}
function googleConnectionView(){
 const state=googleStatus?.status;
 const configured=state==='configured';
 const checking=state==='checking';
 const states={configured:'Ready to test',setup_required:'Operator setup needed',not_authorized:'Operator access needed',checking:'Checking setup…',error:'Setup could not be checked'};
 const message=googleStatus?.message || (configured?'The account details are configured. Read a campaign to verify access to Google Ads.':checking?'Checking this workspace’s reporting configuration.':'This pilot uses one Google Ads customer linked by the workspace operator.');
 const checks=googleStatus?.checks?.length?`<ul class="source-setup-checks">${googleStatus.checks.map(c=>`<li><span>${esc(c.label)}</span><b>${esc(({configured:'Configured',missing:'Needed',invalid:'Needs correction',not_required:'Optional'})[c.state]||'Check needed')}</b></li>`).join('')}</ul>`:'';
 const setup='<details class="source-setup-note"><summary>What does the operator need to set up?</summary><p class="hint">Enable Google Ads API access for the service account’s Google Cloud project and grant that service account the Read-only role in the client’s Ads account. The operator configures the approved workspace owner and customer in the reporting service.</p><p class="hint">Google no longer requires a developer token. Credentials stay in the server’s secret store. This pilot does not yet offer client self-service Google authorization.</p><a class="textbtn" href="https://developers.google.com/google-ads/api/docs/oauth/service-accounts" target="_blank" rel="noopener noreferrer">Google account setup guide '+icon('external',14)+'</a></details>';
 return `${sourceSteps(1)}<p class="hint">Google Ads → Campaign ledger in <b>${esc(account.name)}</b><br>On demand · Spend only · Last seven completed days · USD</p><section aria-live="polite"><h3>${states[state]||'Check reporting setup'}</h3><p>${esc(message)}</p>${googleStatus?.customerId?`<p class="hint">Google Ads customer ${esc(googleStatus.customerId)}</p>`:''}${checks}</section>${setup}<div class="formfoot">${action('close','Close','btn')}${configured?action('source-google-preview','Choose campaign','btn primary'):action('source-google-check',checking?'Checking…':'Check setup','btn primary',checking?'disabled':'')}</div>${configured?`<div class="tools">${action('source-google-check','Recheck setup','textbtn')}</div>`:''}`;
}
async function googleConnectionDialog(){
 if(mode!=='cloud'){
   openDialog('Google Ads reporting',`${renderSourceGuide('google-ads',{compact:true})}<p>Open your private workspace to check Google Ads setup. You can try the example above without an advertising account.</p><div class="tools">${action('account-entry',identity?'Open private workspace':'Sign in','btn primary')}${action('close','Close','btn')}</div>`,true);
   return;
 }
 if(googleStatus?.status==='checking')return;
 googleStatus={status:'checking'};
 openDialog('Google Ads reporting',googleConnectionView());
 const token=epoch, content=$('#dialogContent').firstElementChild;
 if(page==='sources')render();
 let next;
 try{
   next={...await readGoogleConnection(client),checkedAt:new Date().toISOString()};
 }catch(error){
   if(token!==epoch)return;
   next={status:error.code==='operator'?'not_authorized':error.code==='setup'?'setup_required':'error',message:error.message,checkedAt:new Date().toISOString()};
 }
 if(token!==epoch)return;
 googleStatus=next;
 if(page==='sources')render();
 // An in-flight check must not reopen a dismissed dialog or replace another form.
 if(dialog.open && $('#dialogContent').firstElementChild===content)openDialog('Google Ads reporting',googleConnectionView());
}
function settingsPage(){
 const appearance = `<section class="panel">${panelTitle('Appearance')}<div class="settingsform">${selectField('Color theme','theme',[['dark','Night mode'],['light','Light mode']],document.documentElement.dataset.theme,'id="color-theme"')}<small id="theme-status" role="status"></small></div></section>`;
 return heading('Workspace settings','Account details, appearance and portable backups.')+appearance+`<section class="panel">${panelTitle('Current account',mode==='example'?'You are editing the example account.':'Your private workspace is saved to your account.',action('workspace','Switch account','btn'))}<form id="settingsForm" class="settingsform">${field('Client name','name',account.name,'text',true,'maxlength="100"')}${field('Account objective','objective',account.objective,'textarea',false,'maxlength="500"')}<button class="btn primary">Save details</button></form></section><section class="panel">${panelTitle('Backup & restore',mode==='example'?'The example is stored on this device.':'Export a copy of your private workspace. Keep downloaded client data somewhere safe.')}<div class="panelpad tools">${action('backup',icon('download',16)+' Export JSON','btn')}${action('restore','Restore backup','btn')}</div></section>`;
}
function field(label,name,value,type='text',required=false,extra=''){
  const attrs=`name="${name}" ${required?'required':''} ${extra}`;
  return `<label class="field"><span>${esc(label)}</span>${type==='textarea'?`<textarea ${attrs} rows="3">${esc(value)}</textarea>`:`<input type="${type}" ${attrs} value="${esc(value)}">`}</label>`;
}
function selectField(label,name,options,selected,extra=''){
 return `<label class="field"><span>${esc(label)}</span><select name="${name}" ${extra}>${options.map(o=>Array.isArray(o)?option(o[0],o[1],selected):option(o,o,selected)).join('')}</select></label>`;
}
const personaField=id=>selectField('Customer persona','persona',[['','Account-wide'],...account.personas.map(p=>[p.id,p.name])],id);
const formFoot=(label,del='')=>`<div class="formfoot">${del}<button type="button" data-action="close" class="btn">Cancel</button><button class="btn primary" type="submit">${esc(label)}</button></div>`;
function editor(kind,existing={},defaults={}){
 if(!Object.hasOwn(labels,kind))return;
 const editing=!!existing.id;
 const r={...defaults,...existing};
 if(kind==='result' && !records('campaign').length){
   openDialog('Log a result',empty('Create a campaign first','Results belong to a campaign so spend, leads and sales can be attributed to its persona.',add('campaign')));return;
 }
 let fields=field(kind==='persona'?'Persona name':kind==='result'?'Entry name':'Title','title',r.title||r.name,'text',true,'autofocus maxlength="'+(kind==='persona'?80:500)+'"');
 if(!['persona','result'].includes(kind))fields+=personaField(r.persona||personFilter);
 if(kind==='result'){
   const list=records('campaign');
   const selected=r.campaign||list.find(c=>c.persona===r.persona)?.id||list[0].id;
   if(r.googleSpend)fields+='<p class="hint">Spend imported from Google Ads · '+esc(r.googleSpend.source)+'</p>';
   fields+=selectField('Campaign · attributed persona','campaign',list.map(c=>[c.id,c.title+' · '+pName(c.persona)]),selected);
   fields+=field('Reporting date','date',r.date||today(),'date',true);
   fields+='<p class="hint">Enter new activity for this reporting date. Use 0 for a measured zero and leave unknown figures blank.</p><div class="fieldgrid">';
   for(const [k,l] of [['spend','Spend (USD)'],['leads','Leads'],['sales','Sales'],['revenue','Revenue (USD)']])fields+=field(l,k,r[k],'number',false,'min="0" step="'+(['spend','revenue'].includes(k)?'0.01':'1')+'"');
   fields+='</div>';
 }
 if(kind==='campaign')fields+='<div class="fieldgrid">'+selectField('Channel','channel',channels,r.channel||channels[0])+selectField('Status','status',['Planned','Running','Complete'],r.status||'Planned')+'</div>'+field('Launch date','date',r.date,'date');
 if(kind==='task')fields+='<div class="fieldgrid">'+selectField('Status','status',Object.entries(stages),r.status||'inbox')+field('Due date','date',r.date,'date')+'</div>'+taskEditorFields(account,r,{field,selectField})+selectField('Project source','provider',providers,r.provider||'Built-in');
 if(kind==='event')fields+=field('Event date','date',r.date||today(),'date',true);
 if(kind==='note')fields+='<div class="fieldgrid">'+selectField('Type','category',['Observation','Learning','Decision'],r.category||'Observation')+field('Date','date',r.date||today(),'date')+'</div>';
 if(kind==='source')fields+=selectField('Platform','provider',providers,r.provider||'Google Drive');
 const bodyLabel={persona:'Needs and buying context',note:'What did you observe or learn?',campaign:'Offer and objective',source:'Context',result:'Measurement notes',event:'Agenda',task:'Task notes'};
 fields+=field(bodyLabel[kind],'body',r.body,'textarea',kind==='note','maxlength="20000"');
 if(kind!=='persona')fields+=field('Source URL (optional)','url',r.url,'url',false,'placeholder="https://…"');
 const archived=kind==='task'&&r.dayboard?.archived;
 const del=(editing&&kind==='task'?action(archived?'project-restore':'project-archive',archived?'Restore task':'Archive task','btn',`data-id="${esc(r.id)}"`):'')+(editing?action('confirmdelete','Delete','dangerlink',`data-id="${esc(r.id)}" data-kind="${kind}"`):'');
 openDialog((editing?'Edit ':'New ')+labels[kind].toLowerCase(),`${defaults.sourceGuide?renderSourceGuide(defaults.sourceGuide,{compact:true}):''}<form id="recordForm" data-kind="${kind}" data-id="${esc(existing.id||'')}" data-gap="${esc(r.gap||'')}">${fields}${formFoot(editing?'Save changes':'Save '+labels[kind].toLowerCase(),del)}</form>`);
}
function auditDialog(pId,kind){
 const p=person(pId),a=areas.find(a=>a.key===kind);if(!p||!a)return;
 const rows=evidence(account,pId,kind),review=account.reviews.find(r=>r.persona===pId&&r.kind===kind);
 const state=coverage(account).cells.find(x=>x.persona.id===pId&&x.area.key===kind).state;
 const follow=records('task').find(r=>r.persona===pId&&r.gap===kind&&r.status!=='done'&&!r.dayboard?.archived);
 let html=`<div class="auditlead">${initialTag(p)}<div><b>${esc(p.name)}</b><p>${esc(a.prompt)}</p></div></div><div class="stateheading"><span class="cellmark ${state}">${stateGlyph(state)}</span>${statusNames[state]}</div>`;
 if(review)html+=`<div class="reviewnote"><small>${state==='reviewed'?'Reviewed':'Previous review'} · ${dateText(review.date)}</small><p>${esc(review.note)}</p></div>`;
 if(rows.length)html+=recordList(rows,'','')+`<form id="verifyForm" data-persona="${esc(pId)}" data-kind="${kind}">${selectField('Evidence to review','record',rows.map(r=>[r.id,r.title]),review?.record||rows[0].id)}${field('What did you check?','note',review?.note||'','textarea',true,'maxlength="2000"')}<button class="btn primary">Save review</button></form>`;
 else html+='<p class="hint">No evidence is linked to this check yet.</p>';
 const hasCampaign=records('campaign').some(c=>c.persona===pId);
 const createEvidence=kind==='result'&&!hasCampaign?add('campaign','Add a campaign for this persona',`data-persona="${esc(pId)}"`):add(kind,'Add '+labels[kind].toLowerCase(),`data-persona="${esc(pId)}"`);
 html+=`<div class="auditactions">${createEvidence}${follow?action('edit','Open follow-up task','btn',`data-id="${esc(follow.id)}"`):action('follow','Create follow-up task','btn',cellAttrs(pId,kind))}</div>`;
 const available=records(kind).filter(r=>!r.persona && kind!=='result' && !(r.gap && r.status!=='done') && !(kind==='campaign'&&account.records.some(m=>m.campaign===r.id)));
 if(available.length)html+=`<form id="linkEvidence" data-persona="${esc(pId)}">${selectField('Or assign existing account-wide evidence','record',available.map(r=>[r.id,r.title]),available[0].id)}<button class="btn">Link to persona</button></form>`;
 openDialog(a.label+' audit',html);
}
function workspaceDialog(){
 openDialog('Client workspace',`<div class="switchlist">${identity ? action('account-entry','Open private workspace','switchrow')+action('sign-out','Sign out','switchrow') : action('sign-in','Sign in','switchrow')+action('sign-up','Create account','switchrow')}${action('example','Explore the local example','switchrow')}</div>`);

}
function importDialog(provider='clickup',draft={}){
 preview=[];importInfo=null;
 const messages=['slack','teams'].includes(provider), guide=getSourceGuide(provider);
 const inputs=messages?`${field(guide.input.label,'text',draft.text||'','textarea',true,'maxlength="100000" placeholder="'+esc(guide.input.placeholder)+'"')}<p class="hint">${esc(guide.input.help)}</p><details class="source-input-extras"${draft.referenceDate||draft.sourceUrl?' open':''}><summary>Original link or message date (optional)</summary>${field('Original message link','sourceUrl',draft.sourceUrl||'','url',false,'placeholder="https://…"')}<p class="hint">Keeps a way back to the message for people who already have access. It does not download the conversation.</p>${field('Original message date','referenceDate',draft.referenceDate||'','date')}<p class="hint">Use the date the message was written if it says tomorrow or next Friday.</p></details>`:`<label class="field"><span>Task export (.csv or .tsv)</span><input type="file" name="file" accept=".csv,.tsv,text/plain,text/csv"></label>${field('Or paste the task table','text',draft.text||'','textarea',false,'maxlength="100000" placeholder="Task Name,Status,Due Date"')}<p class="hint">CSV is a spreadsheet saved as rows of text. Include column names such as Task Name, Status and Due Date.</p>`;
 openDialog(messages?'Bring in '+guide.name+' messages':'Import project tasks',`${sourceSteps(1)}<form id="importForm">${selectField('Source','provider',[['clickup','ClickUp CSV'],['smartread','SmartRead CSV'],['csv','Other CSV'],['slack','Slack messages'],['teams','Microsoft Teams messages']],provider)}${guide?renderSourceGuide(provider,{compact:true}):''}${field('Project label','scope',draft.scope||'','text',true,'maxlength="150" placeholder="Website launch"')}<p class="hint">You choose this name to recognize the work later. Use the same label when importing the same project again.</p><details class="source-input-extras"><summary>Relate to a customer persona (optional)</summary>${personaField(draft.persona||personFilter)}<p class="hint">A persona describes the audience this work serves. It does not assign someone to do the task. Leave Account-wide selected if unsure.</p></details><p class="source-target">Destination: <b>${esc(account.name)} → Project board</b></p>${inputs}${formFoot('Preview suggested tasks')}</form>`,true);
}
async function buildPreview(form){
 if(form._reading)return;
 form._reading=true;
 const token=epoch,data=new FormData(form),file=data.get('file');let text=data.get('text')||'';
 const submit=form.querySelector('[type="submit"]');submit.disabled=true;
 try{
 if(file?.size){if(file.size>5*1024*1024)throw Error('Choose a file under 5 MB.');text=await file.text();}
 if(token!==epoch||!form.isConnected||!dialog.open||$('#importForm')!==form)return;
 const provider=data.get('provider'),scope=String(data.get('scope')).trim(),persona=data.get('persona');
 const parsed=parseTaskSource({provider,scope,text,sourceUrl:data.get('sourceUrl')||'',referenceDate:data.get('referenceDate')||'',existingKeys:records('task').map(r=>r.importKey).filter(Boolean)});
 const sourceName=({clickup:'ClickUp',slack:'Slack',teams:'Microsoft Teams',smartread:'SmartRead',csv:'Other'})[provider];
 importInfo={persona,provider:sourceName,providerId:provider,scope};
 importDraft={provider,scope,persona,text,sourceUrl:data.get('sourceUrl')||'',referenceDate:data.get('referenceDate')||''};
 preview=parsed.candidates.map(r=>({record:candidateRecord(r,importInfo),selected:r.selected&&!r.duplicate,duplicate:r.duplicate,reason:r.duplicate?'Already on the project board':'',warnings:r.warnings||[],context:r.context||''}));
 openDialog('Review suggested tasks',`${sourceSteps(2)}<p class="source-target">${preview.length} suggested ${preview.length===1?'task':'tasks'} from <b>${esc(scope)}</b> → Project board in <b>${esc(account.name)}</b>.</p><p class="hint">Check the wording, due date and status. Requests and other people’s commitments need your judgment and start unchecked. Existing matches are skipped.</p>${renderSourceWarnings(parsed.warnings)}<form id="importConfirm">${renderSourceReview(preview,{editable:true})}${formFoot('Add selected tasks',action('import-back','Back to input','btn'))}</form>`,true);
 $('#importConfirm')._rows=preview;$('#importConfirm')._info={...importInfo};
 }catch(error){if(token===epoch&&form.isConnected&&dialog.open)throw error;}
 finally{form._reading=false;submit.disabled=false;}
}
function download(name,data,type){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportCalendar(){
 const rows=scheduled().filter(r=>!personFilter||r.persona===personFilter);
 const clean=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DFE//MayhemManaged//EN','CALSCALE:GREGORIAN'];
 rows.forEach(r=>lines.push('BEGIN:VEVENT','UID:'+clean(r.id)+'@mayhemmanaged','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+r.date.replaceAll('-',''),'SUMMARY:'+clean(r.title),'DESCRIPTION:'+clean(r.body),'END:VEVENT'));
 lines.push('END:VCALENDAR');const enc=new TextEncoder();
 const fold=line=>{let out='',used=0;for(const c of line){const size=enc.encode(c).length;if(used+size>75){out+='\r\n ';used=1;}out+=c;used+=size;}return out;};
 download('mayhemmanaged-calendar.ics',lines.map(fold).join('\r\n')+'\r\n','text/calendar;charset=utf-8');
}
function saveDashboard(value) {
  const next=preferences(value);
  localStorage.setItem(dashboardKey,JSON.stringify(next));
  dashboard=next;
}
function moveChart(button) {
  const row=button.closest('[data-widget]'), list=row.parentElement;
  if(button.dataset.direction==='up' && row.previousElementSibling) list.insertBefore(row,row.previousElementSibling);
  if(button.dataset.direction==='down' && row.nextElementSibling) list.insertBefore(row.nextElementSibling,row);
  const rows=[...list.children];
  rows.forEach((item,index)=>{
    item.querySelector('.move-up').disabled=index===0;
    item.querySelector('.move-down').disabled=index===rows.length-1;
  });
  (button.disabled ? row.querySelector('button:not(:disabled)') : button)?.focus();
}
async function handleAction(b){
 const d=b.dataset,k=d.kind;
 switch(d.action){
 case 'chart-settings':openDialog('Customize dashboard',chartSettings(dashboard));break;
 case 'chart-defaults':openDialog('Customize dashboard',chartSettings(preferences()));break;
 case 'move-chart':moveChart(b);break;
 case 'menu':document.body.classList.toggle('menu-open');break;
 case 'workspace':workspaceDialog();break;
 case 'example':loadExample();break;
 case 'account-entry':if(identity)await loadPrivate();else{wipeBoard();gate(client?'signin':'offline');}break;
 case 'retry-access':location.reload();break;
 case 'reload-cloud':await loadPrivate();break;
 case 'sign-in':case 'sign-up':case 'forgot':
   wipeBoard();gate(client?({'sign-in':'signin','sign-up':'signup',forgot:'forgot'})[d.action]:'offline');break;
 case 'sign-out':{
   wipeBoard();gate('loading','Signing out…');
   let ended=false;
   try {ended=!(await client.auth.signOut({scope:'local'})).error;} catch {}
   sessionStorage.removeItem('mm.recovery.user');
   identity=null;
   if(!ended){
     await client.auth.stopAutoRefresh();
     const tabKey='mm.auth.'+sessionStorage.getItem('mm.auth.tab');
     sessionStorage.removeItem(tabKey);sessionStorage.removeItem(tabKey+'-user');
     sessionStorage.removeItem('mm.auth.tab');sessionStorage.setItem('mm.logout.notice','Signed out on this tab. The server could not confirm session revocation.');
     location.reload();return;
   }
   gate('signin','Signed out.');break;
 }
 case 'review-legacy':{
   if(!identity || access!=='setup')return;
   const legacy=validateBackup(JSON.parse(localStorage.getItem(key+'client')));
   openDialog('Import browser workspace',`<p>Copy <b>${esc(legacy.name)}</b> (${legacy.personas.length} personas and ${legacy.records.length} records) into the private account for <b>${esc(identity.email)}</b>?</p><p>The original copy stays on this device.</p><form id="legacyImport">${formFoot('Import into my account')}</form>`);
   $('#legacyImport')._snapshot=legacy;break;
 }
 case 'picker':openDialog('New entry',`<div class="picklist">${[['campaign','megaphone'],['result','chart'],['task','board'],['event','calendar'],['note','note'],['persona','audit'],['source','source']].map(([k,i])=>action('new',icon(i)+'<span>'+labels[k]+'</span>'+icon('chev',14),'pickitem','data-kind="'+k+'"')).join('')}</div>`);break;
 case 'close':closeDialog();break;
 case 'new':editor(k,{},d);break;
 case 'project-new':editor('task',{}, {status:d.newStatus||'inbox',projectId:projectView.project});break;
 case 'project-manage':projectDialog();break;
 case 'project-edit':projectDialog(d.id);break;
 case 'project-pin':await persist(a=>{const task=projectBoardState(a).tasks.find(t=>t.id===d.id);if(!task)throw Error('This task no longer exists.');setTaskToday(a,d.id,!task.today);});render();toast('Today shortlist updated.');break;
 case 'project-complete':case 'project-reopen':await persist(a=>changeTaskStatus(a,d.id,d.action==='project-complete'?'done':'next'));render();toast('Task updated.');break;
 case 'project-archive':case 'project-restore':{const original=$('#dialogContent').firstElementChild;await persist(a=>setTaskArchived(a,d.id,d.action==='project-archive'));if(original?.isConnected)closeDialog();render();toast(d.action==='project-archive'?'Task archived.':'Task restored.');break;}
 case 'edit':{const r=k==='persona'?person(d.id):rec(d.id);if(r)editor(k||r.kind,r);break;}
 case 'cell':auditDialog(d.persona,k);break;
 case 'follow':editor('task',{},{persona:d.persona,gap:k,status:'next',title:'Review '+areas.find(a=>a.key===k).label.toLowerCase()+' for '+pName(d.persona),body:areas.find(a=>a.key===k).prompt});break;
 case 'confirmdelete':openDialog('Delete '+labels[k].toLowerCase()+'?',`<p>This removes “${esc((k==='persona'?person(d.id)?.name:rec(d.id)?.title)||'')}” from this account.</p><div class="tools">${action('close','Cancel','btn')}${action('delete','Delete '+labels[k].toLowerCase(),'btn danger',`data-kind="${k}" data-id="${esc(d.id)}"`)}</div>`);break;
 case 'delete':await persist(a=>remove(a,k,d.id));closeDialog();render();toast('Record deleted.');break;
 case 'backup':download('mayhemmanaged-'+mode+'-'+today()+'.json',storageError?(rawState||''):JSON.stringify(account,null,2),'application/json');break;
 case 'restore':openDialog('Restore account backup',`<form id="restoreForm"><p class="hint">Restoring replaces the current ${mode==='example'?'example':'client'} account ${mode==='cloud'?'across devices':'on this browser'}. Export it first if you want to keep a copy.</p><label class="field"><span>Account backup (.json)</span><input type="file" accept=".json,application/json" name="backup" required></label>${formFoot('Restore account')}</form>`);break;
 case 'learning':learningDialog(d.persona);break;
 case 'source-details':sourceDetails(d.provider);break;
 case 'source-example':sourceExample(d.provider);break;
 case 'source-connect':await startSource(d.provider);break;
 case 'source-google-check':await googleConnectionDialog();break;
 case 'source-google-preview':googleSpendDialog();break;
 case 'import':importDialog();break;
 case 'import-back':if(importDraft)importDialog(importDraft.provider,importDraft);break;
 case 'reportimport':reportDialog();break;
 case 'github-issue':githubDialog();break;
 case 'google-spend':await googleConnectionDialog();break;
 case 'holidays':holidayDialog();break;
 case 'ics':exportCalendar();break;
 case 'prevmonth':case 'nextmonth':case 'thismonth':month=d.action==='thismonth'?new Date():new Date(month.getFullYear(),month.getMonth()+(d.action==='nextmonth'?1:-1),1);render();break;
 case 'day':openDialog(dateText(d.date,{weekday:'long',month:'long',day:'numeric'}),recordList(scheduled().filter(r=>r.date===d.date&&(!personFilter||r.persona===personFilter)),'No scheduled work','Add a client review or touchpoint on this date.')+add('event','Add event',`data-date="${d.date}"`));break;
 }
}
document.addEventListener('click',async e=>{
 const column=e.target.closest('.project-board [data-mobile-status]');
 if(column?.dataset.mobileStatus){projectView.mobileStatus=column.dataset.mobileStatus;render();return;}
 const b=e.target.closest('button[data-action]');
 try{if(b)await handleAction(b);else if(e.target===$('#mobileShade')||e.target.closest('.navitem'))document.body.classList.remove('menu-open');}catch(err){fail(err);}
});
document.addEventListener('change',async e=>{
 const el=e.target;
 try{
  if(el.name==='provider' && el.form?.id==='importForm'){
    const form=el.form, values=Object.fromEntries(new FormData(form)),token=epoch,request=(form._sourceChange||0)+1;form._sourceChange=request;
    if(values.file?.size){if(values.file.size>5*1024*1024)throw Error('Choose a file under 5 MB.');values.text=await values.file.text();}
    if(token!==epoch||!form.isConnected||!dialog.open||form._sourceChange!==request||$('#importForm')!==form)return;
    importDialog(el.value,values);return;
  }
  if(el.name==='localId' && el.form?.id==='googleLookup'){
    el.form.elements.campaignId.value=rec(el.value)?.googleCampaign?.split('/')[1]||'';
  }
  if(el.id==='period'){saveDashboard({...dashboard,period:Number(el.value)});render();$('#period').focus();}
  if(el.id==='personFilter'){personFilter=el.value;render();}
  if(el.id==='sourceFilter'){sourceFilter=el.value;render();$('#sourceFilter').focus();}
  if(el.id==='project-filter'){projectView.project=el.value;render();$('#project-filter').focus();}
  if(el.id==='project-priority'){projectView.priority=el.value;render();$('#project-priority').focus();}
  if(el.id==='project-view'){projectView.view=el.value;render();$('#project-view').focus();}
  if(el.matches('.project-board select[data-status-id]')){const id=el.dataset.statusId;await persist(a=>changeTaskStatus(a,id,el.value));render();toast('Task moved.');}
 }catch(err){render();fail(err);}
});
document.addEventListener('input',e=>{
 if(e.target.id!=='project-search')return;
 const start=e.target.selectionStart,end=e.target.selectionEnd;
 projectView.query=e.target.value;render();
 const input=$('#project-search');input.focus();input.setSelectionRange(start,end);
});
document.addEventListener('dragstart',e=>{
 const card=e.target.closest('.project-board [data-task-id]');
 if(!card)return;
 if(projectView.view==='archive'||writing){e.preventDefault();return;}
 if(e.target.closest('button,select,input,a')){e.preventDefault();return;}
 projectDrag={id:card.dataset.taskId,epoch};card.classList.add('dragging');
 e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',projectDrag.id);
});
document.addEventListener('dragover',e=>{
 const column=e.target.closest('.project-board [data-drop-status]');
 if(!column||!projectDrag||projectDrag.epoch!==epoch)return;
 e.preventDefault();e.dataTransfer.dropEffect='move';column.classList.add('drag-over');
});
document.addEventListener('dragleave',e=>{
 const column=e.target.closest('.project-board [data-drop-status]');
 if(column&&!column.contains(e.relatedTarget))column.classList.remove('drag-over');
});
document.addEventListener('drop',async e=>{
 const column=e.target.closest('.project-board [data-drop-status]'),drag=projectDrag;
 projectDrag=null;
 if(!column||!drag||drag.epoch!==epoch)return;
 e.preventDefault();
 try{await persist(a=>changeTaskStatus(a,drag.id,column.dataset.dropStatus));render();toast('Task moved.');}catch(error){render();fail(error);}
});
document.addEventListener('dragend',()=>{projectDrag=null;document.querySelectorAll('.project-board .dragging,.project-board .drag-over').forEach(el=>el.classList.remove('dragging','drag-over'));});
document.addEventListener('submit',async e=>{
 e.preventDefault();const f=e.target,fd=new FormData(f),data=Object.fromEntries(fd),d=f.dataset;
 try{
  if(f.id==='chart-settings'){
    const order=[...f.querySelectorAll('[data-widget]')].map(li=>li.dataset.widget);
    const visible=new Set(fd.getAll('visible'));
    saveDashboard({...dashboard,...data,order,hidden:Object.keys(chartNames).filter(id=>!visible.has(id))});
    closeDialog();render();$('#main [data-action="chart-settings"]').focus();toast('Dashboard saved on this browser.');return;
  }
  if(f.id==='githubLookup'){await githubPreview(f,data);return;}
  if(f.id==='githubConfirm'){
    const task=f._task;
    await persist(a=>{
      if(a.records.some(r=>r.kind==='task' && (r.importKey===task.importKey || r.url===task.url)))throw Error('This issue already has a task.');
      editRecord(a,task);
    });
    recordSourceActivity('github','success','Saved one issue to the Project board.',1,'save');
    finishSourceSave(f,'GitHub issue added to the project board.','projects');return;
  }
  if(f.id==='googleLookup'){await googleSpendReview(f,data);return;}
  if(f.id==='googleConfirm'){
    const {localId,report,previewRevision}=f._report;
    if(mode!=='cloud' || revision!==previewRevision)throw Error('The workspace changed. Reopen the Google Ads preview.');
    const dates=new Set(fd.getAll('day'));
    await persist(a=>applySpend(a,localId,report,dates));
    recordSourceActivity('google-ads','success','Saved selected spend to the Campaign ledger.',dates.size,'save');
    finishSourceSave(f,'Selected spend saved to the campaign ledger.','campaigns');return;
  }
  if(f.id==='holidayLookup'){await holidayPreview(f,data);return;}
  if(f.id==='holidayConfirm'){
    const selected=fd.getAll('row').map(i=>f._rows[Number(i)]).filter(Boolean);
    if(!selected.length)throw Error('Select at least one holiday.');
    await persist(a=>{
      const existing=new Set(a.records.filter(r=>r.kind==='event').map(r=>r.importKey));
      for(const row of selected){
        if(existing.has(row.importKey))throw Error('A selected holiday is already on the calendar. Open a fresh preview.');
        editRecord(a,{...row,persona:f._persona});existing.add(row.importKey);
      }
    });
    const firstDate=selected[0].date.split('-').map(Number);
    month=new Date(firstDate[0],firstDate[1]-1,1);
    recordSourceActivity('holidays','success','Saved '+selected.length+' dates to the Calendar.',selected.length,'save');
    finishSourceSave(f,selected.length+' added to the calendar.','calendar');return;
  }
  if(f.id==='reportFile'){await mapReport(f);return;}
  if(f.id==='reportMap'){previewReport(data);return;}
  if(f.id==='reportConfirm'){
    const provider=({'Google Ads':'google-ads','Meta Ads':'meta-ads','LinkedIn Ads':'linkedin-ads','Built-in':'built-in'})[reportCampaign.channel];
    const selected=fd.getAll('row').map(i=>reportRows[Number(i)]).filter(row=>row && !row.reason);
    if(!selected.length)throw Error('Select at least one new result.');
    await persist(a=>selected.forEach(row=>editRecord(a,row.result)));
    recordSourceActivity(provider,'success','Imported '+selected.length+' daily results from a file.',selected.length,'file');
    finishSourceSave(f,selected.length+' results imported.','campaigns');return;
  }
  if(f.id==='importForm'){await buildPreview(f);return;}
  if(f.id==='cloudCreate'){
    if(!data.name.trim())throw Error('Enter a client name.');
    await createPrivate(blank(data.name.trim()));return;
  }
  if(f.id==='legacyImport'){await createPrivate(f._snapshot);return;}
  if(['authSignin','authSignup','authForgot','authUpdate'].includes(f.id)){
    const submit=f.querySelector('button[type="submit"]');if(submit.disabled)return;
    submit.disabled=true;
    try{
      const email=(data.email||'').trim();
      const target=location.origin+location.pathname;
      if(f.id==='authSignin'){
        const {error}=await client.auth.signInWithPassword({email,password:data.password});
        if(error)throw Error(error.code==='email_not_confirmed'?'Verify your email, then sign in.':'Could not sign in. Check your credentials and try again.');
      }else if(f.id==='authSignup'){
        const {data:result,error}=await client.auth.signUp({email,password:data.password,options:{emailRedirectTo:target}});
        if(error)throw Error(authRequestError(error));
        if(!result.session)gate('signin','Check your inbox for a confirmation link, then sign in. If you already have an account, use its password or request a reset.');
      }else if(f.id==='authForgot'){
        const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:target});
        if(error)throw Error(authRequestError(error));
        gate('signin','If this address can receive a recovery link, check your inbox and open the link in this browser.');
      }else{
        if(access!=='recovery'||!identity)throw Error('Request a new recovery email.');
        const {error}=await client.auth.updateUser({password:data.password});
        if(error)throw Error('The new password could not be saved. Try another password or request a fresh recovery link.');
        sessionStorage.removeItem('mm.recovery.user');await loadPrivate();toast('Password updated.');
      }
    }finally{submit.disabled=false;}return;
  }
  if(f.id==='restoreForm'){
    const file=fd.get('backup');if(!file||file.size>8*1024*1024)throw Error('Choose a MayhemManaged JSON file under 8 MB.');
    const token=epoch, restored=validateBackup(JSON.parse(await file.text()));
    if(token!==epoch||!f.isConnected)return;
    await persist(()=>restored,true);
  }else if(f.id==='settingsForm'){
    if(!data.name.trim())throw Error('Enter a client name.');
    await persist(a=>{a.name=data.name.trim();a.objective=data.objective.trim();});
  }else if(f.id==='recordForm'){
    await persist(a=>{
      if(d.kind==='persona')savePersona(a,{...data,id:d.id||undefined});
      else if(d.kind==='task'){
        const existing=d.id?a.records.find(r=>r.id===d.id&&r.kind==='task'):null;
        if(d.id&&!existing)throw Error('This task no longer exists. Reopen the board.');
        const previous=existing?projectBoardState(a).tasks.find(t=>t.id===existing.id):null;
        const item=editRecord(a,{...existing,title:data.title,body:data.body,date:data.date,url:data.url,persona:data.persona,provider:data.provider,kind:'task',id:d.id||undefined,status:existing?.status||'inbox',gap:d.gap||undefined});
        updateTask(a,item.id,parseTaskDetails(data,previous));
        changeTaskStatus(a,item.id,data.status);
      }else editRecord(a,{...(d.id?rec(d.id):{}),...data,kind:d.kind,id:d.id||undefined,gap:d.gap||undefined});
    });
  }else if(f.id==='projectForm'){
    await persist(a=>saveProject(a,{...data,...(d.id?{id:d.id}:{})}));
  }else if(f.id==='linkEvidence'){
    await persist(a=>editRecord(a,{...rec(data.record),persona:d.persona}));
  }else if(f.id==='verifyForm'){
    await persist(a=>verify(a,d.persona,d.kind,data.record,data.note));
  }else if(f.id==='importConfirm'){
    const info={...f._info};
    const reviewed=reviewSourceEdits(f._rows,fd);
    const selected=[...new Set(fd.getAll('row').map(Number))].map(i=>reviewed[i]).filter(r=>r?.record&&!r.duplicate&&!r.reason);
    if(!selected.length)throw Error('Select at least one new task.');
    await persist(a=>{for(const {record} of selected){if(a.records.some(r=>r.importKey===record.importKey))throw Error('One selected task is already on the board. Preview the input again.');editRecord(a,record);}});
    recordSourceActivity(info.providerId,'success','Imported '+selected.length+' tasks from supplied text.',selected.length,'file');
    finishSourceSave(f,selected.length+' tasks imported.','projects');return;
  }else return;
  if(f.isConnected&&dialog.open)closeDialog();render();toast(f.id==='verifyForm'?'Audit review saved.':mode==='cloud'?'Saved to your private workspace.':'Saved to this browser.');
 }catch(err){fail(err);}
});
function authRequestError(error){
  if(error.status===429)return 'Too many requests. Wait before trying again.';
  if(error.code==='email_address_not_authorized')return 'Email delivery is restricted for this project. Contact the workspace operator.';
  if(error.code==='weak_password')return 'Choose a stronger password and try again.';
  return 'The account service could not complete the request. Check the address and try again.';
}
let projectDay=today();
function refreshProjectDay(){
 const day=today();if(day===projectDay)return;
 projectDay=day;if(page==='projects'&&account&&mode!=='access'&&!dialog.open)render();
}
window.addEventListener('focus',refreshProjectDay);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshProjectDay();});
window.setInterval?.(refreshProjectDay,60000);
render();void startAuth();
function reportDialog(channel=''){
 const campaigns=records('campaign').filter(r=>!channel||r.channel===channel);
 const provider=({'Google Ads':'google-ads','Meta Ads':'meta-ads','LinkedIn Ads':'linkedin-ads','Built-in':'built-in'})[channel];
 const guide=provider?renderSourceGuide(provider,{compact:true}):'';
 if(!campaigns.length){
   openDialog('Import campaign results',guide+empty('Create a '+esc(channel||'destination')+' campaign first','The report needs a campaign in '+esc(account.name)+' so its results reach the right client and persona.',add('campaign','Add campaign',channel?`data-channel="${esc(channel)}"`:'')),true);
   return;
 }
 openDialog('Import campaign results',`${sourceSteps(1)}${guide}<form id="reportFile">${selectField('Destination campaign','campaign',campaigns.map(r=>[r.id,r.channel+' · '+r.title]),'')}<p class="hint">Destination: Campaign ledger in ${esc(account.name)}. Export one campaign by day${channel?' from '+esc(channel):''}. Choose the columns to count as leads, sales and revenue. Monetary amounts are in USD.</p><label class="field"><span>Daily report (.csv or .tsv)</span><input type="file" name="file" accept=".csv,.tsv,text/csv,text/plain"></label>${field('Or paste a table','text','','textarea',false,'placeholder="Date,Spend,Leads,Sales,Revenue"')}${formFoot('Choose columns')}</form>`,true);
}
async function mapReport(f){
 const token=epoch,data=new FormData(f),file=data.get('file');
 if(file?.size>5*1024*1024)throw Error('Choose a file under 5 MB.');
 const text=file?.size?await file.text():data.get('text');
 if(token!==epoch||!f.isConnected)return;
 reportTable=readReport(text);
 reportCampaign=rec(data.get('campaign'));
 const opts=[[-1,'Leave unmapped'],...reportTable.headers.map((h,i)=>[i,h])];
 openDialog('Map report columns',`<form id="reportMap"><p class="hint">${esc(reportCampaign.title)} · ${esc(reportCampaign.channel)}. A platform conversion can represent different outcomes. Choose its meaning for this campaign.</p>${['date',...metrics].map(k=>selectField(k[0].toUpperCase()+k.slice(1),k,opts,reportTable.mapping[k])).join('')}${formFoot('Preview results')}</form>`);
}
function previewReport(mapping){
 reportRows=reviewReport(account,reportCampaign,reportTable,mapping);
 openDialog('Review campaign results',`<p class="hint">${esc(reportCampaign.title)} · ${reportRows.filter(r=>!r.reason).length} new daily ${reportRows.filter(r=>!r.reason).length===1?'entry':'entries'} available.</p><form id="reportConfirm"><div class="importlist">${reportRows.map((r,i)=>`<label><input type="checkbox" name="row" value="${i}" ${r.reason?'disabled':'checked'}><span><b>${esc(r.result?.date||'Row '+r.line)}</b><small>${r.reason?esc(r.reason):metrics.filter(k=>r.result[k]!==null).map(k=>esc(k+' '+r.result[k])).join(' · ')}</small></span></label>`).join('')}</div>${formFoot('Import selected')}</form>`,true);
}
function channelPerformance(rows){
 if(!rows.length)return '';
 const grouped=channels.map(channel=>[channel,rows.filter(r=>rec(r.campaign)?.channel===channel)]).filter(([,list])=>list.length);
 return `<section class="panel">${panelTitle('Channel performance','All recorded dates in this view. Return on ad spend uses entries with both spend and revenue.')}<div class="scrolltable"><table class="datatable"><thead><tr><th>Channel</th><th>Spend</th><th>Leads</th><th>Sales</th><th>Revenue</th><th>ROAS</th></tr></thead><tbody>${grouped.map(([channel,list])=>{const t=totals(list);return `<tr><th scope="row">${esc(channel)}</th>${metrics.map(k=>`<td>${!t[k].count?'—':['revenue','spend'].includes(k)?money(t[k].value):t[k].value}${t[k].count&&t[k].count<list.length?'<small class="subline">Partial</small>':''}</td>`).join('')}<td>${t.roas===null?'—':t.roas.toFixed(2)+'×'}</td></tr>`;}).join('')}</tbody></table></div></section>`;
}

function personaOutcomes() {
  if (!account.personas.length) return '';
  const resultRows = records('result'),
    learnings = records('note').filter(r => r.category === 'Learning' && r.body.trim());
  const figures = (total, metric, rows) => {
    const {
      value,
      count
    } = total[metric];
    if (value === null) return '<span class="unknown">Unknown</span>';
    return `${value.toLocaleString('en-US')}${count<rows.length?'<small class="subline">Partial</small>':''}`;
  };
  return `<section class="panel">${panelTitle('Outcomes by persona','All recorded dates. Unknown means the figure has never been reported for that audience.')}<div class="scrolltable"><table class="datatable outcomes"><thead><tr><th>Customer persona</th><th>Leads</th><th>Sales</th><th>Learning notes</th></tr></thead><tbody>${account.personas.map(p=>{
   const rows=resultRows.filter(r=>r.persona===p.id),total=totals(rows),notes=learnings.filter(r=>r.persona===p.id);
   return `<tr><th scope="row">${esc(p.name)}</th><td>${figures(total,'leads',rows)}</td><td>${figures(total,'sales',rows)}</td><td>${action('learning',esc(notes.length?notes.length+' recorded':'Add learning'),'textbtn',`data-persona="${esc(p.id)}"`)}</td></tr>`;
 }).join('')}</tbody></table></div></section>`;
}

function learningDialog(id) {
  const rows = records('note').filter(r => r.persona === id && r.category === 'Learning' && r.body.trim()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (!rows.length) {
    editor('note', {}, {
      persona: id,
      category: 'Learning'
    });
    return;
  }
  openDialog('Learning notes', `<p class="hint">${esc(pName(id))}</p>${recordList(rows,'','')}${add('note','Add learning',`data-persona="${esc(id)}" data-category="Learning"`)}`);
}

function holidayDialog(){
 const year=month.getFullYear();
 openDialog('Find public holidays',`${sourceSteps(1)}<form id="holidayLookup"><p class="hint">Destination: Calendar in ${esc(account.name)}. Choose a market to find dates for campaign planning. Only selected dates will be saved.</p><div class="fieldgrid">${selectField('Market','country',holidayMarkets,'US')}${field('Year','year',year,'number',true,'min="1900" max="2100"')}</div>${personaField(personFilter)}${formFoot('Find dates')}</form>`);
}
async function holidayPreview(form,data){
 const token=epoch,button=form.querySelector('[type=submit]');
 if(button.disabled)return;
 const request=beginSourceRead('holidays','Finding public holidays.');
 button.disabled=true;button.textContent='Finding dates…';
 try {
   const rows=await loadHolidays(data.country,data.year);
   if(token!==epoch||!form.isConnected||!dialog.open)return;
   recordSourceActivity('holidays','success','Previewed '+rows.length+' public holidays. Choose which dates to save.',rows.length);
   const used=new Set(records('event').map(r=>r.importKey));
   const market=holidayMarkets.find(([code])=>code===data.country)[1];
   const choices=rows.map((r,i)=>`<label><input type="checkbox" name="row" value="${i}" ${used.has(r.importKey)?'disabled':''}><span><b>${esc(r.title)}</b><small>${esc(r.date)} · ${esc(r.scope)}${used.has(r.importKey)?' · Already on calendar':''}</small></span></label>`).join('');
   openDialog('Choose holidays',`${sourceSteps(2)}<p class="hint">${esc(market)} · ${esc(data.year)} · Nager Holidays → Calendar in ${esc(account.name)}</p><form id="holidayConfirm"><div class="importlist">${choices||'No public holidays were returned.'}</div>${rows.some(r=>!used.has(r.importKey))?formFoot('Add selected dates'):action('close','Done')}</form>`,true);
   $('#holidayConfirm')._rows=rows;$('#holidayConfirm')._persona=data.persona;
 } catch(error){if(token===epoch){recordSourceActivity('holidays','error',error.message);if(form.isConnected&&dialog.open)throw error;}}
 finally {finishSourceRead('holidays',request);button.disabled=false;button.textContent='Find dates';}
}

function googleSpendDialog(){
 if(mode!=='cloud')return;
 const campaigns=records('campaign').filter(r=>r.channel==='Google Ads');
 if(!campaigns.length){
   openDialog('Read Google Ads',empty('Create a Google Ads campaign first','Choose Google Ads as the channel to give the imported spend a destination.',add('campaign','Add campaign','data-channel="Google Ads"')));
   return;
 }
 openDialog('Read Google Ads',`${sourceSteps(1)}<form id="googleLookup"><p class="hint">Destination: Campaign ledger in ${esc(account.name)}. Read the last seven completed days of spend from the operator’s linked Google Ads customer. Preview each day before saving.</p>${selectField('Local campaign','localId',campaigns.map(c=>[c.id,c.title]),campaigns[0].id)}${field('Google Ads campaign ID','campaignId',campaigns[0].googleCampaign?.split('/')[1]||'','text',true,'inputmode="numeric" pattern="[1-9][0-9]{0,18}" maxlength="19"')}${formFoot('Read spend')}</form>`);
}
async function googleSpendReview(form,data){
 const token=epoch,previewRevision=revision,button=form.querySelector('[type=submit]');
 if(button.disabled)return;
 const request=beginSourceRead('google-ads','Reading the last seven completed days of spend.');
 button.disabled=true;button.textContent='Reading spend…';
 try {
   const report=await readGoogleSpend(client,data.campaignId);
   if(token!==epoch||!form.isConnected||!dialog.open)return;
   const rows=spendPreview(account,data.localId,report);
   recordSourceActivity('google-ads','success','Previewed '+rows.length+' daily spend rows. Review before saving.',rows.length);
   const amount=n=>n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:6});
   const choices=rows.map(r=>{
     const detail=r.status==='same'?'Already recorded':r.status==='changed'?'Replace '+amount(r.before)+' with '+amount(r.spend):'New spend';
     return `<label><input type="checkbox" name="day" value="${esc(r.date)}" ${r.status==='same'?'disabled':r.status==='new'?'checked':''}><span><b>${esc(r.date)} · ${amount(r.spend)}</b><small>${esc(detail)}</small></span></label>`;
   }).join('');
   openDialog('Review Google Ads spend',`${sourceSteps(2)}<p class="hint"><b>${esc(report.name)}</b> → ${esc(rec(data.localId).title)} in ${esc(account.name)}<br>Customer ${esc(report.customerId)} · Campaign ${esc(report.campaignId)} · ${esc(report.timezone)} · USD</p><form id="googleConfirm"><div class="importlist">${choices||'Google returned no daily spend rows for this campaign.'}</div>${rows.some(r=>r.status!=='same')?formFoot('Save selected spend'):action('close','Done')}</form>`,true);
   $('#googleConfirm')._report={report,localId:data.localId,previewRevision};
 } catch(error){if(token===epoch){const message=error.message+(error.retryAfter?' Retry in '+error.retryAfter+' seconds.':'');recordSourceActivity('google-ads','error',message);if(form.isConnected&&dialog.open){error.message=message;throw error;}}}
 finally{finishSourceRead('google-ads',request);button.disabled=false;button.textContent='Read spend';}
}

function githubDialog(){
 openDialog('Bring in a GitHub issue',`${sourceSteps(1)}${renderSourceGuide('github',{compact:true})}<form id="githubLookup"><p class="source-target">Destination: Project board in <b>${esc(account.name)}</b>.</p>${field('Public GitHub issue address','url','','url',true,'placeholder="https://github.com/owner/repository/issues/123"')}<p class="hint">Open the repository’s Issues tab, open one issue, then copy the address from your browser. A repository address or pull request will not work here.</p><details class="source-input-extras"><summary>Relate to a customer persona (optional)</summary>${personaField(personFilter)}<p class="hint">Leave Account-wide selected if unsure. This does not assign the task to a person.</p></details>${formFoot('Preview task')}</form>`,true);
}
async function githubPreview(form,data){
 const token=epoch,button=form.querySelector('[type=submit]');
 if(button.disabled)return;
 const request=beginSourceRead('github','Reading the public issue.');
 button.disabled=true;button.textContent='Reading issue…';
 try {
   const task=await readPublicIssue(data.url);
   if(token!==epoch||!form.isConnected||!dialog.open)return;
   recordSourceActivity('github','success','Previewed one public issue. Choose whether to add it to the board.',1);
   const saved=records('task').find(r=>r.importKey===task.importKey||r.url===task.url);
   const footer=saved?action('edit','Open existing task','btn',`data-id="${esc(saved.id)}"`):formFoot('Add task');
   openDialog('Review GitHub task',`${sourceSteps(2)}<form id="githubConfirm"><h3>${esc(task.title)}</h3><p class="hint">${esc(task.url)}<br>${esc(stages[task.status])} · ${esc(pName(data.persona))}${saved?' · Already on board':''}<br>Project board in ${esc(account.name)}</p><p>${esc(task.body.slice(0,500))}${task.body.length>500?'…':''}</p>${footer}</form>`);
   $('#githubConfirm')._task={...task,persona:data.persona};
 }catch(error){if(token===epoch){recordSourceActivity('github','error',error.message);if(form.isConnected&&dialog.open)throw error;}}
 finally{finishSourceRead('github',request);button.disabled=false;button.textContent='Preview task';}
}

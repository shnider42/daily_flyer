import {
  areas,
  channels,
  providers,
  labels,
  stages,
  metrics,
  blank,
  today,
  coverage,
  evidence,
  totals,
  editRecord,
  savePersona,
  remove,
  verify,
  validateBackup,
  maturity
} from './account.mjs';
import {
  parseDelimited,
  parseImportTable,
  parseImportText
} from './dayboard/importers.mjs';
import {
  readReport,
  reviewReport
} from './report-import.mjs';
import {
  example
} from './seed.mjs';
import {
  esc,
  icon,
  initials,
  dateText,
  money
} from './ui.mjs';

const $ = s => document.querySelector(s);
const nav = [
  ['overview', 'grid', 'Overview'],
  ['audit', 'audit', 'Persona audit'],
  ['campaigns', 'megaphone', 'Campaigns'],
  ['projects', 'board', 'Project board'],
  ['calendar', 'calendar', 'Calendar'],
  ['notes', 'note', 'Notebook'],
  ['sources', 'source', 'Sources']
];
const titles = {
  overview: 'Account overview',
  audit: 'Persona audit',
  campaigns: 'Campaign ledger',
  projects: 'Project board',
  calendar: 'Calendar',
  notes: 'Notebook',
  sources: 'Source library',
  settings: 'Workspace settings'
};
const key = 'dfe.mayhemmanaged.1.';
let mode = 'example',
  account, rawState, storageError = '',
  period = 30,
  personFilter = '',
  month = new Date(),
  preview = [],
  importInfo;
let reportTable, reportRows, reportCampaign;
let page = route();
const dialog = $('#dialog');
const statusNames = {
  reviewed: 'Reviewed',
  linked: 'Linked',
  gap: 'Gap'
};

function route() {
  const p = location.hash.slice(1);
  return Object.hasOwn(titles, p) ? p : 'overview';
}

function loadAccount() {
  try {
    mode = localStorage.getItem(key + 'mode') === 'client' ? 'client' : 'example';
    rawState = localStorage.getItem(key + mode);
    account = rawState ? validateBackup(JSON.parse(rawState)) : mode === 'example' ? example() : blank('My client');
    storageError = '';
  } catch (err) {
    account = blank('Workspace unavailable');
    storageError = 'The saved workspace could not be read. Export the stored copy in Settings before restoring a backup.';
  }
}

function persist(action) {
  if (storageError) throw Error(storageError);
  if (localStorage.getItem(key + mode) !== rawState) {
    loadAccount();
    render();
    throw Error('This account changed in another tab. Reopen the form and try again.');
  }
  const next = structuredClone(account);
  action(next);
  const serialized = JSON.stringify(next);
  localStorage.setItem(key + mode, serialized);
  rawState = serialized;
  account = next;
}

function switchMode(value) {
  localStorage.setItem(key + 'mode', value);
  personFilter = '';
  loadAccount();
  go('overview');
}

function go(p) {
  closeDialog();
  document.body.classList.remove('menu-open');
  if (route() === p) {
    page = p;
    render();
  } else location.hash = p;
}
window.addEventListener('hashchange', () => {
  page = route();
  personFilter = '';
  closeDialog();
  document.body.classList.remove('menu-open');
  render();
  window.scrollTo(0, 0);
});
window.addEventListener('storage', e => {
  if (e.key === null || [key + mode, key + 'mode'].includes(e.key)) {
    loadAccount();
    closeDialog();
    render();
    toast('Account refreshed from another tab.');
  }
});

function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3300);
}
const action = (key, content, cls = 'btn', attrs = '') => `<button type="button" class="${cls}" data-action="${key}" ${attrs}>${content}</button>`;
const add = (kind, label = 'Add ' + labels[kind].toLowerCase(), attrs = '') => action('new', icon('plus', 16) + esc(label), 'btn primary', `data-kind="${kind}" ${attrs}`);
const person = id => account.personas.find(p => p.id === id);
const rec = id => account.records.find(r => r.id === id);
const pName = id => person(id)?.name || 'Account-wide';
const records = kind => account.records.filter(r => r.kind === kind);
const initialTag = (p, i = account.personas.findIndex(x => x.id === p?.id)) => `<span class="initial c${Math.max(0,i)%4}">${esc(initials(p?.name||account.name))}</span>`;
const option = (value, label, selected) => `<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label)}</option>`;

function openDialog(title, body, wide = false) {
  $('#dialogContent').innerHTML = `<header class="modalhead"><h2>${esc(title)}</h2>${action('close',icon('x'),'iconbtn','aria-label="Close dialog"')}</header><div class="dialogbody">${body}<p id="formError" role="alert" hidden></p></div>`;
  dialog.setAttribute('aria-label', title);
  dialog.classList.toggle('wide', wide);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  (dialog.querySelector('[autofocus]') || dialog.querySelector('.modalhead button')).focus();
}

function closeDialog() {
  if (dialog.open) dialog.close();
}

function fail(err) {
  const message = err?.message || 'The change could not be saved.';
  if (dialog.open && $('#formError')) {
    const el = $('#formError');
    el.textContent = message;
    el.hidden = false;
    el.scrollIntoView({
      block: 'nearest'
    });
  } else toast(message);
}

function render() {
  document.title = titles[page] + ' · MayhemManaged';
  const navlink = ([id, i, t]) => `<a class="navitem ${page===id?'active':''}" href="#${id}" ${page===id?'aria-current="page"':''}>${icon(i)}<span>${t}</span></a>`;
  $('#sidebar').innerHTML = `<div class="brand"><img src="./mark.svg" width="36" height="36" alt=""><span>Mayhem<strong>Managed</strong></span></div>
    <div class="railaccount">${action('workspace',`<span class="clientmark">${esc(initials(account.name))}</span><span class="acctlabel"><small>CLIENT WORKSPACE</small><strong>${esc(account.name)}</strong></span>${icon('down',14)}`,'clientbtn','aria-label="Switch client workspace"')}</div>
    <nav aria-label="Main navigation"><div class="navlabel">Workspace</div>${nav.slice(0,2).map(navlink).join('')}<div class="navlabel second">Operations</div>${nav.slice(2).map(navlink).join('')}</nav>
    <div class="railbottom">${navlink(['settings','settings','Settings & backup'])}<div class="railfoot"><i></i> Personal workspace</div></div>`;
  $('#bar').innerHTML = `<div class="crumb">${action('menu',icon('menu'),'iconbtn mobilemenu','aria-label="Open navigation"')}<span class="baricon">${icon('brief',16)}</span><span>${esc(account.name)}</span><span class="slash">/</span><b>${nav.find(n=>n[0]===page)?.[2]||'Settings'}</b></div><div class="barend">${mode==='example'?action('workspace','<i></i> Example account','exampletag'):''}<span class="barline"></span>${action('workspace',icon('users',16),'avatar','aria-label="Account options"')}</div>`;
  const views = {
    overview,
    audit: auditPage,
    campaigns: campaignPage,
    projects: projectPage,
    calendar: calendarPage,
    notes: notesPage,
    sources: sourcesPage,
    settings: settingsPage
  };
  $('#main').innerHTML = (storageError ? `<p class="notice">${esc(storageError)}</p>` : '') + views[page]();
}

function heading(title, sub, tools = '') {
  return `<div class="pagehead"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div><div class="headtools">${tools}</div></div>`;
}
const panelTitle = (title, sub = '', tool = '') => `<div class="panelhead"><div><h2>${esc(title)}</h2>${sub?`<p>${esc(sub)}</p>`:''}</div>${tool}</div>`;
const linkBtn = (p, label) => `<a href="#${p}" class="textbtn">${esc(label)} ${icon('arrow',15)}</a>`;
const empty = (title, body, btn = '') => `<div class="empty"><strong>${esc(title)}</strong><p>${esc(body)}</p>${btn}</div>`;

function overview() {
  const c = coverage(account),
    n = c.total ? Math.round(c.covered / c.total * 100) : 0;
  const gap = c.cells.find(x => x.state === 'gap') || c.cells.find(x => x.state === 'linked');
  const focus = gap ? `<div class="focuslabel"><span class="signal"></span> NEXT AUDIT ACTION</div><h3>${gap.state==='gap'?'Missing evidence':'Review evidence'} <span>·</span> ${esc(gap.area.label)}</h3><p>${esc(gap.persona.name)} &nbsp;·&nbsp; ${esc(gap.area.prompt)}</p>${action('cell','Open audit '+icon('arrow',15),'focusbtn',cellAttrs(gap.persona.id,gap.area.key))}` :
    `<div class="focuslabel"><span class="signal"></span> NEXT AUDIT ACTION</div><h3>${c.total?'All evidence reviewed':'Define your first persona'}</h3><p>${c.total?'Revisit the evidence as campaigns and outcomes change.':'Start with the customer this account needs to reach.'}</p>${c.total?linkBtn('audit','Open audit'):add('persona','Add persona')}`;
  return heading('Account overview', account.objective || 'Your campaign results, account gaps and upcoming work.', action('picker', icon('plus', 17) + ' New entry', 'btn primary')) +
    `<section class="coverageband"><div class="covermain"><div class="coverlabel">${icon('target',19)} Persona coverage</div><div class="covervalue">${n}<span>%</span></div><div class="meter" aria-hidden="true"><i style="width:${n}%"></i></div><p><b>${c.covered} of ${c.total}</b> persona checks have evidence</p></div><div class="focus">${focus}</div></section>` +
    performance() + auditTable(false) + `<div class="twocol">${agendaPanel()}${maturityPanel()}</div>`;
}

function performance() {
  const all = records('result'),
    rows = all.filter(r => r.date <= today() && (!period || r.date >= today(1 - period)));
  const m = totals(rows);
  const cards = [
    ['spend', 'Ad spend', 'coin'],
    ['leads', 'Leads', 'users'],
    ['sales', 'Sales', 'bag'],
    ['revenue', 'Revenue', 'trend']
  ];
  return `<section class="performance"><div class="sectionline"><h2>Performance snapshot</h2><label class="period">${icon('calendar',14)}<select id="period" aria-label="Reporting period">${[[7,'Last 7 days'],[30,'Last 30 days'],[90,'Last 90 days'],[0,'All time']].map(([v,l])=>option(v,l,period)).join('')}</select></label></div><div class="metricgrid">${cards.map(([k,l,i])=>{
    const {value,count}=m[k],formatted=value===null?'—':k==='spend'||k==='revenue'?money(value):value.toLocaleString('en-US');
    const foot=k==='revenue' && m.roas!==null?m.roas.toFixed(2)+'× paired ROAS':count===0?'Awaiting results':count+' reported '+(count===1?'entry':'entries');
    return ` < div class = "metric" > < div class = "metricname" > < span class = "metricicon" > $ {
    icon(i, 16)
  } < /span>${l}</div > < strong > $ {
    formatted
  } < /strong><small>${foot}${count>0&&count<rows.length?' · partial':''}</small > < /div>`;
}).join('')
} < /div></section > `;
}
function cellAttrs(p,k){return `
data - persona = "${esc(p)}"
data - kind = "${k}"
`;}
const stateGlyph=s=>icon(s==='reviewed'?'check':s==='linked'?'linked':'gap',14);
function auditTable(full){
 const c=coverage(account);
 if(!c.total)return ` < section class = "panel" > $ {
  panelTitle('Persona coverage')
}
$ {
  empty('Who are you trying to reach?', 'Add a persona to open five account checks.', add('persona', 'Add first persona'))
} < /section>`;
return `<section class="panel matrixpanel">${panelTitle(full?'Coverage by persona':'Persona audit',full?'Select any check to inspect its evidence.':'Coverage across five areas of the account.',full?add('persona'):linkBtn('audit','Full audit'))}<div class="scrolltable"><table class="matrix"><thead><tr><th>Customer persona</th>${areas.map(a=>`<th scope="col"><span class="matrixlabel">${a.label}</span><span class="matrixicon" title="${a.label}">${icon(a.icon,15)}</span></th>`).join('')}</tr></thead><tbody>${account.personas.map((p,i)=>`<tr><th><button class="personbtn" data-action="edit" data-id="${esc(p.id)}" data-kind="persona">${initialTag(p,i)}<span>${esc(p.name)}</span></button></th>${c.cells.filter(x=>x.persona.id===p.id).map(x=>`<td>${action('cell',stateGlyph(x.state),'cellmark '+x.state,cellAttrs(p.id,x.area.key)+` aria-label="${esc(p.name)} · ${x.area.label} · ${statusNames[x.state]}" title="${statusNames[x.state]}"`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="legend">${Object.entries(statusNames).map(([s,n])=>`<span><i class="cellmark ${s}">${stateGlyph(s)}</i>${n}</span>`).join('')}<small>${c.reviewed} / ${c.total} reviewed</small></div></section>`;
}

function auditPage() {
  return heading('Persona audit', 'Check what supports each audience, then turn gaps into work.') + auditTable(true) + personaOutcomes() + maturityPanel();
}

function maturityPanel() {
  const items = maturity(account);
  return `<section class="panel">${panelTitle('Account foundations','What this account can demonstrate.',`<span class="countchip">${items.filter(r=>r[1]).length} / ${items.length}</span>`)}<div class="foundations">${items.map(([name,ok,p])=>`<a href="#${p}"><i class="cellmark ${ok?'reviewed':'gap'}">${stateGlyph(ok?'reviewed':'gap')}</i><span>${name}</span><small>${ok?'Recorded':'Missing'}</small>${icon('chev',13)}</a>`).join('')}</div></section>`;
}

function scheduled() {
  return account.records.filter(r => r.date && ['task', 'event', 'campaign'].includes(r.kind) && (r.kind !== 'task' || r.status !== 'done')).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

function agendaPanel() {
  const next = scheduled().filter(r => r.date >= today()).slice(0, 4);
  return `<section class="panel">${panelTitle('Coming up','Next dated work and touchpoints.',linkBtn('calendar','Calendar'))}${next.length?`<div class="agenda">${next.map(r=>`<button class="agendarow" data-action="edit" data-id="${esc(r.id)}"><span class="dateblock"><small>${dateText(r.date,{month:'short'})}</small><b>${dateText(r.date,{day:'numeric'})}</b></span><span><strong>${esc(r.title)}</strong><small>${labels[r.kind]} · ${esc(pName(r.persona))}</small></span>${icon('chev',14)}</button>`).join('')}</div>`:empty('Calendar is clear','Schedule a review or add a due date to a task.',add('event'))}</section>`;
}

function personSelect() {
  return `<label class="filter">Persona <select id="personFilter">${option('','All personas',personFilter)}${account.personas.map(p=>option(p.id,p.name,personFilter)).join('')}</select></label>`;
}
const visible = kind => records(kind).filter(r => !personFilter || r.persona === personFilter);
const smallBadge = t => `<span class="badge">${esc(t)}</span>`;
const editBtn = r => action('edit', esc(r.title), 'recordlink', `data-id="${esc(r.id)}"`);

function campaignPage() {
  const rows = visible('campaign'),
    results = visible('result').sort((a, b) => b.date.localeCompare(a.date));
  return heading('Campaign ledger', 'Track offers, channels and reported outcomes for this client.', (records('campaign').length ? action('reportimport', icon('download', 15) + ' Import results', 'btn') : '') + add('campaign')) + `<section class="panel">${panelTitle('Campaigns','',personSelect())}${rows.length?`<div class="scrolltable"><table class="datatable"><thead><tr><th>Campaign</th><th>Channel</th><th>Persona</th><th>Status</th><th>Results</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${editBtn(r)}</td><td>${esc(r.channel)}</td><td>${esc(pName(r.persona))}</td><td>${smallBadge(r.status)}</td><td>${action('new',icon('plus',13)+' Log','textbtn','data-kind="result" data-campaign="'+esc(r.id)+'"')}</td></tr>`).join('')}</tbody></table></div>`:empty('No campaigns in this view','Record an offer and the audience it serves.',add('campaign'))}</section>
 ${channelPerformance(results)}<section class="panel">${panelTitle('Result entries','Enter incremental totals for each reporting date in USD.',records('campaign').length?add('result','Log result'):'')}${results.length?`<div class="scrolltable"><table class="datatable"><thead><tr><th>Entry / campaign</th><th>Date</th><th>Spend</th><th>Leads</th><th>Sales</th><th>Revenue</th></tr></thead><tbody>${results.map(r=>`<tr><td>${editBtn(r)}<small class="subline">${esc(rec(r.campaign)?.title)}</small></td><td>${dateText(r.date)}</td>${metrics.map(k=>`<td>${r[k]===null?'—':['spend','revenue'].includes(k)?money(r[k]):r[k]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:empty('No reported outcomes yet','Log campaign spend, leads, sales or revenue. Unknown figures can stay blank.')}</section>`;
}

function projectPage() {
  const tasks = visible('task');
  return heading('Project board', 'Move delivery work from the inbox to done.', action('import', icon('download', 16) + ' Import tasks', 'btn') + add('task')) +
    `<div class="sectionline"><h2>Work by status</h2>${personSelect()}</div><div class="board">${Object.entries(stages).filter(([s])=>s!=='someday'||tasks.some(r=>r.status===s)).map(([s,l])=>{const list=tasks.filter(r=>r.status===s);return `<section class="lane"><h3><i class="lane-${s}"></i>${l}<small>${list.length}</small></h3>${list.map(r=>`<article class="taskcard">${editBtn(r)}<p>${esc(pName(r.persona))} · ${esc(r.provider)}</p>${r.date?`<small>${icon('calendar',13)} ${dateText(r.date)}</small>`:''}<label><span class="sr">Status of ${esc(r.title)}</span><select data-status="${esc(r.id)}">${Object.entries(stages).map(([v,l])=>option(v,l,r.status)).join('')}</select></label></article>`).join('')}${action('new',icon('plus',14)+' Add task','laneadd',`data-kind="task" data-status="${s}"`)}</section>`;}).join('')}</div>`;
}

function calendarPage() {
  const y = month.getFullYear(),
    m = month.getMonth(),
    first = (new Date(y, m, 1).getDay() + 6) % 7,
    days = new Date(y, m + 1, 0).getDate();
  const monthKey = y + '-' + String(m + 1).padStart(2, '0');
  const entries = scheduled().filter(r => r.date.startsWith(monthKey) && (!personFilter || r.persona === personFilter));
  return heading('Calendar', 'Campaign launches, due dates and client touchpoints.', action('ics', icon('download', 15) + ' Export .ics', 'btn') + add('event')) +
    `<section class="panel"><div class="panelhead calhead"><h2>${dateText(monthKey+'-01',{month:'long',year:'numeric'})}</h2><div class="tools">${action('prevmonth',icon('back',15),'iconbtn','aria-label="Previous month"')}${action('thismonth','Today','btn small')}${action('nextmonth',icon('chev',15),'iconbtn','aria-label="Next month"')}</div></div><div class="calgrid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<span class="weekday">${d}</span>`).join('')}${Array.from({length:first},()=>'<div class="calblank"></div>').join('')}${Array.from({length:days},(_,i)=>{const d=monthKey+'-'+String(i+1).padStart(2,'0'),items=entries.filter(r=>r.date===d);return ` < button class = "calday ${d===today()?'istoday':''}"
  data - action = "day"
  data - date = "${d}"
  aria - label = "${dateText(d)}, ${items.length} scheduled" > < b > $ {
    i + 1
  } < /b>${items.slice(0,2).map(r=>`<span>${esc(r.title)}</span > `).join('')}${items.length>2?`<small>+${items.length-2}</small>`:''}</button>`;
}).join('')
} < /div></section > < section class = "panel" > $ {
  panelTitle('Month agenda', '', personSelect())
}
$ {
  recordList(entries, 'No scheduled work this month', 'Add an event or date a task or campaign.')
} < /section>`;
}

function recordList(rows, title, body) {
  return rows.length ? `<div class="recordlist">${rows.map(r=>`<div class="listrow"><span class="recordicon">${icon(areas.find(a=>a.key===r.kind)?.icon||'source',18)}</span><div>${editBtn(r)}<small class="subline">${[r.date&&dateText(r.date),r.category||r.provider||r.channel||labels[r.kind],pName(r.persona)].filter(Boolean).map(esc).join(' · ')}</small></div>${r.url?`<a class="iconbtn" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open source for ${esc(r.title)}">${icon('external',15)}</a>`:''}</div>`).join('')}</div>` : empty(title, body);
}

function notesPage() {
  const rows = visible('note').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return heading('Notebook', 'Keep customer observations, decisions and the lessons behind the next test.', add('note')) + `<div class="sectionline"><h2>Client notes</h2>${personSelect()}</div>${rows.length?`<div class="notegrid">${rows.map(r=>`<article class="notecard"><div class="notetop">${smallBadge(r.category)}<small>${dateText(r.date)}</small></div><h2>${editBtn(r)}</h2><p>${esc(r.body)}</p><div class="notefoot">${icon('users',15)} ${esc(pName(r.persona))}</div></article>`).join('')}</div>`:empty('Start the client notebook','Write down an observation, a decision or the result of a test.',add('note'))}`;
}

function sourcesPage() {
  return heading('Source library', 'Keep original briefs, project links and message threads beside the work.', add('source')) + `<section class="panel">${panelTitle('Saved references','Links and context are saved in this browser.',personSelect())}${recordList(visible('source'),'No sources in this view','Add a SmartRead project, Drive document, ClickUp task, Slack thread or Teams message.')}</section><section class="panel">${panelTitle('Bring in project work','Preview ClickUp or other task CSVs, or paste selected Slack and Teams messages.',action('import','Import tasks '+icon('arrow',15),'btn'))}</section>`;
}

function settingsPage() {
  return heading('Workspace settings', 'Account details, local storage and portable backups.') + `<section class="panel">${panelTitle('Current account',mode==='example'?'You are editing the example account.':'Your client workspace on this browser.',action('workspace','Switch account','btn'))}<form id="settingsForm" class="settingsform">${field('Client name','name',account.name,'text',true,'maxlength="100"')}${field('Account objective','objective',account.objective,'textarea',false,'maxlength="500"')}<button class="btn primary">Save details</button></form></section><section class="panel">${panelTitle('Backup & restore','Your records stay in this browser. Export a backup to keep a copy or move to another device.')}<div class="panelpad tools">${action('backup',icon('download',16)+' Export JSON','btn')}${action('restore','Restore backup','btn')}</div></section>`;
}

function field(label, name, value, type = 'text', required = false, extra = '') {
  const attrs = `name="${name}" ${required?'required':''} ${extra}`;
  return `<label class="field"><span>${esc(label)}</span>${type==='textarea'?`<textarea ${attrs} rows="3">${esc(value)}</textarea>`:`<input type="${type}" ${attrs} value="${esc(value)}">`}</label>`;
}

function selectField(label, name, options, selected, extra = '') {
  return `<label class="field"><span>${esc(label)}</span><select name="${name}" ${extra}>${options.map(o=>Array.isArray(o)?option(o[0],o[1],selected):option(o,o,selected)).join('')}</select></label>`;
}
const personaField = id => selectField('Customer persona', 'persona', [
  ['', 'Account-wide'], ...account.personas.map(p => [p.id, p.name])
], id);
const formFoot = (label, del = '') => `<div class="formfoot">${del}<button type="button" data-action="close" class="btn">Cancel</button><button class="btn primary" type="submit">${esc(label)}</button></div>`;

function editor(kind, existing = {}, defaults = {}) {
  if (!Object.hasOwn(labels, kind)) return;
  const editing = !!existing.id;
  const r = {
    ...defaults,
    ...existing
  };
  if (kind === 'result' && !records('campaign').length) {
    openDialog('Log a result', empty('Create a campaign first', 'Results belong to a campaign so spend, leads and sales can be attributed to its persona.', add('campaign')));
    return;
  }
  let fields = field(kind === 'persona' ? 'Persona name' : kind === 'result' ? 'Entry name' : 'Title', 'title', r.title || r.name, 'text', true, 'autofocus maxlength="' + (kind === 'persona' ? 80 : 500) + '"');
  if (!['persona', 'result'].includes(kind)) fields += personaField(r.persona || personFilter);
  if (kind === 'result') {
    const list = records('campaign');
    const selected = r.campaign || list.find(c => c.persona === r.persona)?.id || list[0].id;
    fields += selectField('Campaign · attributed persona', 'campaign', list.map(c => [c.id, c.title + ' · ' + pName(c.persona)]), selected);
    fields += field('Reporting date', 'date', r.date || today(), 'date', true);
    fields += '<p class="hint">Enter new activity for this reporting date. Use 0 for a measured zero and leave unknown figures blank.</p><div class="fieldgrid">';
    for (const [k, l] of [
        ['spend', 'Spend (USD)'],
        ['leads', 'Leads'],
        ['sales', 'Sales'],
        ['revenue', 'Revenue (USD)']
      ]) fields += field(l, k, r[k], 'number', false, 'min="0" step="' + (['spend', 'revenue'].includes(k) ? '0.01' : '1') + '"');
    fields += '</div>';
  }
  if (kind === 'campaign') fields += '<div class="fieldgrid">' + selectField('Channel', 'channel', channels, r.channel || channels[0]) + selectField('Status', 'status', ['Planned', 'Running', 'Complete'], r.status || 'Planned') + '</div>' + field('Launch date', 'date', r.date, 'date');
  if (kind === 'task') fields += '<div class="fieldgrid">' + selectField('Status', 'status', Object.entries(stages), r.status || 'inbox') + field('Due date', 'date', r.date, 'date') + '</div>' + selectField('Project source', 'provider', providers, r.provider || 'Built-in');
  if (kind === 'event') fields += field('Event date', 'date', r.date || today(), 'date', true);
  if (kind === 'note') fields += '<div class="fieldgrid">' + selectField('Type', 'category', ['Observation', 'Learning', 'Decision'], r.category || 'Observation') + field('Date', 'date', r.date || today(), 'date') + '</div>';
  if (kind === 'source') fields += selectField('Platform', 'provider', providers, r.provider || 'Google Drive');
  const bodyLabel = {
    persona: 'Needs and buying context',
    note: 'What did you observe or learn?',
    campaign: 'Offer and objective',
    source: 'Context',
    result: 'Measurement notes',
    event: 'Agenda',
    task: 'Task notes'
  };
  fields += field(bodyLabel[kind], 'body', r.body, 'textarea', kind === 'note', 'maxlength="20000"');
  if (kind !== 'persona') fields += field('Source URL (optional)', 'url', r.url, 'url', false, 'placeholder="https://…"');
  const del = editing ? action('confirmdelete', 'Delete', 'dangerlink', `data-id="${esc(r.id)}" data-kind="${kind}"`) : '';
  openDialog((editing ? 'Edit ' : 'New ') + labels[kind].toLowerCase(), `<form id="recordForm" data-kind="${kind}" data-id="${esc(existing.id||'')}" data-gap="${esc(r.gap||'')}">${fields}${formFoot(editing?'Save changes':'Save '+labels[kind].toLowerCase(),del)}</form>`);
}

function auditDialog(pId, kind) {
  const p = person(pId),
    a = areas.find(a => a.key === kind);
  if (!p || !a) return;
  const rows = evidence(account, pId, kind),
    review = account.reviews.find(r => r.persona === pId && r.kind === kind);
  const state = coverage(account).cells.find(x => x.persona.id === pId && x.area.key === kind).state;
  const follow = records('task').find(r => r.persona === pId && r.gap === kind && r.status !== 'done');
  let html = `<div class="auditlead">${initialTag(p)}<div><b>${esc(p.name)}</b><p>${esc(a.prompt)}</p></div></div><div class="stateheading"><span class="cellmark ${state}">${stateGlyph(state)}</span>${statusNames[state]}</div>`;
  if (review) html += `<div class="reviewnote"><small>${state==='reviewed'?'Reviewed':'Previous review'} · ${dateText(review.date)}</small><p>${esc(review.note)}</p></div>`;
  if (rows.length) html += recordList(rows, '', '') + `<form id="verifyForm" data-persona="${esc(pId)}" data-kind="${kind}">${selectField('Evidence to review','record',rows.map(r=>[r.id,r.title]),review?.record||rows[0].id)}${field('What did you check?','note',review?.note||'','textarea',true,'maxlength="2000"')}<button class="btn primary">Save review</button></form>`;
  else html += '<p class="hint">No evidence is linked to this check yet.</p>';
  const hasCampaign = records('campaign').some(c => c.persona === pId);
  const createEvidence = kind === 'result' && !hasCampaign ? add('campaign', 'Add a campaign for this persona', `data-persona="${esc(pId)}"`) : add(kind, 'Add ' + labels[kind].toLowerCase(), `data-persona="${esc(pId)}"`);
  html += `<div class="auditactions">${createEvidence}${follow?action('edit','Open follow-up task','btn',`data-id="${esc(follow.id)}"`):action('follow','Create follow-up task','btn',cellAttrs(pId,kind))}</div>`;
  const available = records(kind).filter(r => !r.persona && kind !== 'result' && !(r.gap && r.status !== 'done') && !(kind === 'campaign' && account.records.some(m => m.campaign === r.id)));
  if (available.length) html += `<form id="linkEvidence" data-persona="${esc(pId)}">${selectField('Or assign existing account-wide evidence','record',available.map(r=>[r.id,r.title]),available[0].id)}<button class="btn">Link to persona</button></form>`;
  openDialog(a.label + ' audit', html);
}

function workspaceDialog() {
  const has = !!localStorage.getItem(key + 'client');
  openDialog('Client workspace', `<p class="hint">One operator, one client. The example has its own records.</p><div class="switchlist">${action('switch',`<b>Example account</b><small>Explore a populated workspace</small>`,'switchrow','data-mode="example"')}${has?action('switch','<b>My client workspace</b><small>Open your saved account</small>','switchrow','data-mode="client"'):''}</div>${has?'':`<form id="createClient">${field('Client name','name','','text',true,'maxlength="100" placeholder="Your client’s name"')}${field('Account objective','objective','','textarea',false,'maxlength="500"')}<button class="btn primary">Start client workspace</button></form>`}`);
}

function importDialog() {
  preview = [];
  importInfo = null;
  openDialog('Import project tasks', `<form id="importForm">${selectField('Source','provider',[['clickup','ClickUp CSV'],['csv','SmartRead / other CSV'],['slack','Slack messages'],['teams','Microsoft Teams messages']],'clickup')}${field('Project or source name','scope','','text',true,'maxlength="150" placeholder="e.g. Launch workstream"')}${personaField(personFilter)}<label class="field"><span>CSV or text file (optional)</span><input type="file" name="file" accept=".csv,.tsv,.txt,text/plain,text/csv"></label>${field('Or paste rows / selected messages','text','','textarea')}<p class="hint">CSV needs a title column, such as Task Name or Title. Message imports preview suggested actions for you to select.</p>${formFoot('Preview tasks')}</form>`);
}
async function buildPreview(form) {
  const data = new FormData(form),
    file = data.get('file');
  let text = data.get('text') || '';
  if (file?.size) {
    if (file.size > 5 * 1024 * 1024) throw Error('Choose a file under 5 MB.');
    text = await file.text();
  }
  const provider = data.get('provider'),
    scope = String(data.get('scope')).trim(),
    persona = data.get('persona');
  const parsed = ['clickup', 'csv'].includes(provider) ? parseImportTable(parseDelimited(text), {
    provider,
    scope
  }) : parseImportText(text, {
    provider,
    scope
  });
  const sourceName = ({
    clickup: 'ClickUp',
    slack: 'Slack',
    teams: 'Microsoft Teams',
    csv: 'Other'
  })[provider];
  const used = new Set(records('task').map(r => r.importKey).filter(Boolean));
  preview = parsed.candidates.map(r => {
    const sourceId = r.source.itemId || r.url || [r.title, r.source.original?.line || '', r.notes].join('|');
    const importKey = JSON.stringify([provider, scope, sourceId]).slice(0, 3000);
    const duplicate = used.has(importKey);
    used.add(importKey);
    return {
      ...r,
      importKey,
      duplicate
    };
  });
  importInfo = {
    persona,
    provider: sourceName,
    scope
  };
  openDialog('Review imported tasks', `<p class="hint">${preview.length} candidates from ${esc(scope)}. Existing matches are skipped.</p><form id="importConfirm"><div class="importlist">${preview.map((r,i)=>`<label><input name="row" type="checkbox" value="${i}" ${r.selected&&!r.duplicate?'checked':''} ${r.duplicate?'disabled':''}><span><b>${esc(r.title)}</b><small>${r.duplicate?'Already included':esc(stages[r.status]||r.status)} · ${esc(r.context)}</small></span></label>`).join('')||'No task candidates found.'}</div>${formFoot('Import selected')}</form>`, true);
}

function download(name, data, type) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(new Blob([data], {
      type
    }));
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCalendar() {
  const rows = scheduled().filter(r => !personFilter || r.persona === personFilter);
  const clean = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DFE//MayhemManaged//EN', 'CALSCALE:GREGORIAN'];
  rows.forEach(r => lines.push('BEGIN:VEVENT', 'UID:' + clean(r.id) + '@mayhemmanaged', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + r.date.replaceAll('-', ''), 'SUMMARY:' + clean(r.title), 'DESCRIPTION:' + clean(r.body), 'END:VEVENT'));
  lines.push('END:VCALENDAR');
  const enc = new TextEncoder();
  const fold = line => {
    let out = '',
      used = 0;
    for (const c of line) {
      const size = enc.encode(c).length;
      if (used + size > 75) {
        out += '\r\n ';
        used = 1;
      }
      out += c;
      used += size;
    }
    return out;
  };
  download('mayhemmanaged-calendar.ics', lines.map(fold).join('\r\n') + '\r\n', 'text/calendar;charset=utf-8');
}

function handleAction(b) {
  const d = b.dataset,
    k = d.kind;
  switch (d.action) {
    case 'menu':
      document.body.classList.toggle('menu-open');
      break;
    case 'workspace':
      workspaceDialog();
      break;
    case 'switch':
      switchMode(d.mode);
      break;
    case 'picker':
      openDialog('New entry', `<div class="picklist">${[['campaign','megaphone'],['result','chart'],['task','board'],['event','calendar'],['note','note'],['persona','audit'],['source','source']].map(([k,i])=>action('new',icon(i)+'<span>'+labels[k]+'</span>'+icon('chev',14),'pickitem','data-kind="'+k+'"')).join('')}</div>`);
      break;
    case 'close':
      closeDialog();
      break;
    case 'new':
      editor(k, {}, d);
      break;
    case 'edit': {
      const r = k === 'persona' ? person(d.id) : rec(d.id);
      if (r) editor(k || r.kind, r);
      break;
    }
    case 'cell':
      auditDialog(d.persona, k);
      break;
    case 'follow':
      editor('task', {}, {
        persona: d.persona,
        gap: k,
        status: 'next',
        title: 'Review ' + areas.find(a => a.key === k).label.toLowerCase() + ' for ' + pName(d.persona),
        body: areas.find(a => a.key === k).prompt
      });
      break;
    case 'confirmdelete':
      openDialog('Delete ' + labels[k].toLowerCase() + '?', `<p>This removes “${esc((k==='persona'?person(d.id)?.name:rec(d.id)?.title)||'')}” from this account.</p><div class="tools">${action('close','Cancel','btn')}${action('delete','Delete '+labels[k].toLowerCase(),'btn danger',`data-kind="${k}" data-id="${esc(d.id)}"`)}</div>`);
      break;
    case 'delete':
      persist(a => remove(a, k, d.id));
      closeDialog();
      render();
      toast('Record deleted.');
      break;
    case 'backup':
      download('mayhemmanaged-' + mode + '-' + today() + '.json', storageError ? (rawState || '') : JSON.stringify(account, null, 2), 'application/json');
      break;
    case 'restore':
      openDialog('Restore account backup', `<form id="restoreForm"><p class="hint">Restoring replaces the current ${mode==='example'?'example':'client'} account on this browser. Export it first if you want to keep a copy.</p><label class="field"><span>Account backup (.json)</span><input type="file" accept=".json,application/json" name="backup" required></label>${formFoot('Restore account')}</form>`);
      break;
    case 'learning':
      learningDialog(d.persona);
      break;
    case 'import':
      importDialog();
      break;
    case 'reportimport':
      reportDialog();
      break;
    case 'ics':
      exportCalendar();
      break;
    case 'prevmonth':
    case 'nextmonth':
    case 'thismonth':
      month = d.action === 'thismonth' ? new Date() : new Date(month.getFullYear(), month.getMonth() + (d.action === 'nextmonth' ? 1 : -1), 1);
      render();
      break;
    case 'day':
      openDialog(dateText(d.date, {
        weekday: 'long',
        month: 'long',
        day: 'numeric'
      }), recordList(scheduled().filter(r => r.date === d.date && (!personFilter || r.persona === personFilter)), 'No scheduled work', 'Add a client review or touchpoint on this date.') + add('event', 'Add event', `data-date="${d.date}"`));
      break;
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-action]');
  try {
    if (b) handleAction(b);
    else if (e.target === $('#mobileShade') || e.target.closest('.navitem')) document.body.classList.remove('menu-open');
  } catch (err) {
    fail(err);
  }
});
document.addEventListener('change', e => {
  const el = e.target;
  try {
    if (el.id === 'period') {
      period = Number(el.value);
      render();
    }
    if (el.id === 'personFilter') {
      personFilter = el.value;
      render();
    }
    if (el.matches('select[data-status]')) {
      const id = el.dataset.status;
      persist(a => editRecord(a, {
        ...rec(id),
        status: el.value
      }));
      render();
      toast('Task moved.');
    }
  } catch (err) {
    render();
    fail(err);
  }
});
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target,
    fd = new FormData(f),
    data = Object.fromEntries(fd),
    d = f.dataset;
  try {
    if (f.id === 'reportFile') {
      await mapReport(f);
      return;
    }
    if (f.id === 'reportMap') {
      previewReport(data);
      return;
    }
    if (f.id === 'reportConfirm') {
      const selected = fd.getAll('row').map(i => reportRows[Number(i)]).filter(row => row && !row.reason);
      if (!selected.length) throw Error('Select at least one new result.');
      persist(a => selected.forEach(row => editRecord(a, row.result)));
      closeDialog();
      render();
      toast(selected.length + ' results imported.');
      return;
    }
    if (f.id === 'importForm') {
      await buildPreview(f);
      return;
    }
    if (f.id === 'createClient') {
      if (!String(data.name).trim()) throw Error('Enter a client name.');
      if (localStorage.getItem(key + 'client')) throw Error('A client workspace already exists. Open it from the account switcher.');
      localStorage.setItem(key + 'client', JSON.stringify(blank(data.name.trim(), data.objective.trim())));
      switchMode('client');
      toast('Client workspace created.');
      return;
    }
    if (f.id === 'restoreForm') {
      const file = fd.get('backup');
      if (!file || file.size > 8 * 1024 * 1024) throw Error('Choose a MayhemManaged JSON file under 8 MB.');
      const restored = validateBackup(JSON.parse(await file.text()));
      if (localStorage.getItem(key + mode) !== rawState) throw Error('The account changed. Reload before restoring.');
      localStorage.setItem(key + mode, JSON.stringify(restored));
      loadAccount();
    } else if (f.id === 'settingsForm') {
      if (!data.name.trim()) throw Error('Enter a client name.');
      persist(a => {
        a.name = data.name.trim();
        a.objective = data.objective.trim();
      });
    } else if (f.id === 'recordForm') {
      persist(a => {
        if (d.kind === 'persona') savePersona(a, {
          ...data,
          id: d.id || undefined
        });
        else editRecord(a, {
          ...(d.id ? rec(d.id) : {}),
          ...data,
          kind: d.kind,
          id: d.id || undefined,
          gap: d.gap || undefined
        });
      });
    } else if (f.id === 'linkEvidence') {
      persist(a => editRecord(a, {
        ...rec(data.record),
        persona: d.persona
      }));
    } else if (f.id === 'verifyForm') {
      persist(a => verify(a, d.persona, d.kind, data.record, data.note));
    } else if (f.id === 'importConfirm') {
      const selected = fd.getAll('row').map(Number).map(i => preview[i]).filter(r => r && !r.duplicate);
      if (!selected.length) throw Error('Select at least one new task.');
      persist(a => {
        for (const r of selected) editRecord(a, {
          kind: 'task',
          title: r.title,
          body: [r.notes, 'Imported from ' + importInfo.scope].filter(Boolean).join('\n\n'),
          date: r.due,
          status: r.status,
          provider: importInfo.provider,
          persona: importInfo.persona,
          url: r.url,
          importKey: r.importKey
        });
      });
      closeDialog();
      go('projects');
      toast(selected.length + ' tasks imported.');
      return;
    } else return;
    closeDialog();
    render();
    toast(f.id === 'verifyForm' ? 'Audit review saved.' : 'Saved to this browser.');
  } catch (err) {
    fail(err);
  }
});
loadAccount();
render();

function reportDialog() {
  openDialog('Import campaign results', `<form id="reportFile">${selectField('Destination campaign','campaign',records('campaign').map(r=>[r.id,r.channel+' · '+r.title]),'')}<p class="hint">Export one campaign by day from Google, Meta, LinkedIn or your own tracker. Choose the columns to count as leads, sales and revenue. Monetary amounts are in USD.</p><label class="field"><span>Daily report (.csv or .tsv)</span><input type="file" name="file" accept=".csv,.tsv,text/csv,text/plain"></label>${field('Or paste a table','text','','textarea',false,'placeholder="Date,Spend,Leads,Sales,Revenue"')}${formFoot('Choose columns')}</form>`);
}
async function mapReport(f) {
  const data = new FormData(f),
    file = data.get('file');
  if (file?.size > 5 * 1024 * 1024) throw Error('Choose a file under 5 MB.');
  reportTable = readReport(file?.size ? await file.text() : data.get('text'));
  reportCampaign = rec(data.get('campaign'));
  const opts = [
    [-1, 'Leave unmapped'], ...reportTable.headers.map((h, i) => [i, h])
  ];
  openDialog('Map report columns', `<form id="reportMap"><p class="hint">${esc(reportCampaign.title)} · ${esc(reportCampaign.channel)}. A platform conversion can represent different outcomes. Choose its meaning for this campaign.</p>${['date',...metrics].map(k=>selectField(k[0].toUpperCase()+k.slice(1),k,opts,reportTable.mapping[k])).join('')}${formFoot('Preview results')}</form>`);
}

function previewReport(mapping) {
  reportRows = reviewReport(account, reportCampaign, reportTable, mapping);
  openDialog('Review campaign results', `<p class="hint">${esc(reportCampaign.title)} · ${reportRows.filter(r=>!r.reason).length} new daily ${reportRows.filter(r=>!r.reason).length===1?'entry':'entries'} available.</p><form id="reportConfirm"><div class="importlist">${reportRows.map((r,i)=>`<label><input type="checkbox" name="row" value="${i}" ${r.reason?'disabled':'checked'}><span><b>${esc(r.result?.date||'Row '+r.line)}</b><small>${r.reason?esc(r.reason):metrics.filter(k=>r.result[k]!==null).map(k=>esc(k+' '+r.result[k])).join(' · ')}</small></span></label>`).join('')}</div>${formFoot('Import selected')}</form>`, true);
}

function channelPerformance(rows) {
  if (!rows.length) return '';
  const grouped = channels.map(channel => [channel, rows.filter(r => rec(r.campaign)?.channel === channel)]).filter(([, list]) => list.length);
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

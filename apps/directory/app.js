import {renderArtwork} from './artwork.js';
import {POCKET_GROUPS,RACING_SECTIONS,RACING_SERIES,pocketSections,TYPE_LABELS,DEVICE_LABELS,SORTS,selectProjects,featureEdition,featureWeek,formatAddedDate,formatUpdatedDate,projectLink,validateCatalog} from './catalog.js';
const STORE='dfe.directory.v1';
const $=id=>document.getElementById(id);
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const star='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9z"/></svg>';
const copyIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/></svg>';
const ACCENTS={'pocket-skate':'#d7ff22','mayhem-managed':'#b6dfa3','instrument-journey':'#cfb483','huddle-soccer':'#efb6ae','scrum-daily':'#8fe6cb','arcade-classics':'#67e8ff','nissan-z-daily':'#d5ac62',northline:'#f1ce68','tight-lines':'#a6ce94','rift-city':'#55d6df',dsl:'#c4cf9d',gridiron:'#cfeaa4',infierno:'#dfaf9e','further-in':'#d6cd96',breach:'#f2b19c','irish-today':'#b1d4b7',garage:'#9dc9df','night-transfer':'#9dcbd0',mypassages:'#b1dacf',saltbound:'#96d7cc',empires:'#d0bd90',huddle:'#b8cc8d',vineyard:'#c3b99d','roster-radar':'#adce96',lockstep:'#d8c09a','next-chapter':'#e1c4a6','soph-slump':'#dcc39b','magic-catch-up':'#d3b4de',rlcs:'#9ebfe5',skyward:'#abd1e5',hockey:'#a7d7e7',soccer:'#d4d885','sleeve-notes':'#e4bb91',battlezone:'#a4de9e','when-ants-stare':'#ceab8c','last-exit':'#c4b1d8',afterglow:'#d6b2dd','claim-denied':'#d5a29a','magic-duel':'#c9aed3','relay-fieldguide':'#e1b892',farwake:'#acb8da',dayboard:'#c1ccaf',gravebloom:'#d3b38b',baseball:'#d8dfb4','sunday-broadcast':'#e7c589','shenanigans-golf':'#bcd49e','corner-pocket':'#e1c092','low-water':'#aac6bc',skybreak:'#b4d6df',trailmark:'#cfcea7',loudsource:'#edbd8a',lmw:'#f6bd91',suncoast:'#bce9e0','first-riff':'#e1be73','galaxy-granite':'#c6bda6','hll-daily':'#c4c9a9','magic-quadratic':'#b9cbe3',birthday:'#e3c094','passages-daily':'#c3d8ba'};
function readStored(){try{const value=JSON.parse(localStorage.getItem(STORE)||'{}');return value&&typeof value==='object'?value:{};}catch{return {};}}
const stored=readStored();
const state={...readState(),view:stored.view==='list'?'list':'grid'};
const favorites=new Set(Array.isArray(stored.favorites)?stored.favorites.filter(x=>typeof x==='string'):[]);
let projects=[],visible=[],featured=[],featuredIds=new Set(),featuredWeek='',toastTimer,catalogReady=false;
const mobileDevice=matchMedia('(pointer: coarse) and (max-width: 1100px)');
const deviceIcons={
  mobile:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M10 5h4m-3 14h2"/></svg>',
  desktop:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="1"/><path d="M12 17v4m-5 0h10"/></svg>',
  both:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 16H2V3h18v5M8 16v4m-4 0h8"/><rect x="15" y="10" width="7" height="12" rx="1"/></svg>'
};
function setBrowseEnabled(enabled){document.querySelectorAll('.browse-controls input,.browse-controls select,.browse-controls button,#clear-filters,#empty-reset,#explore-all').forEach(control=>control.disabled=!enabled);$('copy-visible').disabled=!enabled||!visible.length;}
function save(){try{localStorage.setItem(STORE,JSON.stringify({view:state.view,favorites:[...favorites]}));}catch{}}
function updateURL(push=false){
  const url=new URL(location.href);
  url.search='';url.hash='';
  const params={type:state.type==='all'?'':state.type,group:state.group,series:state.series,q:state.query,
    device:state.device==='all'?'':state.device,sort:state.sort==='updated'?'':state.sort,
    saved:state.favoritesOnly?'1':'',kind:state.kind,ungrouped:state.ungrouped&&state.type!=='pocket'?'1':''};
  for(const [key,value] of Object.entries(params))if(value)url.searchParams.set(key,value);
  if(push&&url.href!==location.href)history.pushState(null,'',url);
  else history.replaceState(null,'',url);
}
function toast(message){
  clearTimeout(toastTimer);
  const status=$('toast');
  ($('game-info').open?$('game-info'):document.body).append(status);
  status.textContent=message;
  status.classList.add('show');
  toastTimer=setTimeout(()=>status.classList.remove('show'),2500);
}
async function copy(text,message){try{await navigator.clipboard.writeText(text);toast(message);}catch{$('copy-text').value=text;$('copy-dialog').showModal();$('copy-text').focus();$('copy-text').select();}}
function displayURL(link){const url=new URL(link);return {host:url.hostname,path:(url.pathname==='/'?'':url.pathname)+url.search+url.hash};}
function deviceInfo(p){
  const {best,note}=p.device;
  return `<div class="device-summary" data-device="${escapeHTML(best)}"><span class="device-badge">${deviceIcons[best]}${escapeHTML(DEVICE_LABELS[best])}</span><p class="device-note">${escapeHTML(note)}</p></div>`;
}
function updateDeviceSuggestion(){
  const recommended=mobileDevice.matches?'mobile':'desktop';
  const button=$('suggest-device');
  button.dataset.device=recommended;
  button.innerHTML=`${deviceIcons[recommended]}${recommended==='mobile'?'Good on this phone or tablet':'Good with a keyboard & mouse'}`;
  button.hidden=state.device===recommended||state.device==='both';
}
function refreshFeatured(){
  const edition=featureEdition(projects);
  featured=edition.projects;featuredWeek=edition.week;featuredIds=new Set(featured.map(p=>p.id));
  $('featured-projects').innerHTML=featured.map(featuredCard).join('');
  $('featured-context').textContent=edition.focus==='mobile'?'Mobile-friendly finds across the library.':edition.focus==='desktop'?'Desktop-friendly finds across the library.':'Three themes. Different kinds of experience.';
  $('featured').dataset.focus=edition.focus;
  $('featured-week').textContent='Week of '+new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(edition.week+'T12:00:00Z'));
  $('featured-week').dateTime=edition.week;
}
function checkFeatureWeek(){
  if(catalogReady&&featureWeek()!==featuredWeek){refreshFeatured();render({persist:false});}
}
function featureSummary(p){
  const text=p.featuredSummary||p.description;
  if(text.length<=180)return text;
  const first=text.split(/(?<=[.!?])\s+/)[0];
  return first.length<=180?first:text.slice(0,177).replace(/\s+\S*$/,'')+'…';
}
function featuredCard(p){
  const title=escapeHTML(p.title),link=escapeHTML(projectLink(p));
  return `<a class="featured-card" data-featured="${escapeHTML(p.id)}" href="${link}" target="_blank" rel="noopener noreferrer" aria-label="Open ${title} in a new tab. ${escapeHTML(TYPE_LABELS[p.type])}. ${escapeHTML(DEVICE_LABELS[p.device.best])}. ${escapeHTML(p.device.note)}" style="--card-accent:${ACCENTS[p.art]||'#d9ecae'}">
    <div class="featured-art" aria-hidden="true">${renderArtwork({...p,id:'featured-'+p.id})}</div>
    <div class="featured-copy"><span class="featured-label">${escapeHTML(TYPE_LABELS[p.type])} · ${escapeHTML(p.subtype)}</span><h3>${title}</h3><p>${escapeHTML(featureSummary(p))}</p>${deviceInfo(p)}<span class="featured-action">${p.type==='games'?'Play':'Open'} ${title}<svg class="launch-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15 15 5M5 5h10v10"/></svg></span></div>
  </a>`;
}
function card(p,context){
  const kind=p.pocket==='2d'?(p.type==='games'?'2D games':p.subtype):POCKET_GROUPS[p.pocket]||p.subtype;
  const link=projectLink(p),title=escapeHTML(pocketTitle(p)),isFavorite=favorites.has(p.id),address=displayURL(link);
  const access=p.linkKind==='source'?'Source project':p.linkKind==='preview'?'Preview':p.access==='signin'?'Sign-in required':'';
  const note=p.id==='empires'?'Opens DSL. Choose Empires inside the site.':'';
  return `<article class="project-card" data-project="${escapeHTML(p.id)}" data-art="${escapeHTML(p.art)}" style="--card-accent:${ACCENTS[p.art]||'#d9ecae'}">
    <a class="card-visual" href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true">${renderArtwork(context==='dialog'?{...p,id:'dialog-'+p.id}:p)}</a>
    <div class="card-body">
      <div class="card-heading"><h2><a href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${title} in a new tab">${title}<svg class="launch-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15 15 5M5 5h10v10"/></svg></a></h2><button type="button" class="favorite-button" data-favorite="${escapeHTML(p.id)}" aria-label="${isFavorite?'Remove':'Add'} ${title} ${isFavorite?'from':'to'} favorites" aria-pressed="${isFavorite}" title="${isFavorite?'Remove favorite':'Save favorite'}">${star}</button></div>
      <div class="card-meta"><span class="card-kind">${escapeHTML(kind)}${featuredIds.has(p.id)?'<span class="featured-tag">This week</span>':''}</span><span title="${p.datePrecision==='month'?'Added in this approximate month; the exact day is not recorded.':'Added: first recorded theme build or deployment.'}"><time${p.createdAt?` datetime="${escapeHTML(p.datePrecision==='month'?p.createdAt.slice(0,7):p.createdAt)}"`:''}>${escapeHTML(formatAddedDate(p))}</time></span></div>
      <p class="card-description">${escapeHTML(p.description)}</p>
      ${launchChoices(p)}
      ${deviceInfo(p)}
      ${p.updateSummary?`<p class="card-update"><span class="update-date">Updated <time datetime="${escapeHTML(p.updatedAt)}">${escapeHTML(formatUpdatedDate(p))}</time></span>${escapeHTML(p.updateSummary)}</p>`:''}
      ${note?`<p class="card-note">${escapeHTML(note)}</p>`:''}
      ${access?`<p class="access-label">${escapeHTML(access)}</p>`:''}
      <div class="card-footer"><span class="url-label" title="${escapeHTML(link)}"><span class="url-host">${escapeHTML(address.host)}</span>${address.path?`<span class="url-path">${escapeHTML(address.path)}</span>`:''}</span><button type="button" class="copy-link" data-copy="${escapeHTML(p.id)}" aria-label="Copy ${title} link" title="Copy link">${copyIcon}</button></div>
    </div>
  </article>`;
}
const pocketLabels={racing:'Racing','3d':'3D','2d':'2D'};
const groupIcons={
  racing:'<path fill="currentColor" stroke="none" d="M3 3h6v6H3zm12 0h6v6h-6zM9 9h6v6H9zm-6 6h6v6H3zm12 0h6v6h-6z"/>',
  '3d':'<path d="m12 2 9 5v10l-9 5-9-5V7zm-9 5 9 5 9-5m-9 5v10"/>',
  '2d':'<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M5 2h2v3H5zm12 0h2v3h-2zM7 5h10v2h3v3h2v7h-3v-4h-2v5H7v-5H5v4H2v-7h2V7h3zm0 4v3h3V9zm7 0v3h3V9zM4 18h3v3H4zm13 0h3v3h-3z"/>'
};
const groupIcon=key=>`<svg class="group-icon" aria-hidden="true" viewBox="0 0 24 24">${groupIcons[key]}</svg>`;
const seriesName=p=>p.series==='atv'?'Circuit ATVs':p.title.replace(/^Pocket /,'');
const gameLabel=p=>p.id==='pocket-atv'?'ATV · 3D':seriesName(p);
const pocketTitle=p=>p.series==='atv'?'Pocket ATVs · Circuit':p.title;
function readState(){
  const params=new URLSearchParams(location.search);
  const requested=params.get('type'),device=params.get('device'),sort=params.get('sort');
  const type=Object.hasOwn(TYPE_LABELS,requested)||requested==='pocket'?requested:'all';
  const series=type==='pocket'&&RACING_SERIES.includes(params.get('series'))?params.get('series'):'';
  const group=series?'racing':type==='pocket'&&Object.hasOwn(POCKET_GROUPS,params.get('group'))?params.get('group'):'';
  return {query:params.get('q')||'',type,group,series,device:Object.hasOwn(DEVICE_LABELS,device)?device:'all',
    sort:SORTS.includes(sort)?sort:'updated',favoritesOnly:params.get('saved')==='1',
    kind:type==='games'?(params.get('kind')||''):'',ungrouped:params.get('ungrouped')==='1'};
}
function setScope(type,group='',series=''){
  // Open the entire collection from a cover, even after browsing with a desktop-only filter.
  if(type==='pocket'&&state.type!=='pocket')state.device='all';
  Object.assign(state,{type,group,series,kind:''});
  render({push:true});
  window.scrollTo({top:0,behavior:'auto'});
}
function pocketTabs(){
  const tabs=$('pocket-tabs');
  tabs.hidden=state.type!=='pocket';
  if(tabs.hidden)return;
  for(const b of tabs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(state.group===b.dataset.group));
}
function initPocket(){
  const pocket=projects.filter(p=>p.pocket);
  $('pocket-tabs').innerHTML=['',...Object.keys(POCKET_GROUPS)].map(group=>{
    const n=group?pocket.filter(p=>p.pocket===group).length:pocket.length;
    return `<button type="button" data-group="${group}" aria-label="${POCKET_GROUPS[group]||'All Pocket themes'} (${n})">${group?groupIcon(group):''}${pocketLabels[group]||'All'} <span>${n}</span></button>`;
  }).join('');
  $('pocket-tabs').addEventListener('click',e=>{
    const button=e.target.closest('[data-group]');
    if(button)setScope('pocket',button.dataset.group);
  });
  const racing=pocket.filter(p=>p.series);
  $('series').add(new Option(`All ${racing.length} series`,''));
  for(const section of RACING_SECTIONS){
    const optgroup=document.createElement('optgroup');
    optgroup.label=section.title;
    for(const slug of section.series){
      const game=racing.find(p=>p.series===slug);
      if(game)optgroup.append(new Option(seriesName(game),slug));
    }
    $('series').append(optgroup);
  }
  $('series').addEventListener('change',()=>setScope('pocket','racing',$('series').value));
  $('group-toggle').addEventListener('click',()=>{state.ungrouped=!state.ungrouped;render();});
  $('info-close').addEventListener('click',()=>$('game-info').close());
  $('game-info').addEventListener('click',e=>{if(e.target===$('game-info'))$('game-info').close();});
  $('game-info').addEventListener('close',()=>{
    const id=$('game-info').dataset.game;
    $('info-body').replaceChildren();
    if(state.type==='pocket')(document.querySelector(`[data-info="${id}"]`)||$('favorites-filter')).focus({preventScroll:true});
  });
}
function launchChoices(p){
  if(!p.starts?.length)return '';
  return `<div class="starts" role="group" aria-label="Quick starts">${p.starts.map(s=>`<a target="_blank" rel="noopener noreferrer" href="${escapeHTML(s.url)}">${escapeHTML(s.label)}<svg class="launch-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15 15 5M5 5h10v10"/></svg></a>`).join('')}</div>`;
}
function pocketTile(p){
  const name=escapeHTML(pocketTitle(p)),saved=favorites.has(p.id);
  return `<article class="pocket-tile" data-project="${p.id}">
    <a class="tile-link" href="${escapeHTML(projectLink(p))}" target="_blank" rel="noopener noreferrer" aria-label="${p.type==='games'?'Play':'Watch'} ${name} in a new tab">
      <div class="tile-art">${renderArtwork(p)}${saved?`<span class="tile-saved">${star}</span>`:''}</div>
      <span class="tile-title">${escapeHTML(gameLabel(p))}<small>${escapeHTML(p.subtitle)}</small></span>
    </a>
    <button type="button" class="game-details" aria-label="Details for ${name}" data-info="${p.id}" aria-haspopup="dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v2"/></svg>
    </button>
  </article>`;
}
function pocketShelf({group,count,sections}){
  const listing=state.view==='list'||state.series;
  const parts=sections.map(({title,games})=>`<div class="shelf-part">
    ${title&&!state.series?`<h3>${title}</h3>`:''}
    <div class="shelf-games">${games.map(p=>listing?card(p):pocketTile(p)).join('')}</div>
  </div>`).join('');
  return `<section class="pocket-shelf" data-shelf="${group}" aria-label="${POCKET_GROUPS[group]}">
    ${state.group?'':`<h2><button type="button" data-browse="${group}">${groupIcon(group)}${POCKET_GROUPS[group]} <span>${count} ›</span></button></h2>`}
    <div class="shelf-grid">${parts}</div>
  </section>`;
}
function collectionPreview(items){
  const gamesOnly=items.every(p=>p.type==='games');
  const heading=gamesOnly?'Pocket games':'Pocket collection';
  const entries=Object.keys(POCKET_GROUPS).map(key=>{
    const group=items.filter(p=>p.pocket===key);
    if(!group.length)return '';
    const label=key==='2d'&&gamesOnly?'2D games':POCKET_GROUPS[key];
    // Show the latest releases, keeping one representative from each racing section.
    const picks=key==='racing'
      ? RACING_SECTIONS.map(section=>group.find(p=>section.series.includes(p.series))).filter(Boolean)
      : group.slice(0,3);
    const stack=picks.length===3?[picks[1],picks[0],picks[2]]:picks;
    const covers=stack.map(p=>`<span>${renderArtwork({...p,id:'preview-'+p.id})}</span>`).join('');
    const example=picks.map(p=>seriesName(p)).join(', ');
    return `<button class="pocket-preview" type="button" data-browse="${key}">
      <span class="cover-stack" aria-hidden="true">${covers}</span>
      <span class="preview-copy"><strong>${label}</strong><small>${escapeHTML(example)}</small></span>
      <span class="preview-count">${group.length} ›</span>
    </button>`;
  }).join('');
  return `<section class="pocket-preview-row" aria-label="${heading}">
    <div class="preview-heading"><h2>${heading}</h2><button type="button" data-browse="">${gamesOnly?'Browse Pocket':'View all '+items.length} →</button></div>
    <div class="preview-groups">${entries}</div>
  </section>`;
}
function renderCollection(groupable){
  const el=$('collection'),pocket=state.type==='pocket';
  el.classList.toggle('is-list',state.view==='list');
  el.classList.toggle('is-pocket',pocket);
  el.classList.toggle('one-series',Boolean(state.series));
  el.classList.toggle('one-group',Boolean(state.group));
  if(pocket){
    const shelves=pocketSections(visible);
    visible=shelves.flatMap(shelf=>shelf.sections.flatMap(section=>section.games));
    el.innerHTML=shelves.map(pocketShelf).join('');
  }else if(groupable&&!state.ungrouped){
    // Keep the group in its latest release's position. Copy links still uses the complete selection.
    const top=visible.find(p=>p.pocket);
    el.innerHTML=visible.map(p=>p===top?collectionPreview(visible.filter(g=>g.pocket)):p.pocket?'':card(p)).join('');
  }else el.innerHTML=visible.map(card).join('');
}
function render({persist=true,push=false}={}){
  visible=selectProjects(projects,state,favorites);
  const pocket=state.type==='pocket',games=state.type==='games';
  const narrowed=Boolean(state.query.trim()||state.favoritesOnly||state.kind||state.series||state.device!=='all');
  const groupable=(games||state.type==='all')&&!state.query.trim()&&!state.favoritesOnly&&!state.kind&&state.sort==='updated'&&state.view==='grid'&&visible.some(p=>p.pocket);
  $('group-toggle').hidden=!groupable;
  $('group-toggle').textContent=state.ungrouped?'Group Pocket':'Show individually';
  $('featured').hidden=!featured.length||narrowed||state.type!=='all';
  $('library-main').classList.toggle('pocket-page',pocket);
  $('device-browse').hidden=pocket&&state.device==='all';
  $('intro').hidden=pocket;
  pocketTabs();
  renderCollection(groupable);
  $('view-grid').setAttribute('aria-pressed',String(state.view==='grid'));
  $('view-list').setAttribute('aria-pressed',String(state.view==='list'));
  $('favorites-filter').setAttribute('aria-pressed',String(state.favoritesOnly));
  $('favorites-count').textContent=favorites.size;
  document.querySelectorAll('[data-type]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===state.type)));
  $('sort').value=state.sort;
  $('device-filter').value=state.device;
  updateDeviceSuggestion();
  const scopedCount=pocket?projects.filter(p=>p.pocket&&(!state.group||p.pocket===state.group)).length:state.type==='all'?projects.length:projects.filter(p=>p.type===state.type).length;
  const noun=games||(pocket&&['3d','racing'].includes(state.group))?'game':'theme';
  const title=pocket?(POCKET_GROUPS[state.group]||'Pocket collection'):TYPE_LABELS[state.type]||'All themes';
  $('page-title').textContent=title;
  $('search').placeholder='Search '+(pocket?title:title.toLowerCase());
  $('results-description').textContent=`${visible.length}${narrowed?` of ${scopedCount}`:''} ${noun}${visible.length===1&&!narrowed?'':'s'}${state.favoritesOnly?' · favorites':''}${state.device==='all'?'':' · '+(state.device==='both'?'good on both':state.device+'-friendly')}`;
  $('clear-filters').hidden=!narrowed;$('copy-visible').disabled=!catalogReady||!visible.length;$('empty-state').hidden=visible.length>0;
  $('empty-state').querySelector('h2').textContent=state.favoritesOnly&&!favorites.size?'No favorites yet.':`No matches${state.type==='all'?'':' in '+title}.`;
  const otherMatches=!visible.length&&state.query.trim()?selectProjects(projects,{query:state.query}).length:0;
  $('empty-message').textContent=otherMatches?`${otherMatches} matching ${otherMatches===1?'project is':'projects are'} outside the current filters.`:state.favoritesOnly&&!favorites.size?'Star a project to save it here.':'Try another title or show all projects.';
  $('empty-reset').textContent=otherMatches?'Search all projects':'Show all projects';
  $('game-kind-slot').hidden=!games;$('game-kind').value=state.kind;
  $('series-slot').hidden=state.group!=='racing';$('series').value=state.series;
  $('collection-hint').hidden=!games;
  if(persist){save();updateURL(push);}
}
function reset(keepPocket=false){
  if(!keepPocket||state.type!=='pocket'){state.type='all';state.group='';}
  Object.assign(state,{query:'',device:'all',kind:'',series:'',favoritesOnly:false});
  $('search').value='';render();
}
function expandSearch(){
  if(state.query.trim()&&selectProjects(projects,{query:state.query}).length){
    Object.assign(state,{type:'all',group:'',series:'',device:'all',kind:'',favoritesOnly:false});render();
  }else reset();
}
function handleProjectAction(e){
  const browse=e.target.closest('[data-browse]');
  if(browse){setScope('pocket',browse.dataset.browse);$('page-title').focus({preventScroll:true});return;}
  const button=e.target.closest('[data-favorite],[data-copy],[data-info]');
  if(!button)return;
  const id=button.dataset.favorite||button.dataset.copy||button.dataset.info;
  const p=projects.find(item=>item.id===id);
  if(!p)return;
  if(button.dataset.info){
    $('game-info').dataset.game=p.id;
    $('info-heading').textContent=POCKET_GROUPS[p.pocket];
    $('info-body').innerHTML=card(p,'dialog');
    $('game-info').showModal();
    $('game-info').scrollTop=0;
    return;
  }
  if(button.dataset.copy){copy(projectLink(p),`${p.title} link copied`);return;}
  const modal=$('game-info').open;
  favorites.has(id)?favorites.delete(id):favorites.add(id);
  render();
  if(modal)$('info-body').innerHTML=card(p,'dialog');
  const next=(modal?$('info-body'):$('collection')).querySelector(`[data-favorite="${id}"]`);
  (next||$('favorites-filter')).focus({preventScroll:true});
}
async function init(){
  try{
    const response=await fetch('./projects.json');if(!response.ok)throw new Error('Could not load the catalog.');
    projects=validateCatalog(await response.json());
    refreshFeatured();
    for(const id of favorites)if(!projects.some(p=>p.id===id))favorites.delete(id);
    initPocket();
    const narrow=matchMedia('(max-width: 440px)');
    const sortLabel=()=>$('sort').options[0].textContent=narrow.matches?'Updated':'Recently updated';
    sortLabel();
    narrow.addEventListener('change',sortLabel);
    $('total-count').textContent=projects.length;
    $('other-projects-count').textContent=projects.filter(p=>p.type!=='games').length;
    document.querySelectorAll('[data-count]').forEach(el=>el.textContent=el.dataset.count==='all'?projects.length:el.dataset.count==='pocket'?projects.filter(p=>p.pocket).length:projects.filter(p=>p.type===el.dataset.count).length);
    const kinds=[...new Set(projects.filter(p=>p.type==='games').map(p=>p.subtype))].sort();
    const kindSelect=document.createElement('select');kindSelect.id='game-kind';kindSelect.className='game-kind';kindSelect.disabled=true;kindSelect.setAttribute('aria-label','Filter games by kind');kindSelect.innerHTML='<option value="">All game types</option>'+kinds.map(k=>`<option value="${escapeHTML(k)}">${escapeHTML(k)}</option>`).join('');
    $('game-kind-slot').append(kindSelect);
    if(state.type!=='games'||!kinds.includes(state.kind))state.kind='';
    kindSelect.addEventListener('change',()=>{state.kind=kindSelect.value;render();});
    $('search').value=state.query;
    $('search').addEventListener('input',()=>{state.query=$('search').value;render();});
    $('sort').addEventListener('change',()=>{state.sort=$('sort').value;render();});
    $('device-filter').addEventListener('change',()=>{state.device=$('device-filter').value;render();});
    $('suggest-device').addEventListener('click',()=>{state.device=$('suggest-device').dataset.device;render();});
    mobileDevice.addEventListener('change',updateDeviceSuggestion);
    $('type-filters').addEventListener('click',e=>{const b=e.target.closest('[data-type]');if(!b)return;setScope(b.dataset.type);});
    $('favorites-filter').addEventListener('click',()=>{state.favoritesOnly=!state.favoritesOnly;render();});
    for(const view of ['grid','list'])$(`view-${view}`).addEventListener('click',()=>{state.view=view;render();});
    $('clear-filters').addEventListener('click',()=>reset(true));$('empty-reset').addEventListener('click',expandSearch);$('explore-all').addEventListener('click',()=>reset());
    for(const id of ['collection','info-body'])$(id).addEventListener('click',handleProjectAction);
    window.addEventListener('popstate',()=>{
      if($('game-info').open)$('game-info').close();
      Object.assign(state,readState());
      if(!kinds.includes(state.kind))state.kind='';
      $('search').value=state.query;
      render({persist:false});
    });
    $('copy-visible').addEventListener('click',()=>copy(visible.map(p=>`${p.title}\n${projectLink(p)}`).join('\n\n'),`${visible.length} project ${visible.length===1?'link':'links'} copied`));
    document.addEventListener('keydown',e=>{if($('game-info').open||$('copy-dialog').open)return;if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&!$('copy-dialog').open){e.preventDefault();$('search').focus();}if(e.key==='Escape'&&document.activeElement===$('search')){state.query='';$('search').value='';render();$('search').blur();}});
    render({persist:false});catalogReady=true;setBrowseEnabled(true);
    setInterval(checkFeatureWeek,60000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkFeatureWeek();});
  }catch(error){
    catalogReady=false;setBrowseEnabled(false);
    console.error(error);$('results-description').textContent='The library could not load.';$('empty-state').hidden=false;$('empty-state').querySelector('h2').textContent='Please try again.';$('empty-message').textContent='Reload the page to fetch the project directory.';$('empty-reset').textContent='Reload directory';$('empty-reset').disabled=false;$('empty-reset').addEventListener('click',()=>location.reload());
  }
}
init();

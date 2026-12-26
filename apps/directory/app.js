import {PACKAGES,packSections,DEPTH_LABELS,depthFor,packagesFor} from './packages.js';
import {renderArtwork} from './artwork.js';
import {hasType,gameKinds,migrateFavorites,POCKET_GROUPS,RACING_SECTIONS,RACING_SERIES,pocketSections,TYPE_LABELS,DEVICE_LABELS,SORTS,selectProjects,featureEdition,featureWeek,formatAddedDate,formatUpdatedDate,projectLink,validateCatalog} from './catalog.js';
const STORE='dfe.directory.v1';
const $=id=>document.getElementById(id);
const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const star='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L3 9.6l6.2-.9z"/></svg>';
const copyIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/></svg>';
const category={games:'Game',tools:'Tool',stories:'Story','catch-up':'Catch up'};
function subject(p){
  if(p.id==='pocket-pow')return 'Ski & snowboard';
  return p.subtype==='Sports'?p.tags?.[0]||p.subtype:p.subtype;
}
function typeLabel(p){
  if(p.id==='pocket-broadcast')return 'Watch';
  if(p.type==='stories'&&p.id!=='when-ants-stare')return 'Culture';
  return [p.type,...(p.also??[])].map(type=>category[type]).join(' + ');
}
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
function setBrowseEnabled(enabled){document.querySelectorAll('.browse-controls input,.browse-controls select,.browse-controls button,#clear-filters,#empty-reset,#explore-all,#open-filters,#device-filter').forEach(control=>control.disabled=!enabled);$('copy-visible').disabled=!enabled||!visible.length;}
function save(){try{localStorage.setItem(STORE,JSON.stringify({view:state.view,favorites:[...favorites]}));}catch{}}
function updateURL(push=false){
  const url=new URL(location.href);
  url.search='';url.hash='';
  const params={pack:state.pack,depth:state.depth,type:state.type==='all'?'':state.type,group:state.group,series:state.series,q:state.query,
    device:state.device==='all'?'':state.device,sort:state.sort==='updated'?'':state.sort,
    saved:state.favoritesOnly?'1':'',kind:state.kind,ungrouped:state.ungrouped&&state.type!=='pocket'?'1':''};
  for(const [key,value] of Object.entries(params))if(value)url.searchParams.set(key,value);
  if(push&&url.href!==location.href)history.pushState(null,'',url);
  else history.replaceState(null,'',url);
}
function toast(message){
  clearTimeout(toastTimer);
  const status=$('toast');
  (document.querySelector('dialog[open]')||document.body).append(status);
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
  button.innerHTML=`${deviceIcons[recommended]}${recommended==='mobile'?'Mobile-friendly':'Desktop-friendly'}`;
  $('filter-device').innerHTML=`${deviceIcons[recommended]}Use this device (${recommended})`;
}
function refreshFeatured(){
  const edition=featureEdition(projects);
  featured=edition.projects;featuredWeek=edition.week;featuredIds=new Set(featured.map(p=>p.id));
  $('featured-projects').innerHTML=featured.map(featuredCard).join('');
  if($('weekly').open)$('weekly-cards').innerHTML=featured.map(p=>card(p,'weekly')).join('');
  $('featured-context').textContent=edition.focus==='mobile'?'Mobile-friendly finds across the library.':edition.focus==='desktop'?'Desktop-friendly finds across the library.':'New picks every Monday';
  $('featured').dataset.focus=edition.focus;
  $('featured-week').textContent='Week of '+new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(edition.week+'T12:00:00Z'));
  $('featured-week').dateTime=edition.week;
}
function checkFeatureWeek(){
  if(catalogReady&&featureWeek()!==featuredWeek){refreshFeatured();render({persist:false});}
}
function featuredCard(p){
  const title=escapeHTML(p.title),link=escapeHTML(projectLink(p));
  return `<a class="featured-card" data-category="${p.type}" data-featured="${p.id}" href="${link}" target="_blank" rel="noopener noreferrer" title="${DEVICE_LABELS[p.device.best]}. ${escapeHTML(p.device.note)}">
    <div class="featured-art">${renderArtwork({...p,id:'featured-'+p.id})}</div>
    <div class="featured-copy"><h3>${title}</h3><span>${typeLabel(p)} ${deviceIcons[p.device.best]}</span><small>${escapeHTML(p.subtitle)}</small><span class="sr-only">${DEVICE_LABELS[p.device.best]}. ${escapeHTML(p.device.note)} Opens in a new tab.</span></div>
  </a>`;
}
function card(p,context){
  const depth=depthFor(p.id);
  const topic=subject(p);
  const kind=[typeLabel(p),topic,topic===pocketLabels[p.pocket]?null:pocketLabels[p.pocket]].filter(Boolean).join(' · ');
  const memberships=packagesFor(p.id).map(pack=>`<button type="button" data-pack="${pack.id}">${packIcon(pack.id)}${escapeHTML(pack.name)}</button>`).join('');
  const link=projectLink(p),title=escapeHTML(pocketTitle(p)),isFavorite=favorites.has(p.id),address=displayURL(link);
  const access=p.linkKind==='source'?'Source project':p.linkKind==='preview'?'Preview':p.access==='signin'?'Sign-in required':'';
  const note=p.id==='empires'?'Opens DSL. Choose Empires inside the site.':'';
  return `<article class="project-card" data-project="${escapeHTML(p.id)}" data-art="${escapeHTML(p.art)}" data-category="${p.type}">
    <a class="card-visual" href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer" tabindex="-1" aria-hidden="true">${renderArtwork(typeof context==='string'?{...p,id:'dialog-'+p.id}:p)}</a>
    <div class="card-body">
      <div class="card-heading"><h2><a href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${title} in a new tab">${title}<svg class="launch-arrow" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15 15 5M5 5h10v10"/></svg></a></h2><button type="button" class="favorite-button" data-favorite="${escapeHTML(p.id)}" aria-label="${isFavorite?'Remove':'Add'} ${title} ${isFavorite?'from':'to'} favorites" aria-pressed="${isFavorite}" title="${isFavorite?'Remove favorite':'Save favorite'}">${star}</button></div>
      <div class="card-meta"><span class="card-kind">${escapeHTML(kind)}</span></div>
      ${depth||featuredIds.has(p.id)?`<div class="marks">${depth?`<span class="mark-${depth}">${depth==='deep'?'In-depth':'Early build'}</span>`:''}${featuredIds.has(p.id)?'<span class="featured-tag">This week</span>':''}</div>`:''}
      <p class="card-description">${escapeHTML(context==='weekly'&&p.featuredSummary||p.description)}</p>
      ${launchChoices(p)}
      ${deviceInfo(p)}
      <details class="card-extra" ${typeof context==='string'?'open':''}>
        <summary>Details &amp; packages${p.updatedAt?' · '+escapeHTML(formatUpdatedDate(p)):''}</summary>
        ${p.updateSummary?`<p class="card-update"><strong>Updated ${escapeHTML(formatUpdatedDate(p))}</strong><br>${escapeHTML(p.updateSummary)}</p>`:''}
        <p class="date">Added ${escapeHTML(formatAddedDate(p))}${p.also?` · Also in ${p.also.map(key=>TYPE_LABELS[key]).join(', ')}`:''}</p>
        <div class="memberships">${memberships}</div>
      </details>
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
const seriesName=p=>p.pocket==='racing'?p.title:p.series==='atv'?'Circuit ATVs':p.title.replace(/^Pocket /,'');
const gameLabel=p=>p.id==='pocket-atv'?'ATV · 3D':seriesName(p);
const pocketTitle=p=>p.series==='atv'?'Pocket ATVs · Circuit':p.title;
function readState(){
  const params=new URLSearchParams(location.search);
  const requested=params.get('type'),device=params.get('device'),sort=params.get('sort');
  const type=Object.hasOwn(TYPE_LABELS,requested)||requested==='pocket'?requested:'all';
  const series=type==='pocket'&&RACING_SERIES.includes(params.get('series'))?params.get('series'):'';
  const group=series?'racing':type==='pocket'&&Object.hasOwn(POCKET_GROUPS,params.get('group'))?params.get('group'):'';
  const pack=PACKAGES.find(item=>item.id===params.get('pack'))?.id||'';
  const depth=Object.hasOwn(DEPTH_LABELS,params.get('depth'))?params.get('depth'):'';
  return {pack,depth,query:params.get('q')||'',type,group,series,device:Object.hasOwn(DEVICE_LABELS,device)?device:'all',
    sort:SORTS.includes(sort)?sort:'updated',favoritesOnly:params.get('saved')==='1',
    kind:type==='games'?(params.get('kind')||''):'',ungrouped:params.get('ungrouped')==='1'};
}
function setScope(type,group='',series=''){
  if(!['games','all','pocket'].includes(type)&&state.depth==='deep')state.depth='';
  Object.assign(state,{type,group,series,kind:''});
  render({push:true});
  window.scrollTo({top:0,behavior:'auto'});
}
function pocketTabs(){
  const tabs=$('pocket-tabs');
  tabs.hidden=state.type!=='pocket';
  if(tabs.hidden)return;
  const countable=selectProjects(projects,{...state,group:'',series:''},favorites);
  for(const b of tabs.querySelectorAll('button')){
    const group=b.dataset.group;
    const count=countable.filter(p=>!group||p.pocket===group).length;
    b.setAttribute('aria-pressed',String(state.group===group));
    b.setAttribute('title',POCKET_GROUPS[group]||'All Pocket themes');
    b.querySelector('span').textContent=count;
  }
}
function initPocket(){
  const pocket=projects.filter(p=>p.pocket);
  $('pocket-tabs').innerHTML=['',...Object.keys(POCKET_GROUPS)].map(group=>{
    const n=group?pocket.filter(p=>p.pocket===group).length:pocket.length;
    return `<button type="button" data-group="${group}">${group?groupIcon(group):''}${pocketLabels[group]||'All'} <span>${n}</span></button>`;
  }).join('');
  $('pocket-tabs').addEventListener('click',e=>{
    const button=e.target.closest('[data-group]');
    if(button)setScope('pocket',button.dataset.group);
  });
  const racing=pocket.find(p=>p.id==='pocket-racing').starts;
  $('series').add(new Option(`All racing games`,''));
  for(const section of RACING_SECTIONS){
    const optgroup=document.createElement('optgroup');
    optgroup.label=section.title;
    for(const slug of section.series){
      const game=slug==='chaos'?{label:'Pocket Chaos'}:racing.find(p=>p.series===slug);
      if(game)optgroup.append(new Option(game.label,slug));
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
  return `<article class="pocket-tile" data-category="${p.type}" data-project="${p.id}">
    <a class="tile-link" href="${escapeHTML(projectLink(p))}" target="_blank" rel="noopener noreferrer" title="${escapeHTML(p.subtitle)}"><span class="sr-only">${p.type==='games'?'Play':'Watch'} ${name} in a new tab.</span>
      <div class="tile-art">${renderArtwork(p)}${saved?`<span class="tile-saved">${star}</span>`:''}</div>
      <span class="tile-title">${escapeHTML(gameLabel(p))}<small>${typeLabel(p)} · ${escapeHTML(subject(p))}${depthFor(p.id)?`<span>${depthFor(p.id)==='deep'?'In-depth':'Early build'}</span>`:''}</small></span>
    </a>
    <button type="button" class="game-details" aria-label="Details for ${name}" data-info="${p.id}" aria-haspopup="dialog">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v2"/></svg>
    </button>
  </article>`;
}
function pocketShelf({group,count,sections}){
  const listing=group==='racing'||state.view==='list'||state.series;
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
    const picks=group.slice(0,3);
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
  const narrowed=Boolean(state.pack||state.depth||state.query.trim()||state.favoritesOnly||state.kind||state.series||state.device!=='all');
  const groupable=!narrowed&&(games||state.type==='all')&&state.sort==='updated'&&state.view==='grid'&&visible.some(p=>p.pocket);
  $('group-toggle').hidden=!groupable;
  $('group-toggle').textContent=state.ungrouped?'Group Pocket':'Show individually';
  $('discover').hidden=!featured.length||narrowed||state.type!=='all';
  $('library-main').classList.toggle('pocket-page',pocket);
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
  renderDiscovery();
  const scopedCount=pocket?projects.filter(p=>p.pocket&&(!state.group||p.pocket===state.group)).length:state.type==='all'?projects.length:projects.filter(p=>hasType(p,state.type)).length;
  const noun=games||(pocket&&['3d','racing'].includes(state.group))?'game':'theme';
  const title=pocket?(POCKET_GROUPS[state.group]||'Pocket collection'):TYPE_LABELS[state.type]||'All themes';
  const lead=state.type==='all'&&(findPack(state.pack)?.name||DEPTH_LABELS[state.depth]);
  $('page-title').textContent=lead||title;
  $('search').placeholder=state.pack?'Search this package':state.depth?'Search these themes':pocket?'Search Pocket':state.type==='stories'?'Search stories':state.type==='catch-up'?'Search catch-ups':'Search '+title.toLowerCase();
  $('results-description').textContent=`${visible.length}${narrowed?` of ${scopedCount}`:''} ${noun}${visible.length===1&&!narrowed?'':'s'}`;
  $('clear-filters').hidden=!narrowed;$('copy-visible').disabled=!catalogReady||!visible.length;$('empty-state').hidden=visible.length>0;
  $('empty-state').querySelector('h2').textContent=state.favoritesOnly&&!favorites.size?'No favorites yet.':`No matches${state.type==='all'?'':' in '+title}.`;
  const otherMatches=!visible.length&&state.query.trim()?selectProjects(projects,{query:state.query}).length:0;
  $('empty-message').textContent=otherMatches?`${otherMatches} matching ${otherMatches===1?'project is':'projects are'} outside the current filters.`:state.favoritesOnly&&!favorites.size?'Star a project to save it here.':'Try another title or show all projects.';
  $('empty-reset').textContent=otherMatches?'Search all projects':'Show all projects';
  $('game-kind-slot').hidden=!games;$('game-kind').value=state.kind;
  $('series-slot').hidden=state.group!=='racing';$('series').value=state.series;
  $('collection-hint').hidden=!games||narrowed;
  if(persist){save();updateURL(push);}
}
function reset(keepPocket=false){
  if(!keepPocket||state.type!=='pocket'){state.type='all';state.group='';}
  Object.assign(state,{query:'',device:'all',kind:'',series:'',favoritesOnly:false,pack:'',depth:''});
  $('search').value='';render({push:true});
}
function expandSearch(){
  if(state.query.trim()&&selectProjects(projects,{query:state.query}).length){
    Object.assign(state,{type:'all',group:'',series:'',device:'all',kind:'',favoritesOnly:false,pack:'',depth:''});render();
  }else reset();
}
function handleProjectAction(e){
  const browse=e.target.closest('[data-browse]');
  if(browse){setScope('pocket',browse.dataset.browse);$('page-title').focus({preventScroll:true});return;}
  const button=e.target.closest('[data-favorite],[data-copy],[data-info]');
  if(!button)return;
  const id=button.dataset.favorite||button.dataset.copy||button.dataset.info;
  const p=visible.find(item=>item.id===id)??projects.find(item=>item.id===id);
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
  if(!state.favoritesOnly){
    // Preserve expanded notes and focus when toggling a saved theme.
    save();
    $('favorites-count').textContent=favorites.size;
    for(const b of document.querySelectorAll(`[data-favorite="${id}"]`)){
      const saved=favorites.has(id);
      b.setAttribute('aria-pressed',String(saved));
      b.title=saved?'Remove favorite':'Save favorite';
      b.setAttribute('aria-label',`${saved?'Remove':'Add'} ${pocketTitle(p)} ${saved?'from':'to'} favorites`);
    }
    const art=document.querySelector(`.pocket-tile[data-project="${id}"] .tile-art`);
    if(art){
      art.querySelector('.tile-saved')?.remove();
      if(favorites.has(id))art.insertAdjacentHTML('beforeend',`<span class="tile-saved">${star}</span>`);
    }
    return;
  }
  render();
  if(modal)$('info-body').innerHTML=card(p,'dialog');
  const next=(modal?$('info-body'):$('collection')).querySelector(`[data-favorite="${id}"]`);
  (next||$('favorites-filter')).focus({preventScroll:true});
}
const packStyles={
  motors:['#ff9271','M4 21V4m0 1c5-5 10 4 16-1v11c-6 5-11-4-16 1m5-12v10m6-8v10M4 10c5-5 10 4 16-1'],
  sports:['#69e6aa','M4 5h16v6a8 8 0 0 1-16 0zM4 8H1v2q0 5 5 5M20 8h3v2q0 5-5 5M12 19v3m-4 0h8'],
  stories:['#c9a5ff','m3 20 6-14 4 7 3-5 6 12zM6 13l3 2 2-2M18 2v4m-2-2h4'],
  forecasts:['#7dccff','M3 3v17h18M6 14l4-5 4 3 7-8m-5 0h5v5'],
  online:['#7bc4ff','M12 22a10 10 0 1 1 .1 0ZM2 12h20m-10 10c-5-5-5-15 0-20 5 5 5 15 0 20Z'],
  coop:['#9af6bc','M8 11a4 4 0 1 1 .1 0M1 21v-2a7 6 0 0 1 14 0v2m0-18a4 4 0 0 1 0 8m2 3q6 0 6 7'],
  football:['#ffbe80','M3 21Q1 1 21 3 23 23 3 21Zm4-14 10 10m-8-2 6-6m-3 0 3 3m-6 0 3 3'],
  daily:['#fbd288','M4 5h16v16H4zM3 10h18M8 3v4m8-4v4m-8 7h1m4 0h1m-6 3h1'],
  local:['#edb5ff','M6 10V5h12v5M3 10h3v4h12v-4h3v9H3zM6 19v2m12-2v2'],
  coverage:['#67d8ff','M2 5h20v14H2zM10 9l6 3-6 3z'],
  action:['#f197be','M3 15q9 9 18 0m-6-9a2 2 0 1 1 .1 0M5 11l5-4 5 4h6m-7-1-4 3 4 3-1 2'],
  flight:['#98c7ff','m2 13 8-4 2-7 2 7 8 4v3l-8-2v4l2 3H8l2-3v-4l-8 2Z'],
  squads:['#acce78','M12 2 3 6v6q2 7 9 10 7-3 9-10V6zM8 12l4-4 4 4m-8 4 4-4 4 4'],
  strategy:['#89b1ff','M6 21h12L15 8l-3-3-3 3zM12 2v5m-3-3h6M5 16h14'],
  mysteries:['#d89bf3','M5 11a7 7 0 1 1 14 0v10l-4-2-3 2-3-2-4 2ZM9 10v2m6-2v2'],
  arcade:['#ff9b86','M3 19v-7h18v7ZM7 12V8m0 0a3 3 0 1 1 .1 0M15 9h3'],
  outdoors:['#83e796','M4 20 19 5M5 19C2 7 9 4 21 3c-1 13-6 18-16 16z'],
  boston:['#e2c6a1','M3 21V9h5v12m0-14V5l7-3v19m0-10h6v10M1 21h22m-12-12v2m0 3v2'],
  cards:['#ffb676','M9 4h12v14H9zm-3 2-4 1 4 15 11-3m-4-8 2-3 2 3-2 3z'],
  guides:['#90e5d5','M12 6Q8 2 3 4v15q5-2 9 2 4-4 9-2V4q-5-2-9 2v15'],
  music:['#ed9ddd','M8 17V5l12-2v12M8 17a3 3 0 1 1-1-2m13 0a3 3 0 1 1-1-2M8 9l12-2'],
  planning:['#8fe4bc','M3 7h18v14H3zM8 7V3h8v4M3 13h18m-9-1v3'],
  people:['#ffa6b3','M12 21 3 12A6 6 0 0 1 12 4a6 6 0 0 1 9 8z'],
  reading:['#ffcf94','M5 20V4h14v16zM9 4v16m3-12h4']
};
const findPack=id=>PACKAGES.find(pack=>pack.id===id);
function packIcon(id){
  const [color,path]=packStyles[id]||packStyles.guides;
  return `<svg viewBox="0 0 24 24" aria-hidden="true" style="color:${color}"><path d="${path}"/></svg>`;
}
function packageButton(pack,style){
  const {id,name,description,ids}=pack;
  const poster=style==='poster', full=style==='option';
  return `<button type="button" class="pack-${style}" data-pack="${id}">
    ${poster?'':packIcon(id)}
    <span><strong>${escapeHTML(name)}</strong>${full?`<small>${escapeHTML(description)}</small>`:''}</span>
    <span class="pack-count">${ids.length}${poster?' themes':''}</span>
  </button>`;
}
function choosePackage(pack){
  // A package shortcut opens the entire set. The Filters dialog combines restrictions.
  Object.assign(state,{pack,type:'all',group:'',series:'',query:'',favoritesOnly:false,kind:'',device:'all',depth:''});
  $('search').value='';
  showResults();
}
function showResults(){
  render({push:true});
  $('page-title').focus({preventScroll:true});
  if($('discover').hidden)window.scrollTo(0,0);
  else $('library').scrollIntoView();
}
function initDiscovery(){
  $('package-highlights').innerHTML=PACKAGES.slice(0,4).map(pack=>packageButton(pack,'poster')).join('');
  $('package-shortcuts').innerHTML=['online','coop','local','coverage','action','flight','music','planning','reading'].map(id=>packageButton(findPack(id),'shortcut')).join('');
  $('package-groups').innerHTML=packSections.map(([name,ids])=>`<section><h3>${escapeHTML(name)}</h3><div>${ids.map(id=>packageButton(findPack(id),'option')).join('')}</div></section>`).join('');
  for(const el of document.querySelectorAll('[data-pack-total]'))el.textContent=PACKAGES.length;
  for(const pack of [...PACKAGES].sort((a,b)=>a.name.localeCompare(b.name)))$('pack-filter').add(new Option(pack.name,pack.id));
  for(const id of ['gallery','weekly','filters']){
    const dialog=$(id);
    dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());
    dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||!catalogReady)return;
    if(button.hasAttribute('data-gallery')){
      $('gallery').showModal();
      $('gallery').scrollTop=0;
    }else if(button.hasAttribute('data-pack')){
      button.closest('dialog')?.close();
      choosePackage(button.dataset.pack);
    }else if(button.dataset.depth){
      state.depth=state.depth===button.dataset.depth?'':button.dataset.depth;
      if(state.depth==='deep'&&!['all','pocket','games'].includes(state.type))Object.assign(state,{type:'all',kind:''});
      showResults();
    }else if(button.dataset.clear){
      const key=button.dataset.clear;
      state[key]=key==='device'?'all':key==='favoritesOnly'?false:'';
      showResults();
    }
  });
  $('pick-details').addEventListener('click',()=>{
    $('weekly-cards').innerHTML=featured.map(p=>card(p,'weekly')).join('');
    $('weekly').showModal();
    $('weekly').scrollTop=0;
  });
  $('weekly').addEventListener('close',()=>$('weekly-cards').replaceChildren());
  $('open-filters').addEventListener('click',()=>{
    $('device-filter').value=state.device;
    $('pack-filter').value=state.pack;
    $('depth-filter').value=state.depth;
    $('filters').showModal();
  });
  $('filter-device').addEventListener('click',()=>{$('device-filter').value=$('suggest-device').dataset.device;});
  $('filter-reset').addEventListener('click',()=>$('filter-form').reset());
  $('filter-form').addEventListener('submit',event=>{
    event.preventDefault();
    state.pack=$('pack-filter').value;
    state.depth=$('depth-filter').value;
    state.device=$('device-filter').value;
    $('filters').close();
    showResults();
  });
}
function renderDiscovery(){
  const pack=findPack(state.pack);
  const applied=[
    ['pack',pack?.name],['depth',DEPTH_LABELS[state.depth]],['device',state.device==='all'?'':$('device-filter').selectedOptions[0].text],
    ['favoritesOnly',state.favoritesOnly?'Favorites':'']
  ].filter(([key,label])=>label&&!(state.type==='all'&&(key==='pack'||key==='depth'&&!pack)));
  $('applied').innerHTML=applied.map(([key,label])=>`<button type="button" data-clear="${key}" aria-label="Remove ${escapeHTML(label)}">${key==='pack'?packIcon(pack.id):''}${escapeHTML(label)} <span aria-hidden="true">×</span></button>`).join('');
  const scope=state.depth==='deep'?'Games with substantial campaigns, progression or a wide choice of modes.':state.depth==='early'?'Explore the first playable versions, prototypes and pilots.':'';
  $('intro').textContent=pack?.description||scope;
  $('intro').hidden=!$('intro').textContent;
  $('open-filters').classList.toggle('active',Boolean(state.pack||state.depth||state.device!=='all'));
  for(const b of document.querySelectorAll('[data-depth]'))b.setAttribute('aria-pressed',String(state.depth===b.dataset.depth));
  for(const b of document.querySelectorAll('.pack-shortcut,.pack-option'))b.setAttribute('aria-pressed',String(state.pack===b.dataset.pack));
}


async function init(){
  try{
    const response=await fetch('./projects.json');if(!response.ok)throw new Error('Could not load the catalog.');
    projects=validateCatalog(await response.json());
    migrateFavorites(projects,favorites);
    for(const id of favorites)if(!projects.some(p=>p.id===id))favorites.delete(id);
    save();
    refreshFeatured();
    initPocket();
    initDiscovery();
    const narrow=matchMedia('(max-width: 440px)');
    const sortLabel=()=>$('sort').options[0].textContent=narrow.matches?'Updated':'Recently updated';
    sortLabel();
    narrow.addEventListener('change',sortLabel);
    $('total-count').textContent=projects.length;
    $('other-projects-count').textContent=projects.filter(p=>p.type!=='games').length;
    document.querySelectorAll('[data-count]').forEach(el=>el.textContent=projects.filter(p=>hasType(p,el.dataset.count)).length);
    const kinds=[...new Set(projects.filter(p=>p.type==='games').flatMap(gameKinds))].sort();
    const kindSelect=document.createElement('select');kindSelect.id='game-kind';kindSelect.className='game-kind';kindSelect.disabled=true;kindSelect.setAttribute('aria-label','Filter games by kind');kindSelect.innerHTML='<option value="">All genres</option>'+kinds.map(k=>`<option value="${escapeHTML(k)}">${escapeHTML(k)}</option>`).join('');
    $('game-kind-slot').append(kindSelect);
    if(state.type!=='games'||!kinds.includes(state.kind))state.kind='';
    kindSelect.addEventListener('change',()=>{state.kind=kindSelect.value;render();});
    $('search').value=state.query;
    $('search').addEventListener('input',()=>{state.query=$('search').value;render();window.scrollTo(0,0);});
    $('sort').addEventListener('change',()=>{state.sort=$('sort').value;render();});
    $('suggest-device').addEventListener('click',()=>{state.device=$('suggest-device').dataset.device;showResults();});
    mobileDevice.addEventListener('change',updateDeviceSuggestion);
    $('type-filters').addEventListener('click',e=>{const b=e.target.closest('[data-type]');if(!b)return;
      if(b.dataset.type==='all'&&state.type==='all'&&(state.pack||state.depth)){state.pack='';state.depth='';render({push:true});}
      if(b.dataset.type==='all'&&!$('discover').hidden){$('library').scrollIntoView();$('page-title').focus({preventScroll:true});return;}
      setScope(b.dataset.type);});
    $('favorites-filter').addEventListener('click',()=>{state.favoritesOnly=!state.favoritesOnly;showResults();});
    for(const view of ['grid','list'])$(`view-${view}`).addEventListener('click',()=>{state.view=view;render();});
    $('clear-filters').addEventListener('click',()=>{reset(true);$('library').scrollIntoView();});$('empty-reset').addEventListener('click',expandSearch);$('explore-all').addEventListener('click',()=>reset());
    for(const id of ['collection','info-body','weekly-cards'])$(id).addEventListener('click',handleProjectAction);
    window.addEventListener('popstate',()=>{
      for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
      Object.assign(state,readState());
      if(!kinds.includes(state.kind))state.kind='';
      $('search').value=state.query;
      render({persist:false});
    });
    $('copy-visible').addEventListener('click',()=>copy(visible.map(p=>`${p.title}\n${projectLink(p)}`).join('\n\n'),`${visible.length} project ${visible.length===1?'link':'links'} copied`));
    document.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]'))return;if(e.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)&&!$('copy-dialog').open){e.preventDefault();$('search').focus();}if(e.key==='Escape'&&document.activeElement===$('search')){state.query='';$('search').value='';render();$('search').blur();}});
    render({persist:false});catalogReady=true;setBrowseEnabled(true);
    if(['#library','#collection'].includes(location.hash))$(location.hash.slice(1)).scrollIntoView();
    setInterval(checkFeatureWeek,60000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkFeatureWeek();});
  }catch(error){
    catalogReady=false;setBrowseEnabled(false);
    console.error(error);$('results-description').textContent='The library could not load.';$('empty-state').hidden=false;$('empty-state').querySelector('h2').textContent='Please try again.';$('empty-message').textContent='Reload the page to fetch the project directory.';$('empty-reset').textContent='Reload directory';$('empty-reset').disabled=false;$('empty-reset').addEventListener('click',()=>location.reload());
  }
}
init();

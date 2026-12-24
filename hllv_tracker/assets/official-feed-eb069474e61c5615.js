/* Automatically collected publisher posts are not reviewed bug-status changes. */
(function(){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const safe=u=>{try{const x=new URL(u);return x.protocol==='https:'&&!x.username&&!x.password&&['steamcommunity.com','store.steampowered.com','steamstore-a.akamaihd.net','www.hellletloose.com','hellletloose.com'].includes(x.hostname)?x.href:'';}catch(_){return '';}};
 const stamp=v=>{const d=new Date(v);return v&&Number.isFinite(+d)?d.toLocaleString('en-US',{timeZone:'America/New_York',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}):'Not yet recorded';};
 let feed=null;
 const resourceKeys=['announcements','links','staff','discovery','affiliates','affiliate-content'];
 const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 const shown=v=>count(v)===null?'unrecorded':String(v);
 function coverageRow(key,at,description,state='recorded',dateLabel=''){
  const date=document.getElementById('freshness-'+key+'-date'),detail=document.getElementById('freshness-'+key+'-coverage');
  if(date){date.textContent=dateLabel||stamp(at);const row=date.closest('tr');if(row)row.dataset.coverage=state;}
  if(detail)detail.textContent=description;
 }
 function coverageUnavailable(){
  for(const key of resourceKeys)coverageRow(key,null,'Collection status could not be loaded; no new check is established.','unavailable','Unavailable');
 }
 function drawCoverage(){
  if(!feed)return;
  const success=Date.parse(feed.last_success_at),overdue=!Number.isFinite(success)||Date.now()-success>36*3600000;
  const posts=Array.isArray(feed.items)?feed.items:[];
  const latest=posts.reduce((best,p)=>Number.isFinite(Date.parse(p.published_at))&&(!best||Date.parse(p.published_at)>Date.parse(best))?p.published_at:best,null);
  const monitors=feed.source_monitors;
  const origins=monitors?' Website: '+(monitors.website?.state==='ok'?'checked '+stamp(monitors.website.last_success_at):'incomplete; last success '+stamp(monitors.website?.last_success_at))+'. Steam: '+(monitors.steam?.state==='ok'?'checked '+stamp(monitors.steam.last_success_at):'incomplete; last success '+stamp(monitors.steam?.last_success_at))+'.':'';
  coverageRow('announcements',feed.last_success_at,posts.length+' publisher posts retained.'+(latest?' Latest post: '+stamp(latest)+'.':'')+origins+(feed.state!=='ok'?' At least one collection is incomplete; previous posts retained.':overdue?' Collection is overdue.':' Automatic collection; editorial review is separate.'),feed.state!=='ok'?'partial':overdue?'overdue':'checked');
  const links=feed.link_check_coverage,checks=Object.values(feed.link_checks||{});
  const checkedAt=links?.checked_at||checks.map(x=>x.checked_at).filter(Boolean).sort().pop();
  const checked=count(links?.checked_urls)??checks.length;
  const failed=count(links?.failed_urls)??checks.filter(x=>x.source_available===false||x.http_status!==200).length;
  const excluded=Array.isArray(links?.excluded_urls)?links.excluded_urls.length:0;
  coverageRow('links',checkedAt,checked+(links?' current source URLs checked; ':' recorded link results; ')+failed+' unavailable or redirected.'+(excluded?' '+excluded+' citations excluded by the source allowlist.':'')+(links?' Accessibility only.':' Full resource coverage was not recorded by this older collection.'),failed||excluded||!links?'partial':'checked');
  const monitor=feed.response_monitor;
  if(monitor){
   coverageRow('staff',monitor.last_attempt_at,shown(monitor.threads_complete)+' / '+shown(monitor.threads_total)+' tracked threads fully checked; '+shown(monitor.verified_responses_retained)+' staff replies retained.'+(monitor.state!=='complete'&&monitor.last_complete_at?' Last full pass: '+stamp(monitor.last_complete_at)+'.':''),monitor.state==='complete'?'checked':monitor.state==='no_monitored_threads'?'recorded':'partial');
   const discovery=monitor.discovery;
   if(discovery)coverageRow('discovery',discovery.last_attempt_at,shown(discovery.threads_complete_this_run)+' / '+shown(discovery.threads_attempted_this_run)+' attempted threads fully checked; '+shown(discovery.not_fully_scanned_this_run)+' eligible threads not fully checked this pass. Selected listing pages and rotating discoveries only.',discovery.state==='window_checked'?'checked':'partial');
   else coverageRow('discovery',null,'No bounded discovery coverage is recorded.','unavailable');
   const affiliates=monitor.affiliate_monitor;
   if(affiliates){
    const channels=Array.isArray(affiliates.channels)?affiliates.channels:[];
    coverageRow('affiliates',affiliates.last_attempt_at,shown(affiliates.directory_verified_count)+' / '+channels.length+' configured channels confirmed in the publisher directory. Relationship check only.',affiliates.directory_verified_count===channels.length&&channels.length?'checked':'partial');
    coverageRow('affiliate-content',null,affiliates.content_collection_enabled?'Channel-content coverage is not supplied by this feed.':'Not connected. Videos, comments and replies are not collected.','unavailable',affiliates.content_collection_enabled?'Not recorded':'Never collected');
   }else{
    coverageRow('affiliates',null,'No affiliate directory check is recorded.','unavailable');
    coverageRow('affiliate-content',null,'No channel-content collection is recorded.','unavailable','Not recorded');
   }
  }else for(const key of ['staff','discovery','affiliates','affiliate-content'])coverageRow(key,null,'No collection coverage is recorded.','unavailable');
 }
 function draw(){
  drawCoverage();
  window.HLLVResponses?.render(feed?.response_monitor);
  window.HLLVFeatures?.receiveFeed(feed);
  window.HLLVCatchUp?.receiveFeed(feed);
  const status=document.getElementById('sourceSyncStatus'),list=document.getElementById('officialSourceList');if(!status||!list||!feed)return;
  const success=Date.parse(feed.last_success_at),old=!Number.isFinite(success)||Date.now()-success>36*3600000;
  status.textContent=(old?'Source collection is overdue. ':'')+'Last successful collection: '+stamp(feed.last_success_at)+'. '+(feed.state!=='ok'?'Some sources could not be checked; previous material is retained. ':'')+'Collected automatically—not a fresh review of bug or feature statuses.';
  status.dataset.stale=String(old||feed.state!=='ok');
  const header=document.getElementById('sourceHeaderStatus');if(header)header.textContent=(feed.state!=='ok'?'Source check incomplete · ':old?'Source check overdue · ':'Announcements checked · ')+stamp(feed.last_success_at);
  const posts=HLLVDates.sorted(feed.items||[],'published_at',HLLVDates.direction('announcements'));
  const entries=posts.slice(0,20).map(p=>'<details class="feed-entry"><summary><time datetime="'+esc(p.published_at)+'">'+esc(stamp(p.published_at))+'</time><strong>'+esc(p.title)+'</strong><span>'+esc(p.category)+' · '+(p.source_type==='official_publisher_article'?'Publisher website · ':'Steam · ')+'Auto-collected</span></summary><div>'+(p.excerpt?'<p class="feed-excerpt">Publisher opening: “'+esc(p.excerpt)+'”</p>':'')+'<p>Follow the official source for full notes. This entry does not confirm that a fix shipped or worked.</p>'+(safe(p.url)?'<a href="'+esc(safe(p.url))+'" target="_blank" rel="noopener noreferrer">Read official announcement ↗</a>':'<span>Source link unavailable</span>')+(window.HLLVFeatures?.feedLinks(p)||'')+'</div></details>');
  list.innerHTML=HLLVDates.control('announcements','Announcement date order')+(entries.length?entries.slice(0,3).join('')+(entries.length>3?'<details class="feed-more"><summary>More official announcements ('+(entries.length-3)+')</summary>'+entries.slice(3).join('')+'</details>':''):'<p>No source collection is available yet. The reviewed patch summaries below are still available.</p>');
 }
 function decorate(){
  if(!feed)return;const root=document.getElementById('sources');if(!root)return;
  for(const row of root.querySelectorAll('.evidence-source')){
   const url=row.querySelector('.evidence-open')?.href,check=feed.link_checks?.[url];if(!check||row.querySelector('.nightly-link-check'))continue;
   const p=document.createElement('p');p.className='nightly-link-check';p.textContent='Source link checked: '+stamp(check.checked_at)+' · '+(check.source_available===false?(check.destination_state==='redirected_away_from_cited_thread'?'redirected away from the cited discussion':check.http_status&&check.http_status!==200?'HTTP '+check.http_status:'source unavailable'):check.http_status===200?'reachable':check.http_status?'HTTP '+check.http_status:'unavailable')+'. Accessibility only; claim verification is separate.';row.appendChild(p);
  }
  const id=location.hash.slice(1);const candidates=(feed.items||[]).filter(x=>(x.candidate_issue_ids||[]).includes(id));
  if(candidates.length&&!root.querySelector('.feed-candidates')){const box=document.createElement('aside');box.className='feed-candidates';box.innerHTML='<strong>Recent official posts that may be relevant</strong><p>Automatic wording matches, not reviewed evidence for this issue.</p>'+HLLVDates.sorted(candidates,'published_at').slice(0,3).filter(p=>safe(p.url)).map(p=>'<p><a href="'+esc(safe(p.url))+'" target="_blank" rel="noopener noreferrer">'+esc(p.title)+'</a> · '+esc(stamp(p.published_at))+'</p>').join('');root.appendChild(box);}
 }
 async function load(){try{const r=await fetch('./official-feed.json',{cache:'no-store'});if(!r.ok)throw Error('Feed unavailable');const d=await r.json();if(d.schema_version!==1||!Array.isArray(d.items))throw Error('Invalid feed');feed=d;draw();decorate();}catch(_){coverageUnavailable();window.HLLVFeatures?.receiveFeed(null);window.HLLVCatchUp?.receiveFeed(null);window.HLLVResponses?.unavailable();const n=document.getElementById('sourceSyncStatus');if(n)n.textContent='Automatic source collection could not be loaded. The reviewed patch summaries remain available.';const h=document.getElementById('sourceHeaderStatus');if(h)h.textContent='Source check unavailable';}}
 document.addEventListener('hllv-features-ready',()=>{if(feed)draw();});
 document.addEventListener('hllv-date-order',e=>{if(e.detail==='announcements')draw();});
 document.addEventListener('DOMContentLoaded',()=>{load();const dossier=document.getElementById('dossier');if(dossier)new MutationObserver(decorate).observe(dossier,{childList:true,subtree:true});});
})();

'use strict';
const L=makeLab(DB), $=id=>document.getElementById(id), root=$('main'), modal=$('dialog');
const KEY='dfe-duelist-lab-v1', people=DB.people, byId=id=>L.people.get(+id);
const lookup=name=>L.names.get(name.toLowerCase());
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const pct=p=>p==null?'—':Math.round(p*100)+'%';
const fmt=t=>new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const stamp=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
const label=(r)=>r.win===null?'In progress':r.win?'Cleared':'Lost';
const safe=(s)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
const match=(s,q)=>safe(s).includes(safe(q));
const option=(value,title,ch)=>`<option value="${esc(value)}" ${String(value)===String(ch)?'selected':''}>${esc(title)}</option>`;
const btn=(action,label,v='',c='')=>`<button type="button" class="${c}" data-act="${action}" data-v="${esc(v)}">${esc(label)}</button>`;
const seg=(a,items,val)=>`<div class="seg">${items.map(([v,s])=>`<button type="button" data-act="${a}" data-v="${v}" aria-pressed="${v===val}">${s}</button>`).join('')}</div>`;
const field=(name,body)=>`<label class="field">${name}${body}</label>`;
const ext=(url,txt)=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(txt)} ↗</a>`;
const bar=(p)=>`<div class="meter"><i style="width:${100*p}%"></i></div>`;
const pickers=(v,all=false)=>(all?option(-1,'All duelists',v):'')+people.map(p=>option(p.id,p.name,v)).join('');
const sorted=rr=>rr.slice().sort(L.asc).reverse();
let rows=[],demo=false,readonly=false,raw='',page='duelists',who=0,kit=0,mode='solo',scope=-1,show='all',cardField='picks',limit=24,selectedRun='',lastToast,importSet,draft,priorFocus;
const liveRows=()=>demo?examples:rows;
const selected=()=>liveRows().filter(r=>r.mode===mode&&(scope<0||r.who===scope));
function tell(s){$('toast').textContent=s;clearTimeout(lastToast);lastToast=setTimeout(()=>$('toast').textContent='',3600)}
function read(){
  try{raw=localStorage.getItem(KEY)||'';rows=raw?JSON.parse(raw).map(L.validate):[]}
  catch{readonly=true}
  if(rows.length){let last=sorted(rows)[0];who=last.who;mode=last.mode;kit=last.kit??0}
}
function commit(next,msg){
  if(demo||readonly)throw Error('Switch to your own writable history first.');
  if((localStorage.getItem(KEY)||'')!==raw)throw Error('Your history changed in another tab. Reload this page before saving.');
  const validated=next.map(L.validate),data=JSON.stringify(validated);
  try{localStorage.setItem(KEY,data)}catch{throw Error('Unable to save. Check browser storage or export your history first.')}
  rows=validated;raw=data;modal.close();render();tell(msg);
}
function panel(title,html){
  $('panel').innerHTML=`<div class="split"><h2 id="title">${esc(title)}</h2>${btn('close','×','','close')}</div><div class="stack">${html}<div class="error" role="alert" id="error"></div></div>`;
  $('panel').querySelector('.close').setAttribute('aria-label','Close');
  if(!modal.open){priorFocus=document.activeElement;modal.showModal()}
  modal.scrollTop=0;
}
modal.addEventListener('close',()=>priorFocus?.focus());
function warn(e){if(modal.open){$('error').textContent=e.message;$('error').scrollIntoView({block:'nearest'})}else tell(e.message)}
function view(v){
  if(location.hash==='#'+v){render();scrollTo(0,0)}
  else location.hash=v;
}
function showPerson(n,k=0){who=n;kit=k;selectedRun='';view('duelists')}
function makeExamples(){
  // Explicitly fictional rows. Never mixed with or written to a user's data.
  const sample=[],pattern=[0,1,0,2,0,3,1,0,0,2,0,1,0,3,0,0,1,0,2,0,0,0,1,0];
  for(let i=0;i<pattern.length;i++){
    const id=pattern[i],k=i%5===2?1:0, start=Date.UTC(2026,10,i+1,16),wins=[3,5,9,4,2,9,1,6,9,7,4,5,9,2,9,8,9,3,7,9,9,5,7,9][i];
    sample.push({id:'example-'+i,who:id,kit:k,start,end:start+1800000,win:wins===9,wins,mode:'solo',length:9,level:0,loop:0,
      note:'Fictional example for exploring the charts.',timeline:[],deck:[],source:'example',lock:null,
      picks:[byId(id).kits[k].cards[0],i%2?'Monster Reborn':'Mystical Space Typhoon',wins===9?'Mirror Force':'Trap Hole']});
  }
  return sample;
}
const examples=makeExamples();
const colors=[['#d4b4ff','#523682'],['#a1d2ff','#244f79'],['#ffb49a','#713e48'],['#80e5cb','#205657'],['#ffe097','#685636']];
function color(n){const [c,t]=colors[n%colors.length];return `--c:${c};--t:${t}`}
function emblem(n){
  const glyph=[
    'M22 58L49 12 75 58 47 50Z M26 69Q49 43 74 69Q50 96 26 69ZM50 60V78M16 62Q8 71 21 79M83 48L83 28M73 38H93',
    'M17 72 31 42 55 28 49 12 81 29 69 34 86 54 72 53 69 67 54 49 40 49 31 68 56 83 39 84Z M60 38L67 41 64 44ZM20 47L16 29 37 24',
    'M18 37L38 44 50 14 62 44 83 37 74 62 50 83 26 62ZM29 54L42 59 38 64ZM71 54L58 59 62 64ZM43 72L50 65 57 72',
    'M49 81 34 56 15 47 11 21 31 38 46 40 50 16 54 40 69 38 89 21 85 47 66 56 51 81ZM21 61L40 74M79 61L60 74',
    'M50 10 70 44 50 84 30 44ZM16 71L50 20 84 71ZM15 33H85L50 89Z'
  ][n%5];
  return `<svg aria-hidden="true" viewBox="0 0 100 100" fill="none" stroke="currentColor"><circle cx="50" cy="50" r="46" opacity=".38"/><circle cx="50" cy="50" r="41" stroke-dasharray="1 4" stroke-width="4" opacity=".71"/><path d="${glyph}" stroke-width="2.1" stroke-linejoin="round" fill="currentColor" fill-opacity=".11"/><path d="M11 72v12m-6-6h12M79 10v10m-5-5h10" stroke-width="1.5"/></svg>`;
}
const seal=`<svg class="seal" aria-hidden="true" viewBox="-200 -200 400 400" fill="none" stroke="#e7c88e" stroke-width=".6"><circle r="185"/><circle r="164"/><circle r="178" stroke-width="5" stroke-dasharray="1 4.6"/><circle r="149" stroke-dasharray="2 5"/>${Array.from({length:12},(_,i)=>`<g transform="rotate(${i*30})"><path d="M0-195 8-175 0-156-8-175ZM0-156 80-139 -80-139Z"/><circle cy="-175" r="3"/></g>`).join('')}<path d="M0-150 130 75H-130ZM0 150 130-75H-130Z" /></svg>`;
function hero(p){
  const load=p.kits[kit],cards=load.cards.length?load.cards:[load.title];
  return `<section class="hero"><div class="kit"><span class="eyebrow">Yu-Gi-Oh! Rogue Duelist · ${String(people.indexOf(p)+1).padStart(2,'0')} / 36</span>
    <h1>${esc(p.name)}</h1>
    <div class="row">${seg('kit',[[0,'Main'],[1,'Alternate']],kit)}<b>${esc(load.title)}</b></div>
    <p>Starting relic · <strong class="amber">${esc(load.relic)}</strong></p>
    <small>${kit?'Alternate unlock · Clear LVL 2 or LVL −1 with this duelist.':esc(p.unlock)}</small>
    <div class="row">${btn('new','＋ Pick '+p.name,p.id,'gold')}${btn('next','Next duelist →','','text')}</div></div>
    <div class="fan">${seal}${cards.map((name,i)=>{
      const f=i-(cards.length-1)/2,c=lookup(name);
      const a=p.id===0?[0,4,2,1][i]:p.id===1?[1,4,1][i]:(p.id+i)%5;
      return `<button class="tile" style="${color(a)};--r:${f*10}deg;--y:${Math.abs(f)*12}px;${cards.length===4?'width:27%;max-width:155px;margin-inline:-2%':''}" data-act="${c?'card':'new'}" data-v="${esc(c?name:p.id)}"><span>${c?c[1].includes('Monster')?'MONSTER':c[1].split(' ')[0].toUpperCase():'LOADOUT'}</span>${emblem(a)}<strong>${esc(name)}</strong></button>`
    }).join('')}</div></section>`;
}
function graph(pts,stat){
  let shown=pts.slice(-24),active=shown.find(t=>t.r.id===selectedRun)||shown.at(-1);
  if(!shown.length)return `<div class="blank"><h3>No ${mode} picks for ${esc(byId(who).name)}</h3><p>Pick this duelist to start a record, or import your game backup.</p>${btn('data','Import runs')}</div>`;
  const w=innerWidth<600?Math.max(268,Math.round(innerWidth*.93-38)):660,h=221,x=i=>38+(w-58)*((i+.5)/(shown.length+1)),y=p=>176-145*p;
  const line=shown.map((t,i)=>t.p==null?'':`${i===0||shown[i-1].p==null?'M':'L'}${x(i)} ${y(t.p)}`).join(' ');
  const next=stat.next.p,a=shown.at(-1),ni=shown.length;
  return `<div class="legend"><span class="amber"><i class="swatch"></i>Clear estimate</span><span class="mint"><i class="swatch"></i>Clear</span><span class="rose"><i class="swatch"></i>Loss</span></div>
    <svg class="chart" viewBox="0 0 ${w} ${h}" role="group" aria-label="Clear projection before each pick with results shown at 100 or 0 percent">
    ${[0,.25,.5,.75,1].map(p=>`<path d="M39 ${y(p)}H${w-6}" stroke="#3b4256" stroke-dasharray="3 4"/><text x="32" y="${y(p)+4}" text-anchor="end">${pct(p)}</text>`).join('')}
    <path d="M${x(shown.indexOf(active))} 20V187" stroke="#515e78" stroke-width="14" opacity=".44"/>
    ${line?`<path d="${line}" stroke="#f8cf88" fill="none" stroke-width="2.5"/>`:''}
    ${shown.map((t,i)=>`<g class="point" tabindex="0" role="button" aria-label="Pick ${t.i}, ${label(t.r)}, estimate ${pct(t.p)}" data-act="inspect" data-v="${esc(t.r.id)}">
      ${L.done(t.r)?`<circle cx="${x(i)}" cy="${y(+t.r.win)}" r="4" fill="${t.r.win?'#72e1c1':'#ff9c95'}"/>`:`<text x="${x(i)}" y="17" text-anchor="middle">…</text>`}
      ${t.p===null?'':`<circle cx="${x(i)}" cy="${y(t.p)}" r="3.3" fill="#f8cf88"/>`}
      ${i%Math.ceil(ni/(w<400?5:9))===0?`<text x="${x(i)}" y="204" text-anchor="middle">${t.i}</text>`:''}
      <rect x="${x(i)-(w-58)/(ni+1)/2}" y="8" height="202" width="${(w-58)/(ni+1)}" fill="transparent"/></g>`).join('')}
    ${next!=null?`${a.p!=null?`<path d="M${x(ni-1)} ${y(a.p)} L${x(ni)} ${y(next)}" fill="none" stroke="#f8cf88" stroke-dasharray="5 4" stroke-width="2"/>`:''}<path transform="translate(${x(ni)} ${y(next)})" d="M0-6 6 0 0 6-6 0Z" fill="#f8cf88"/>`:''}
    <text x="${x(ni)}" y="204" text-anchor="middle">Next</text></svg>
    <div class="viznote"><div class="line"><b>Pick ${active.i} · ${fmt(active.r.start)}</b>${btn('detail',label(active.r)+' ↗',active.r.id,'text')}</div>
    ${active.p==null?'No previous result to estimate from.':`${active.live?'Saved before play':'Historical replay'} · ${pct(active.p)} from ${active.n} earlier result${active.n===1?'':'s'}`} · ${active.r.wins}/${active.r.length} wins</div>`;
}
function ranks(){
  const all=liveRows().filter(r=>r.mode===mode&&L.first(r));
  const counts=people.map(p=>[p,all.filter(r=>r.who===p.id)]).filter(e=>e[1].length).sort((a,b)=>b[1].length-a[1].length);
  return `<section class="box stack-sm"><div class="line"><h2>Pick share</h2><small>${all.length} ${mode} runs</small></div><div>${counts.slice(0,8).map(([p,rs])=>`<button class="bar" data-act="person" data-v="${p.id}" aria-pressed="${who===p.id}"><b>${esc(p.name)}</b><span>${rs.length} · ${pct(rs.length/all.length)}</span>${bar(rs.length/all.length)}</button>`).join('')}</div>${btn('roster','All 36 duelists ↓','','text')}</section>`;
}
function patterns(stats){
  const standard=stats.closed.filter(r=>r.length===9);
  const numbers=Array.from({length:9},(_,i)=>standard.filter(r=>r.wins>i).length);
  const logged=L.cardStats(stats.picks,'picks'),decks=L.cardStats(stats.picks,'deck');
  const available=logged.length?logged:decks;
  const field=logged.length?'picks':'deck';
  const nextTen=stats.recent>=5?(10*stats.used/stats.recent).toFixed(1):null;
  return `<div class="columns">
    <section class="box stack-sm">
    <div class="line"><h2>How far you get</h2><small>${standard.length} finished nine-duel runs</small></div>
    ${standard.length?`<div class="survive">${numbers.map((n,i)=>`<button data-act="stage" data-v="${i+1}" aria-label="Duel ${i+1}, cleared in ${n} of ${standard.length} runs">
      <span>${n}</span><i><b style="height:${100*n/standard.length}%"></b></i><span>${i+1}</span></button>`).join('')}</div>
    <small>Runs that made it past each duel. Gold marks the bosses. Select a duel to see where your losses came from.</small>`:'<p>Finish a nine-duel run to see how many attempts survive each opponent.</p>'}
    <div class="subline"><span class="eyebrow">Next 10 picks</span><p>${nextTen?`At your recent pace, expect <strong class="amber">${nextTen} picks</strong> for ${esc(byId(who).name)} in 10 ${mode} starts. You chose this character ${stats.used} times in your last ${stats.recent}.`:'Log five starts in this mode to project your pick frequency.'}</p></div>
    </section>
    <section class="box stack-sm"><h2>${logged.length?'Most picked cards':'Final deck cards'}</h2>
    ${available.length?`<p class="note">First loops with each card · ${esc(byId(who).name)}</p><div>${available.slice(0,5).map(c=>`<button class="pickRow" data-act="card" data-v="${esc(c.name)}"><span>${esc(c.name)}</span><span class="mint">${c.runs}</span></button>`).join('')}</div>`:'<p>Record card choices during a run or import a final deck to see your most frequent cards here.</p>'}
    ${btn('whoCards','Character card history →',field,'text')}</section></div>`
}
function stage(n){
  const finished=L.summarize(liveRows(),who,mode).closed.filter(r=>r.length===9);
  const past=finished.filter(r=>r.wins>=n).length;
  const losses=sorted(finished.filter(r=>r.wins===n-1&&!r.win));
  panel(`Duel ${n}${n%3===0?' · Boss':''}`,`<div><h3>${esc(byId(who).name)} · ${mode}</h3>
    <p>${past+losses.length} reached this duel. ${past} won and ${losses.length} lost.</p></div>
    ${losses.length?`<div><span class="eyebrow">Runs that ended here</span>${losses.slice(0,40).map(r=>`<div class="line subline"><span>${esc(r.timeline.find(t=>!t.won)?.vs||'Opponent unrecorded')}</span>${btn('detail',fmt(r.start)+' →',r.id,'text')}</div>`).join('')}</div>`:''}`);
}
function overview(){
  const stats=L.summarize(liveRows(),who,mode),pts=L.series(liveRows(),who,mode);
  const live=L.score(pts,true),replay=L.score(pts,false),p=byId(who);
  const pending=sorted(stats.picks.filter(r=>!L.done(r)));
  const kpi=(name,value,sub,c='')=>`<div class="kpi"><label>${name}</label><b class="${c}">${value}</b><small>${sub}</small></div>`;
  const kpis=`<section class="kpis">${kpi('Character picks',stats.picks.length,`of ${stats.total} ${mode} starts`)}${kpi('Pick share',pct(stats.share),`${stats.used} of last ${stats.recent} picks`)}${kpi('Clear rate',pct(stats.rate),`${stats.next.w} of ${stats.next.n} finished`,'mint')}${kpi('Next clear',pct(stats.next.p),stats.next.n?stats.next.n<10?'Small sample · first loop':'First loop estimate':'Needs a finished run','amber')}</section>`;
  const history=`<div class="columns"><section class="box stack-sm"><div class="line"><h2>Projection history</h2>${btn('history','See runs →',who,'text')}</div>
    <small>First loop · ${esc(p.name)} · ${pts.length>24?'Last 24 picks':'By pick number'}</small>
    <div id="plot" class="stack-sm">${graph(pts,stats)}</div>
    <details><summary>How did the projections do?</summary><div class="stack-sm">
    <p>Saved forecasts · ${live.n} scored${live.n?' · '+live.brier.toFixed(3)+' Brier score':''}</p>
    <p>Replays · ${replay.n} scored${replay.n?' · '+replay.brier.toFixed(3)+' Brier score':''}</p><small>Lower is better. Always calling 50% scores 0.250. A replay uses only results known before that pick, but is calculated afterward.</small><a href="#sources">Read the method →</a></div></details>
    </section>${ranks()}</div>`;
  return `${hero(p)}${pending.length?`<div class="box stack-sm"><h2>Continue a run</h2>${pending.map(runRow).join('')}</div>`:''}
    ${stats.total?kpis+history+(stats.picks.length?patterns(stats):''):`<section class="welcome"><div><h2>Build your ${mode} history</h2><p>Import a save or log your first run to see pick rates, cards and clear projections.</p><small>Your data stays in this browser.</small></div><div class="actions">${btn('data','Import save','','gold')}${btn('demo','Try sample runs')}</div></section>`}
    <section class="box stack" id="roster"><div class="line"><h2>Duelist roster</h2><input type="search" id="find" placeholder="Duelist, relic or starter card" aria-label="Search duelists, relics or starter cards"></div><div class="list" id="results">${roster('')}</div></section>`;
}
function roster(q){
  const rr=liveRows().filter(r=>r.mode===mode&&L.first(r));
  return people.filter(p=>match([p.name,...p.kits.flatMap(k=>[k.relic,k.title,...k.cards])].join(' '),q)).map((p)=>{
    const n=rr.filter(r=>r.who===p.id).length,alt=q&&!match(p.name+' '+Object.values(p.kits[0]).join(' '),q)?1:0;
    return `<button class="person" data-act="person" data-v="${p.id}" data-k="${alt}" aria-pressed="${p.id===who}"><span class="gem" style="${color(p.id)}">${p.name.split(' ').slice(0,2).map(v=>v[0]).join('')}</span><span><b>${esc(p.name)}</b><small>${esc(p.kits[alt].title)}</small></span><span class="end">${n||'—'}<small>picks</small></span></button>`
  }).join('')||'<p>No matching duelists.</p>';
}
function runRow(r){
  const p=byId(r.who), len=Math.min(r.length,18);
  return `<button class="history" data-act="detail" data-v="${esc(r.id)}"><span>${esc(p.name)}<small>${fmt(r.start)} · ${r.level==null?'LVL ?':'LVL '+r.level}${r.easy?' · Easy':''}${r.loop?' · Loop '+(r.loop+1):''}</small></span>
    <span class="steps" aria-hidden="true">${Array.from({length:len},(_,i)=>`<i class="${i<r.wins?'won':i===r.wins&&r.win===false?'lost':''}"></i>`).join('')}</span>
    <span class="${!L.done(r)?'amber':r.win?'mint':'rose'}">${label(r)}<small>${r.wins}/${r.length} wins</small></span><span>›</span></button>`;
}
function history(){
  const results=sorted(selected()).filter(r=>show==='all'||show==='open'&&!L.done(r)||show==='cleared'&&r.win||show==='lost'&&r.win===false);
  return `<section class="box stack"><div class="line"><div><h2>Run history</h2><small>${results.length} entries · Includes repeat loops</small></div>
    <select id="status" aria-label="Filter by result">${[['all','All results'],['open','In progress'],['cleared','Cleared'],['lost','Lost']].map(v=>option(...v,show)).join('')}</select></div>
    ${results.length?`<div>${results.slice(0,limit).map(runRow).join('')}</div>${results.length>limit?btn('more','Show more runs'):''}`:`<div class="blank"><h3>No runs in this view</h3><p>Check your filters or add a run.</p>${btn('data','Import a save')}</div>`}</section>`;
}
function cardTable(query){
  const filtered=L.cardStats(selected().filter(L.first),cardField).filter(c=>match(c.name,query));
  if(!filtered.length)return `<div class="blank"><h3>${query?'No matching cards':cardField==='deck'?'No final decks here yet':'No logged picks here yet'}</h3>
    <p>${query?'Try a shorter name.':cardField==='deck'?'Import a game backup to see which cards made your final decks.':'Log individual card picks in a run. Imported saves show the final deck separately.'}</p>${!query?btn('field',cardField==='deck'?'See logged picks':'See final decks',cardField==='deck'?'picks':'deck'):''}</div>`;
  return `<table class="cards-table"><thead><tr><th>Card</th><th>Runs</th><th>Copies</th><th>Clears</th></tr></thead><tbody>${filtered.slice(0,limit).map(c=>`<tr><td>${btn('card',c.name,c.name,'text')}${bar(c.runs/filtered[0].runs)}</td><td>${c.runs}</td><td>${c.copies}</td><td>${c.finished?c.wins+'/'+c.finished:'—'}</td></tr>`).join('')}</tbody></table>${filtered.length>limit?btn('more','Show more cards'):''}`
}
function cardView(){
  return `<section class="box stack"><div class="line"><h2>Card history</h2>${seg('field',[['picks','Logged picks'],['deck','Final decks']],cardField)}</div>
    <p>${cardField==='picks'?'Cards you logged during a run, including picks you later dropped.':'Cards in your last saved deck for each first loop. An appearance does not tell us when the card was taken.'} Each run counts once per card. Copies count repeats.</p>
    <input type="search" id="cardfilter" aria-label="Filter card history" placeholder="Filter card history"><div id="cardtable">${cardTable('')}</div></section>
    <section class="box stack-sm"><h2>Card finder</h2><p>Look up any of ${L.names.size.toLocaleString('en-US')} names in the game data and see who starts with it.</p>
    <input type="search" id="browse" aria-label="Search card catalog" placeholder="Try Dark Magician"><div class="results" id="matches">${matches('Dark Magician','card')}</div></section>`
}
function matches(q,act){
  if(!q.trim())return '';
  const results=[...L.names.values()].filter(c=>match(c[0],q)).sort((a,b)=>Number(!safe(a[0]).startsWith(safe(q)))-Number(!safe(b[0]).startsWith(safe(q)))||a[0].localeCompare(b[0]));
  return results.slice(0,24).map(c=>`<button type="button" data-act="${act}" data-v="${esc(c[0])}">${act==='add'?'＋ ':''}${esc(c[0])}<small>${esc(c[1])}${c[2]?' · '+esc(c[2]):''}</small></button>`).join('')||`<small>${act==='add'?'No match. Use the + button to add your own name.':'No matching cards.'}</small>`
}
function chips(names,action='card'){
  const counts=new Map();
  for(const n of names)counts.set(n,(counts.get(n)||0)+1);
  return `<div class="tags">${[...counts].map(([n,v])=>btn(action,n+(v>1?' ×'+v:''),n)).join('')}</div>`;
}
function cardInfo(name,back){
  const c=lookup(name),starts=people.flatMap(p=>p.kits.flatMap((k,i)=>k.cards.some(n=>n.toLowerCase()===name.toLowerCase())?[[p,i]]:[]));
  const rr=liveRows().filter(r=>r.mode===mode&&L.first(r)&&(r.picks.includes(name)||r.deck.includes(name)));
  const pick=rr.filter(r=>r.picks.includes(name)),deck=rr.filter(r=>r.deck.includes(name));
  const breakdown=people.map(p=>[p,rr.filter(r=>r.who===p.id)]).filter(x=>x[1].length).sort((a,b)=>b[1].length-a[1].length);
  panel(name,`${c?`<div class="row"><span class="pill">${esc(c[1])}</span>${c[2]?`<span class="pill">${esc(c[2])}</span><span>LVL ${c[3]} · ATK ${c[4]<0?'?':c[4]} / DEF ${c[5]<0?'?':c[5]}</span>`:''}</div>`:'<small>Outside the bundled card list</small>'}
  <div class="stack-sm"><h3>Starting loadouts</h3><div class="tags">${starts.map(([p,k])=>btn('fromKit',p.name+' · '+p.kits[k].title,p.id+'|'+k)).join('')||'<small>Not a listed starter.</small>'}</div></div>
  <div class="stack-sm"><h3>All ${mode} duelists · First loop</h3><p>Logged in ${pick.length} runs · In ${deck.length} final decks</p>
  ${breakdown.map(([p,rs])=>`<div class="line">${btn('history',p.name,p.id,'text')}<small>${rs.length} runs · ${pct(L.clearRate(rs.filter(L.done)))} clear rate</small></div>`).join('')}</div>
  ${ext('https://www.db.yugioh-card.com/yugiohdb/card_search.action?ope=1&sess=1&request_locale=en&keyword='+encodeURIComponent(name)+'&stype=1','Search the official card database')}
  ${back?btn('detail','← Return to run',back):''}`);
}
function sources(){
  const gh='https://github.com/Thronior/ygo-rogue-duelist/blob/'+DB.sha+'/';
  const cite=(p,label)=>ext(gh+p,label);
  return `<div class="grid"><section class="box stack"><h2>Where the data comes from</h2>
    <p>${ext('https://thronior.itch.io/ygo-rogue','Thronior’s Rogue Duelist')} is the game. This is an independent tracker for your own play. It has no access to your itch.io account or the game’s global stats.</p>
    <div class="stack-sm"><h3>Game reference · 22 Dec 2026 snapshot¹</h3>
    <p>36 playable duelists, two loadouts each and ${L.names.size.toLocaleString('en-US')} card names from the creator’s public code. Check the game if an update changed a loadout.</p>
    <div>${cite('content.py','Roster')} · ${cite('data/character-progression.json','Unlocks')} · ${cite('data/loadout-names.json','Loadouts')} · ${cite('data/character-signatures.json','Starters')} · ${cite('character_variants.py','Overrides')} · ${cite('data/character-variants.json','Alternates')}</div>
    <div>${cite('data/era-cards.json','Card index')} · ${cite('data/custom-cards.json','Custom cards')} · ${cite('data/card-aliases.json','Card aliases')} · ${cite('data/tuning.json','Relics')}</div>
    <small>¹ Pinned revision ${ext('https://github.com/Thronior/ygo-rogue-duelist/commit/'+DB.sha,DB.sha.slice(0,7))}. Game data shared by Thronior under ${cite('LICENSE','CC0')}. Third-party names belong to their respective owners. Symbols here are original illustrations.</small></div>
    <div class="stack-sm subline"><h3>Your records</h3>
    <p>Import a JSON save using My data. Only run summaries, card names and duel results are retained. Manual picks stay distinct from final deck copies. Some randomized cards are omitted by the game. Unrecorded loadouts stay unknown.</p>
    <div>${cite('tools/pwa/pwa.js','Web export')} · ${cite('storage.py','Run archive')} · ${cite('campaign_expansion.py','Duel timeline')}</div>
    <small>Records stay in this browser. Clearing site data can erase them. Export a JSON backup before switching devices.</small>${btn('data','My data')}</div></section>
    <section class="box stack"><h2>How to read the chart</h2>
    <div class="stack-sm"><h3>Character picks</h3><p>One start counts as one pick, even if it’s unfinished. Replay loops appear in History, but never inflate first-loop pick rates, card counts or forecasts. Solo and Tag records stay separate. After five starts in a mode, the next ten projection multiplies the character’s share of your last 20 starts (or all if fewer) by ten. It assumes your preferences stay the same.</p></div>
    <div class="stack-sm"><h3>Next clear</h3><p>For one character and mode, take the number of first-loop clears plus one and divide it by finished runs plus two. This softens extreme estimates when you’ve only played a few times. With three clears in four runs the estimate is 4 ÷ 6, or 67%.</p>
    <p>Loadouts, levels and Easy settings are pooled. A new card or difficulty change can shift your chances. The chart shows associations in your play, not a card’s effect.</p></div>
    <div class="stack-sm"><h3>Saved forecasts and replays</h3><p>Start a run here before playing to save a projection. A first pick has no estimate. Imported and already-finished runs get a replay based only on earlier results. Select a point to inspect it. Green marks show clears, red marks show losses and gold shows the estimate.</p>
    <p>The Brier score averages squared differences between an estimate and the result (1 for a clear, 0 for a loss). Only finished picks with an estimate count. Lower scores are better.</p></div>
    ${btn('demo',demo?'Return to my runs':'Explore sample runs')}</section></div>`;
}
function render(){
  const previous=page;
  page=location.hash.slice(1);
  if(page==='cards'&&previous!==page&&selected().some(r=>r.deck.length)&&!selected().some(r=>r.picks.length))cardField='deck';if(!['duelists','cards','history','sources'].includes(page))page='duelists';
  for(const a of document.querySelectorAll('nav a')){if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')}
  $('notice').innerHTML=demo?`<div class="line"><b>Sample history · Fictional runs</b>${btn('demo','Return to my runs')}</div>`:readonly?'Browser storage could not be read. Saving is paused to protect your history.':'';
  $('scope').innerHTML=page==='sources'?'':`<div class="line scopebar"><div class="control"><select id="who" aria-label="Choose duelist">${pickers(page==='duelists'?who:scope,page!=='duelists')}</select>${seg('mode',[['solo','Solo'],['tag','Tag']],mode)}</div>
    <span class="soft note">${demo?'Sample data':liveRows().length?liveRows().filter(L.first).length+' picks · Saved on this browser':'Personal tracker · Saved on this browser'}</span></div>`;
  root.innerHTML=({duelists:overview,history,cards:cardView,sources})[page]();
  $('files').textContent=demo?'Exit sample':'My data';
}
function detail(id){
  const r=liveRows().find(x=>x.id===id);
  if(!r)return;
  const p=byId(r.who),t=L.series(liveRows(),r.who,r.mode).find(x=>x.r.id===id);
  const tally=`<div class="stack-sm"><div class="line"><span class="eyebrow">${r.mode} · Loop ${r.loop+1} · LVL ${r.level??'?'}${r.easy?' · Easy':''}</span><b>${label(r)} · ${r.wins}/${r.length} wins</b></div>
  <small>${esc(p.kits[r.kit]?.title||'Loadout unknown')} · ${stamp(r.start)}<br>${({manual:'Manual log',game:'Game backup',linked:'Game backup + manual log',example:'Sample'})[r.source]}${r.end?' · Finished '+stamp(r.end):''}</small></div>`;
  panel(p.name,`${tally}
    ${t?.p!=null?`<div class="viznote"><b class="amber">${pct(t.p)} clear estimate · ${t.live?'Saved forecast':'Replay'}</b><small>From ${t.n} prior results${t.live?' · Saved '+stamp(r.lock.at):''}</small></div>`:''}
    ${!demo?btn('edit',L.done(r)?'Edit log':'Add cards or finish',r.id,'gold'):''}
    <div class="stack-sm"><h3>Logged picks · ${r.picks.length}</h3>${chips(r.picks,'runCard')}${r.picks.length?'':'<small>No manual card picks.</small>'}</div>
    ${r.deck.length?`<div class="stack-sm"><h3>Final deck · ${r.deck.length} cards</h3>${chips(r.deck.slice().sort(),'runCard')}</div>`:''}
    ${r.note?`<p style="white-space:pre-wrap">${esc(r.note)}</p>`:''}
    ${r.timeline.length?`<div class="stack-sm"><h3>Duel by duel</h3>${r.timeline.map((d,i)=>`<div class="line subline"><span>${i+1} · ${esc(d.vs)}</span><b class="${d.won?'mint':'rose'}">${d.turns?d.turns+' turns · ':''}${d.won?'Win':'Loss'}</b></div>`).join('')}</div>`:''}
    <div class="line">${btn('person','Duelist profile',r.who,'text')}${!demo?btn('remove','Delete entry',r.id,'danger'):''}</div>`);
  $('panel').dataset.back=id;
}
function kitOptions(id,v){
  return byId(id).kits.map((k,i)=>option(i,k.title,v)).join('')+option(-1,'Unknown',v)
}
function newRun(id){
  if(demo){demo=false;render();tell('Sample closed. New runs go into your own history.')}
  const r=rows.find(x=>x.id===id);
  const n=r?r.who:(id!==''&&byId(id)?+id:page!=='duelists'&&scope>=0?scope:who);
  draft=r?{...r,picks:r.picks.slice()}:{who:n,kit:n===who?kit:0,mode,level:0,length:9,loop:0,picks:[],wins:0,note:'',easy:false,win:null};
  const f=draft, game=f.source==='game'||f.source==='linked',fixed=r?'disabled':'',locked=game?'disabled':'';
  panel(r?'Update run':'New run',`<div class="grid pair">
    ${field('Duelist',`<select id="character" ${fixed}>${pickers(n)}</select>`)}
    ${field('Mode',`<select id="play" ${fixed}>${option('solo','Solo',f.mode)+option('tag','Tag',f.mode)}</select>`)}
    ${field('Loadout',`<select id="loadout">${kitOptions(n,f.kit??-1)}</select>`)}
    ${field('Challenge level',`<select id="level" ${locked}>${[...new Set([-1,0,1,2,3,4,5,6,f.level].filter(v=>v!=null))].map(i=>option(i,'LVL '+i,f.level)).join('')+option('na','Unknown',f.level??'na')}</select>`)}
  </div>
  <div class="line"><label class="row"><input id="easy" type="checkbox" ${f.easy?'checked':''} ${locked}> Easy mode</label><div id="quote" class="note"></div></div>
  <div class="stack-sm subline"><h3>Card picks</h3><div id="chosen" class="tags"></div>
    <div class="row" style="flex-wrap:nowrap"><input style="width:100%;min-width:0" id="search" type="search" autocomplete="off" maxlength="90" placeholder="Search cards or enter a name" aria-label="Card name">${btn('custom','＋')}</div>
    <div id="suggest" class="results"></div><small>Tap a name to add a copy. Tap a picked card to remove one.</small></div>
  <div class="grid pair">${field('Result',`<select id="result" ${locked}>${[...(L.done(f)?[]:[['open','In progress']]),['clear','Cleared'],['lost','Lost']].map(x=>option(...x,f.win==null?'open':f.win?'clear':'lost')).join('')}</select>`)}
    ${field('Duels won',`<select id="wins" ${locked}>${Array.from({length:f.length+1},(_,i)=>option(i,i+' of '+f.length,f.wins)).join('')}</select>`)}</div>
  ${!r?field('When did you start?',`<input type="datetime-local" id="when"><small>Leave blank for now. Past or finished entries are scored as replays.</small>`):''}
  ${field('Notes',`<textarea id="notes" rows="2" maxlength="500" placeholder="Boss, strategy, relics…">${esc(f.note)}</textarea>`)}
  ${btn('save',r?'Save changes':'Save run','','gold')}`);
  syncForm();chosen();
}
function syncForm(){
  const result=$('result').value,n=$('wins'),locked=$('result').disabled;
  n.disabled=locked||result==='clear';
  if(result==='clear')n.value=draft.length;
  else if(!locked&&+n.value===draft.length)n.value=draft.length-1;
  n.lastElementChild.disabled=result!=='clear';
  const fc=draft.id?draft.lock:L.forecast(rows,+$('character').value,$('play').value);
  $('quote').textContent=draft.lock?'Saved estimate · '+pct(draft.lock.p):
    !draft.id&&result==='open'&&!$('when')?.value?(fc.p==null?'First pick · No estimate yet':'Save forecast · '+pct(fc.p)):'';
}
function chosen(){
  const counts=new Map();for(const n of draft.picks)counts.set(n,(counts.get(n)||0)+1);
  $('chosen').innerHTML=[...counts].map(([n,v])=>btn('drop',n+(v>1?' ×'+v:'')+' −',n)).join('');
}
function addCard(n){
  const value=n.trim().slice(0,90);if(!value)throw Error('Enter a card name.');
  if(draft.picks.length>=500)throw Error('This run already contains 500 picks.');
  draft.picks.push(lookup(value)?.[0]||value);
  $('search').value='';$('suggest').innerHTML='';$('error').textContent='';chosen();$('search').focus();
}
function saveRun(){
  const now=Date.now(),r={...draft},result=$('result').value;
  r.who=+$('character').value;r.mode=$('play').value;r.kit=+$('loadout').value===-1?null:+$('loadout').value;
  r.level=$('level').value==='na'?null:+$('level').value;r.easy=$('easy').checked;r.note=$('notes').value.trim();
  if($('search').value.trim())throw Error('Add the typed card with + or clear the search box before saving.');
  r.win=result==='open'?null:result==='clear';r.wins=+$('wins').value;
  if(!r.id){
    const past=$('when').value;
    r.start=past?new Date(past).getTime():now;
    if(!Number.isFinite(r.start)||r.start>now||r.start<946684800000)throw Error('Check the start date. It should be in the past.');
    r.id='log-'+crypto.randomUUID();r.source='manual';r.timeline=[];r.deck=[];
    const prediction=L.forecast(rows,r.who,r.mode,now);
    r.lock=(!past&&r.win===null&&prediction.n)?{...prediction,at:now}:null;
    r.end=r.win===null?null:r.start;
  }else if(r.win!==null&&!r.end)r.end=now;
  if(r.win!==true&&r.wins>=r.length&&r.source==='manual')throw Error('Choose Cleared for a complete run.');
  const other=rows.filter(x=>x.id!==r.id);
  who=r.who;kit=r.kit??0;mode=r.mode;show='all';scope=-1;selectedRun=r.id;
  commit([...other,r],draft.id?'Run updated':'Run saved');
  if(page!=='duelists'&&page!=='history')view('duelists');
}
function data(){
  if(demo){demo=false;render()}
  panel('My data',`<div class="stack-sm"><h3>Import a game save</h3>
    <p>In Rogue Duelist on the web, open <b>Download the app</b>, then <b>Export save backup</b>. Choose the downloaded JSON here. A profile.json or Duelist Lab backup also works.</p>
    <small>Everything is processed on this device. The original save is never modified or uploaded. You’ll review the counts before importing.</small>
    ${field('Select JSON file','<input id="import" type="file" accept=".json,application/json">')}
    <div id="review" class="stack-sm"></div></div>
    <div class="stack-sm subline"><h3>Export my history</h3><p>${rows.length} saved entries on this browser. Use JSON to transfer your tracker to another device, or CSV for a spreadsheet.</p>
    <div class="actions">${btn('backup','JSON backup')}${btn('csv','Export CSV')}</div></div>
    <div class="line subline">${btn('demo','Explore fictional runs','','text')}<a href="#sources" data-act="close">Sources & method</a></div>`)
}
async function review(file){
  if(!file)return;
  const div=$('review');div.textContent='Reading file…';$('error').textContent='';
  if(file.size>64*1024*1024){div.textContent='This file exceeds 64 MB. Use profile.json instead.';return}
  let json;try{json=JSON.parse(await file.text())}catch{div.textContent='Could not read this file. Choose a JSON backup.';return}
  if(!div.isConnected||$('import').files[0]!==file)return;
  const batch=importSet=L.readFile(json,rows), rr=batch.rows;
  const count=rr.filter(L.first).length;
  const matches=[];
  // Optional links avoid counting a manual log twice when a save arrives.
  const used=new Set();
  if(!batch.backup)rr.forEach((r,i)=>{
    if(!L.first(r))return;
    const possible=rows.filter(a=>a.source==='manual'&&!used.has(a.id)&&a.who===r.who&&a.mode===r.mode&&Math.abs(r.start-a.start)<3600000*4&&a.start<=r.end);
    if(possible.length===1){
      const a=possible[0];used.add(a.id);
      matches.push(`<label class="row"><input type="checkbox" data-link="${i}" value="${esc(a.id)}">${esc(byId(r.who).name)} · ${stamp(r.start)} ↔ log ${stamp(a.start)}</label>`);
    }
  });
  div.innerHTML=`<div class="viznote"><strong>${count} new picks · ${rr.length-count} extra loops</strong><small>${batch.duplicates} duplicates ignored · ${batch.skipped} unsupported or excluded rows</small>
    ${rr.length?`<small>${fmt(rr[0].start)} – ${fmt(rr.at(-1).start)} · ${rr.filter(r=>r.deck.length).length} final decks</small>`:''}</div>
    ${matches.length?`<h3>Possible manual matches</h3><small>Check only matching runs. The imported result replaces the manual one, keeping notes, card picks and any forecast saved before the result.</small>${matches.join('')}`:''}
    ${rr.length?btn('confirm','Import '+rr.length+' entries','','gold'):'<small>No new runs to import.</small>'}`;
}
function confirmImport(){
  const fresh=importSet.rows.map(r=>({...r})),merged=new Set();
  for(const inp of $('review').querySelectorAll('input[data-link]:checked')){
    const r=fresh[+inp.dataset.link],a=rows.find(x=>x.id===inp.value);
    merged.add(a.id);Object.assign(r,{source:'linked',note:a.note,picks:a.picks,kit:a.kit??r.kit,
      lock:a.lock&&a.lock.at<r.end?a.lock:null,start:Math.max(r.start,a.start)});
  }
  const latest=fresh.at(-1);who=latest.who;mode=latest.mode;kit=latest.kit??0;scope=-1;show='all';
  commit([...rows.filter(r=>!merged.has(r.id)),...fresh],'Imported '+fresh.length+' entries');
  importSet=null;view('duelists');
}
function download(csv){
  const a=document.createElement('a'),data=csv?L.csv(rows):JSON.stringify({format:'dfe-duelist-v1',rows},null,2);
  const url=URL.createObjectURL(new Blob([data],{type:csv?'text/csv;charset=utf-8':'application/json'}));
  a.href=url;a.download='duelist-lab-'+new Date().toISOString().slice(0,10)+(csv?'.csv':'.json');document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000)
}
function act(b){
  const a=b.dataset.act,v=b.dataset.v??'';
  if(a==='close'){modal.close();return}
  if(a==='new'||a==='edit')return newRun(v);
  if(a==='next')return showPerson(people[(people.findIndex(p=>p.id===who)+1)%people.length].id);
  if(a==='kit'){kit=+v;render();return}
  if(a==='mode'){mode=v;limit=24;render();return}
  if(a==='field'){cardField=v;limit=24;render();return}
  if(a==='roster')return $('roster').scrollIntoView();
  if(a==='person'||a==='fromKit'){
    modal.close();const [id,k]=v.split('|');return showPerson(+id,Number(k||b.dataset.k||0));
  }
  if(a==='demo'){modal.close();demo=!demo;scope=-1;mode=demo?'solo':sorted(rows)[0]?.mode??'solo';who=demo?0:sorted(rows)[0]?.who??0;kit=0;show='all';selectedRun='';return view('duelists')}
  if(a==='inspect'){selectedRun=v;$('plot').innerHTML=graph(L.series(liveRows(),who,mode),L.summarize(liveRows(),who,mode));return}
  if(a==='stage')return stage(+v);
  if(a==='whoCards'){scope=who;cardField=v;limit=24;return view('cards')}
  if(a==='history'){modal.close();scope=+v;show='all';limit=24;return view('history')}
  if(a==='detail')return detail(v);
  if(a==='card'||a==='runCard')return cardInfo(v,a==='runCard'?$('panel').dataset.back:'');
  if(a==='more'){limit+=40;if(page==='cards')$('cardtable').innerHTML=cardTable($('cardfilter').value);else render();return}
  if(a==='custom'||a==='add')return addCard(a==='custom'?$('search').value:v);
  if(a==='drop'){draft.picks.splice(draft.picks.indexOf(v),1);chosen();return}
  if(a==='save')return saveRun();
  if(a==='remove')return panel('Delete this entry?',`<p>This removes the entry and its picks from Duelist Lab. Your game save stays untouched.</p><div class="row">${btn('delete','Delete entry',v,'danger')}${btn('detail','Cancel',v)}</div>`);
  if(a==='delete')return commit(rows.filter(r=>r.id!==v),'Entry deleted');
  if(a==='data')return data();
  if(a==='confirm')return confirmImport();
  if(a==='backup'||a==='csv')return download(a==='csv');
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-act]');if(!b)return;
  if(b.id==='files'&&demo){return act({dataset:{act:'demo'}})}
  try{act(b)}catch(e){warn(e)}
});
document.addEventListener('keydown',ev=>{
  if(ev.key==='Enter'&&ev.target.id==='search'){ev.preventDefault();try{addCard($('search').value)}catch(e){warn(e)}}
  if(['Enter',' '].includes(ev.key)&&ev.target.classList.contains('point')){ev.preventDefault();act(ev.target);[...$('plot').querySelectorAll('.point')].find(g=>g.dataset.v===selectedRun)?.focus()}
});
document.addEventListener('change',ev=>{
  const el=ev.target;
  if(el.id==='who'){if(page==='duelists'){who=+el.value;kit=0}else scope=+el.value;limit=24;render()}
  if(el.id==='status'){show=el.value;limit=24;render()}
  if(el.id==='character')$('loadout').innerHTML=kitOptions(+el.value,0);
  if(['result','character','play','when'].includes(el.id))syncForm();
  if(el.id==='import')review(el.files[0]).catch(warn);
});
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.id==='find')$('results').innerHTML=roster(el.value);
  if(el.id==='search')$('suggest').innerHTML=matches(el.value,'add');
  if(el.id==='browse')$('matches').innerHTML=matches(el.value,'card');
  if(el.id==='cardfilter')$('cardtable').innerHTML=cardTable(el.value);
});
window.addEventListener('hashchange',()=>{modal.close();limit=24;render();scrollTo(0,0)});
window.addEventListener('resize',()=>{if($('plot'))$('plot').innerHTML=graph(L.series(liveRows(),who,mode),L.summarize(liveRows(),who,mode))});
read();render();

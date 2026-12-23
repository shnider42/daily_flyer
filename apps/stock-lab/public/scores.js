'use strict';
// Scores come exclusively from the shared archive. Never substitute a browser
// quote or a historical backtest when a published outcome is still pending.
const historyURL='https://github.com/shnider42/daily_flyer/commits/feat/stock-lab/apps/stock-lab/public/forecasts.json';
const scoreState={h:1,scope:'all',status:'all',limit:24};
const issuedLabel=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'})+' ET';
const dayLabel=d=>new Date(d+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'});
const sessions=h=>h===1?'1 session':h+' sessions';
function lastMarketDay(){
  try{return MarketCalendar.latestClose(new Date())}catch{return null}
}
function marketInfo(){
  const el=$('#market'),last=sharedData.dates.at(-1),expected=lastMarketDay();
  const current=last===expected;
  const status=connectionFailed?'Refresh failed':!expected?'Calendar unavailable':current?'Latest close':last<expected?'Feed delayed':'Check device time';
  const source=sharedData.sourceOverrides?.[last]||'Pubmarks';
  el.innerHTML=`<div class="market-status ${current&&!connectionFailed?'':'late'}"><i></i>${status}</div>
    <span>${date(last)} <span class="wide">· ${esc(source)}</span> <span class="market-unit">· Daily USD</span></span>
    <button class="refresh-market" data-act="refresh" ${refreshing?'disabled':''} aria-label="Refresh prices and scores">${icon('refresh')}<span>${refreshing?'Checking…':'Refresh'}</span></button>`;
  if(last<expected)el.insertAdjacentHTML('beforeend',`<p class="stale">Waiting for the ${date(expected)} close. Scores update when all 19 closing prices arrive.</p>`);
}
function projectionLag(s){
  const last=archive?.batches.at(-1);
  return !s.custom && last?.through===s.dates.at(-1) ? 1 : 0;
}
function lockNote(s,end){
  if(s.custom)return '<p class="note">Imported data stays in this browser and is excluded from public scoring.</p>';
  if(!archive)return '<p class="note">Forecast archive unavailable. Refresh to retry.</p>';
  const b=archive.batches.at(-1);
  const point=b?.points.find(p=>p.h===app.h);
  if(!point)return '';
  const close=s.dates.at(-1);
  const frozen=point.predictions[s.symbol];
  const exact=close===(b.through||b.origin)&&frozen?.close===s.prices.at(-1)
    &&['low','mid','high'].every(k=>Math.abs(frozen[k]-end[k])<1e-7);
  const lagNote=projectionLag(s)?' Includes one extra step for the delayed feed.':'';
  const message=(app.mode==='flat'?'Flat is the comparison price.':exact?
    `Locked ${issuedLabel(b.issuedAt)} for the ${dayLabel(point.target)} close.`:
    'This chart is a new estimate. See the record for the published forecast.')+lagNote;
  return `<div class="locknote"><span>${icon('lock')}${message}</span><button class="link" data-act="record" data-val="${s.symbol}">View record</button></div>`;
}

function scoreRows(){
  const {h,scope}=scoreState;
  const symbols=scope==='all'?null:scope==='watch'?app.watch:[scope];
  return Forward.rows(archive,h,symbols).sort((a,b)=>b.origin.localeCompare(a.origin)||a.symbol.localeCompare(b.symbol));
}
function describeScores(stats,rows){
  const pending=rows.filter(r=>!r.actual).sort((a,b)=>a.target.localeCompare(b.target));
  const next=pending[0]?.target;
  const due=next&&next<=lastMarketDay();
  const lagged=rows.filter(r=>r.origin!==r.through).length;
  const note=lagged?` ${lagged} used data delayed by one session.`:'';
  if(!stats.count){
    if(!stats.pending)return 'There are no public forecasts for this selection. Imported stocks are excluded.';
    return `${stats.pending} forecast${stats.pending===1?' is':'s are'} pending. ${due?'Waiting for prices from':'First results follow'} the ${date(next)} close.${note}`;
  }
  const diff=stats.error-stats.flatError;
  return `${stats.count} scored · ${stats.pending} pending. ${Math.abs(diff)<.00005?'Average errors are nearly equal.':(diff>0?'The last close':'The trend forecast')+' had the lower error by '+(Math.abs(diff)*100).toFixed(2)+' percentage points.'}${note}`;
}
function scoreView(){
  if(!archive){
    main.innerHTML='<section class="card pad stack"><h1>Forecast scores</h1><p>The public forecast archive could not be loaded. Your practice account is unaffected.</p><button class="btn sub" data-act="refresh">Retry</button></section>';
    return;
  }
  const state=scoreState;
  const scopes={all:'All 19 stocks',watch:'Watchlist',...Object.fromEntries(Object.keys(base).sort().map(k=>[k,k]))};
  const rows=scoreRows(),stats=Forward.summarize(rows);
  const visible=rows.filter(r=>state.status==='all'||(state.status==='pending'?!r.actual:r.actual));
  const sample=visible.slice(0,state.limit),latest=archive.batches.at(-1);
  const value=n=>n===null?'—':pct(n);
  const tabs=(key,options)=>`<div class="switch">${Object.entries(options).map(([v,label])=>`<button data-act="scoreFilter" data-val="${key}/${v}" aria-pressed="${String(state[key])===v}">${label}</button>`).join('')}</div>`;
  main.innerHTML=`<section class="card pad scoreSummary checks">
    <div class="line"><h1>Forecast scores</h1><button class="link" data-act="downloadForecast" ${rows.length?'':'disabled'}>${icon('download')}Export CSV</button></div>
    <p class="note">Each forecast is recorded before the market opens. The actual closing price is added when it arrives.</p>
    <div class="line scorecontrols">
      ${tabs('h',{1:'Next close',5:'5 days',21:'21 days',63:'63 days'})}
      <select id="scope" aria-label="Stocks to score">${Object.entries(scopes).map(([v,label])=>`<option value="${v}" ${state.scope===v?'selected':''}>${label}</option>`).join('')}</select>
    </div>
    <div class="stats">${stat('Model error',value(stats.error),'violet')}${stat('Flat error',value(stats.flatError))}${stat('In range',value(stats.coverage))}</div>
    <p class="score-note">${describeScores(stats,rows)}</p>
    <details><summary>How scoring works</summary>
      <p>Each horizon counts trading sessions. We compare the stored trend median and the unchanged closing price against the same actual close. Each error is the absolute difference divided by that close, averaged across completed predictions. Lower is better. In range counts closes inside the original 80% interval.</p>
      <p>When inputs lag by one session, the model adds that extra step to its projection and uses the most recent available close as its baseline. Those records show the earlier date. If prices lag further, issuance pauses. Overlapping forecasts and stocks can move together.</p>
      <p>Only published predictions count. <a href="#backtest" class="link">Backtest</a> uses historical replays. <a class="link" href="${historyURL}" target="_blank" rel="noreferrer">Audit publication history</a></p>
    </details>
  </section>
  <section class="card scoreList">
    <div class="pad"><div class="line"><h2>Forecast log</h2>${tabs('status',{all:'All',pending:'Pending',scored:'Scored'})}</div>
      ${latest?`<p class="note">Latest issue · ${issuedLabel(latest.issuedAt)} · ${sessions(state.h)} ahead</p>`:''}
    </div>
    ${sample.length?`<div class="scorerow headings"><span>Stock / due</span><span>Forecast</span><span>Actual</span><span>Error</span></div>`:
    `<p class="no-records">${!rows.length?'No built-in stocks selected.':state.status==='scored'?'No forecasts have settled yet. Check back after the target close.':'No pending forecasts for this selection.'}</p>`}
    ${sample.map((r,i)=>`<button data-act="scoreDetail" data-val="${i}" class="scorerow">
      <span class="symbol">${logo(r.symbol)}<span><b>${r.symbol}</b><small>${dayLabel(r.target)}${r.through!==r.origin?' · lag':''}</small></span></span>
      <span><b>${usd(r.mid)}</b><small class="${tone(r.mid-r.close)}">${change(r.mid/r.close-1)}</small></span>
      <span>${r.actual?`<b>${usd(r.actual)}</b><small>${r.hit?'Inside':'Outside'}</small>`:'<small>Pending</small>'}</span>
      <span class="${r.actual&&r.error<r.flatError?'up':'dim'}">${r.actual?pct(r.error):'—'}</span>
    </button>`).join('')}
    ${visible.length>state.limit?'<button class="more link" data-act="moreScores">Show more</button>':''}
  </section>`;
  $('#scope').onchange=e=>scoreFilter('scope/'+e.target.value);
  scoreState.sample=sample;
}
function showScore(i){
  const r=scoreState.sample[+i];
  if(!r)return;
  const lo=Math.min(r.low,r.close,r.actual??Infinity),hi=Math.max(r.high,r.close,r.actual||0);
  const x=v=>hi===lo?50:6+88*(v-lo)/(hi-lo);
  const bandLink=`<div class="ruler" role="img" aria-label="Predicted range from ${usd(r.low)} to ${usd(r.high)}">
    <div class="band-bar" style="left:${x(r.low)}%;width:${x(r.high)-x(r.low)}%"></div>
    <i style="left:${x(r.mid)}%"></i>${r.actual?`<i class="real" style="left:${x(r.actual)}%"></i>`:''}</div>`;
  const item=(label,v,color='')=>`<div class="line"><span class="dim">${label}</span><b class="${color}">${v}</b></div>`;
  modal(r.symbol+' · '+date(r.target),`<div class="stack">
    <p>${sessions(r.h)} ahead · Recorded ${issuedLabel(r.issuedAt)}</p>
    ${r.through!==r.origin?'<p class="lag">This forecast used prices delayed by one session. The projection includes that extra step.</p>':''}
    <div class="totals">
      ${item(dayLabel(r.through)+' close',usd(r.close))}
      ${item('Trend median',usd(r.mid),'violet')}
      ${item('80% range',usd(r.low)+' – '+usd(r.high))}
      ${bandLink}
      ${item('Actual close',r.actual?usd(r.actual):'Pending',r.actual?'up':'dim')}
    </div>
    ${r.actual?`<div class="totals">${item('Model error',pct(r.error))}${item('Flat error',pct(r.flatError))}${item('Range check',r.hit?'Inside':'Outside')}</div>
    <small>Scored ${issuedLabel(r.recordedAt)}</small>`:`<p>Waiting for the ${date(r.target)} close. Its result will appear here automatically.</p>`}
    <button class="btn sub" data-act="chartStock" data-val="${r.symbol}">View ${r.symbol} chart</button></div>`);
}
function scoreFilter(keyValue,draw=true){
  const [key,v]=keyValue.split('/');
  scoreState[key]=key==='h'?Number(v):v;
  scoreState.limit=24;
  if(key!=='status')scoreState.status='all';
  if(draw)scoreView();
}
function exportForecasts(){
  const cols=['symbol','h','origin','through','issuedAt','target','model','close','low','mid','high','actual','hit','error','flatError','recordedAt'];
  const data=[cols.join(','),...scoreRows().map(r=>cols.map(k=>r[k]??'').join(','))];
  const url=URL.createObjectURL(new Blob([data.join('\r\n')],{type:'text/csv'}));
  const a=document.createElement('a');a.href=url;a.download='stock-lab-forecasts-'+scoreState.h+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

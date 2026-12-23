'use strict';
const $ = s=>document.querySelector(s);
const UI = {
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>',
  download:'<path d="M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5"/>',
  chart:'<path d="M3 3v18h18M6 15l5-6 4 3 6-8"/>',
  history:'<path d="M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v5l3.5 2"/>',
  pie:'<path d="M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8Z"/>',
  upload:'<path d="M4 15v5h16v-5M12 3v12m-5-7 5-5 5 5"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9.2 9a2.9 2.9 0 1 1 4.35 2.51Q12 12.4 12 14M12 17h.01"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  trade:'<path d="M4 8h16l-4-4M20 16H4l4 4"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r=".7"/>',
  wallet:'<path d="M19 7V4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16V8H5Q3 8 3 6M21 12h-5v4h5"/>',
  refresh:'<path d="M3 11a9 9 0 0 1 15-6l3 3m0-5v5h-5M21 13a9 9 0 0 1-15 6l-3-3m0 5v-5h5"/>',
  rise:'<path d="m2 17 7-7 4 4 9-10m-7 0h7v7"/>',
  fall:'<path d="m2 7 7 7 4-4 9 10m-7 0h7v-7"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
};
const icon = k=>`<svg class="ico" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${UI[k]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon)));
const esc = value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const usd = n=>n.toLocaleString('en-US',{style:'currency',currency:'USD'});
const sign = n=>n>0?'+':n<0?'−':'';
const money = n=>sign(n)+usd(Math.abs(n));
const pct = (v,d=2)=>(v*100).toFixed(d)+'%';
const change = v=>sign(v)+pct(Math.abs(v));
const tone = n=>n>0?'up':n<0?'down':'dim';
const date = d=>new Date(d+'T12:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const ranges = { '1M':21, '3M':63, '6M':126, '1Y':252, 'All':Infinity };
const watchRanges = {'1D':1,'1W':5,...ranges};
const horizonNames = {1:'Next close',5:'5 sessions',21:'21 sessions',63:'63 sessions'};
const modes = {trend:'Trend model',flat:'Flat model'};
const validSymbol = s=>typeof s==='string'&&/^[A-Z][A-Z0-9.-]{0,9}$/.test(s);
const safeHistory = s=>s && Array.isArray(s.dates)&&Array.isArray(s.prices)&&s.prices.length>=127&&s.prices.length===s.dates.length&&s.prices.every(v=>Number.isFinite(v)&&v>0&&v<=1e6)&&s.dates.every((v,i)=>/^\d{4}-\d\d-\d\d$/.test(v)&&(!i||v>s.dates[i-1]));
const storeKey='dfe.stocklab.v1';
const dialog=$('#dialog'), main=$('#primary'), sidebar=$('#sidebar');
const drawArea='<div class="plot" role="slider" tabindex="0"></div>';
const defaults={symbol:'AAPL',history:'6M',span:'6M',mode:'trend',h:63,orders:[],custom:{},cache:{},watch:[]};
let app,stocks,base,disconnect,screen,testRow=null,refreshing=false,toastId,writing=true;
let sharedData,archive,connectionFailed=false,checkedAt=0;
const quotes=()=>Object.fromEntries(Object.entries(stocks).map(([s,t])=>[s,t.prices.at(-1)]));
const account=()=>Ledger.account(app.orders,quotes());

function tell(msg){
  const el=$('#toast');el.textContent=msg;el.hidden=false;
  clearTimeout(toastId);toastId=setTimeout(()=>el.hidden=true,4500);
}
function warn(msg){$('#warning').textContent=msg;$('#warning').hidden=false}
function save(){
  if(!writing)return;
  try{localStorage.setItem(storeKey,JSON.stringify(app))}
  catch{warn('Browser storage is full or unavailable. Changes may only last until you reload.')}
}
function restore(d){
  base=Object.fromEntries(d.stocks.map(t=>[t.symbol,{...t,dates:d.dates}]));
  app=structuredClone(defaults);
  app.watch=Object.keys(base).slice(0,8);
  stocks={...base};
  try{
    const info=JSON.parse(localStorage.getItem(storeKey));
    if(!info)return;
    for(const [symbol,series] of Object.entries(info.cache||{})){
      if(validSymbol(symbol)&&Object.hasOwn(base,symbol)&&safeHistory(series)&&series.dates.at(-1)>base[symbol].dates.at(-1)){
        stocks[symbol]={...base[symbol],dates:series.dates,prices:series.prices};
        app.cache[symbol]=series;
      }
    }
    for(const [symbol,series] of Object.entries(info.custom||{})){
      if(validSymbol(symbol)&&!base[symbol]&&safeHistory(series)){
        stocks[symbol]={...series,symbol,name:'Imported CSV',custom:true};
        app.custom[symbol]=series;
      }
    }
    const watch=info.watch?.filter(s=>validSymbol(s)&&stocks[s]);
    if(watch?.length)app.watch=[...new Set(watch)];
    if(validSymbol(info.symbol)&&stocks[info.symbol])app.symbol=info.symbol;
    if(Object.hasOwn(ranges,info.history))app.history=info.history;
    if(Object.hasOwn(watchRanges,info.span))app.span=info.span;
    if(Object.hasOwn(modes,info.mode))app.mode=info.mode;
    if([1,5,21,63].includes(info.h))app.h=info.h;
    Ledger.account(info.orders,quotes());
    if(!info.orders.every(o=>stocks[o.symbol]))throw Error('missing history');
    app.orders=info.orders;
  }catch{
    writing=false;
    warn('Saved data could not be read. Your stored copy is untouched. This session will not save changes.');
  }
}
function logo(symbol){
  const colors={AAPL:'#101218',NVDA:'#83c718',META:'#0679f5',GOOG:'#4285f4',NFLX:'#ed1326'};
  const tile=symbol==='MSFT'?'<path fill="#f35325" d="M0 0h11v11H0z"/><path fill="#81bc06" d="M13 0h11v11H13z"/><path fill="#05a6f0" d="M0 13h11v11H0z"/><path fill="#ffba08" d="M13 13h11v11H13z"/>':'';
  const body=tile||(brandPaths[symbol]?`<path fill="${colors[symbol]||'white'}" d="${brandPaths[symbol]}"/>`:'');
  return `<span class="logo ${symbol}" aria-hidden="true">${body?`<svg viewBox="0 0 24 24">${body}</svg>`:symbol[0]}</span>`;
}
function select(field,title,items){
  return `<select data-field="${field}" aria-label="${title}">${Object.entries(items).map(([v,name])=>`<option value="${v}" ${String(app[field])===v?'selected':''}>${name}</option>`).join('')}</select>`;
}
const modelSelect=()=>`<div class="row options">${select('mode','Forecast model',modes)}${select('h','Trading sessions ahead',horizonNames)}</div>`;
const legend = (replay=false)=>`<div class="legend"><span><i class="swatch"></i>${replay?'Actual':'Price'}</span><span><i class="swatch proj"></i>Median</span><span><i class="swatch band"></i>80% range</span></div>`;
const symbolButton = s=>`<div class="company">${logo(s.symbol)}<h1><button class="row" data-act="choose" aria-label="Change stock, ${s.symbol}">${s.symbol}${icon('chevron')}</button></h1><span class="full-name">${esc(s.name)}${s.symbol==='AAPL'?' Inc.':''}</span></div>`;
const stat=(name,value,t='')=>`<div><span class="caption">${name}</span><strong class="${t}">${value}</strong></div>`;
function testSummary(test){
  if(!test.count)return `<p class="note">This horizon needs at least ${127+app.h} closes for a completed backtest. Import a longer history or select a shorter horizon.</p>`;
  const gap=test.mae-test.baselineMae;
  const verdict=app.mode==='flat'?'The flat model uses the last close as its median.':Math.abs(gap)<.00005?'The two errors were nearly equal.':`${gap>0?'The unchanged price':'The trend model'} had the lower average error by ${(Math.abs(gap)*100).toFixed(2)} percentage points.`;
  return `<div class="stats">${stat('In range',pct(test.coverage,1),'violet')}${stat('Model error',pct(test.mae))}${stat('Flat error',pct(test.baselineMae))}</div>
    <p class="note">${verdict} Based on ${test.count} overlapping forecasts, each looking ${sessions(app.h)} ahead.</p>`;
}
function forecastView(s){
  const history=s.prices.slice(-1-ranges[app.history]), last=history.at(-1), gain=last-history[0];
  const path=StockModel.forecast(s.prices,app.h,app.mode,projectionLag(s)), end=path.at(-1);
  const test=StockModel.backtest(s.prices,app.h,app.mode);
  const summary=(caption,key,color)=>`<div><div class="caption"><i class="dot ${color}"></i>${caption}</div><div class="vrow"><strong>${usd(end[key])}</strong><span class="${tone(end[key]-last)}">${change(end[key]/last-1)}</span></div></div>`;
  const rangeText=app.history==='All'?'full history':({'1M':'past month','3M':'past 3 months','6M':'past 6 months','1Y':'past year'})[app.history];
  main.innerHTML=`<section class="card">
    <div class="pad">
      <div class="line">${symbolButton(s)}<button class="btn" data-act="trade">${icon('trade')}Paper trade</button></div>
      <div class="bigprice"><strong>${usd(last)}</strong><span class="change ${tone(gain)}">${gain?icon(gain>0?'rise':'fall'):''}${money(gain)} (${change(gain/history[0])})</span></div>
      <div class="market-info">${date(s.dates.at(-1))} close &nbsp;·&nbsp; ${rangeText}${s.custom?' · CSV':''}</div>
      <div class="line chartbar">
        <div class="switch periods" aria-label="Price history">${Object.keys(ranges).map(k=>`<button data-act="period" data-val="${k}" aria-pressed="${k===app.history}" ${ranges[k]>s.prices.length-1&&k!=='All'?'disabled':''}>${k}</button>`).join('')}</div>
        ${legend()}
      </div>
      ${drawArea}
    </div>
    <div class="forecasts">
      <div class="line horizon"><h2 class="label">${icon('target')}Price forecast</h2>${modelSelect()}</div>
      <div class="predictions">${summary('Low <span class="suffix">· 10th</span>','low','down')}${summary('Median','mid','violet')}${summary('High <span class="suffix">· 90th</span>','high','up')}</div>
      ${lockNote(s,end)}
    </div>
  </section>
  <section class="card pad checks">
    <div class="line"><h2 class="label">${icon('history')}Backtest results</h2><a class="link" href="#backtest">Explore backtest</a></div>
    ${testSummary(test)}
  </section>`;
  disconnect=Charts.plot($('.plot'),{prices:history,dates:s.dates.slice(-history.length),projection:path,label:s.symbol+' price and projected range'});
}
function backtestView(s){
  const test=StockModel.backtest(s.prices,app.h,app.mode);
  main.innerHTML=`<section class="card pad checks"><div class="line horizon">${symbolButton(s)}${modelSelect()}</div>
    <h2 style="margin:28px 0 8px">How did the forecast perform?</h2>
    ${testSummary(test)}
    <p class="note">In range measures how often the actual close fell inside the projected 80% interval. Errors are average absolute percentage differences from the actual close. Lower is better. Flat uses the last known close.</p>
    ${test.count?`<section class="replay">
      <div class="line"><h2>Forecast replay</h2>${legend(true)}</div>
      <p class="note" id="origin"></p>
      ${drawArea}
      <label class="small" for="pick">Move the forecast date</label>
      <input id="pick" type="range" min="0" max="${test.count-1}" value="${testRow===null?test.count-1:Math.min(testRow,test.count-1)}" ${test.count===1?'disabled':''}>
      <div class="line small"><span>${date(s.dates[test.rows[0].origin])}</span><span>${date(s.dates[test.rows.at(-1).origin])}</span></div>
      <div id="resolved" aria-live="polite"></div>
    </section>`:''}</section>`;
  const results=app.watch.map(k=>{
    const r=StockModel.backtest(stocks[k].prices,app.h,app.mode);
    return {k,...r};
  }).filter(t=>t.count);
  if(results.length){
    const wins=results.filter(r=>r.mae<r.baselineMae).length;
    const explanation=app.mode==='flat'?'The two columns use the same median in flat mode.':
      `Across the watchlist, the trend model had a lower error than the last close for ${wins} of ${results.length} stocks with enough history.`;
    main.insertAdjacentHTML('beforeend',`<section class="card pad">
      <h2>Watchlist comparison</h2><p class="note">${explanation}</p>
      <div class="comparison">
        <div class="compareRow small"><span>Stock</span><span>In range</span><span>Model</span><span>Flat</span></div>
        ${results.map(r=>`<button class="compareRow" data-act="stock" data-val="${r.k}" title="${r.count} completed forecasts through ${date(stocks[r.k].dates.at(-1))}">
          <b>${r.k}</b><span>${pct(r.coverage,1)}</span><span class="${r.mae<r.baselineMae?'up':''}">${pct(r.mae)}</span><span class="${r.baselineMae<r.mae?'up':''}">${pct(r.baselineMae)}</span>
        </button>`).join('')}
      </div>
      <p class="small">Green marks the smaller unrounded error. Select a row to inspect that stock. Histories may cover different periods.</p>
    </section>`);
  }
  if(!test.count)return;
  const update=()=>{
    disconnect?.();
    testRow=+$('#pick').value;
    const r=test.rows[testRow], hit=r.actual>=r.low&&r.actual<=r.high;
    const through=s.prices.slice(0,r.origin+1);
    const length=Math.max(25,app.h*2);
    const label=date(s.dates[r.origin]);
    $('#pick').setAttribute('aria-valuetext',label);
    $('#origin').textContent=`Using prices through ${label} to predict the close on ${date(s.dates[r.end])}.`;
    $('#resolved').innerHTML=`<div class="stats">${stat('Median',usd(r.mid),'violet')}${stat('Actual',usd(r.actual))}${stat('Error',pct(Math.abs(r.actual-r.mid)/r.actual))}</div>
       <p class="note"><b class="${hit?'up':'down'}">${hit?'Inside':'Outside'} the range</b> of ${usd(r.low)} to ${usd(r.high)}.</p>`;
    disconnect=Charts.plot($('.plot'),{prices:through.slice(-length),dates:s.dates.slice(r.origin+1-length,r.origin+1),projection:StockModel.forecast(through,app.h,app.mode),actual:s.prices.slice(r.origin,r.end+1),label:'Historical forecast and actual closes'});
  };
  $('#pick').oninput=update;
  update();
}
function portfolioView(a){
  const curve=equityCurve(app.orders,stocks);
  const colors=['#52e2b0','#b39bff','#7bb8ff','#efbd6c','#f58795','#82c2c9'];
  main.innerHTML=`<section class="card pad port">
    <div class="line"><h1>Paper portfolio</h1><button class="btn" data-act="trade">${icon('trade')}Paper trade</button></div>
    <div class="bigprice"><strong>${usd(a.value)}</strong><span class="change ${tone(a.gain)}">${money(a.gain)} (${change(a.gain/10000)})</span></div>
    <div class="market-info">From $10,000 in practice cash</div>
    ${curve.prices.length>1?drawArea:''}
    <div class="allocation">${a.positions.map((p,i)=>`<span title="${p.symbol} · ${pct(p.value/a.value)}" style="width:${100*p.value/a.value}%;background:${colors[i%6]}"></span>`).join('')}</div>
    <div class="stats">${stat('Cash',usd(a.cash))}${stat('Invested',usd(a.value-a.cash))}${stat('Realized',money(a.realized),tone(a.realized))}</div>
  </section>
  <section class="card pad">
    <div class="line"><h2>Holdings</h2><button class="link" data-act="choose">Select stock</button></div>
    ${a.positions.length?a.positions.map((p,i)=>`<div class="position">
      <div class="line">
        <button class="symbol" data-act="stock" data-val="${p.symbol}">${logo(p.symbol)}<span><b>${p.symbol}</b><small>${p.qty} × ${usd(p.price)} · ${date(stocks[p.symbol].dates.at(-1))}</small></span></button>
        <button class="btn sub" data-act="trade" data-val="${p.symbol}">Trade</button>
      </div>
      <div class="stats">${stat('Avg. cost',usd(p.avg))}${stat('Value',usd(p.value))}${stat('Open P&L',money(p.gain),tone(p.gain))}</div>
      <div class="caption small row details"><i class="dot" style="color:${colors[i%6]}"></i>${pct(p.value/a.value,1)} of portfolio</div>
    </div>`).join(''):`<div class="empty"><p class="dim">No open positions. Pick a stock and simulate a purchase at any available close.</p><button class="btn sub" data-act="trade">Trade ${app.symbol}</button></div>`}
  </section>
  ${app.orders.length?`<section class="card pad"><div class="line"><h2>Trade history</h2><button class="link" data-act="export">Export CSV</button></div>
    <table class="orders"><thead><tr><th>Date</th><th>Trade</th><th>Shares</th><th>Price</th></tr></thead><tbody>
    ${[...app.orders].reverse().map(o=>`<tr><td>${date(o.date)}</td><td><small class="${o.side==='buy'?'up':'down'}">${o.side}</small> ${o.symbol}</td><td>${o.qty}</td><td>${usd(o.price)}</td></tr>`).join('')}</tbody></table>
    <div class="line details"><button class="link" data-act="undo">Undo last trade</button><button class="link danger" data-act="reset">Reset portfolio</button></div>
  </section>`:''}`;
  if(curve.prices.length>1)disconnect=Charts.plot($('.plot'),{...curve,label:'Practice account value'});
}
function watch(a){
  const scroll=$('#watchrows')?.scrollTop||0;
  const dates=new Set(app.watch.map(k=>stocks[k].dates.at(-1)));
  sidebar.innerHTML=`<section class="card watch">
    <div class="line wl-head"><h2>Watchlist</h2><button class="iconbtn" data-act="choose" aria-label="Add or remove stocks" title="Add or remove stocks">${icon('plus')}</button></div>
    <div class="line heads"><span>Company</span><div class="row"><span>Price / Change</span>${select('span','Watchlist performance period',Object.fromEntries(Object.keys(watchRanges).map(k=>[k,k])))}</div></div>
    <div id="watchrows">${app.watch.map(k=>{
      const t=stocks[k],prices=t.prices.slice(-1-watchRanges[app.span]),last=prices.at(-1);
      const diff=last/prices[0]-1,short=app.span!=='All'&&prices.length<=watchRanges[app.span];
      const label=short?'Full available history':app.span;
      return `<button class="wl-row ${app.symbol===k?'active':''}" data-act="stock" data-val="${k}" title="${date(t.dates.at(-1))} · ${label} return" ${app.symbol===k?'aria-current="true"':''}>
        <span class="wl-left">${logo(k)}<span><strong>${k}</strong><small>${esc(t.name)}</small></span></span>
        ${Charts.spark(prices)}
        <span class="wl-price"><strong>${usd(last)}</strong><small class="${tone(diff)}">${change(diff)}${short?'*':''}</small></span>
      </button>`;
    }).join('')}</div>
    <div class="line watchfoot">
      <span>${dates.size===1?date([...dates][0])+' close':'Mixed closing dates'}</span>
      <button data-act="refresh" ${refreshing?'disabled':''}>${icon('refresh')}${refreshing?'Updating…':'Refresh'}</button>
    </div>
    ${app.watch.some(k=>app.span!=='All'&&stocks[k].prices.length<=watchRanges[app.span])?'<p class="small" style="padding:0 18px 14px">* Full available history</p>':''}
  </section>
  ${screen==='portfolio'?'':`<section class="card cash"><div class="line"><h2 class="label">${icon('wallet')}Paper portfolio</h2><a class="link" href="#portfolio">View</a></div>
    <strong>${usd(a.value)}</strong><span class="small">${usd(a.cash)} available cash</span></section>`}`;
  $('#watchrows').scrollTop=scroll;
}
function render(){
  disconnect?.();disconnect=null;
  marketInfo();
  screen=['portfolio','backtest','scores'].includes(location.hash.slice(1))?location.hash.slice(1):'forecast';
  document.querySelectorAll('nav a').forEach(a=>a.hash==='#'+screen?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  const a=account(),s=stocks[app.symbol];
  if(ranges[app.history]>s.prices.length-1)app.history='All';
  if(screen==='forecast')forecastView(s);
  else if(screen==='scores')scoreView();
  else if(screen==='backtest')backtestView(s);
  else portfolioView(a);
  watch(a);
}
function switchStock(symbol){
  if(!stocks[symbol])return;
  dialog.close();app.symbol=symbol;testRow=null;save();
  if(screen==='scores' && !stocks[symbol].custom)scoreFilter('scope/'+symbol,false);
  if(screen==='portfolio'||(screen==='scores'&&stocks[symbol].custom))location.hash='forecast';else render();
  if(screen==='backtest'||screen==='scores'||matchMedia('(max-width:990px)').matches)window.scrollTo(0,0);
}
function modal(title,html){
  dialog.innerHTML=`<div class="line dialog-top"><h2 id="dialogTitle">${title}</h2><button type="button" class="iconbtn" aria-label="Close" data-act="close">${icon('close')}</button></div>${html}`;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
function choose(){
  modal('Stocks',`<div class="stack">
    <input type="search" id="search" aria-label="Find a stock" placeholder="Search ticker or company" autofocus>
    <div id="matches"></div><button class="btn sub" data-act="import">${icon('upload')}Import another stock</button>
  </div>`);
  listMatches();
  $('#search').oninput=listMatches;
}
function listMatches(){
  const q=$('#search').value.trim().toLowerCase(),matches=Object.values(stocks).filter(s=>(s.symbol+' '+s.name).toLowerCase().includes(q));
  $('#matches').innerHTML=matches.map(s=>{
    const k=s.symbol,added=app.watch.includes(k);
    return `<div class="line match"><button class="row" data-act="stock" data-val="${k}">${logo(k)}<span><strong>${k}</strong><small>${esc(s.name)}</small></span></button>
      <button class="btn sub" data-act="pin" data-val="${k}" aria-label="${added?'Remove':'Add'} ${k} ${added?'from':'to'} watchlist" ${added&&app.watch.length===1?'disabled':''}>${added?'Remove':'Add'}</button>
      ${s.custom?`<button class="iconbtn" aria-label="Delete ${k} CSV" data-act="delete" data-val="${k}">${icon('close')}</button>`:''}</div>`;
  }).join('')||'<p>No match. Import a CSV to chart a different ticker.</p>';
}
function importData(){
  modal('Import daily prices',`<form id="csv" class="form">
    <p>Use 127 to 5,000 daily USD closes, adjusted for splits. Include a Date column (YYYY-MM-DD) and a Close column. Other columns are ignored.</p>
    <label>Ticker<input name="ticker" maxlength="10" autocomplete="off" required placeholder="e.g. AMZN" autocapitalize="characters"></label>
    <label>CSV file<input name="file" type="file" accept=".csv,text/csv" required></label>
    <small>Stored in this browser. Use a unique ticker for each stock. Reimport under the same name to update your own series.</small>
    <div class="error" role="alert"></div>
    <button class="btn">Import and chart</button>
  </form>`);
  $('#csv').onsubmit=async e=>{
    e.preventDefault();
    const form=e.target,file=form.elements.file.files[0],k=form.elements.ticker.value.trim().toUpperCase();
    try{
      if(!validSymbol(k))throw Error('Start with a letter. Use letters, numbers, periods or hyphens.');
      if(base[k])throw Error('This symbol is built in. Use another label, such as '+k+'-CSV.');
      if(!file||file.size>2e6)throw Error('Choose a CSV file no larger than 2 MB.');
      const history=Ledger.parseCSV(await file.text());
      if(!form.isConnected || !dialog.open)return;
      if(history.dates.at(-1)>new Date().toISOString().slice(0,10))throw Error('Remove future dates from your file.');
      if(!compatible(k,history))throw Error('Keep each traded date and its original close. Try a different ticker to chart this history.');
      if(app.custom[k]&&!confirm('Replace the saved '+k+' price history?'))return;
      app.custom[k]=history;
      stocks[k]={symbol:k,name:'Imported CSV',custom:true,...history};
      if(!app.watch.includes(k))app.watch.unshift(k);
      location.hash='forecast';switchStock(k);
      tell(k+' imported · '+history.dates.length+' closes');
    }catch(err){form.querySelector('.error').textContent=err.message}
  };
}
function compatible(symbol,history){
  return app.orders.filter(o=>o.symbol===symbol).every(o=>history.prices[history.dates.indexOf(o.date)]===o.price);
}
async function checkForUpdates(manual=false){
  if(refreshing||dialog.open)return;
  refreshing=true;checkedAt=Date.now();marketInfo();
  let updated=false;
  try{
    const [data,book]=await getMarket();
    if(dialog.open)return;
    const latest=data.dates.at(-1);
    if(latest<sharedData.dates.at(-1))throw Error('Earlier snapshot');
    const changed=latest!==sharedData.dates.at(-1)||JSON.stringify(book)!==JSON.stringify(archive);
    if(changed){
      const replacements={};
      for(const stock of data.stocks){
        const next={...stock,dates:data.dates};
        if(!safeHistory(next)||!base[stock.symbol])throw Error('Unexpected market data');
        if(!compatible(stock.symbol,next)&&next.dates.at(-1)>=stocks[stock.symbol].dates.at(-1)){
          warn('A saved purchase price differs from the latest market history. Existing quotes were retained.');
          return;
        }
        replacements[stock.symbol]=next;
      }
      for(const [key,s] of Object.entries(replacements)){
        base[key]=s;
        if(s.dates.at(-1)>=stocks[key].dates.at(-1))stocks[key]=s;
      }
      sharedData=data;archive=book;testRow=null;updated=true;
    }
    connectionFailed=false;
  }catch{
    connectionFailed=true;
  }finally{
    refreshing=false;
    if(updated)render();else marketInfo();
  }
  if(manual){
    if(connectionFailed){tell('Update failed. Keeping the last available prices and scores.');return}
    if(sharedData.dates.at(-1)<lastMarketDay())return refreshProvider();
    tell(updated?'New closing prices or scores loaded.':'Up to date through '+date(sharedData.dates.at(-1))+'.');
  }
}
function refresh(){return checkForUpdates(true)}
async function refreshProvider(){
  const symbols=[...new Set([...app.watch,app.symbol,...account().positions.map(p=>p.symbol)])].filter(k=>base[k]);
  if(!symbols.length){tell('Use Import CSV to refresh custom stocks.');return}
  refreshing=true;marketInfo();watch(account());
  let next=0,failed=0,blocked=0,updated=0;
  async function download(){
    while(next<symbols.length){
      const symbol=symbols[next++];
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),13000);
      try{
        const response=await fetch('https://pubmarks.github.io/datasets/stocks/'+symbol+'/ohlcv.csv',{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!response.ok)throw Error();
        const lines=(await response.text()).trim().split(/\r?\n/);
        const history=Ledger.parseCSV([lines.shift(),...lines.slice(-5000)].join('\n'));
        if(history.dates.at(-1)>lastMarketDay()||!MarketCalendar.isSession(history.dates.at(-1)))throw Error();
        if(base[symbol].dates.some((d,i)=>history.prices[history.dates.indexOf(d)]!==base[symbol].prices[i])){blocked++;continue}
        if(history.dates.at(-1)<=stocks[symbol].dates.at(-1))continue;
        if(!compatible(symbol,history)){blocked++;continue}
        const keep=app.orders.find(o=>o.symbol===symbol);
        const start=keep?Math.min(history.dates.indexOf(keep.date),history.dates.length-504):history.dates.length-504;
        const from=Math.max(0,start);
        app.cache[symbol]={dates:history.dates.slice(from),prices:history.prices.slice(from)};
        stocks[symbol]={...base[symbol],...app.cache[symbol]};updated++;
      }catch{failed++}
      finally{clearTimeout(timeout)}
    }
  }
  await Promise.all(Array.from({length:4},download));
  refreshing=false;save();testRow=null;render();
  tell([updated?updated+' local charts updated. Shared scores wait for the scheduled update.':failed||blocked?'No updates applied.':'No newer closes found.',failed?failed+' downloads failed. Saved prices retained.':'',blocked?blocked+' histories disagreed with stored prices and were skipped.':''].filter(Boolean).join(' '));
}
function trade(symbol=app.symbol,side='buy'){
  if(refreshing){tell('Please wait for the price refresh to finish.');return}
  const a=account(),s=stocks[symbol],qty=a.positions.find(p=>p.symbol===symbol)?.qty||0;
  const allowed=s.dates.map((d,i)=>({d,i})).filter(({d})=>d>=(app.orders.at(-1)?.date||'')).reverse();
  const options=allowed.map(({d,i})=>`<option value="${i}">${date(d)}</option>`).join('');
  const symbols=[...new Set([symbol,...app.watch,...Object.keys(stocks)])];
  modal('Paper trade',`<form id="order" class="form">
    <label>Stock<select id="asset">${symbols.map(k=>`<option value="${k}">${k} · ${esc(stocks[k].name)}</option>`).join('')}</select></label>
    <div class="switch"><button type="button" id="buy" aria-pressed="${side==='buy'}">Buy</button><button type="button" class="sell" id="sell" aria-pressed="${side==='sell'}">Sell</button></div>
    <label>Closing date<select id="fill" ${allowed.length?'':'disabled'}>${options||'<option>No eligible dates</option>'}</select></label>
    <small>${allowed.length?'Choose an earlier close to see how a trade played out. Trades must stay in date order.':'This stock has no closes on or after your last trade. Refresh prices or choose another stock.'}</small>
    <label>Shares<input id="qty" type="number" min="1" step="1" inputmode="numeric" value="1" required></label>
    <div class="totals">
      <div class="line"><span class="dim">Price per share</span><b id="perShare"></b></div>
      <div class="line"><span class="dim">Available cash</span><b>${usd(a.cash)}</b></div>
      <div class="line"><span class="dim">Shares owned</span><b>${qty}</b></div>
      <div class="line"><span class="dim">Trade value</span><b id="total"></b></div>
      <div class="line"><span class="dim">Cash after trade</span><b id="balance"></b></div>
      <div id="outcome" class="small"></div>
    </div>
    <div class="error" role="alert"></div>
    <button class="btn" id="confirm">Confirm paper trade</button>
  </form>`);
  $('#asset').onchange=e=>trade(e.target.value,side);
  const order=()=>({symbol,side,qty:Number($('#qty').value),price:s.prices[+$('#fill').value],date:s.dates[+$('#fill').value]});
  function preview(){
    const o=order(),value=o.qty*o.price;
    $('#buy').setAttribute('aria-pressed',side==='buy');
    $('#sell').setAttribute('aria-pressed',side==='sell');
    $('#confirm').textContent=(side==='buy'?'Buy ':'Sell ')+symbol+' · Paper trade';
    $('#perShare').textContent=allowed.length?usd(o.price):'—';
    $('#total').textContent=allowed.length&&o.qty>0&&Number.isSafeInteger(o.qty)?usd(value):'—';
    $('#balance').textContent='—';$('#outcome').textContent='';
    $('#confirm').disabled=true;
    if(!allowed.length)return;
    try{
      const next=Ledger.account([...app.orders,o],quotes());
      $('#balance').textContent=usd(next.cash);
      $('#confirm').disabled=false;
      $('#order .error').textContent='';
      const end=StockModel.forecast(s.prices,app.h,app.mode,projectionLag(s)).at(-1);
      const position=next.positions.find(p=>p.symbol===symbol);
      if(position)$('#outcome').textContent=`At the latest close, the new position is worth ${usd(position.value)}. Its modeled 80% range in ${sessions(app.h+projectionLag(s))} from that close is ${usd(end.low*position.qty)} to ${usd(end.high*position.qty)}.`;
    }catch(err){$('#order .error').textContent=err.message}
  }
  $('#buy').onclick=()=>{side='buy';preview()};
  $('#sell').onclick=()=>{side='sell';preview()};
  $('#qty').oninput=preview;
  $('#fill').onchange=preview;
  $('#order').onsubmit=e=>{
    e.preventDefault();
    if(refreshing||!allowed.length)return;
    const o=order();
    try{
      const next=[...app.orders,o];
      Ledger.account(next,quotes());
      app.orders=next;app.symbol=o.symbol;
      save();dialog.close();
      if(screen!=='portfolio')location.hash='portfolio';else render();
      tell((side==='buy'?'Bought ':'Sold ')+o.qty+' '+o.symbol+' at '+usd(o.price)+' · Simulation');
    }catch(err){$('#order .error').textContent=err.message}
  };
  preview();
}
function help(){
  modal('How Stock Lab works',`<div class="stack">
    <section><h3>Prices</h3><p>The starting data covers ${base.AAPL.dates.length} trading days through ${date(base.AAPL.dates.at(-1))}. Stock Lab checks for published daily closes and scores automatically. Prices come from <a target="_blank" rel="noreferrer" href="https://github.com/Pubmarks/datasets">Pubmarks</a>. The December 22, 2026 close comes from <a href="https://stockanalysis.com/stocks/aapl/history/" target="_blank" rel="noreferrer">Stock Analysis</a>. If the shared feed is behind, Refresh also checks Pubmarks directly for built-in watchlist symbols, the selected stock and open holdings. These local updates cannot change the published record. Imported CSVs stay in this browser and update only when you reimport.</p></section>
    <section><h3>Forward scores</h3><p>See Scores for locked predictions from December 23, 2026 onward. Only closing prices from future trading sessions can settle them. Missing prices delay scoring. The <a href="https://www.nyse.com/markets/hours-calendars" target="_blank" rel="noreferrer">NYSE calendar</a> sets each due date, including early closes.</p></section>
    <section><h3>Reading the chart</h3><p>Pick a stock from the watchlist or tap its ticker. Drag across the chart to inspect a point. Price history and the forecast use separate time scales and the same dollar scale. The + labels count trading sessions ahead. A month is 21 trading sessions. Chart returns cover the selected history. Watchlist returns use their own period.</p></section>
    <section><h3>Two models</h3><p>Both estimate volatility from the last 126 daily log returns. Trend uses one quarter of their mean as the daily drift. That fraction is a design choice. Flat uses zero drift, so its median stays at the last close.</p></section>
    <section><h3>What the purple band means</h3><p>At each future step the outer band spans the 10th to 90th percentiles. The inner band spans the middle 50%. The model assumes independent normal log returns and constant volatility. Large jumps, changing conditions and uncertainty in those estimates can put prices far outside the band.</p></section>
    <section><h3>Checking the forecast</h3><p>The backtest uses up to 252 completed forecasts. Each uses only closes available at that point. Windows overlap and share data. A good result on these stocks may not repeat.</p></section>
    <section><h3>Practice account</h3><p>Trades use the selected close and average cost. Portfolio values use each stock’s last available price. The simulation excludes taxes, fees, dividends and slippage. Use split-adjusted daily USD prices. If a stock split changes a previous trade’s price, refresh skips that series.</p></section>
    <p>For education only. No investment advice or real orders. Practice records stay on this browser and can be lost if its data is cleared.</p>
  </div>`);
}
function exportTrades(){
  const csv=['Date,Symbol,Side,Shares,Price,Value',...app.orders.map(o=>[o.date,o.symbol,o.side,o.qty,o.price.toFixed(2),(o.qty*o.price).toFixed(2)].join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  const a=document.createElement('a');a.href=url;a.download='stock-lab-paper-trades.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}
function confirmAction(title,body,label,action){
  modal(title,`<div class="stack"><p>${esc(body)}</p><button class="btn danger" id="yes">${label}</button><button class="btn sub" data-act="close">Cancel</button></div>`);
  $('#yes').onclick=()=>{dialog.close();action();save();render()};
}
const actions={
  record:symbol=>{
    Object.assign(scoreState,{scope:symbol,h:app.h,status:'all',limit:24});
    location.hash='scores';
  },
  chartStock:symbol=>{
    dialog.close();app.symbol=symbol;app.h=scoreState.h;app.mode='trend';save();location.hash='forecast';
  },
  scoreFilter, scoreDetail:showScore, downloadForecast:exportForecasts,
  moreScores:()=>{scoreState.limit+=40;scoreView()},
  close:()=>dialog.close(), choose, import:importData, help, refresh, export:exportTrades, stock:switchStock,trade,
  period:k=>{app.history=k;save();render();document.querySelector('[data-val="'+k+'"]')?.focus({preventScroll:true})},
  pin:k=>{
    if(app.watch.includes(k))app.watch=app.watch.filter(name=>name!==k);
    else app.watch.unshift(k);
    save();if(screen==='backtest'||screen==='scores')render();else watch(account());listMatches();
  },
  delete:k=>{
    if(app.orders.some(o=>o.symbol===k)){
      modal('Import in use','<p>Trade history depends on these closes. Undo the related trades or reset your paper portfolio before deleting this import.</p>');return;
    }
    confirmAction('Delete '+k+'?', 'This removes the imported prices from this browser.', 'Delete import',()=>{
      delete app.custom[k]; delete stocks[k];
      app.watch=app.watch.filter(name=>name!==k);
      if(!app.watch.length)app.watch=['AAPL'];
      if(app.symbol===k)app.symbol=app.watch[0];
    });
  },
  reset:()=>confirmAction('Reset paper portfolio?', 'Remove all practice trades and restore $10,000 in cash. Your watchlist and imports will stay here.', 'Reset portfolio',()=>app.orders=[]),
  undo:()=>{
    const o=app.orders.at(-1);
    confirmAction('Undo last trade?',`Remove the ${o.side} of ${o.qty} ${o.symbol} at ${usd(o.price)} on ${date(o.date)}.`,'Undo trade',()=>app.orders.pop());
  },
};
document.addEventListener('click',e=>{
  const button=e.target.closest('[data-act]');
  if(button&&app)actions[button.dataset.act]?.(button.dataset.val);
});
document.addEventListener('change',e=>{
  const field=e.target.dataset.field;
  if(!field)return;
  app[field]=field==='h'?Number(e.target.value):e.target.value;save();
  if(field==='span')watch(account());else{testRow=null;render()}
  document.querySelector('[data-field="'+field+'"]')?.focus({preventScroll:true});
});
dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return;
  const box=dialog.getBoundingClientRect();
  if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();
});
window.addEventListener('hashchange',()=>{if(app){testRow=null;render();window.scrollTo(0,0)}});
window.addEventListener('storage',e=>{
  if(e.key===storeKey){writing=false;warn('Stock Lab changed in another tab. Reload this page to continue from the saved account. Changes here will not be saved.')}
});
async function readJSON(file){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
    const r=await fetch('./'+file,{cache:'no-store',signal:controller.signal});
    if(!r.ok)throw Error('Unable to load '+file);
    return await r.json();
  }finally{clearTimeout(timer)}
}
async function getMarket(){
  const [data,book]=await Promise.all([readJSON('closes.json'),readJSON('forecasts.json').catch(()=>null)]);
  if(book?.version!==1||!Array.isArray(book.batches)||!book.batches.length){
    if(archive)throw Error('Missing record');
    return [data,null];
  }
  if(archive && book.batches.length<archive.batches.length)throw Error('Earlier record');
  return [data,book];
}
async function init(){
  [sharedData,archive]=await getMarket();
  checkedAt=Date.now();
  restore(sharedData);
  render();
  const check=()=>{
    if(document.hidden||dialog.open)return;
    marketInfo();
    if(Date.now()-checkedAt>=15*60*1000)checkForUpdates();
  };
  document.addEventListener('visibilitychange',check);
  window.setInterval(check,60000);
}
init().catch(err=>{
  console.error(err);
  main.innerHTML='<div class="card pad stack"><p>Stock Lab could not start. Check your connection and retry.</p><button id="retry" class="btn">Retry</button></div>';
  $('#retry').onclick=()=>location.reload();
});

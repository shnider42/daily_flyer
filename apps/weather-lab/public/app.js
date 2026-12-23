'use strict';
(()=>{
const $=sel=>document.querySelector(sel);
const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const read=(key,init)=>{try{return JSON.parse(localStorage.getItem('weatherLab.'+key))??init}catch{return init}};
const save=(key,v)=>{try{localStorage.setItem('weatherLab.'+key,JSON.stringify(v))}catch{}};
const fmt=Charts.fmt, finite=Number.isFinite, keys=Object.keys, entries=Object.entries;
const dates=city=>keys(city?.days||{}).sort();
const pretty=d=>fmt(d,{weekday:'short',month:'short',day:'numeric'});
const name=c=>esc(c.name)+(c.state?', '+esc(c.state):'');
const localTime=(stamp,c)=>new Date(stamp).toLocaleString('en-US',{timeZone:c.tz,month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const root='https://github.com/shnider42/daily_flyer';
const supported=['forecast','hourly','radar','snow','scores','backtest','sources'];
const mapPage=p=>p==='radar'||p==='snow';
const needsArchive=p=>p==='forecast'||p==='scores'||p==='backtest';
const view=()=>supported.includes(location.hash.slice(1))?location.hash.slice(1):'forecast';
const model=id=>id==='median'?'Lab median':id==='adaptive'?'Adaptive':id==='nws'?'US NWS':esc(models[id]);
const active=v=>v?' aria-pressed="true"':' aria-pressed="false"';
const colors=['#71caff','#ffb571','#ee8fb3','#83d6b8','#aab6ff','#efdd95','#6edde3','#dc91f2','#c2d4e3'];
const dot=id=>`<i style="background:${id==='median'?'#b79bff':id==='adaptive'?'#54e3b4':colors[keys(models).indexOf(id)]}"></i>`;
let unit=read('unit','F'),watch=read('watch',['BOS','ORH','JFK','ORD','MCI','MIA','SEA']);
let cities=[],models={},city,archive,forecastDay,metric='hi',scoreKey='hi',lead=1,overlay='',busy=false,notice;
let other=read('other',[]), searchHits=[], searchController, token=0, archiveFailed=false;
let scoreRows=[];
const getCity=id=>[...cities,...other].find(c=>c.id===id);
const convert=(v,k,delta=false)=>WX.convert(v,k,unit,delta);
function amount(v,k,exact=false,delta=false){
  if (!finite(v)) return '—';
  const n=convert(v,k,delta);
  if(k==='precip')return n.toFixed(unit==='F'?2:1)+(unit==='F'?' in':' mm');
  if(k==='wind')return Math.round(n)+(unit==='F'?' mph':' km/h');
  if(k==='pop')return Math.round(n)+'%';
  return n.toFixed(exact?1:0)+'°';
}
function axis(k){
  const wet=k==='precip';
  return {extra:overlay?model(overlay):'',minStep:wet?(unit==='C'?1:0.01):1,wide:wet,zero:wet||k==='wind',
    tick:v=>wet?(+v.toFixed(3)).toString():k==='wind'?+v.toFixed(1):(+v.toFixed(1))+'°'};
}
function chartFormat(v,k){
  if(!finite(v)) return '—';
  return k==='precip'?v.toFixed(unit==='F'?2:1)+(unit==='F'?' in':' mm'):
    k==='wind'?Math.round(v)+(unit==='F'?' mph':' km/h'):v.toFixed(1)+'°';
}
function toast(message){
  clearTimeout(notice);$('#toast').textContent=message;$('#toast').hidden=false;
  notice=setTimeout(()=>$('#toast').hidden=true,3200);
}
function warn(message=''){
  $('#warn').textContent=message;$('#warn').hidden=!message;
}
function tabs(attr, items,current,label){
  return `<div class="switch" role="group" aria-label="${label}">${entries(items).map(([k,v])=>`<button data-${attr}="${k}"${active(k===String(current))}>${v}</button>`).join('')}</div>`;
}
function place(){
  const fav=watch.includes(city.id);
  return `<div class="between place"><div><div class="row">
    <button class="city" data-act="search" title="Choose location"><h1>${name(city)}</h1>${icon('down')}</button>
    <button class="iconbtn favorite" data-act="favorite" aria-label="${fav?'Remove from':'Add to'} watchlist"${active(fav)}>${icon('star')}</button>
    </div><div class="meta">${icon('pin')}${city.station?esc(city.airport)+' · '+esc(city.station):'On demand · '+esc(city.tz)}</div></div>
    <div class="time">${city.at?`<span class="dot ${Date.now()-Date.parse(city.at)>12*36e5?'stale':''}"></span>Updated ${esc(localTime(city.at,city))}`:'Awaiting data'}</div></div>
    ${city.station&&['forecast','hourly','radar','snow'].includes(view())?'<div id="alerts"></div>':''}`;
}
function watchlist(){
  const list=watch.map(getCity).filter(Boolean);
  return `<section class="panel watch"><div class="between"><h2>Watchlist</h2><button class="iconbtn add" data-act="search" aria-label="Find a city" title="Find a city">${icon('plus')}</button></div>
    ${list.map(c=>{
      const d=WX.dayAt(c.tz),entry=c.days?.[d],nums=dates(c).filter(k=>k>=d).map(k=>c.days[k].median.hi),old=Date.now()-Date.parse(c.at)>12*36e5;
      return `<button class="cityrow" data-city="${esc(c.id)}"${active(c.id===city.id)}><span><b>${esc(c.name)}</b><small>${esc(c.state)}${old?' · Stale':''}</small></span>
        ${nums.length?Charts.spark(nums):'<span></span>'}${entry?sky(WX.condition(entry)):'<span></span>'}<b>${amount(entry?.median.hi,'hi')}</b></button>`;
    }).join('')}
    <button class="find" data-act="search">${icon('search')} Find a location</button>
    <p class="small">${list.length?'Today’s highs · 7-day trend':'Star a location to save it here.'}</p>
  </section>`;
}
function revisions(){
  const before=city.previous;
  if(!before?.days)return '';
  const ds=dates(city).filter(d=>before.days[d]);
  if(!ds.length)return '';
  const metrics=['hi','lo','pop','precip','wind'];
  const precision={hi:1,lo:1,pop:1,wind:1,precip:unit==='C'?1:2};
  const suffix={hi:'°',lo:'°',pop:' pp',precip:unit==='C'?' mm':' in',wind:unit==='C'?' km/h':' mph'};
  const delta=(date,k)=>{
    const a=before.days[date]?.[k], b=city.days[date].median[k];
    if(!finite(a)||!finite(b))return null;
    return +convert(b-a,k,true).toFixed(precision[k]);
  };
  const changes=ds.flatMap(date=>metrics.map(k=>({date,k,amount:delta(date,k)}))).filter(x=>x.amount);
  const count=new Set(changes.map(c=>c.date)).size;
  const cells=(d,k)=>{
    const a=before.days[d]?.[k], b=city.days[d].median[k], v=delta(d,k);
    if(v===null)return '<td>—</td>';
    const title=amount(a,k,true)+' → '+amount(b,k,true);
    return `<td title="${title}" class="${v===0?'flat':v>0?'higher':'lower'}">${v===0?'0':(v>0?'+':'')+v+suffix[k]}</td>`;
  };
  return `<section class="panel pad changes"><div class="between"><h2>Forecast changes</h2><small>${count} of ${ds.length} days changed</small></div>
    <p class="small sub">Compared with ${esc(localTime(before.at,city))}. Chance changes are in percentage points.</p>
    <div class="scroll"><table><thead><tr><th>Date</th><th>High</th><th>Low</th><th>Peak chance</th><th>Precip.</th><th>Wind</th></tr></thead>
    <tbody>${ds.map(d=>`<tr class="${d===forecastDay?'chosen':''}"><td><button class="pick" data-revision="${d}">${pretty(d)}</button></td>${metrics.map(k=>cells(d,k)).join('')}</tr>`).join('')}</tbody></table></div>
    <p class="small sub">Select a date to see its latest outlook. Changes can reflect models entering or leaving the forecast. Zero means no change at the precision shown.</p></section>`;
}
function publishedNote(entry){
  if(!archive)return '';
  const history=Object.values(archive.issued).filter(b=>b.targets[forecastDay]?.median).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
  if(!history.length)return '';
  const first=history[0], m=first.targets[forecastDay].median;
  return `<details class="record"><summary>First published forecast for ${pretty(forecastDay)}</summary>
    <p class="small sub">Saved ${esc(localTime(first.at,city))}. The original prediction stays fixed for scoring.</p>
    <div class="scroll"><table><thead><tr><th>Outlook</th><th>High</th><th>Low</th><th>Precip.</th></tr></thead>
      <tbody>${[['First published',m],['Latest',entry.median]].map(([name,r])=>`<tr><td>${name}</td>${['hi','lo','precip'].map(k=>`<td>${amount(r[k],k,true)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
function spread(entry) {
  const k=metric,vals=WX.values(entry,k);
  if(!vals.length)return '';
  const low=Math.min(...vals), high=Math.max(...vals), mid=entry.median[k],range=high-low;
  const sorted=entries(entry.models).filter(([,m])=>finite(m[k])).sort((a,b)=>a[1][k]-b[1][k]);
  const pos=v=>range?3+94*(v-low)/range:50;
  const wet=WX.values(entry,'precip');
  const n=wet.filter(x=>x>=.01).length;
  return `<section class="panel pad spread"><div class="between"><h2>${{hi:'High',lo:'Low',precip:'Precipitation',wind:'Wind'}[k]} spread</h2><small>${fmt(forecastDay)}</small></div>
    <div class="range"><b>${amount(range,k,true,true)}</b> across ${vals.length} forecasts</div>
    <div class="rail">${sorted.map(([id,m])=>`<i title="${model(id)} · ${amount(m[k],k,true)}" style="left:${pos(m[k])}%"></i>`).join('')}<em style="left:${pos(mid)}%"></em></div>
    <div class="between bounds"><span>${amount(low,k,true)}<small>${model(sorted[0][0])}</small></span><span>${amount(high,k,true)}<small>${model(sorted.at(-1)[0])}</small></span></div>
    ${wet.length?`<p class="wet">${icon('rain')}<span><b>${n} of ${wet.length}</b> predict measurable precipitation.</span></p>`:''}
    <a class="link" href="#sources">How the median works ${icon('right')}</a></section>`;
}
function summary(entry){
  const m=entry.median, label=WX.condition(entry), today=WX.dayAt(city.tz);
  return `<div class="summary"><div class="hero">${sky(label)}
      <div class="high">${amount(m.hi,'hi')}</div><div class="condition"><strong>${label}</strong>
      <span>${today===forecastDay?'Today’s high':fmt(forecastDay)+' high'} · Low ${amount(m.lo,'lo')}</span></div></div>
    <div class="facts">${[['drop','Peak chance','pop'],['rain','Total precip.','precip'],['wind','Max wind','wind']].map(([ic,label,k])=>
    `<div title="${k==='pop'?'Median of each model’s highest hourly precipitation probability':'Median across reporting sources'}"><span>${icon(ic)}${label}</span><strong>${amount(m[k],k)}</strong></div>`).join('')}</div></div>`;
}
function week(){
  const today=WX.dayAt(city.tz);
  return `<div class="week" aria-label="Select date">${dates(city).map(d=>{
    const entry=city.days[d],m=entry.median;
    return `<button data-day="${d}"${active(d===forecastDay)} title="${pretty(d)} · ${keys(entry.models).length} forecasts"><b>${today===d?'Today':fmt(d,{weekday:'short'})}</b>
      ${sky(WX.condition(entry))}<span>${amount(m.hi,'hi')} <span>${amount(m.lo,'lo')}</span></span><small>${icon('drop')} ${amount(m.pop,'pop')}</small></button>`;
  }).join('')}</div>`;
}
function comparison(entry){
  const items={median:entry.median,...(Object.keys(entry.adaptive||{}).length?{adaptive:entry.adaptive}:{}),...entry.models};
  return `<section class="panel pad"><div class="between"><h2>Forecasts for ${pretty(forecastDay)}</h2>
    <small>${keys(entry.models).length} sources</small></div>
    <p class="small sub">Select a source to overlay its forecast on the chart.</p>
    <div class="scroll"><table><thead><tr><th>Source</th><th>High</th><th>Low</th><th>Peak chance</th><th>Precip.</th><th>Wind</th></tr></thead>
      <tbody>${entries(items).map(([id,row])=>`<tr class="${id==='median'?'median':id==='adaptive'?'adaptive-row':id===overlay?'selected':''}"><td>
        ${id==='median'||(id==='adaptive'&&!finite(row[metric]))?dot(id)+model(id):`<button class="pick" data-overlay="${id}" ${active(overlay===id)}>${dot(id)}${model(id)}${overlay===id?icon('check'):''}</button>`}</td>
        ${['hi','lo','pop','precip','wind'].map(k=>`<td>${amount(row[k],k,true)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div><p class="small sub">Peak chance is the highest hourly chance of precipitation. A dash means the source did not supply that value.</p>${publishedNote(entry)}</section>`;
}
function legend(replay=false){
  return `<div class="legend">${archive&&(replay||metric!=='wind')?'<span class="observed">Observed</span>':''}<span class="predicted">${replay?'Replay median':'Forecast median'}</span><span class="band">Model range</span>${overlay&&!replay?`<button class="overlay" data-overlay="${overlay}">${model(overlay)} ${icon('close')}</button>`:''}</div>`;
}
function plotMarkup(){
  return '<div id="plot" tabindex="0" role="slider" aria-label="Explore daily values with the arrow keys"></div>';
}
function forecast(){
  const ds=dates(city);
  if(!ds.includes(forecastDay)) forecastDay=ds.find(d=>d>=WX.dayAt(city.tz))||ds[0];
  const entry=city.days?.[forecastDay];
  if(!entry) return `<section class="panel pad">${place()}<p class="empty">No complete outlook is available. Choose a different city or refresh.</p></section>`;
  return `<section class="panel pad overview">${place()}${summary(entry)}
    <div class="between chartbar"><h2>${{hi:'Daily high',lo:'Daily low',precip:'Precipitation',wind:'Maximum wind'}[metric]} <span>${metric==='precip'?(unit==='C'?'mm':'in'):metric==='wind'?(unit==='C'?'km/h':'mph'):'°'+unit}</span></h2>
      ${tabs('metric',{hi:'High',lo:'Low',precip:'Precip',wind:'Wind'},metric,'Forecast metric')}</div>
    ${legend()}${plotMarkup()}${week()}<div class="week-links">
      <a class="link" href="#hourly">${icon('clock')}Next 48 hours</a>
      <a class="link" href="#radar">${icon('radar')}Radar</a>
      <a class="link" href="#snow">${icon('snow')}Snowfall</a>
    </div></section><section id="adaptive" hidden></section>${comparison(entry)}${revisions()}`;
}
function plotForecast(){
  const ds=dates(city), points=[];
  if(!ds.length) return;
  if(archive && metric!=='wind'){
    for(let i=-7;i<0;i++){
      const date=WX.offset(ds[0],i);
      points.push({date,obs:convert(archive.observed[date]?.[metric],metric)});
    }
    if(!points.some(p=>finite(p.obs))) points.length=0;
  }
  ds.forEach(date=>{
    const entry=city.days[date];
    const vals=WX.values(entry,metric).map(v=>convert(v,metric));
    points.push({date,fore:convert(entry.median[metric],metric),
      low:vals.length?Math.min(...vals):null,high:vals.length?Math.max(...vals):null,
      extra:convert((overlay==='adaptive'?entry.adaptive:entry.models[overlay])?.[metric],metric)});
  });
  Charts.plot($('#plot'),points,{axis:axis(metric),format:v=>chartFormat(v,metric),focus:forecastDay,
    choose:d=>{if(d!==forecastDay){forecastDay=d;render()}}});
}
function grades(replay){
  const title=replay?'Historical backtest':'Published scores';
  const desc=replay?'Four global models reconstructed from hourly forecasts made 24 hours ahead. Each day is compared with the station’s observed high or low.':'The first daytime forecast is saved once a day. Completed station reports settle each prediction. Missing reports stay pending.';
  let head=`<section class="panel pad">${place()}<div class="section"><h2>${title}</h2><p class="sub">${desc}</p></div>`;
  if(!city.station) return head+'<p class="empty">This location has on-demand forecasts only. Choose a tracked station to see its scores.</p><button class="btn" data-act="search">Choose a station</button></section>';
  if(!archive) return head+'<p class="empty">'+(archiveFailed?'Station history unavailable. Refresh to try again.':'Loading station history…')+'</p></section>';
  if(replay&&scoreKey==='precip') scoreKey='hi';
  scoreRows=WX.rows(archive,replay,lead);
  const results=WX.scores(scoreRows,scoreKey),med=results.find(o=>o.model==='median');
  const val=v=>amount(v,scoreKey,true,true);
  const settled=scoreRows.filter(r=>finite(r.obs?.[scoreKey])&&finite(r.pred.median?.[scoreKey])).length;
  head+=`<div class="between controls">${tabs('scorekey',replay?{hi:'High',lo:'Low'}:{hi:'High',lo:'Low',precip:'Precip'},scoreKey,'Metric')}
    ${replay?'<span class="small">24-hour lead · Last 14 days</span>':`<label>Lead <select aria-label="Lead time" id="lead">${[1,2,3,4,5,6].map(d=>`<option value="${d}" ${lead===d?'selected':''}>${d} day${d===1?'':'s'} ahead</option>`).join('')}</select></label>`}</div>
    <div class="stats"><div><small>Days scored</small><strong>${settled} / ${scoreRows.length}</strong></div><div><small>Lab mean absolute error</small><strong>${med?val(med.mae):'—'}</strong></div><div><small>Lab average bias</small><strong>${med?(med.bias>0?'+':'')+val(med.bias):'—'}</strong></div></div>`;
  if(replay&&scoreRows.length)head+=legend(true)+plotMarkup();
  if(!results.length)head+=`<div class="pending"><h3>${scoreRows.length?'Waiting for station reports':'No forecasts for this period yet'}</h3>
    <p class="sub">${scoreRows.length?'The first target is '+pretty(scoreRows[0].date)+'. Results appear once the full day is reported.':'This page will update when complete data arrives.'}</p>
    ${replay?'':'<a class="link" href="#backtest">Explore historical results '+icon('right')+'</a>'}</div>`;
  else head+=`<div class="scroll"><table><thead><tr><th>Forecast</th><th>Mean absolute error</th><th>Bias</th><th>Days</th></tr></thead><tbody>
    ${results.map(r=>`<tr class="${r.model==='median'?'median':r.model==='adaptive'?'adaptive-row':''}"><td>${dot(r.model)}${model(r.model)}</td><td>${val(r.mae)}</td><td>${r.bias>0?'+':''}${val(r.bias)}</td><td>${r.n}</td></tr>`).join('')}</tbody></table></div>
    <p class="small sub">Lower absolute error is better. Positive bias means the forecast ran high. Coverage varies by source, so check the day counts.</p>`;
  head+='</section>';if(results.length)head+='<section id="duel"></section>';
  if(!scoreRows.length) return head;
  const hasAdaptive=scoreRows.some(r=>finite(r.pred.adaptive?.[scoreKey]));
  return head+`<section class="panel pad"><div class="between"><h2>${replay?'Replay':'Forecast'} record</h2><button class="link" data-act="export">${icon('download')} Export CSV</button></div>
    <div class="scroll"><table><thead><tr><th>Target</th>${replay?'':'<th>Issued¹</th>'}<th>Lab median</th>${hasAdaptive?'<th>Adaptive</th>':''}<th>Observed</th><th>${hasAdaptive?'Median error':'Abs. error'}</th>${hasAdaptive?'<th>Adaptive error</th>':''}</tr></thead>
    <tbody>${[...scoreRows].reverse().map(r=>{
      const forecast=r.pred.median?.[scoreKey], actual=r.obs?.[scoreKey], blend=r.pred.adaptive?.[scoreKey];
      return `<tr><td>${pretty(r.date)}</td>${replay?'':'<td>'+esc(localTime(r.at,city))+'</td>'}<td class="violet">${amount(forecast,scoreKey,true)}</td>${hasAdaptive?'<td>'+amount(blend,scoreKey,true)+'</td>':''}
        <td>${finite(actual)?amount(actual,scoreKey,true):'Pending'}</td><td>${finite(actual)&&finite(forecast)?val(Math.abs(forecast-actual)):'—'}</td>${hasAdaptive?'<td>'+(finite(actual)&&finite(blend)?val(Math.abs(blend-actual)):'—')+'</td>':''}</tr>`;
    }).join('')}</tbody></table></div>
    <p class="small sub">${replay?'A reconstruction from archived model runs. Published scores are kept separately.':'¹ Issuance times shown in the station’s time zone.'} CSV includes every source.</p></section>`;
}
function plotReplay(){
  if(!archive||!city.station||!$('#plot'))return;
  const k=scoreKey;
  const points=scoreRows.map(r=>{
    const a=Object.values(r.pred).map(v=>convert(v[k],k)).filter(finite);
    return {date:r.date,fore:convert(r.pred.median[k],k),obs:convert(r.obs?.[k],k),low:Math.min(...a),high:Math.max(...a)};
  });
  Charts.plot($('#plot'),points,{axis:axis(k),format:v=>chartFormat(v,k),replay:true});
}
function exportCSV(){
  const k=scoreKey, suffix=k==='precip'?(unit==='F'?'in':'mm'):unit;
  const content=[['station','type','lead','issued_utc','target','model','metric','unit','forecast','observed','absolute_error']];
  const num=x=>finite(x)?+x.toFixed(4):'';
  for(const r of scoreRows)for(const [id,p] of entries(r.pred)){
    const a=convert(p[k],k),b=convert(r.obs?.[k],k);
    content.push([city.station,view(),r.at?lead+'d':'24h',r.at||'',r.date,id,k,suffix,num(a),num(b),finite(a)&&finite(b)?num(Math.abs(a-b)):'']);
  }
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([content.map(c=>c.join(',')).join('\r\n')],{type:'text/csv'}));
  a.download='weather-lab-'+city.id+'-'+view()+'-'+k+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function sources(){
  const origins=['Europe','United States','Germany','Canada','Japan','France','United Kingdom','China','United States'];
  return `<section class="panel pad method">${place()}<div class="section"><h2>Forecast sources</h2>
    <p>The Lab requests one global model per forecast center through <a href="https://open-meteo.com/en/docs">Open-Meteo</a>. For tracked US locations it also requests the <a href="https://www.weather.gov/documentation/services-web-api">National Weather Service</a> hourly forecast, using only complete local days.</p>
    <div class="scroll"><table><thead><tr><th>Product</th><th>Origin</th><th>Days available</th></tr></thead><tbody>
      ${keys(models).map((id,i)=>`<tr><td>${dot(id)}${esc(models[id])}</td><td>${origins[i]}</td><td>${dates(city).filter(d=>city.days[d].models[id]).length} / 7</td></tr>`).join('')}</tbody></table></div></div>
    <h3>Reading the forecast</h3>
    <p>Each plotted estimate is the median of the available forecasts for that variable. The shaded band spans the lowest and highest values. Models share inputs and can be wrong together. The range has no guaranteed probability of covering the outcome.</p>
    <p>The weather icon shows the most common condition group. Peak chance uses the median of the sources’ highest hourly precipitation probabilities. Precipitation is the daily water equivalent of rain and frozen precipitation. A wet model predicts at least 0.01 inch. Wind is the maximum sustained speed at 10 m.</p>
    <h3>Station readings and hourly forecasts</h3>
    <p>Observed conditions come directly from the <a href="https://www.weather.gov/documentation/services-web-api">NWS station feed</a>. Reports may arrive late. The large daily temperature is the predicted high. Only complete daily station reports are used for scoring.</p>
    <p>The hourly view fetches the global models directly from <a href="https://open-meteo.com/en/docs">Open-Meteo</a> and takes the median of each field. It can differ from the scheduled daily forecast, which also includes NWS when available. Times are local. Precipitation, snowfall, gusts and precipitation probability describe the hour beginning at the displayed time.</p>
    <p>First wet hour means at least 0.01 inch of median precipitation. Outdoor windows use the median hourly chance and sustained wind. Daylight requires the entire hour to fall between sunrise and sunset. Missing values cannot qualify. The filters do not account for hazards or warnings. Check official alerts separately.</p>
    <p>Forecast changes use the preceding successful update for the same location and date. The original published forecast stays in the scoring record. Head-to-head comparisons count only dates with both forecasts and a station measurement. The smaller absolute error wins.</p>
    <h3>Radar and snowfall</h3>
    <p><a href="#radar">Radar</a> uses recent <a href="https://www.rainviewer.com/">RainViewer</a> composites from the past two hours. Times mark frame generation in the selected city’s time zone. Radar coverage is incomplete in some regions.</p>
    <p><a href="#snow">Snowfall</a> adds up hourly forecasts of new snow over 12, 24 or 48 hours, beginning at the next whole UTC hour. Each point shows the median of at least two complete forecasts from ECMWF IFS, NOAA GFS and DWD ICON via <a href="https://open-meteo.com/">Open-Meteo</a>. Melting, drifting and settling can change the depth on the ground.</p>
    <p>Opening Maps requests tiles for the visible area from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> and, on Radar, from RainViewer. The Snowfall view requests sample coordinates from Open-Meteo. Pan or zoom and select “Sample this area” to change the locations. Maps use <a href="https://leafletjs.com/">Leaflet</a>.</p>
    <h3>Local model weights</h3>
    <p>The adaptive forecast learns separately for each tracked station, forecast lead and measurement. It needs at least 14 shared days of published results from two or more models. While those scores accumulate, you see the median. Backtests are excluded. When ready, the weighted forecast gets its own score alongside the median.</p>
    <h3>How scores work</h3>
    <p>The public outlook checks for updates four times daily. Each station’s first successful run between 14:00 and 23:00 UTC locks forecasts for the next one to six local dates. The rolling 90-day record retains the original numbers. Missing measurements and incomplete days do not score.</p>
    <p>Daily highs, lows and precipitation come from <a href="https://mesonet.agron.iastate.edu/nws/clitable.php">NWS climate reports via Iowa State</a>. Kansas City’s December 20, 2026 backtest uses the completed day in the <a href="https://api.weather.gov/products/94d816cb-e89f-4081-b070-2703cfda1454">NWS monthly station report</a>. Observations use local standard time all year. During daylight saving time their day is shifted by one hour from the forecast day. A trace counts as zero measurable precipitation.</p>
    <p>The backtest reconstructs highs and lows from <a href="https://open-meteo.com/en/docs/previous-runs-api">archived hourly forecasts</a> at a fixed 24-hour lead for IFS, GFS, ICON and GEM. It requires all hours for each contributing model. It uses a different issue schedule from the public record.</p>
    <h3>Data and privacy</h3>
    <p>Forecast data adapted from <a href="https://open-meteo.com/">Open-Meteo</a> under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. City search uses GeoNames via Open-Meteo. Searching worldwide sends the query and the selected coordinates to this provider. Opening Hourly sends the location’s coordinates to Open-Meteo. Tracked station views request observations and point-based alerts from NWS. Alerts refresh about every five minutes while visible. Always check the official local forecast for the latest details. Your watchlist and units stay in this browser.</p>
    <p>Use <a href="https://www.weather.gov/">official weather alerts</a> for hazardous conditions. <a href="${root}/commits/feat/weather-lab/apps/weather-lab/public/data">Inspect the public record</a> or <a href="${root}/actions/workflows/weather-lab.yml">check the refresh schedule</a>.</p>
  </section>`;
}
const feedCache=new Map();
const activeFeeds=new Map();
function cancelFeeds(clear=false){
  for(const job of activeFeeds.values())job.ctrl.abort();
  activeFeeds.clear();
  if(clear)feedCache.clear();
}
function feed(name,c,fetcher,ttl,show){
  const key=name+'-'+c.id, saved=feedCache.get(key);
  if(saved && Date.now()-saved.time<(saved.value?ttl:45000) &&
    !(name==='hours'&&saved.value&&saved.value.hours[0].at+3600000<=Date.now())){
    show(saved.value);
    return;
  }
  const running=activeFeeds.get(key);
  if(running){running.show=show;return}
  const job={show,ctrl:new AbortController()};
  activeFeeds.set(key,job);
  const timeout=setTimeout(()=>job.ctrl.abort(),22000);
  fetcher(job.ctrl.signal).catch(()=>null).then(value=>{
    clearTimeout(timeout);
    if(activeFeeds.get(key)!==job)return;
    activeFeeds.delete(key);
    if(!value && saved?.value && name==='station')value=saved.value;
    feedCache.set(key,{time:Date.now(),value});
    if(feedCache.size>36)feedCache.delete(feedCache.keys().next().value);
    if(city?.id===c.id)job.show(value);
  });
}
function checkAlerts(){
  const box=$('#alerts'), c=city;
  if(!box||!c.station||document.hidden)return;
  if(!box.textContent)box.innerHTML=Notices.html(c,undefined);
  feed('alerts',c,s=>Notices.load(c,s),4*60000,data=>{
    if(!box.isConnected)return;
    const open=box.querySelector('details')?.open;
    box.innerHTML=Notices.html(c,data);
    if(open&&box.querySelector('details'))box.querySelector('details').open=true;
  });
}
function livePanels(){
  checkAlerts();
  const c=city, station=$('#station'), planner=$('#planner');
  if(station && c.station){
    station.innerHTML=Station.html(undefined,c,unit);
    feed('station',c,s=>Station.load(c,s),10*60000,data=>{
      if(station.isConnected)station.innerHTML=Station.html(data,c,unit);
    });
  }
  if(planner){
    feed('hours',c,s=>Hourly.load(c,models,s),30*60000,data=>{
      if(!planner.isConnected)return;
      if(!data){
        planner.innerHTML='<section class="pad panel"><h2>Hourly data unavailable</h2><p class="sub">The seven-day forecast is still available. Try the hourly feed again in a moment.</p><button class="btn" data-act="retryHours">Retry hourly forecast</button></section>';
        return;
      }
      const time=$('.place .time');
      time.textContent='Hourly data fetched '+localTime(data.at,c);
      Planner.mount(planner,{data,city:c,models,unit,amount});
    });
  }
}
function hourly(){
  return `<section class="panel pad hourplace">${place()}</section>
    <div id="planner"><section class="panel pad" role="status">Loading hourly forecasts for ${esc(city.name)}…</section></div>`;
}
function maps(){
  return `<section class="panel pad hourplace map-place">${place()}</section>${WeatherMaps.markup()}`;
}
function render(){
  if(!city) return;
  const page=view();
  Planner.unmount();
  WeatherMaps.unmount();
  document.title=city.name+' · Weather Lab · DFE';
  for (const a of document.querySelectorAll('nav a')) {
    if(a.hash==='#'+(mapPage(page)?'radar':page))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
  }
  for(const el of document.querySelectorAll('[data-unit]')) el.setAttribute('aria-pressed',el.dataset.unit===unit);
  if (city.at&&Date.now()-Date.parse(city.at)>12*36e5)warn('This outlook is more than 12 hours old. Refresh to check for newer data.');
  else if(archiveFailed)warn('The forecast is available, but station history could not be loaded. Refresh to retry.');
  else warn();
  $('#main').innerHTML=page==='forecast'?forecast():page==='hourly'?hourly():mapPage(page)?maps():page==='sources'?sources():grades(page==='backtest');
  const selected=city.days?.[forecastDay];
  $('#side').innerHTML=(((page==='forecast'||page==='hourly'||mapPage(page))&&city.station)?'<div id="station"></div>':'')+watchlist()+(page==='forecast'&&selected?spread(selected):`<section class="panel pad info"><h3>Weather Lab</h3><p>${cities.length} US stations with published forecasts. Search other cities worldwide for an on-demand outlook.</p><a class="link" href="#forecast">Open forecast ${icon('right')}</a></section>`);
  if($('#duel')) Duel.mount($('#duel'),{records:scoreRows,metric:scoreKey,models:{...models,adaptive:'Adaptive'},unit,replay:page==='backtest'});
  if(page==='hourly')$('.hourplace .time').textContent='Times shown in '+city.tz.replaceAll('_',' ');
  if(mapPage(page)){
    const t=$('.map-place .time');
    t.className='map-spot';
    t.innerHTML=icon('map')+'<span>Local time · '+esc(city.tz.replaceAll('_',' '))+'</span>';
    WeatherMaps.mount($('#mapPanel'),city,unit,page);
  }
  livePanels();
  if(page==='forecast'){
    plotForecast();
    Adaptive.mount($('#adaptive'),{city,forecastDay,metric,models,unit});
  }else if(page==='backtest')plotReplay();
}
async function select(c,keep=false){
  if(!c)return;
  const t=++token;
  if(!keep) searchController?.abort();
  if(c.id!==city?.id)cancelFeeds();
  city=c;archive=null;archiveFailed=false;
  if(keep && forecastDay<WX.dayAt(c.tz)) forecastDay=null;
  if(!keep){forecastDay=null;overlay=''}
  save('city',c.id);
  if(!keep){
    const url=new URL(location.href);
    if(c.station)url.searchParams.set('station',c.id);else url.searchParams.delete('station');
    history.replaceState(null,'',url);
  }
  if(!city.station&&['scores','backtest'].includes(view()))location.hash='forecast';
  render();
  if(!c.station||!needsArchive(view()))return;
  try {
    const a=await WX.request('data/'+c.id+'.json',AbortSignal.timeout(12000));
    if(t!==token)return;
    if(!a.observed||!a.issued||!a.replay)throw Error('Invalid station archive');
    archive=a;
  } catch {if(t!==token)return;archiveFailed=true}
  if(needsArchive(view()))render();
}
function storeOther(c){
  other=[c,...other.filter(v=>v.id!==c.id)].filter((v,i)=>i<8||watch.includes(v.id));
  save('other',other);
}
async function load(announce=false){
  if(busy)return;
  busy=true;
  const btn=$('[data-act=refresh]');btn.disabled=true;
  const t=token;
  try {
    const data=await WX.request('data/index.json',AbortSignal.timeout(15000));
    if(!data.cities?.length||!data.models)throw Error('Invalid index');
    if(token!==t)return;
    cities=data.cities;models=data.models;
    const before=city?.at;
    const station=new URL(location.href).searchParams.get('station')?.toUpperCase();
    const linked=cities.find(c=>c.station===station||c.id===station);
    let next=city?getCity(city.id):linked||getCity(read('city','BOS'));
    next??=cities[0];
    if(!next.station){
      try {
        const c=await WX.international(next,models,AbortSignal.timeout(15000));
        if(t!==token)return;
        next=c;storeOther(c);
      }catch{if(city)throw Error('Refresh failed')}
    }
    if(t!==token)return;
    if(announce)cancelFeeds(true);
    await select(next,true);
    if(announce)toast(view()==='hourly'?'Checking hourly forecasts…':next.at===before?'Already showing the latest published outlook.':'Outlook refreshed.');
  }catch {
    if(city)warn('Refresh failed. Showing the last available outlook.');
    else $('#main').innerHTML='<div class="panel pad"><h2>Forecast unavailable</h2><p class="sub">Could not load weather data. Check your connection and try again.</p><button class="btn" data-act="refresh">Retry</button></div>';
  }finally{busy=false;btn.disabled=false}
}
function matches(){
  const q=$('#query').value.trim().toLowerCase().replace(/^kci$|^kc$/,'kmci');
  return cities.filter(c=>[c.name,c.state,c.airport,c.station,c.name+', '+c.state].some(v=>v.toLowerCase().includes(q)));
}
function results(list,hit=false) {
  return list.map((c,i)=>`<button class="result" ${hit?'data-hit="'+i+'"':'data-city="'+esc(c.id)+'"'}><span>${name(c)}<small>${hit?esc(c.country)+' · On demand':esc(c.airport)+' · '+esc(c.station)}</small></span>${hit?icon('right'):'<span class="tag">Tracked</span>'}</button>`).join('');
}
function localSearch(){
  searchController?.abort();
  const list=matches();
  $('#results').innerHTML=results(list)+(list.length?'':'<p>Press Search to look worldwide.</p>');
}
function openSearch(){
  $('#query').value='';localSearch();
  $('#search').showModal();$('#query').focus();$('#results').scrollTop=0;
}
$('#lookup').onsubmit=async e=>{
  e.preventDefault();
  const q=$('#query').value.trim();
  if(q.length<2){localSearch();return}
  searchController?.abort();searchController=new AbortController();
  const signal=searchController.signal;
  const ctl=searchController;
  const timer=setTimeout(()=>ctl.abort('timeout'),16000);
  $('#results').innerHTML=results(matches())+'<p>Searching worldwide…</p>';
  try {
    const data=await WX.request('https://geocoding-api.open-meteo.com/v1/search?count=12&language=en&name='+encodeURIComponent(q),signal);
    if(signal.aborted)return;
    searchHits=(data.results||[]).filter(r=>finite(r.latitude)&&finite(r.longitude)&&Number.isInteger(r.id)&&r.timezone)
      .map(r=>({id:'geo'+r.id,name:r.name,state:r.admin1||r.country_code||'',country:r.country||'',lat:r.latitude,lon:r.longitude,tz:r.timezone}));
    $('#results').innerHTML=results(matches())+results(searchHits,true)||'<p>No locations found. Try another name or postal code.</p>';
  }catch{if(!signal.aborted||signal.reason==='timeout')$('#results').innerHTML=results(matches())+'<p>Worldwide search is unavailable. Try again or choose a tracked station.</p>'}
  finally{clearTimeout(timer)}
};
async function remote(c){
  searchController?.abort();
  const ctl=searchController=new AbortController();
  const timer=setTimeout(()=>ctl.abort('timeout'),20000);
  if($('#search').open)$('#results').innerHTML='<p>Getting the model forecasts…</p>';
  else toast('Getting the model forecasts…');
  try {
    const next=await WX.international(c,models,ctl.signal);
    if(ctl.signal.aborted)return;
    storeOther(next);$('#search').close();select(next);
    window.scrollTo(0,0);
    $('#toast').hidden=true;
  } catch {
    if(ctl.signal.aborted&&ctl.signal.reason!=='timeout')return;
    if($('#search').open)$('#results').innerHTML='<p>Could not retrieve this location. Try another city or a tracked station.</p>'+results(cities);
    else {toast('Could not refresh. Showing saved data.');select(c)}
  } finally{clearTimeout(timer)}
}
$('#query').oninput=localSearch;
$('#search').onclose=()=>searchController?.abort();
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  const d=b.dataset;
  if(d.act==='refresh')return load(true);
  if(!city)return;
  if(d.act==='retryHours'){feedCache.delete('hours-'+city.id);render();return}
  if(d.revision){forecastDay=d.revision;render();window.scrollTo(0,0);return}
  if(d.act==='search')return openSearch();
  if(d.act==='close')return $('#search').close();
  if(d.act==='export')return exportCSV();
  if(d.hit!=null)return remote(searchHits[+d.hit]);
  if(d.city){
    const c=getCity(d.city);
    if(!c.station)return remote(c);
    searchController?.abort();$('#search').close();select(c);window.scrollTo(0,0);return;
  }
  if(d.act==='favorite'){
    watch=watch.includes(city.id)?watch.filter(id=>id!==city.id):[city.id,...watch];
    save('watch',watch);
  }else if(d.unit){unit=d.unit;save('unit',unit)}
  else if(d.metric){metric=d.metric;if(overlay==='adaptive'&&!dates(city).some(date=>finite(city.days[date].adaptive?.[metric])))overlay='';}
  else if(d.day)forecastDay=d.day;
  else if(d.scorekey)scoreKey=d.scorekey;
  else if(d.overlay)overlay=d.overlay===overlay?'':d.overlay;
  else return;
  render();
  if(d.overlay)$('#plot')?.scrollIntoView({block:'center',behavior:'smooth'});
  if(e.detail===0) {
    const focusKey=keys(d)[0];
    const target=[...document.querySelectorAll('button')].find(v=>v.dataset[focusKey]===d[focusKey]);
    target?.focus({preventScroll:true});
  }
});
document.addEventListener('change',e=>{if(e.target.id==='lead'){lead=+e.target.value;render();$('#lead').focus({preventScroll:true})}});
window.addEventListener('hashchange',()=>{
  if(mapPage(view())&&WeatherMaps.switchLayer(view()))return;
  if(city?.station&&!archive&&needsArchive(view()))select(city,true);else render();
  window.scrollTo(0,0);
});
for(const el of document.querySelectorAll('[data-icon]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon));
setInterval(checkAlerts,5*60000);
document.addEventListener('visibilitychange',()=>{
  if(document.hidden||!city)return;
  checkAlerts();
  if(view()==='hourly'&&(!feedCache.get('hours-'+city.id)||Date.now()-feedCache.get('hours-'+city.id).time>30*60000))livePanels();
});
setInterval(()=>{if(!document.hidden&&!$('#search').open&&!mapPage(view())){if(city?.station)load();else if(view()==='hourly')livePanels()}},900000);
load();
})();

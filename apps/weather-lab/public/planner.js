'use strict';
const Planner=(()=>{
  const H=3600000, num=Number.isFinite;
  const wx=typeof module==='undefined'?WX:require('./weather.js');
  const options={duration:2, chance:30, wind:15, daylight:true};
  let horizon=24, metric='temp', focus=0, prevId, observer;
  function daylight(at,sun,full=false){
    return sun.some(s=>num(s.rise)&&num(s.set)&&s.rise<=at&&(full?at+H<=s.set:at<s.set));
  }
  function windows(data,f,now=Date.now()){
    const hits=[];
    for(let i=0;i<=data.hours.length-f.duration;i++){
      const hours=data.hours.slice(i,i+f.duration);
      if(hours[0].at<now) continue;
      if(!hours.every((h,j)=>h.at===hours[0].at+j*H && num(h.pop)&&h.pop<=f.chance &&
        num(h.wind)&&h.wind<=f.wind&&(!f.daylight||daylight(h.at,data.sun,true))))continue;
      const last=hits.at(-1);
      if(last&&last.end>=hours[0].at) last.end=hours.at(-1).at+H;
      else hits.push({index:i,start:hours[0].at,end:hours.at(-1).at+H});
    }
    return hits;
  }
  function summaries(hours){
    const defined=key=>hours.filter(h=>num(h[key]));
    const peak=key=>defined(key).sort((a,b)=>b[key]-a[key])[0];
    return {
      first:hours.find(h=>h.precip>=0.01),
      pop:peak('pop'),gust:peak('gust'),
      wetKnown:defined('precip').length===hours.length,
      snow:defined('snow').length===hours.length ? hours.reduce((s,h)=>s+h.snow,0):null,
    };
  }
  function unmount(){observer?.disconnect();observer=null}
  function mount(el,{data,city,unit,amount,models}){
    unmount();
    if(prevId!==city.id){focus=0;prevId=city.id}
    const dateAt=ms=>wx.dayAt(city.tz,new Date(ms));
    const day=ms=>new Date(ms).toLocaleString('en-US',{timeZone:city.tz,weekday:'short'});
    const timeFormat=new Intl.DateTimeFormat('en-US',{timeZone:city.tz,hour:'numeric',minute:'2-digit'});
    const clock=(ms,mins=false,zone=false)=>{
      if(zone)return new Date(ms).toLocaleTimeString('en-US',{timeZone:city.tz,hour:'numeric',minute:'2-digit',timeZoneName:'short'});
      const time=timeFormat.format(ms);
      return mins?time:time.replace(':00','');
    };
    const stamp=ms=>day(ms)+' '+clock(ms);
    const night=h=>data.sun.find(s=>s.date===dateAt(h.at)&&num(s.rise)&&num(s.set))&&!daylight(h.at,data.sun);
    const glyph=h=>sky(h.condition,night(h));
    const snow=v=>num(v)?(unit==='C'?(v*2.54).toFixed(1)+' cm':v.toFixed(2)+' in'):'—';
    const fmt=(v,k)=>k==='snow'?snow(v):amount(v,{gust:'wind',temp:'hi',feels:'hi',cloud:'pop'}[k]||k);
    const unitName=()=>metric==='wind'?(unit==='C'?'km/h':'mph'):metric==='pop'?'%':'°'+unit;
    const list=data.hours;
    const pickGroup=(name,pairs,current,label)=>`<div role="group" aria-label="${label}" class="switch">${pairs.map(([v,l])=>
      `<button data-${name}="${v}" aria-pressed="${current===v}">${l}</button>`).join('')}</div>`;
    function overview(hours){
      const s=summaries(hours);
      const item=(label,h,value,note)=>`<button data-eventmetric="${label==='Strongest gust'?'wind':'pop'}" data-at="${h?list.indexOf(h):0}" ${h?'':'disabled'}><small>${label}</small>
        <b>${value}</b><span>${note}</span></button>`;
      return `<div class="events">${item('First wet hour',s.first,s.first?stamp(s.first.at):s.wetKnown?'None':'Unknown',
        s.first?fmt(s.first.precip,'precip'):'Next '+horizon+' hours')}
        ${item('Peak chance',s.pop,fmt(s.pop?.pop,'pop'),s.pop?stamp(s.pop.at):'Unavailable')}
        ${item('Strongest gust',s.gust,fmt(s.gust?.gust,'gust'),s.gust?stamp(s.gust.at):'Unavailable')}</div>`;
    }
    function detail(h){
      const s=data.sun.find(s=>s.date===dateAt(h.at));
      const range=h.ranges[metric], details=[['temp','Temp'],['feels','Feels like'],['pop','Chance'],['precip','Precip.'],['wind','Wind'],['gust','Gust']];
      const count=h.counts[metric];
      return `<div class="hourcaption"><div class="hourlabel">${glyph(h)}<div><b>${day(h.at)} · ${clock(h.at,true,true)}</b><small>${h.condition}</small></div></div>
        <div class="sunclock">${s?.rise?'Rise '+clock(s.rise,true):''}${s?.set?' &nbsp; Set '+clock(s.set,true):''}</div></div>
        <div class="hourstats">${details.map(([k,l])=>`<div><small>${l}</small><strong>${fmt(h[k],k)}</strong></div>`).join('')}</div>
        <div class="hourmeta"><span>${count&&range?count+' model'+(count===1?'':'s')+' · '+fmt(range[0],metric)+' to '+fmt(range[1],metric):'No model range'}</span>
        <span>${h.counts.precip?h.wet+' of '+h.counts.precip+' predict ≥ '+(unit==='C'?'0.254 mm':'0.01 in'):'No precipitation data'}</span></div>`;
    }
    function plannerForm(){
      const menu=(name,label,choices,format)=>`<label>${label}<select data-filter="${name}">${choices.map(n=>`<option value="${n}" ${options[name]===n?'selected':''}>${format(n)}</option>`).join('')}</select></label>`;
      return `<section class="panel pad plan"><h2>Find an outdoor window</h2>
        <p class="small sub">Find consecutive full hours in the next 48 hours. Check official alerts for other hazards.</p>
        <div class="planform">${menu('duration','Duration',[1,2,3,4,6],n=>n+' hr')}${menu('chance','Max precip. chance',[0,10,20,30,40,50,60,80,100],n=>n+'%')}
        ${menu('wind','Max wind',[5,10,15,20,25,30,40,60],n=>fmt(n,'wind'))}
        <label class="checkbox"><input data-filter="daylight" type="checkbox" ${options.daylight?'checked':''}>Daylight only</label></div>
        <div id="matches" aria-live="polite"></div></section>`;
    }
    function fillMatches(){
      const hits=windows(data,options);
      el.querySelector('#matches').innerHTML=hits.length?hits.map(({index,start,end})=>{
        const rows=list.filter(h=>h.at>=start&&h.at<end);
        const max=k=>Math.max(...rows.map(h=>h[k]));
        return `<button class="match" data-jump="${index}"><div><b>${stamp(start)} – ${dateAt(start)===dateAt(end)?clock(end):stamp(end)}</b>
          <small>${(end-start)/H} hr · Up to ${fmt(max('pop'),'pop')} chance · Wind up to ${fmt(max('wind'),'wind')}</small></div>${icon('right')}</button>`;
      }).join(''):'<p class="small sub">No complete window meets these limits. Try fewer hours or adjust a limit.</p>';
    }
    function table(hours){
      return `<section class="panel pad hourtable"><div class="between"><h2>Hourly breakdown</h2>
        <button class="link" data-download="hours">${icon('download')}Export CSV</button></div>
        <p class="small sub">Local time at the start of each hour. Precipitation includes melted snow.</p>
        <div class="scroll"><table><thead><tr><th>Hour</th><th>Temp</th><th>Feels</th><th>Chance</th><th>Precip.</th><th>Snow</th><th>Wind</th><th>Gust</th><th>Cloud</th></tr></thead>
        <tbody>${hours.map((h,i)=>`<tr data-hour="${i}"><td><button class="pick" data-jump="${i}">${glyph(h)}${day(h.at)} ${clock(h.at)}</button></td>
          ${['temp','feels','pop','precip','snow','wind','gust','cloud'].map(k=>`<td>${fmt(h[k],k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
          <p class="small sub">Forecasts by <a class="link" href="https://open-meteo.com/">Open-Meteo</a> · ${data.sources.map(id=>models[id]).join(', ')}.</p></section>`;
    }
    function exportHours(){
      const f=unit==='F', speed=f?'mph':'kmh', liquid=f?'in':'mm';
      const csv=[['start_utc','time_zone','temp_'+unit,'feels_'+unit,'chance_percent','precip_'+liquid,'snow_'+(f?'in':'cm'),'wind_'+speed,'gust_'+speed,'cloud_percent','reporting_temp','reporting_chance','wet_models','reporting_precip']];
      for(const h of list.slice(0,horizon)){
        const n=(k,kind)=>num(h[k])?+wx.convert(h[k],kind,unit).toFixed(3):'';
        csv.push([new Date(h.at).toISOString(),city.tz,n('temp','hi'),n('feels','hi'),h.pop,n('precip','precip'),
          num(h.snow)?+(h.snow*(f?1:2.54)).toFixed(3):'',n('wind','wind'),n('gust','wind'),h.cloud,
          h.counts.temp,h.counts.pop,h.wet,h.counts.precip]);
      }
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([csv.map(r=>r.join(',')).join('\r\n')],{type:'text/csv'}));
      a.download='weather-lab-'+city.id+'-'+horizon+'h.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
    }
    function chart(){
      const plot=el.querySelector('.hourplot'),w=plot.clientWidth,h=plot.clientHeight;
      if(w<80)return;
      const rows=list.slice(0,horizon),keys=metric==='temp'?['temp','feels']:metric==='wind'?['wind','gust']:['pop'];
      const indexed=rows.map(row=>keys.map(key=>wx.convert(row[key],metric==='temp'?'hi':metric,unit)));
      const vals=indexed.flat().filter(num);
      if(!vals.length){plot.textContent='No measurements for this metric.';return}
      const start=12,end=w-47,dx=(end-start)/rows.length,top=25,bottom=h-35;
      const lo=metric==='temp'?Math.min(...vals)-1:0,hi=metric==='pop'?100:Math.max(...vals)+1;
      const step=metric==='pop'?25:Math.max(1,Math.ceil((hi-lo)/4));
      const min=Math.floor(lo/step)*step,max=Math.ceil(hi/step)*step;
      const x=i=>+(start+(i+.5)*dx).toFixed(2);
      const y=v=>+(bottom-(bottom-top)*(v-min)/(max-min)).toFixed(2);
      let svg=`<svg width="${w}" height="${h}" aria-hidden="true">
        <defs><linearGradient id="hourfill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#ab91ff" stop-opacity=".22"/><stop offset="1" stop-color="#ab91ff" stop-opacity=".015"/></linearGradient></defs>`;
      for(let i=0;i<rows.length;i++){
        if(night(rows[i])) svg+=`<rect x="${x(i)-dx/2}" width="${dx+0.15}" y="${top}" height="${bottom-top}" fill="#060b13" opacity=".6"/>`;
        if(i>0&&dateAt(rows[i-1].at)!==dateAt(rows[i].at))
          svg+=`<path d="M${x(i)-dx/2} ${top}V${bottom}" stroke="#778499" stroke-dasharray="3 5"/>`;
      }
      for(let v=min;v<=max;v+=step)svg+=`<path d="M${start} ${y(v)}H${end}" stroke="#36404d" stroke-dasharray="3 5"/>
        <text x="${w-1}" y="${y(v)+4}" text-anchor="end">${v}${metric==='pop'?'%':metric==='temp'?'°':''}</text>`;
      const every=[1,2,3,4,6,8,12,24].find(n=>n*dx>=58)||24;
      for(let i=0;i<rows.length;i+=every){
        const label=clock(rows[i].at).replace(/\s/,'').toLowerCase();
        svg+=`<text x="${Math.max(22,x(i))}" y="${h-10}" text-anchor="middle">${label}</text>`;
      }
      for(let i=0;i<rows.length;i++){
        if((!i||dateAt(rows[i-1].at)!==dateAt(rows[i].at))&&x(i)<end-26){
          if(!i&&rows.slice(1).some((r,j)=>x(j+1)<x(0)+45&&dateAt(r.at)!==dateAt(rows[0].at)))continue;
          svg+=`<text x="${Math.max(12,x(i)-dx/2+1)}" y="11" style="fill:#bac6db">${day(rows[i].at)}</text>`;
        }
      }
      if(metric==='pop'){
        indexed.forEach(([v],i)=>{if(num(v))svg+=`<rect x="${x(i)-dx*.36}" y="${y(v)}" width="${dx*.72}" height="${Math.max(1,bottom-y(v))}" rx="2" fill="#76beff" opacity=".86"/>`});
      }else{
        keys.forEach((k,n)=>{
          let pts=[];
          function stroke(){
            if(!pts.length)return;
            if(n===0)svg+=`<polygon fill="url(#hourfill)" points="${pts[0][0]},${bottom} ${pts.join(' ')} ${pts.at(-1)[0]},${bottom}"/>`;
            svg+=`<polyline points="${pts.join(' ')}" stroke-linejoin="round" stroke-linecap="round" fill="none" stroke="${n?'#ffcb78':'#b79aff'}" stroke-width="${n?1.8:2.7}" ${n?'stroke-dasharray="5 5"':''}/>`;
            if(pts.length===1||dx>27)for(const [px,py] of pts)svg+=`<circle cx="${px}" cy="${py}" r="${n?1.7:2.6}" fill="${n?'#ffcb78':'#b79aff'}"/>`;
            pts=[];
          }
          indexed.forEach((values,i)=>{if(num(values[n]))pts.push([x(i),y(values[n])]);else stroke()});
          stroke();
        });
      }
      plot.innerHTML=svg+'</svg><span class="hair"></span><span class="point"></span>';
      const hair=plot.querySelector('.hair'),point=plot.querySelector('.point');
      function cursor(i){
        const prev=focus;
        focus=Math.max(0,Math.min(i,horizon-1));
        const row=rows[focus],v=indexed[focus][0];
        hair.style.left=point.style.left=x(focus)+'px';
        point.hidden=!num(v);
        if(num(v))point.style.top=y(v)+'px';
        plot.setAttribute('aria-valuenow',focus+1);
        plot.setAttribute('aria-valuetext',stamp(row.at)+' '+fmt(row[metric],metric));
        el.querySelector('.hourdetails').innerHTML=detail(row);
        el.querySelector('[data-hour="'+prev+'"]')?.classList.remove('chosen');
        el.querySelector('[data-hour="'+focus+'"]')?.classList.add('chosen');
        el.querySelector('[data-step="-1"]').disabled=focus===0;
        el.querySelector('[data-step="1"]').disabled=focus===horizon-1;
      }
      const locate=e=>cursor(Math.floor((e.clientX-plot.getBoundingClientRect().left-start)/dx));
      plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);locate(e)};
      plot.onpointermove=e=>{if(e.buttons)locate(e)};
      plot.onkeydown=e=>{
        if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
          e.preventDefault();cursor(({Home:0,End:horizon-1,ArrowLeft:focus-1,ArrowRight:focus+1})[e.key]);
        }
      };
      el.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>cursor(focus+Number(b.dataset.step)));
      cursor(focus);
    }
    function draw(){
      unmount();
      focus=Math.min(focus,horizon-1);
      const rows=list.slice(0,horizon);
      const [primary,second]=metric==='temp'?['Temperature','Feels like']:metric==='wind'?['Wind','Gusts']:['Precipitation chance',''];
      const s=summaries(rows);
      el.innerHTML=`<section class="panel pad hourpanel">
        <div class="between hourhead"><h2>Hourly forecast</h2>${pickGroup('horizon',[[12,'12h'],[24,'24h'],[48,'48h']],horizon,'Forecast length')}</div>
        ${overview(rows)}
        <div class="between hourbar">${pickGroup('variable',[['temp','Temp'],['pop','Precip'],['wind','Wind']],metric,'Hourly metric')}
        <div class="legend"><span class="${metric==='pop'?'rainbar':'predicted'}">${primary} (${unitName()})</span>${second?'<span class="aux">'+second+'</span>':''}</div></div>
        <div class="hourplot" role="slider" aria-label="Forecast hour" tabindex="0" aria-valuemin="1" aria-valuemax="${horizon}"></div>
        <div class="hourselect"><button class="iconbtn" data-step="-1" aria-label="Previous hour">${icon('right')}</button>
        <span>Tap or drag to inspect an hour</span><button class="iconbtn" data-step="1" aria-label="Next hour">${icon('right')}</button></div>
        <div class="hourdetails"></div>
        ${s.snow>0?`<p class="snowline">Snowfall over these ${horizon} hours · ${snow(s.snow)} using hourly medians</p>`:''}
      </section>${plannerForm()}${table(rows)}`;
      fillMatches();
      chart();
      observer=new ResizeObserver(chart);
      observer.observe(el.querySelector('.hourplot'));
    }
    el.onchange=e=>{
      const k=e.target.dataset.filter;
      if(!k)return;
      options[k]=k==='daylight'?e.target.checked:Number(e.target.value);
      fillMatches();
    };
    el.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      const d=b.dataset;
      if(d.download)return exportHours();
      if(d.horizon)horizon=+d.horizon;
      else if(d.variable)metric=d.variable;
      else if(d.jump!==undefined || d.at!==undefined){
        focus=Number(d.jump??d.at);
        if(d.eventmetric)metric=d.eventmetric;
        if(focus>=horizon)horizon=48;
      }else return;
      draw();
      if(d.jump!==undefined)el.querySelector('.hourplot').scrollIntoView({block:'center'});
      if(e.detail===0)el.querySelector(d.horizon?'[data-horizon="'+horizon+'"]':d.variable?'[data-variable="'+metric+'"]':'.hourplot')?.focus({preventScroll:true});
    };
    draw();
  }
  return {mount,unmount,windows,daylight,summaries};
})();
if(typeof module!=='undefined')module.exports=Planner;

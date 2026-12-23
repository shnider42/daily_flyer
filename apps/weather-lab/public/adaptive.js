'use strict';
const Adaptive = (() => {
  const dateLabel = new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'});
  const labels={hi:'High',lo:'Low',precip:'Precip'};
  const saved = {};
  function format(v,key,unit,delta=false) {
    if (!Number.isFinite(v)) return '—';
    const x=WX.convert(v,key,unit,delta);
    if (key==='precip') return unit==='C'?x.toFixed(1)+' mm':x.toFixed(2)+' in';
    return x.toFixed(1)+'°'+unit;
  }

  function mount(el,{city,forecastDay,metric,models,unit}) {
    if (!el) return;
    const dates=Object.keys(city.days||{}).filter(d=>city.days[d].blend).sort();
    el.hidden=!city.station||!dates.length;
    if (el.hidden) return;
    const follow=saved.city!==city.id||saved.day!==forecastDay;
    if (follow||!dates.includes(saved.date))
      saved.date=dates.includes(forecastDay)?forecastDay:dates[0];
    if (follow||saved.metric!==metric)
      saved.key=Object.hasOwn(labels,metric)?metric:'hi';
    Object.assign(saved,{city:city.id,day:forecastDay,metric});
    el.classList.add('panel','pad','adaptive');
    el.innerHTML=`<div class="between ad-header"><h2>Adaptive forecast</h2>
        <select aria-label="Adaptive forecast date"></select></div>
      <div class="between ad-controls"><small></small>
        <div class="switch" role="group" aria-label="Adaptive forecast metric">
          ${Object.values(labels).map(label=>'<button type="button">'+label+'</button>').join('')}
        </div>
      </div>
      <div class="ad-output" aria-live="polite"></div>
      <details><summary>How local weighting works</summary>
        <p class="small sub">The Lab compares forecasts published for this station, lead time and metric against completed station reports. Historical backtests never count toward training.</p>
        <p class="small sub">At least two models must share 14 scored days. The Lab chooses the largest group covering at least 80% of the best-covered pair’s dates. It uses up to 90 days of records, giving lower average absolute errors more weight. A 28-day prior pulls weights toward equality while the sample is small.</p>
        <p class="small sub">The standard forecast remains the median. <a class="link" href="#scores">Compare published scores</a></p>
      </details>`;
    const selector=el.querySelector('select');
    const buttons=el.querySelectorAll('button');
    const output=el.querySelector('.ad-output');
    dates.forEach(d=>selector.add(new Option(dateLabel.format(new Date(d+'T12:00Z')),d)));
    selector.value=saved.date;
    selector.onchange=()=>{saved.date=selector.value;draw()};
    buttons.forEach((button,i)=>button.onclick=()=>{saved.key=Object.keys(labels)[i];draw()});

    function draw(){
      const key=saved.key;
      const item=city.days[saved.date], {lead,minimum}=item.blend;
      const stats=item.blend[key], n=stats.days;
      const ready=Number.isFinite(item.adaptive?.[key])&&!!stats.weights;
      const metricLabel=key==='precip'?'Precipitation':labels[key];
      const median=format(item.median[key],key,unit);
      el.querySelector('.ad-controls small').textContent=city.station+' · '+lead+' day'+(lead===1?'':'s')+' ahead';
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',key===Object.keys(labels)[i]));
      if (!ready) {
        const reason=stats.conflict?'High and low estimates crossed. The Lab is using the median.':
          !Number.isFinite(item.median[key])?'No source supplied this measurement.':
          'Using the median until at least two models have enough shared station reports.';
        output.innerHTML=`<div class="ad-warm"><div><small>${metricLabel} · median</small>
            <strong>${median}</strong></div>
          <div class="ad-progress"><b>${n} / ${minimum} shared days</b>
            <progress value="${Math.min(n,minimum)}" max="${minimum}" aria-label="Scored days toward adaptive forecast"></progress>
            <small>${reason}</small></div></div>`;
        return;
      }
      output.innerHTML=`<div class="ad-stats">
          <div><small>Adaptive ${metricLabel.toLowerCase()}</small><strong>${format(item.adaptive[key],key,unit)}</strong></div>
          <div><small>Lab median</small><strong>${median}</strong></div>
          <div><small>Shared days</small><strong>${n}</strong></div></div>
        <div class="ad-grid ad-labels"><span>Model</span><span>Avg. miss</span><span>Weight</span></div>`;
      for(const [id,w] of Object.entries(stats.weights).sort((a,b)=>b[1]-a[1])){
        const row=document.createElement('div');
        row.className='ad-grid ad-row';
        row.innerHTML=`<span></span><span>${format(stats.mae[id],key,unit,true)}</span>
          <span><i><em></em></i>${(100*w).toFixed(1)}%</span>`;
        row.firstElementChild.textContent=models[id]||id;
        row.querySelector('em').style.width=(100*w)+'%';
        output.append(row);
      }
      const through=document.createElement('small');
      through.textContent='Based on reports through '+dateLabel.format(new Date(stats.through+'T12:00Z'))+'.';
      output.append(through);
    }
    draw();
  }
  return {mount};
})();

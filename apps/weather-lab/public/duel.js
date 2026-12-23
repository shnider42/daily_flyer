'use strict';
const Duel = (() => {
  const weather = typeof module === 'undefined' ? WX : require('./weather.js');
  const remembered = new Map();
  const calendar = new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',timeZone:'UTC'});
  const dateLabel = iso => calendar.format(new Date(iso+'T12:00Z'));

  // Both forecasts must face the very same station reports. Comparing the
  // independent means in the all-model ranking could reward missing days.
  function compare(records, metric, a, b) {
    const days = [];
    const wins = [0,0];
    const sums = [0,0];
    let ties = 0;
    for (const {date,obs,pred} of records) {
      const actual = obs?.[metric];
      const predictions = [pred[a]?.[metric],pred[b]?.[metric]];
      if (![actual,...predictions].every(Number.isFinite)) continue;
      const errors = predictions.map(v => Math.abs(v-actual));
      const gap = errors[0]-errors[1];
      // Discard floating point noise before comparing decimal measurements.
      const winner = Math.abs(gap) < 1e-9 ? null : gap < 0 ? 0 : 1;
      if (winner === null) ties++; else wins[winner]++;
      sums[0]+=errors[0]; sums[1]+=errors[1];
      days.push({date,actual,predictions,errors,winner});
    }
    return {days,wins,ties,mae:sums.map(sum=>days.length ? sum/days.length : null)};
  }

  function choose(keys, preferred=[]) {
    let [a,b] = preferred.map(k=>keys.includes(k) ? k : null);
    a ||= keys.find(k=>k!==b);
    if (!b || a===b) b=keys.find(k=>k!==a);
    return [a,b];
  }

  function value(n, metric, unit, delta=false) {
    const v = weather.convert(n,metric,unit,delta);
    if (!Number.isFinite(v)) return '—';
    const rain = metric==='precip';
    const suffix = rain ? (unit==='C'?' mm':' in') : '°'+unit;
    const precision = rain ? (unit==='C'?2:4) : 2;
    return v.toLocaleString('en-US',{maximumFractionDigits:precision}) + suffix;
  }

  function mount(el,{records,metric,models,unit,replay}) {
    if (!el) return;
    const mode = replay ? 'backtest' : 'scores';
    const state = remembered.get(mode) || {};
    remembered.set(mode,state);
    const names = {median:replay?'Replay median':'Lab median',...models};
    const ids = Object.keys(names).filter(id=>records.some(r=>
      Number.isFinite(r.obs?.[metric]) && Number.isFinite(r.pred[id]?.[metric])));
    el.hidden = ids.length<2;
    if (el.hidden) return;
    const pair = choose(ids,state.pair);
    const fmt = (v,delta=false)=>value(v,metric,unit,delta);
    el.classList.add('panel','pad','duel');
    el.innerHTML = `<div class="between"><h2>Head to head</h2><small class="duel-count"></small></div>
      <div class="duel-pair">
        <label><span>A</span><select aria-label="First forecast"></select></label>
        <label><span>B</span><select aria-label="Second forecast"></select></label>
      </div><div class="duel-result"></div>`;
    const selectors = [...el.querySelectorAll('select')];
    selectors.forEach((select,i)=>{
      ids.forEach(id=>select.add(new Option(names[id],id)));
      select.value=pair[i];
      select.onchange=()=>{
        // Selecting the opposite source swaps the two without losing a pick.
        if (select.value===pair[1-i]) selectors[1-i].value=pair[1-i]=pair[i];
        pair[i]=select.value;
        state.pair=pair.slice();
        draw();
      };
    });
    const content = el.querySelector('.duel-result');
    function draw() {
      const {days,wins,ties,mae}=compare(records,metric,...pair);
      const n=days.length;
      el.querySelector('.duel-count').textContent=weather.metrics[metric]+' · '+n+' shared day'+(n===1?'':'s');
      if (!n) {
        content.innerHTML='<p class="sub" role="status">These forecasts have no scored dates in common. Try a different pair.</p>';
        return;
      }
      const highest = Math.max(...days.flatMap(d=>d.errors)) || 1;
      const counts = i=>`<div><b>${wins[i]} win${wins[i]===1?'':'s'}</b><small>${fmt(mae[i],true)} avg. miss</small></div>`;
      const bars=days.map(day=>`<span>${day.errors.map(e=>`<i style="height:${100*e/highest}%${e===0?';min-height:0':''}"></i>`).join('')}</span>`).join('');
      content.innerHTML=`<div class="duel-summary" role="status">${counts(0)}<small>${ties} tie${ties===1?'':'s'}</small>${counts(1)}</div>
        <div class="duel-caption"><b>Absolute error</b><small>Select a day</small></div>
        <div class="duel-chart" role="slider" tabindex="0" aria-label="Compare errors by day" aria-valuemin="1" aria-valuemax="${n}">${bars}</div>
        <div class="duel-ends"><span>${dateLabel(days[0].date)}</span><span>${n>1?dateLabel(days.at(-1).date):''}</span></div>
        <div class="duel-day">
          <button class="iconbtn" aria-label="Previous comparison day">‹</button>
          <div aria-live="polite" aria-atomic="true"><b></b><small></small></div>
          <button class="iconbtn" aria-label="Next comparison day">›</button>
        </div>
        <div class="duel-detail"></div>`;
      const chart=content.querySelector('.duel-chart');
      const [prev,next]=content.querySelectorAll('button');
      const detail=content.querySelector('.duel-detail');
      let index;
      function show(i) {
        const target=Math.min(n-1,Math.max(0,i));
        if (target===index) return;
        chart.children[index]?.classList.remove('chosen');
        index=target;
        chart.children[index].classList.add('chosen');
        const day=days[index];
        state.date=day.date;
        prev.disabled=index===0;
        next.disabled=index===n-1;
        const summary=dateLabel(day.date)+' · Observed '+fmt(day.actual);
        const result=day.winner===null ? 'Equal errors' : names[pair[day.winner]]+' closer by '+fmt(Math.abs(day.errors[0]-day.errors[1]),true);
        content.querySelector('.duel-day b').textContent=summary;
        content.querySelector('.duel-day small').textContent=result;
        detail.innerHTML=day.predictions.map((p,j)=>`<div><b>${j===0?'A':'B'}</b><span>${fmt(p)}</span><small>Error ${fmt(day.errors[j],true)}</small></div>`).join('');
        chart.setAttribute('aria-valuenow',index+1);
        chart.setAttribute('aria-valuetext',[summary,result,...day.errors.map((e,j)=>names[pair[j]]+' error '+fmt(e,true))].join(', '));
      }
      const point=e=>show(Math.floor(n*(e.clientX-chart.getBoundingClientRect().left)/chart.clientWidth));
      chart.onpointermove=chart.onpointerdown=point;
      chart.onkeydown=e=>{
        const pos={ArrowLeft:index-1,ArrowDown:index-1,ArrowRight:index+1,ArrowUp:index+1,Home:0,End:n-1}[e.key];
        if (!Number.isFinite(pos)) return;
        e.preventDefault();show(pos);
      };
      prev.onclick=()=>show(index-1);
      next.onclick=()=>show(index+1);
      const saved=days.findIndex(d=>d.date===state.date);
      show(saved<0?n-1:saved);
    }
    draw();
  }
  return {mount,compare,choose,value};
})();
if (typeof module!=='undefined') module.exports=Duel;

'use strict';
const Charts = (()=>{
  const mint='#54e3b4', purple='#b69aff', grey='#95a4b9';
  const ok=Number.isFinite;
  const fmt=(date,opt={month:'short',day:'numeric'})=>new Date(date+'T12:00Z').toLocaleDateString('en-US',{...opt,timeZone:'UTC'});
  function spark(nums) {
    const lo=Math.min(...nums),hi=Math.max(...nums);
    if (!nums.length) return '';
    const path=nums.map((v,i)=>(i?'L':'M')+(2+i*91/Math.max(nums.length-1,1))+' '+(hi===lo?16:28-23*(v-lo)/(hi-lo))).join(' ');
    return `<svg class="spark" viewBox="0 0 95 34" aria-hidden="true" preserveAspectRatio="none"><path d="${path} L93 34H2Z" fill="currentColor" opacity=".06"/><path d="${path}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  let resize;
  function plot(el,points,{axis,format,choose,focus,replay=false}) {
    resize?.disconnect();
    if (!el || !points.length) return;
    let index;
    function render() {
      const w=el.clientWidth,h=el.clientHeight;
      if (w<120) return;
      const narrow=w<560;
      const vals=points.flatMap(p=>[p.obs,p.fore,p.low,p.high,p.extra]).filter(ok);
      if (!vals.length) {el.textContent='No measurements for this period.';return}
      let min=Math.min(...vals),max=Math.max(...vals);
      if(axis.zero) min=0;
      const gap=Math.max(axis.minStep,(max-min)/(narrow?4:5));
      const unit=Math.pow(10,Math.floor(Math.log10(gap)));
      const step=unit*([1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*unit>=gap)||10);
      min=Math.floor(min/step)*step;max=Math.ceil(max/step)*step;
      if (min===max) max+=step;
      const start=narrow?17:22, end=w-(axis.wide?57:44), top=24, bottom=h-31;
      const dx=(end-start)/Math.max(1,points.length-1);
      const x=i=>+(start+i*dx).toFixed(2), y=v=>+(bottom-(v-min)/(max-min)*(bottom-top)).toFixed(2);
      const split=points.findIndex(p=>ok(p.fore));
      const boundary=x(split)-dx/2;
      
      function blocks(key) {
        const result=[]; let run=[];
        points.forEach((p,i)=>{
          if (ok(p[key])) run.push(i);
          else if (run.length) {result.push(run);run=[]}
        });
        if (run.length) result.push(run);
        return result;
      }
      const path=(indices,key)=>indices.map(i=>x(i)+','+y(points[i][key])).join(' ');
      let svg=`<svg width="${w}" height="${h}" aria-hidden="true">
        <defs><linearGradient id="fill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${mint}" stop-opacity=".19"/><stop offset="1" stop-color="${mint}" stop-opacity="0"/></linearGradient></defs>`;
      if (split>0&&!replay) svg+=`<rect x="${boundary}" y="8" width="${end-boundary+6}" height="${bottom-8}" fill="${purple}" opacity=".024"/>`;
      for(let n=0;n<=Math.round((max-min)/step);n++) {
        const value=min+n*step;
        svg+=`<path d="M${start-6} ${y(value)}H${end+5}" stroke="#303744" stroke-dasharray="3 4"/><text x="${w-1}" y="${y(value)+4}" text-anchor="end">${axis.tick(value)}</text>`;
      }
      const every=Math.max(1,Math.ceil((narrow?50:58)/dx));
      points.forEach((p,i)=>{
        if (i%every===0 && (points.length-i-1>=every||i===points.length-1) || i===points.length-1) {
          svg+=`<text x="${x(i)}" y="${h-5}" text-anchor="middle">${fmt(p.date,narrow?{month:'numeric',day:'numeric'}:undefined)}</text>`;
        }
      });
      for(const set of blocks('low')) {
        svg+=`<polygon points="${path(set,'low')} ${path([...set].reverse(),'high')}" fill="${purple}" fill-opacity=".18"/>`;
        for (const key of ['low','high']) svg+=`<polyline points="${path(set,key)}" fill="none" stroke="${purple}" stroke-opacity=".44" stroke-width="1" />`;
      }
      if (split>0&&!replay) {
        svg+=`<path d="M${boundary} 17V${bottom}" stroke="#767f91" stroke-dasharray="4 5"/><text x="${boundary}" text-anchor="middle" y="11" style="fill:#c8b5ff">Outlook</text>`;
        if(ok(points[split-1].obs)) svg+=`<path d="M${x(split-1)} ${y(points[split-1].obs)} L${x(split)} ${y(points[split].fore)}" stroke="${purple}" stroke-width="2" stroke-dasharray="4 4"/>`;
      }
      for(const [key,color] of [['obs',mint],['fore',purple],['extra','#ffca70']]) {
        for(const set of blocks(key)) {
          if(key==='obs'&&!replay) svg+=`<polygon points="${x(set[0])},${bottom} ${path(set,key)} ${x(set.at(-1))},${bottom}" fill="url(#fill)"/>`;
          svg+=`<polyline points="${path(set,key)}" fill="none" stroke="${color}" stroke-width="${key==='extra'?1.8:2.7}" stroke-linejoin="round" stroke-linecap="round" ${key==='extra'?'stroke-dasharray="5 4"':''}/>`;
          for (const i of set) {
            const px=x(i),py=y(points[i][key]);
            const selected=points[i].date===focus && key==='fore';
            if(selected) svg+=`<circle cx="${px}" cy="${py}" r="11" fill="${color}" opacity=".2"/>`;
            svg+=`<circle cx="${px}" cy="${py}" r="${selected?5:narrow?2.4:3.1}" fill="${selected?color:'#131820'}" stroke="${color}" stroke-width="1.9"/>`;
          }
        }
      }
      el.innerHTML=svg+'</svg><div class="cross" hidden></div><div class="tip" hidden></div>';
      const line=el.querySelector('.cross'),tip=el.querySelector('.tip');
      function show(i){
        index=Math.max(0,Math.min(points.length-1,i));
        const p=points[index], label=fmt(p.date,{weekday:'short',month:'short',day:'numeric'});
        tip.innerHTML='<strong>'+label+'</strong>'+[['Observed',p.obs,mint],['Median',p.fore,purple],[axis.extra,p.extra,'#ffca70']]
          .filter(([,v])=>ok(v)).map(([title,v,color])=>`<div style="color:${color}">${title} &nbsp; ${format(v)}</div>`).join('')+
          (ok(p.low)?`<div>Range &nbsp; ${format(p.low)} – ${format(p.high)}</div>`:'');
        line.hidden=tip.hidden=false;
        const left=x(index);
        line.style.left=left+'px';
        tip.style.left=Math.max(1,Math.min(w-tip.offsetWidth-1,left+tip.offsetWidth+12>w?left-tip.offsetWidth-12:left+12))+'px';
        el.setAttribute('aria-valuenow',index+1);
        el.setAttribute('aria-valuetext',tip.innerText);
      }
      const at=e=>Math.round((e.clientX-el.getBoundingClientRect().left-start)/dx);
      el.onpointermove=e=>show(at(e));
      el.onpointerdown=e=>show(at(e));
      el.onpointerleave=el.onblur=()=>{line.hidden=tip.hidden=true};
      el.onclick=e=>{show(at(e));if(choose && ok(points[index].fore)) choose(points[index].date)};
      el.onkeydown=e=>{
        if (e.key==='Escape') return el.blur();
        if (e.key==='Enter' && choose && ok(points[index]?.fore)) return choose(points[index].date);
        if (e.key==='ArrowLeft'||e.key==='ArrowRight'){
          e.preventDefault();show((index??Math.max(0,split))+(e.key==='ArrowLeft'?-1:1));
        }
      };
      el.setAttribute('aria-valuemax',points.length);
      el.setAttribute('aria-valuemin',1);
      el.setAttribute('aria-valuenow',Math.max(0,split)+1);
      el.onfocus=()=>show(index??Math.max(0,split));
    }
    resize=new ResizeObserver(render);
    resize.observe(el);
  }
  return {fmt,spark,plot};
})();

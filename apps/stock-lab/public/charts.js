(() => {
  'use strict';
  const usd = v => v.toLocaleString('en-US', {style:'currency', currency:'USD'});
  const date = (v, options) => new Date(v+'T12:00Z').toLocaleDateString('en-US', {timeZone:'UTC', ...options});
  const full = v => date(v,{month:'short',day:'numeric',year:'numeric'});
  const round = v => +v.toFixed(2);
  const clamp = (v,min,max) => Math.max(min, Math.min(max,v));
  const line = (ps, x, y) => ps.map((p,i) => (i?'L':'M')+round(x(i))+' '+round(y(p))).join('');
  const compact = v => v >= 1e5 ? '$'+v.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1}) : usd(v);

  function spark(prices) {
    const hi = Math.max(...prices), lo = Math.min(...prices);
    const color = prices.at(-1) >= prices[0] ? '#4cdaad' : '#fa7186';
    const path = line(prices,i=>1+i*98/(prices.length-1),p=>hi===lo?18:33-29*(p-lo)/(hi-lo));
    return `<svg class="spark" aria-hidden="true" viewBox="0 0 100 38" preserveAspectRatio="none">
      <path d="${path} L99 38H1Z" fill="${color}" opacity=".055"/>
      <path d="${path}" stroke="${color}" vector-effect="non-scaling-stroke" stroke-width="1.45" stroke-linejoin="round" fill="none"/></svg>`;
  }

  // History and projection have independently labeled horizontal scales.
  // Keep short horizons legible, with a shared dollar axis across the split.
  function plot(el,{prices,dates,projection=[],actual=[],label='Daily close'}) {
    let focusIndex = null;
    function draw(){
      const width=el.clientWidth, height=el.clientHeight;
      if(width<100 || !el.isConnected)return;
      const small = width < 550, narrow = width < 420;
      const n=prices.length-1, h=projection.length-1, future=h>0;
      const values=prices.concat(projection.flatMap(p=>[p.low,p.high]),actual);
      let min=Math.min(...values), max=Math.max(...values);
      const d=Math.max(max-min,max*.01,.01), rawStep=d/(small?4:5);
      const power=10**Math.floor(Math.log10(rawStep));
      const step=power*[1,1.5,2,2.5,3,4,5,6,8,10].find(x=>power*x>=rawStep);
      const decimals=step<1 ? (step<.01?3:2) : (step%1===0?0:1);
      const tick=p=>p>=1e6 ? compact(p) : '$'+p.toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals});
      const left=Math.max(tick(max).length*(small?7:8)+6,small?38:48);
      const end=projection.at(-1);
      const tags=future && !actual.length && !narrow;
      const gutter=tags ? (Math.max(...Object.values(end).map(v=>compact(v).length))*8+26) : (small?12:19);
      const right=width-gutter, top=20, bottom=height-31;
      const portion=future?clamp(h/(n+h),.28,.44):0;
      const split=right-(right-left)*portion;
      const x=i=>left+(split-left)*(n?i/n:0);
      const f=i=>split+(right-split)*i/h;
      const floor=Math.max(0,min-d*.09), ceil=max+d*.1;
      const y=v=>bottom-(bottom-top)*((v-floor)/(ceil-floor));

      const path=line(prices,x,y);
      const green='#4de0b1',violet='#b297ff';
      let graph=`<defs>
        <linearGradient id="fill-history" x2="0" y2="1">
          <stop stop-color="${green}" stop-opacity=".22"/><stop offset="1" stop-color="${green}" stop-opacity=".006"/>
        </linearGradient>
        <linearGradient id="fan"><stop stop-color="#946aff" stop-opacity=".32"/><stop offset="1" stop-color="#9f7bfa" stop-opacity=".14"/></linearGradient>
      </defs>`;
      for(let v=Math.ceil(floor/step)*step;v<=ceil;v+=step){
        graph+=`<path d="M${left} ${y(v)}H${right}" stroke="#2c333f" stroke-dasharray="3 4"/>
          <text x="${left-9}" y="${y(v)+4}" text-anchor="end">${tick(v)}</text>`;
      }
      if(future){
        const upper=line(projection,f,p=>y(p.high)),lower=line(projection,f,p=>y(p.low));
        const fan=(a,b)=>line(projection,f,p=>y(a(p)))+line([...projection].reverse(),i=>f(h-i),p=>y(b(p))).replace('M','L')+'Z';
        const inner=(p,side)=>p.mid*(p[side]/p.mid)**(.67448975/1.2815515655);
        graph+=`<path d="${fan(p=>p.high,p=>p.low)}" fill="url(#fan)"/>
          <path d="${fan(p=>inner(p,'high'),p=>inner(p,'low'))}" fill="#ab8aff" opacity=".19"/>
          <path d="${upper} ${lower}" stroke="#a481f7" stroke-width="1.3" opacity=".85" fill="none"/>
          <path d="${line(projection,f,p=>y(p.mid))}" stroke="#c5adff" fill="none" stroke-width="2.3" stroke-dasharray="6 5"/>
          <path d="M${split} 10V${bottom}" stroke="#a79ec5" stroke-dasharray="4 5" opacity=".65"/>
          <text class="f-label" x="${split+7}" y="15">Forecast</text>`;
        if(actual.length){
          graph+=`<path d="${line(actual,f,y)}" fill="none" stroke="${green}" stroke-width="2.45" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${right}" cy="${y(actual.at(-1))}" r="4" fill="${green}"/>`;
        }
        const midTag=clamp(y(end.mid),top+29,bottom-29);
        const centers=[Math.max(top-3,Math.min(midTag-29,y(end.high))),midTag,Math.min(bottom,Math.max(midTag+29,y(end.low)))];
        [end.high,end.mid,end.low].forEach((value,i)=>{
          const cy=centers[i];
          graph+=`<circle cx="${right}" cy="${y(value)}" r="${i===1?3.7:2.8}" fill="#c6adff"/>`;
          if(tags)graph+=`<path d="M${right+3} ${y(value)}L${right+10} ${cy}" stroke="#a08bce" opacity=".75"/>
            <rect x="${right+10}" y="${cy-12}" width="${gutter-10}" height="24" rx="5" fill="${i===1?'#46346d':'#29223f'}"/>
            <text class="value" x="${right+(gutter+10)/2}" y="${cy+4}" text-anchor="middle">${compact(value)}</text>`;
        });
      }
      const area=path+'L'+split+' '+bottom+'H'+left+'Z';
      graph+=`<path d="${area}" fill="url(#fill-history)"/>
        <path d="${path}" stroke="${green}" stroke-width="${small?1.9:2.35}" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
        <circle cx="${split}" cy="${y(prices[n])}" r="9" fill="${green}" opacity=".15"/>
        <circle cx="${split}" cy="${y(prices[n])}" r="4.7" stroke="#10201d" stroke-width="1.5" fill="${green}"/>`;
      const count=Math.min(n,clamp(Math.floor((split-left)/73),1,8));
      const stamp=i=>date(dates[i],n>=350?{month:'short',year:'2-digit'}:{month:'short',day:'numeric'});
      const axis=(px,t,anchor,fc=false)=>`<text x="${px}" y="${height-6}" class="${fc?'f-label':''}" text-anchor="${anchor}">${t}</text>`;
      for(let j=0;j<=count;j++){
        const i=Math.round(n*j/count);
        graph+=axis(x(i),stamp(i),!j?'start':j===count?(future?'middle':'end'):'middle');
      }
      if(future){
        if(h>1 && right-split>214)graph+=axis(f(Math.floor(h/2)),'+'+Math.floor(h/2),'middle',true);
        graph+=axis(right+(tags?0:7),'+'+h+(small?'':h===1?' session':' sessions'),tags?'middle':'end',true);
      }
      el.innerHTML=`<svg aria-hidden="true" viewBox="0 0 ${width} ${height}">${graph}<g id="guide"></g></svg><div class="tip" hidden></div>`;
      const tip=el.querySelector('.tip'), guide=el.querySelector('#guide');
      function show(i){
        focusIndex=i;
        if(i===null){guide.innerHTML='';tip.hidden=true;return}
        const ahead=i>n, point=projection[i-n], px=ahead?f(i-n):x(i);
        const value=ahead?(actual[i-n]??point.mid):prices[i];
        const caption=ahead?'+'+(i-n)+(i===n+1?' session':' sessions'):full(dates[i]);
        const detail=ahead?`Median ${compact(point.mid)}<br>80% range<br>${compact(point.low)} – ${compact(point.high)}`:'';
        const observed=ahead?(actual.length?'Actual '+usd(value):''):usd(value);
        const txt=caption+' '+observed+' '+detail.replaceAll('<br>',' ');
        el.setAttribute('aria-valuetext',txt);
        el.setAttribute('aria-valuenow',i);
        tip.innerHTML=`${caption}<strong>${observed}</strong>${detail}`;
        tip.hidden=false;
        tip.style.left=clamp(px>width*.5?px-tip.offsetWidth-14:px+14,0,width-tip.offsetWidth)+'px';
        tip.style.top=clamp(y(value)-tip.offsetHeight*.5,0,height-tip.offsetHeight)+'px';
        guide.innerHTML=`<path d="M${px} 5V${bottom}" stroke="#ccd5e3" stroke-dasharray="3 4"/><circle cx="${px}" cy="${y(value)}" r="4.5" fill="${ahead&&!actual.length?violet:green}" stroke="#101620" stroke-width="1.5"/>`;
      }
      el.setAttribute('aria-label',label+' chart. Use left and right keys to inspect.');
      el.setAttribute('aria-valuemax',n+Math.max(h,0));
      el.setAttribute('aria-valuemin','0');
      el.setAttribute('aria-valuenow',n);
      el.setAttribute('aria-valuetext',full(dates[n])+' '+usd(prices[n]));
      el.onpointerdown=el.onpointermove=e=>{
        const px=e.clientX-el.getBoundingClientRect().left;
        const idx=px<=split||!future?n*clamp((px-left)/(split-left),0,1):n+h*clamp((px-split)/(right-split),0,1);
        show(Math.round(idx));
      };
      el.onpointerleave=e=>{if(e.pointerType!=='touch')show(null)};
      el.onpointercancel=el.onblur=()=>show(null);
      el.onkeydown=e=>{
        if(e.key==='Escape'){show(null);return}
        if(!['ArrowRight','ArrowLeft','Home','End'].includes(e.key))return;
        e.preventDefault();
        const last=n+Math.max(h,0),next=(focusIndex??n)+(e.key==='ArrowRight'?1:-1);
        show(e.key==='Home'?0:e.key==='End'?last:clamp(next,0,last));
      };
      if(focusIndex!==null)show(focusIndex);
    }
    draw();
    const resize=new ResizeObserver(draw);
    resize.observe(el);
    return ()=>resize.disconnect();
  }
  globalThis.Charts={spark,plot};
})();

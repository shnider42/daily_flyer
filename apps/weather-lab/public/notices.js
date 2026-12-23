'use strict';
const Notices=(()=>{
  const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const rank={Extreme:4,Severe:3,Moderate:2,Minor:1};
  function current(features,now){
    const unique=new Map();
    for(const feature of features){
      const p=feature?.properties;
      if(!p||p.status!=='Actual'||!['Alert','Update'].includes(p.messageType)||!p.event)continue;
      if(!(Date.parse(p.effective)<=now&&Date.parse(p.expires)>now)||Date.parse(p.ends)<=now)continue;
      const id=feature.id||p.id||p.headline;
      if(id)unique.set(id,p);
    }
    return [...unique.values()].sort((a,b)=>(rank[b.severity]||0)-(rank[a.severity]||0));
  }
  async function load(c,signal){
    const url='https://api.weather.gov/alerts/active?point='+c.lat.toFixed(4)+','+c.lon.toFixed(4);
    const r=await fetch(url,{signal,cache:'no-cache',headers:{Accept:'application/geo+json'}});
    if(!r.ok)throw Error('Alerts unavailable');
    const data=await r.json();
    if(!Array.isArray(data.features))throw Error('Missing alert list');
    return {at:Date.now(),features:data.features};
  }
  function html(c,data,now=Date.now()){
    const href='https://forecast.weather.gov/MapClick.php?lat='+Number(c.lat)+'&amp;lon='+Number(c.lon);
    const link=`<a href="${href}" target="_blank" rel="noopener">Local NWS forecast ↗︎</a>`;
    const time=stamp=>new Date(stamp).toLocaleTimeString('en-US',{timeZone:c.tz,hour:'numeric',minute:'2-digit',timeZoneName:'short'});
    if(!data||now-data.at>10*60000)return `<div class="nws-status">${data===undefined?'Checking NWS alerts…':'Alert feed unavailable'} · ${link}</div>`;
    const list=current(data.features,now);
    if(!list.length)return `<div class="nws-status">No active alerts returned at ${time(data.at)} · ${link}</div>`;
    const names=[...new Set(list.map(n=>n.event))];
    const title=names.slice(0,3).map(safe).join(' · ')+(names.length>3?' +'+(names.length-3):'');
    return `<details class="nws-alert" ${list[0].severity==='Extreme'?'open':''}><summary><span>
      <b>NWS · ${list.length} alert${list.length===1?'':'s'}</b> ${title}</span></summary>
      <p>Checked at ${time(data.at)} for ${safe(c.station)} · ${link}</p>
      ${list.map(n=>`<article><h3>${safe(n.headline||n.event)}</h3>
        <p>${safe(n.areaDesc)}</p><div>${safe(n.description)}</div>
        ${n.instruction?'<strong>'+safe(n.instruction)+'</strong>':''}</article>`).join('')}</details>`;
  }
  return {load,html,current};
})();
if(typeof module!=='undefined')module.exports=Notices;

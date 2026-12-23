'use strict';
// New snowfall is supplied as cm during the hour *ending* at each timestamp.
// The same response supports all three durations, without extra map requests.
const Snow=(()=>{
  const HOUR=3600000;
  const providers={ecmwf_ifs:'ECMWF IFS',ncep_gfs_global:'NOAA GFS',icon_global:'DWD ICON'};
  const models=Object.keys(providers),durations=[12,24,48],cache=new Map();
  const finite=Number.isFinite;
  let duration=24;
  function med(values){
    const a=values.filter(finite).sort((a,b)=>a-b);
    if(a.length<2)return null;
    return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
  }
  function totals(data,start,hours){
    const input=data?.hourly,units=data?.hourly_units;
    const t=units?.time==='unixtime'&&Array.isArray(input?.time)?input.time:[];
    const i=t.indexOf((start+HOUR)/1000);
    const valid=i>=0&&t.length>=i+hours&&t.slice(i,i+hours).every((s,j)=>s*1000===start+(j+1)*HOUR);
    const modelValues=models.map(id=>{
      const key='snowfall_'+id,values=input?.[key];
      if(!valid||units[key]!=='cm'||!Array.isArray(values)||values.length!==t.length)return null;
      const slice=values.slice(i,i+hours);
      if(slice.some(n=>!finite(n)||n<0||n>250))return null;
      return +slice.reduce((sum,n)=>sum+n,0).toFixed(5);
    });
    return {values:modelValues,median:med(modelValues)};
  }
  function parse(payload,points,start){
    if(!Array.isArray(payload)||payload.length!==points.length)throw Error('Incomplete snowfall response');
    const data=Array(points.length);
    payload.forEach((entry,i)=>{
      // JSON omits the first zero location_id. Do not assign results to a
      // different location when one response is missing or repeated.
      const id=entry.location_id??i;
      if(!Number.isInteger(id)||id<0||id>=data.length||data[id])throw Error('Invalid location IDs');
      const point=points[id];
      const dlat=entry.latitude-point.lat,dlon=((entry.longitude-point.lon+540)%360)-180;
      if(!finite(entry.latitude)||!finite(entry.longitude)||Math.hypot(dlat,dlon*Math.cos(point.lat*Math.PI/180))>0.5)
        throw Error('Mismatched snowfall locations');
      data[id]=Object.fromEntries(durations.map(n=>[n,totals(entry,start,n)]));
    });
    if(!data.some(d=>durations.some(n=>finite(d[n].median))))throw Error('No complete snowfall forecasts');
    return data;
  }
  function grid(map){
    const size=map.getSize(),cols=size.x>=600?5:3;
    const points=[];
    // Keep the first column clear of the zoom buttons on small screens.
    const inset=Math.max(78,size.x/(2*cols));
    for(let i=0;i<3;i++)for(let j=0;j<cols;j++){
      const loc=i===1 && j===(cols-1)/2 && map.getCenter ? map.getCenter() :
        map.containerPointToLatLng([inset+j*(size.x-2*inset)/(cols-1),size.y*(i+.5)/3]);
      const lat=+loc.lat.toFixed(4),lon=+(((loc.lng+540)%360+360)%360-180).toFixed(4);
      points.push({lat,lon,lng:loc.lng});
    }
    return points;
  }
  function query(points){
    const args=new URLSearchParams({
      latitude:points.map(p=>p.lat).join(','),longitude:points.map(p=>p.lon).join(','),
      models:models.join(','),hourly:'snowfall',timeformat:'unixtime',
      forecast_hours:52,cell_selection:'nearest',timezone:'GMT'
    });
    return 'https://api.open-meteo.com/v1/forecast?'+args;
  }
  const measure=(v,unit)=>unit==='C'?v:v/2.54;
  const suffix=unit=>unit==='C'?'cm':'in';
  const bands=unit=>unit==='C'?[2.5,7.5,15]:[1,3,6];
  function amount(v,unit){
    if(!finite(v))return '—';
    const n=measure(v,unit);
    return n===0?'0':n<.1?'&lt;0.1':String(+n.toFixed(1));
  }
  function shade(v,unit){
    if(!finite(v))return 'na';
    if(v===0)return 'dry';
    return 's'+bands(unit).filter(n=>measure(v,unit)>=n).length;
  }
  function mount(el,{map,city,unit}){
    const group=L.layerGroup().addTo(map);
    const label=suffix(unit),levels=bands(unit);
    const clock=new Intl.DateTimeFormat('en-US',{timeZone:city.tz,month:'short',day:'numeric',
      hour:'numeric',minute:'2-digit',timeZoneName:'short'});
    let samples,selected,controller,disposed=false,markers=[],pending=false,stale=false,cooldown,expiry;
    el.innerHTML=`<section class="snow-layer" aria-label="Snow accumulation">
      <div class="snow-tools"><div class="switch" role="group" aria-label="Snowfall forecast duration">
        ${durations.map(n=>`<button type="button" data-snow-hours="${n}">${n}h</button>`).join('')}</div>
        <button type="button" class="snow-load">Sample this area</button></div>
      <p class="snow-period" role="status"></p>
      <div class="snow-key" aria-label="Snowfall scale">
        <b>New snow (${label})</b>${['0','&lt;'+levels[0],levels[0]+'–'+levels[1],levels[1]+'–'+levels[2],levels[2]+'+'].map((v,i)=>`<span class="snow-${i?'s'+(i-1):'dry'}">${v}</span>`).join('')}
      </div><div class="snow-detail" aria-live="polite"></div>
      <p class="snow-source">Tap a point for model totals. Each value is the median of at least two complete forecasts of new snowfall. Melting and settling can reduce snow on the ground. <a href="https://open-meteo.com/en/docs" target="_blank" rel="noopener">Open-Meteo</a></p>
      </section>`;
    const $=s=>el.querySelector(s);
    const period=$('.snow-period'),detail=$('.snow-detail'),reload=$('.snow-load');
    function buttons(){
      for(const b of el.querySelectorAll('[data-snow-hours]'))b.setAttribute('aria-pressed',+b.dataset.snowHours===duration);
    }
    function changed(){
      if(!samples)return;
      const center=map.getCenter(),previous=samples.center;
      const size=map.getSize();
      stale=map.getZoom()!==samples.zoom||Math.abs(size.x-samples.size.x)>40||Math.abs(size.y-samples.size.y)>40||
        map.latLngToContainerPoint(center).distanceTo(map.latLngToContainerPoint(previous))>25;
      const crowded=map.getZoom()<samples.zoom;
      if(crowded&&map.hasLayer(group))map.removeLayer(group);
      if(!crowded&&!map.hasLayer(group)){
        group.addTo(map);
        markers[selected]?.getElement()?.classList.add('snow-focus');
      }
      reload.classList.toggle('snow-action',stale);
      reload.textContent=stale?'Sample this area':'Update samples';
      period.textContent=(stale?'Map moved. Sample this area for new points. ':'')+
        clock.format(samples.start)+' – '+clock.format(samples.start+duration*HOUR);
    }
    function show(i){
      selected=i;
      const p=samples.points[i],r=samples.data[i][duration];
      markers.forEach((marker,j)=>{
        marker.getElement()?.classList.toggle('snow-focus',i===j);
        marker.setZIndexOffset(i===j?100:0);
      });
      const values=samples.data.map(d=>d[duration].median).filter(finite);
      const summary=values.length?Math.max(...values)>0?
        'Highest sample '+amount(Math.max(...values),unit)+' '+label:'All available medians are zero':'Too few complete forecasts';
      detail.innerHTML=`<div class="snow-report"><strong>${amount(r.median,unit)} ${label}</strong>
        <span>${Math.abs(p.lat).toFixed(2)}°${p.lat<0?'S':'N'} · ${Math.abs(p.lon).toFixed(2)}°${p.lon<0?'W':'E'}</span>
        <small>${summary} · ${values.length}/${samples.points.length} points</small></div>
        <div class="snow-models">${models.map((id,k)=>`<span>${providers[id]} <b>${amount(r.values[k],unit)}${finite(r.values[k])?' '+label:''}</b></span>`).join('')}</div>`;
    }
    function draw(){
      buttons();
      if(!samples)return;
      group.clearLayers();
      markers=samples.points.map((p,i)=>{
        const v=samples.data[i][duration].median;
        const txt=amount(v,unit),title=(finite(v)?txt.replace('&lt;','Less than ')+' '+label+' forecast snowfall':'Snow forecast unavailable')+
          ' · '+p.lat.toFixed(2)+', '+p.lon.toFixed(2);
        const marker=L.marker([p.lat,p.lng],{
          icon:L.divIcon({className:'snow-point snow-'+shade(v,unit),html:`<span>${txt}</span>`,iconSize:[54,42]}),
          title,keyboard:true,riseOnHover:true,autoPanOnFocus:false
        }).addTo(group);
        marker.on('click',()=>show(i));
        return marker;
      });
      show(selected);
      changed();
    }
    async function sample(){
      if(pending||disposed)return;
      clearTimeout(expiry);
      clearTimeout(cooldown);
      pending=true;
      reload.disabled=true;
      const points=grid(map),url=query(points),zoom=map.getZoom(),center=map.getCenter(),size=map.getSize();
      const start=Math.ceil(Date.now()/HOUR)*HOUR;
      const key=start+'|'+url;
      samples=null;group.clearLayers();markers=[];detail.replaceChildren();
      period.textContent='Loading snowfall forecasts for '+points.length+' points…';
      controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),25000);
      try{
        let data=cache.get(key);
        if(!data){
          const r=await fetch(url,{signal:controller.signal,cache:'no-cache'});
          if(!r.ok)throw Error('Snowfall feed unavailable');
          data=parse(await r.json(),points,start);
          if(disposed)return;
          cache.set(key,data);
          if(cache.size>12)cache.delete(cache.keys().next().value);
        }
        if(disposed)return;
        samples={points,data,start,center,zoom,size};
        selected=Math.floor(points.length/2);
        draw();
        // After the forecast starts retain its explicit time window. Refresh
        // only on request. Panning never triggers another data download.
        expiry=setTimeout(()=>{
          if(!disposed&&samples){reload.classList.add('snow-action');reload.textContent='Update period'}
        },Math.max(0,start-Date.now()));
      }catch(err){
        if(disposed)return;
        period.textContent='Snowfall forecast unavailable. Try again in a moment.';
        reload.textContent='Retry';
      }finally{
        clearTimeout(timer);pending=false;
        if(!disposed)cooldown=setTimeout(()=>{reload.disabled=false},1500);
      }
    }
    buttons();
    map.on('moveend',changed);
    reload.onclick=sample;
    el.querySelectorAll('[data-snow-hours]').forEach(b=>b.onclick=()=>{duration=+b.dataset.snowHours;draw()});
    sample();
    return {destroy(){
      disposed=true;controller?.abort();clearTimeout(cooldown);clearTimeout(expiry);map.off('moveend',changed);
      group.clearLayers();map.removeLayer(group);el.replaceChildren();
    }};
  }
  return {mount,grid,totals,parse,query,amount,shade};
})();
if(typeof module!=='undefined')module.exports=Snow;

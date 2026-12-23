'use strict';
const WX = (() => {
  const metrics = {hi:'High',lo:'Low',precip:'Precipitation',wind:'Wind',pop:'Peak chance'};
  const finite = Number.isFinite;
  function median(values) {
    const a = values.filter(finite).sort((a,b) => a-b);
    if (!a.length) return null;
    return (a[Math.floor((a.length-1)/2)] + a[Math.floor(a.length/2)]) / 2;
  }
  const values = (entry,k) => Object.values(entry?.models||{}).map(m => m[k]).filter(finite);
  function offset(date,n) {
    const d=new Date(date+'T12:00Z');
    d.setUTCDate(d.getUTCDate()+n);
    return d.toISOString().slice(0,10);
  }
  function dayAt(timeZone, date=new Date()) {
    return new Intl.DateTimeFormat('sv-SE',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
  }
  function label(code) {
    if (!finite(code)) return 'No description';
    if (code===0) return 'Clear';
    if (code<3) return 'Partly cloudy';
    if (code===3) return 'Overcast';
    if (code<=48) return 'Fog';
    if (code>=95) return 'Thunderstorms';
    if ((code>=71 && code<=77) || code===85 || code===86) return 'Snow';
    if ([56,57,66,67].includes(code)) return 'Freezing rain';
    if (code<=55) return 'Drizzle';
    return code>=80 ? 'Showers' : 'Rain';
  }
  function condition(entry) {
    const counts = new Map();
    for (const code of values(entry,'code')) {
      const name=label(code);
      counts.set(name,(counts.get(name)||0)+1);
    }
    return [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0] || 'No description';
  }
  function convert(v,k,unit,delta=false) {
    if (!finite(v)) return null;
    if (unit!=='C') return v;
    if (k==='hi'||k==='lo') return (v-(delta ? 0 : 32))*5/9;
    if (k==='precip') return v*25.4;
    if (k==='wind') return v*1.609344;
    return v;
  }
  function rows(archive, replay, lead) {
    const res=[];
    if (!archive) return res;
    if (replay) {
      for (const [date,pred] of Object.entries(archive.replay))
        res.push({date,pred,obs:archive.observed[date],at:null});
    } else {
      for (const [origin,batch] of Object.entries(archive.issued)) {
        const date=offset(origin,lead);
        if (batch.targets[date]) res.push({date,pred:batch.targets[date],obs:archive.observed[date],at:batch.at});
      }
    }
    return res.sort((a,b)=>a.date.localeCompare(b.date));
  }
  // A missing value never scores as zero. Every source carries its own count.
  function scores(records,k) {
    const agg={};
    for (const {obs,pred} of records) {
      if (!finite(obs?.[k])) continue;
      for (const [model,p] of Object.entries(pred)) {
        if (!finite(p[k])) continue;
        const a=agg[model] ||= {n:0,abs:0,bias:0};
        const e=p[k]-obs[k];
        a.n++; a.abs+=Math.abs(e); a.bias+=e;
      }
    }
    return Object.entries(agg).map(([model,a]) => ({model,n:a.n,mae:a.abs/a.n,bias:a.bias/a.n}))
      .sort((a,b)=>a.mae-b.mae);
  }
  function globalDays(payload, ids, start) {
    const {daily:d,daily_units:u}=payload;
    const cols={hi:['temperature_2m_max','°F'],lo:['temperature_2m_min','°F'],wind:['wind_speed_10m_max','mp/h'],
      precip:['precipitation_sum','inch'],pop:['precipitation_probability_max','%'],code:['weather_code','wmo code']};
    const out={};
    for (const [i,date] of d.time.entries()) {
      if (date!==offset(start,i) || i>=7) continue;
      const models={};
      for (const id of ids) {
        const row={};
        for (const [k,[key,unit]] of Object.entries(cols)) {
          const name=key+'_'+id, v=d[name]?.[i];
          if (u[name]===unit && finite(v)) row[k]=v;
        }
        if (finite(row.hi)&&finite(row.lo)&&row.hi>=row.lo&&row.hi<=150&&row.lo>=-150) models[id]=row;
      }
      if (Object.keys(models).length<2) continue;
      const m={};
      for (const k of Object.keys(metrics)) m[k]=median(values({models},k));
      out[date]={models,median:m};
    }
    return out;
  }
  async function request(url, signal) {
    const response=await fetch(url,{cache:'no-cache',signal});
    if (!response.ok) throw Error('Request failed ('+response.status+')');
    return response.json();
  }
  async function international(city, models, signal) {
    const ids=Object.keys(models).filter(id=>id!=='nws');
    const params=new URLSearchParams({latitude:city.lat, longitude:city.lon, timezone:city.tz,
      daily:'temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,weather_code,precipitation_probability_max',
      models:ids.join(','),forecast_days:7,temperature_unit:'fahrenheit',wind_speed_unit:'mph',precipitation_unit:'inch'});
    const data=await request('https://api.open-meteo.com/v1/forecast?'+params,signal);
    const days=globalDays(data,ids,dayAt(city.tz));
    if (!Object.keys(days).length) throw Error('No complete model results');
    return {...city,at:new Date().toISOString(),days};
  }
  return {metrics,values,median,offset,dayAt,condition,convert,rows,scores,request,international,globalDays};
})();
if (typeof module !== 'undefined') module.exports=WX;

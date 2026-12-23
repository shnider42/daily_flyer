'use strict';
// Times are UTC milliseconds. Display using the selected location's IANA zone.
const Hourly = (() => {
  const wx = typeof module === 'undefined' ? WX : require('./weather.js');
  const HOUR = 3600000;
  // API name, expected unit, physical bounds, index relative to interval start.
  // Open-Meteo timestamps precipitation and gusts at the end of the hour.
  const columns = {
    temp:   ['temperature_2m','°F',-150,150,0],
    feels:  ['apparent_temperature','°F',-250,220,0],
    pop:    ['precipitation_probability','%',0,100,1],
    precip: ['precipitation','inch',0,50,1],
    wind:   ['wind_speed_10m','mp/h',0,300,0],
    gust:   ['wind_gusts_10m','mp/h',0,400,1],
    code:   ['weather_code','wmo code',0,99,0],
    snow:   ['snowfall','inch',0,100,1],
    cloud:  ['cloud_cover','%',0,100,0],
  };
  const keys = Object.keys(columns);
  const wmo = new Set([0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99]);
  const describe = code => wx.condition({models:{source:{code}}});
  function solar(data, ids, tz) {
    const records = new Map();
    // Both dates of a clock change use the correct local calendar. Solar events
    // may appear under every model key, but each actual event is used only once.
    for (const [column,key] of [['sunrise','rise'],['sunset','set']]) {
      for (const name of [column, ...ids.map(id=>column+'_'+id)]) {
        const events = data.daily?.[name];
        if (data.daily_units?.[name] !== 'unixtime' || !Array.isArray(events)) continue;
        for (const t of events) {
          if (!Number.isSafeInteger(t) || t<=0 || t>8640000000000) continue;
          const date = wx.dayAt(tz,new Date(t*1000));
          if (!records.has(date)) records.set(date,{date,rise:null,set:null});
          records.get(date)[key] ??= t*1000;
        }
      }
    }
    return [...records.values()].sort((a,b)=>a.date.localeCompare(b.date));
  }
  function parse(data, ids, tz, now=Date.now()) {
    ids = [...new Set(ids)].filter(id=>id!=='nws');
    const h = data.hourly, units = data.hourly_units;
    const times = h?.time;
    if (!Array.isArray(times) || units?.time !== 'unixtime' ||
        times.some((t,i)=>!Number.isSafeInteger(t) || (i>0 && t-times[i-1]!==3600)))
      throw Error('Invalid hourly timeline');
    const start = times.findIndex(t=>t*1000<=now && now<t*1000+HOUR);
    if (start<0 || times.length<start+49) throw Error('Incomplete or stale hourly forecast');
    const series = {};
    for (const id of ids) {
      const fields = series[id] = {};
      for (const [key,[name,unit]] of Object.entries(columns)) {
        let column = name+'_'+id;
        if (ids.length===1 && !h[column]) column=name;
        if (units[column]===unit && Array.isArray(h[column]) && h[column].length===times.length)
          fields[key] = h[column];
      }
    }
    const hours=[], sources=new Set();
    for (let i=start;i<start+48;i++) {
      const row = {at:times[i]*1000,counts:{},ranges:{},sources:[]};
      const available = Object.fromEntries(keys.map(k=>[k,[]]));
      const votes = {};
      for (const id of ids) {
        const fields = series[id];
        let reported=false;
        for (const [key,[,,min,max,shift]] of Object.entries(columns)) {
          let v=fields[key]?.[i+shift];
          if (key==='code') {
            // Dry codes are instantaneous. Wet codes describe the preceding
            // interval, so the hour ending at i+1 supplies its precipitation.
            const end=fields.code?.[i+1];
            if (end>=51 || v>=51) v=end;
            if (!wmo.has(v)) continue;
            votes[id]={code:v};
          }
          if (!Number.isFinite(v) || v<min || v>max) continue;
          available[key].push(v);
          reported=true;
        }
        if (reported) {row.sources.push(id); sources.add(id)}
      }
      row.wet=available.precip.filter(v=>v>=0.01).length;
      row.condition=wx.condition({models:votes});
      for (const key of keys) {
        const values=available[key];
        row.counts[key]=values.length;
        row.ranges[key]=values.length && key!=='code' ? [Math.min(...values),Math.max(...values)] : null;
        row[key]=key==='code' ? values.find(v=>describe(v)===row.condition)??null : wx.median(values);
      }
      hours.push(row);
    }
    if (!hours.some(row=>row.temp!==null)) throw Error('No hourly temperatures available');
    return {at:now,sources:[...sources],hours,sun:solar(data,ids,tz)};
  }
  async function load(city, models, signal) {
    const ids=Object.keys(models).filter(id=>id!=='nws');
    if (!ids.length) throw Error('No global models configured');
    const params=new URLSearchParams({
      latitude:city.lat,longitude:city.lon,timezone:city.tz,models:ids.join(','),
      temperature_unit:'fahrenheit',wind_speed_unit:'mph',precipitation_unit:'inch',
      timeformat:'unixtime',daily:'sunrise,sunset',forecast_days:3,
      // The extra steps cover non-integer UTC offsets and a request crossing
      // an hour boundary. Each of the 48 visible intervals needs its end.
      past_hours:1,forecast_hours:51,hourly:Object.values(columns).map(c=>c[0]).join(',')
    });
    const data=await wx.request('https://api.open-meteo.com/v1/forecast?'+params,signal);
    return parse(data,ids,city.tz);
  }
  return {load,parse};
})();
if (typeof module !== 'undefined') module.exports=Hourly;

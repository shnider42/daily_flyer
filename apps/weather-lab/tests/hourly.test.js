'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Hourly = require('../public/hourly.js');

const now = Date.parse('2026-12-23T16:38Z');
const zone = 'America/New_York';
const ids = ['ecmwf_ifs','icon_global'];
function sample(start=Date.parse('2026-12-23T16:00Z')) {
  const time=Array.from({length:52},(_,i)=>start/1000+(i-1)*3600);
  const hourly={time},hourly_units={time:'unixtime'};
  const fields=[
    ['temperature_2m','°F',40,44],['apparent_temperature','°F',30,34],
    ['precipitation_probability','%',50,null],['precipitation','inch',0,.04],
    ['wind_speed_10m','mp/h',4,6],['wind_gusts_10m','mp/h',10,30],
    ['weather_code','wmo code',1,2],['snowfall','inch',0,0],['cloud_cover','%',5,85]
  ];
  for(const [name,unit,a,b] of fields) for(const [i,id] of ids.entries()) {
    hourly[name+'_'+id]=time.map(()=>i?b:a);
    hourly_units[name+'_'+id]=unit;
  }
  return {hourly,hourly_units};
}

test('one contribution per model and field with explicit disagreement and missing probabilities',()=>{
  const data=sample();
  const result=Hourly.parse(data,[...ids,...ids,'nws'],zone,now);
  assert.deepEqual(result.sources,ids);
  assert.equal(result.hours.length,48);
  const h=result.hours[0];
  assert.equal(h.at,Date.parse('2026-12-23T16:00Z'));
  assert.equal(result.hours.at(-1).at,h.at+47*3600000);
  assert.equal(h.temp,42); assert.equal(h.feels,32); assert.equal(h.wind,5);
  assert.deepEqual(h.ranges.temp,[40,44]);
  assert.equal(h.pop,50); assert.equal(h.counts.pop,1);
  assert.equal(h.precip,.02); assert.equal(h.wet,1); assert.equal(h.counts.precip,2);
  assert.equal(h.cloud,45); assert.equal(h.snow,0);
  assert.equal(h.condition,'Partly cloudy');
  assert.deepEqual(result.sun,[]);
});

test('hour-start temperatures and end-of-interval precipitation, snow, probability, gust and wet code',()=>{
  const d=sample(),h=d.hourly;
  for(const id of ids) {
    h['temperature_2m_'+id][2]=35;
    h['precipitation_'+id][2]=.3;
    h['precipitation_probability_'+id][2]=95;
    h['wind_gusts_10m_'+id][2]=36;
    h['snowfall_'+id][2]=2;
    h['weather_code_'+id][2]=75;
  }
  const [first,next]=Hourly.parse(d,ids,zone,now).hours;
  assert.equal(first.temp,42); assert.equal(next.temp,35);
  assert.equal(first.precip,.3); assert.equal(first.pop,95); assert.equal(first.gust,36);
  assert.equal(first.snow,2); assert.equal(first.wet,2);
  assert.equal(first.condition,'Snow'); assert.equal(next.condition,'Partly cloudy');
  assert.equal(next.snow,0);
});

test('missing, malformed, invalid and mismatched units never become zero or model votes',()=>{
  const d=sample();
  d.hourly_units.temperature_2m_icon_global='°C';
  d.hourly.precipitation_probability_ecmwf_ifs[2]=101;
  d.hourly.precipitation_icon_global[2]=-1;
  d.hourly.precipitation_ecmwf_ifs[2]=null;
  d.hourly.snowfall_icon_global.pop();
  d.hourly.snowfall_ecmwf_ifs[2]='0';
  const h=Hourly.parse(d,ids,zone,now).hours[0];
  assert.equal(h.temp,40); assert.equal(h.counts.temp,1);
  assert.equal(h.pop,null); assert.equal(h.counts.pop,0);
  assert.equal(h.precip,null); assert.equal(h.ranges.precip,null);
  assert.equal(h.snow,null);
});

test('UTC chronology preserves skipped and repeated DST hours and non-integer-zone alignment',()=>{
  for(const [stamp,tz,expected] of [
    ['2026-03-08T06:00Z',zone,['01','03']],
    ['2026-11-01T05:00Z',zone,['01','01']],
    ['2026-12-23T16:15Z','Asia/Kathmandu',['22','23']]
  ]) {
    const start=Date.parse(stamp);
    const {hours}=Hourly.parse(sample(start),ids,tz,start+600000);
    const hour=new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',hourCycle:'h23'});
    assert.deepEqual(hours.slice(0,2).map(h=>hour.format(h.at)),expected);
    assert.equal(hours[1].at-hours[0].at,3600000);
  }
});

test('solar events are dated at the requested location, never by browser or UTC day',()=>{
  const d=sample();
  const rise=Date.parse('2026-12-22T17:30Z'),set=Date.parse('2026-12-23T06:00Z');
  d.daily={sunrise_ecmwf_ifs:[rise/1000,null],sunset_ecmwf_ifs:[set/1000,null],sunrise_icon_global:[rise/1000,0]};
  d.daily_units=Object.fromEntries(Object.keys(d.daily).map(key=>[key,'unixtime']));
  assert.deepEqual(Hourly.parse(d,ids,'Pacific/Auckland',now).sun,[{date:'2026-12-23',rise,set}]);
});
test('invalid, stale or incomplete time axes fail instead of shifting the forecast',()=>{
  const d=sample();
  assert.throws(()=>Hourly.parse(d,ids,zone,now+3600000*5),/stale/);
  d.hourly.time[12]=d.hourly.time[11];
  assert.throws(()=>Hourly.parse(d,ids,zone,now),/timeline/);
});

test('load batches all global models in one request and forwards cancellation', async t=>{
  let calls=0;
  const signal=new AbortController().signal;
  const clock=Date.now();
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    calls++;
    const params=new URL(url).searchParams;
    assert.equal(params.get('models'),ids.join(','));
    assert.equal(params.get('timezone'),zone);
    assert.equal(params.get('timeformat'),'unixtime');
    assert.equal(opts.signal,signal);
    return {ok:true,json:async()=>sample(Math.floor(clock/3600000)*3600000)};
  });
  const result=await Hourly.load({lat:42.36,lon:-71.01,tz:zone},
    {ecmwf_ifs:'IFS',icon_global:'ICON',nws:'NWS'},signal);
  assert.equal(calls,1);
  assert.equal(result.hours.length,48);
});

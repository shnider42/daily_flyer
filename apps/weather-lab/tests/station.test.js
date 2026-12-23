'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Station = require('../public/station.js');

const city = {station:'KBOS',tz:'America/New_York'};
const timestamp = '2026-12-23T16:10:00+00:00';
const at = Date.parse(timestamp);
const q = (value,unit,qualityControl='V')=>({unitCode:'wmoUnit:'+unit,value,qualityControl});
const payload = (patch={}) => ({properties:{
  stationId:'KBOS', station:'https://api.weather.gov/stations/KBOS',timestamp,
  temperature:q(7,'degC'),windSpeed:q(12.96,'km_h-1'),windDirection:q(130,'degree_(angle)'),
  relativeHumidity:q(75.690542144641,'percent'),barometricPressure:q(103013.95,'Pa'),
  visibility:q(16093.44,'m','C'),textDescription:'Cloudy', ...patch
}});
const report = patch => Station.parse(payload(patch),'KBOS',at);
const markup = (r,unit='F',minutes=30)=> Station.html(r,city,unit,at+minutes*60000);

test('NWS station measurements display in local time and both unit systems',()=>{
  const data=report();
  assert.equal(data.at,at);
  assert.equal(data.temp,44.6);
  assert.equal(data.visibility,10);
  const us=markup(data),metric=markup(data,'C');
  for(const s of ['Observed','NWS · KBOS','45°F','11:10 AM EST','SE 8 mph','10 mi','76%','30.42 inHg'])
    assert.ok(us.includes(s),s);
  for(const s of ['7°C','SE 13 km/h','16.1 km','1030 hPa']) assert.ok(metric.includes(s),s);
  assert.match(markup({...data,wind:0} ),/Calm/);
  assert.match(markup({...data,direction:360}),/N 8 mph/);
});

test('quality flags, unit mismatches and absent fields exclude measurements independently',()=>{
  const r=report({temperature:q(null,'degC'),windSpeed:q(8,'m_s-1'),windDirection:q(800,'degree_(angle)'),
    barometricPressure:q(100000,'Pa','Q'),visibility:q(900,'m','X'),relativeHumidity:q(0,'percent')});
  for(const k of ['temp','wind','direction','pressure','visibility']) assert.equal(r[k],null);
  assert.equal(r.humidity,0);
  assert.doesNotMatch(markup(r),/NaN|undefined|32°F|Calm/);
  assert.throws(()=>Station.parse({properties:{stationId:'KBOS',timestamp}},'KBOS',at));
});

test('wrong stations, invalid timestamps and future observations are rejected',()=>{
  for(const patch of [{stationId:'KJFK'}, {station:'https://api.weather.gov/stations/KJFK'},
    {timestamp:'2026-12-23T16:10:00'}, {timestamp:'invalid'}, {timestamp:new Date(at+360000).toISOString()}])
    assert.throws(()=>report(patch));
  assert.equal(report({stationId:undefined}).station,'KBOS');
  assert.doesNotMatch(markup({...report(),station:'KJFK'}),/Cloudy/);
});

test('delayed reports, stale readings, loading and fetch failures are distinct',()=>{
  assert.match(markup(report(),'F',91),/Delayed report/);
  assert.doesNotMatch(markup(report(),'F',361),/45°F|Cloudy/);
  assert.match(markup(null),/unavailable/);
  assert.match(markup(undefined),/Getting/);
  assert.equal(Station.html(null,{},'F'),'');
  assert.doesNotMatch(markup(report({textDescription:'<img src=x>'})),/<img/);
});

test('fetch requests the exact NWS station, passes the signal and propagates aborts',async t=>{
  const ctl=new AbortController();
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url,'https://api.weather.gov/stations/KBOS/observations/latest');
    assert.equal(options.signal,ctl.signal);
    options.signal.throwIfAborted();
    return {ok:true,json:async()=>payload({timestamp:'2020-01-01T00:00:00Z'})};
  });
  assert.equal((await Station.load(city,ctl.signal)).station,'KBOS');
  ctl.abort();
  await assert.rejects(Station.load(city,ctl.signal),{name:'AbortError'});
  await assert.rejects(Station.load({station:'../../KBOS'},ctl.signal),/Unknown NWS/);
});

test('HTTP failures cannot masquerade as station reports',async t=>{
  t.mock.method(globalThis,'fetch',async()=>({ok:false,status:503}));
  await assert.rejects(Station.load(city),/503/);
});

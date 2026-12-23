import test from 'node:test';
import assert from 'node:assert/strict';
import { getWeather, weatherLabel } from '../public/weather.mjs';

const hour = 3600_000;
const now = Date.parse('2026-03-08T02:00:00Z'); // Still March 7 in Boston.
const reply = data => ({ok:true, json:async () => data});
const offline = () => { throw Error('Offline'); };

function meteo() {
  return {
    timezone: 'America/New_York', utc_offset_seconds: -18000,
    daily_units: {
      temperature_2m_max: '°F', temperature_2m_min: '°F', precipitation_sum: 'mm',
      precipitation_probability_max: '%', weather_code: 'wmo code', wind_speed_10m_max: 'mp/h'
    },
    daily: {
      time: ['2026-03-06','2026-03-07','2026-03-08'],
      temperature_2m_max: [55,58,60], temperature_2m_min: [31,34,35],
      precipitation_sum: [3,0,6], precipitation_probability_max: [20,0,72],
      weather_code: [61,0,63], wind_speed_10m_max: [10,11,12]
    },
    current_units: {temperature_2m:'°F',weather_code:'wmo code'},
    current: {time:'2026-03-07T21:00',temperature_2m:38,weather_code:0}
  };
}

test('nearby requests merge, send rounded coordinates and preserve local days and zero values', async t => {
  t.mock.method(Date, 'now', () => now);
  const fetch = t.mock.method(globalThis, 'fetch', async () => reply(meteo()));
  const [a,b] = await Promise.all([getWeather(42.3551,-71.16231), getWeather(42.356,-71.164)]);
  const params = new URL(fetch.mock.calls[0].arguments[0]).searchParams;
  assert.equal(params.get('latitude'), '42.36');
  assert.equal(params.get('longitude'), '-71.16');
  assert.equal(params.get('past_days'), '7');
  assert.equal(params.get('forecast_days'), '10');
  assert.deepEqual(a,b);
  assert.equal(a.source,'Open-Meteo');
  assert.equal(a.stale,false);
  assert.deepEqual(a.current, {temp:38,code:0});
  assert.deepEqual(a.days[1], {date:'2026-03-07',high:58,low:34,rain:0,prob:0,wind:11,code:0});
  assert.equal(weatherLabel(a.current.code),'Clear');
  assert.equal(weatherLabel(null),'Unavailable');
  await getWeather(42.36,-71.16);
  assert.equal(fetch.mock.callCount(),1);
  await getWeather(42.36,-71.16,{force:true});
  assert.equal(fetch.mock.callCount(),2);
});

test('wrong units, missing rain, impossible probability and stale current remain missing', async t => {
  t.mock.method(Date, 'now', () => now);
  const data = meteo();
  data.daily_units.wind_speed_10m_max = 'km/h';
  data.daily.precipitation_sum[1] = null;
  data.daily.precipitation_probability_max[1] = 125;
  data.current.time = '2026-03-07T18:15';
  t.mock.method(globalThis, 'fetch', async () => reply(data));
  const result = await getWeather(40,-73);
  assert.deepEqual(result.days[1],{date:'2026-03-07',high:58,low:34,rain:null,prob:null,wind:null,code:0});
  assert.deepEqual(result.current,{temp:null,code:null});
});

test('offline cache marks stale, hides old current conditions and expires', async t => {
  const clock = t.mock.method(Date, 'now', () => now);
  const fetch = t.mock.method(globalThis, 'fetch', async () => reply(meteo()));
  await getWeather(43,-71);
  fetch.mock.mockImplementation(offline);
  clock.mock.mockImplementation(() => now + hour);
  const result = await getWeather(43,-71);
  assert.equal(result.stale,true);
  assert.equal(result.fetchedAt,now);
  assert.deepEqual(result.current,{temp:null,code:null});
  clock.mock.mockImplementation(() => now + 13*hour);
  await assert.rejects(getWeather(43,-71), /Offline/);
});

test('NWS fallback covers a 23-hour day, omits incomplete last day and does not invent rain', async t => {
  t.mock.method(Date, 'now', () => now);
  const periods = Array.from({length:27}, (_, i) => ({
    startTime:new Date(now + i*hour).toISOString(),endTime:new Date(now + (i+1)*hour).toISOString(),
    temperature:40+i,temperatureUnit:'F',windSpeed:'5 to 10 mph',
    probabilityOfPrecipitation:{value:i,unitCode:'wmoUnit:percent'}
  }));
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('open-meteo')) return {ok:false,status:503};
    if (url.includes('/points/')) return reply({properties:{
      timeZone:'America/New_York',forecastHourly:'https://api.weather.gov/gridpoints/BOX/68,100/forecast/hourly'
    }});
    return reply({properties:{periods,updateTime:new Date(now-hour).toISOString()}});
  });
  const forecast = await getWeather(42.35,-71.16);
  assert.equal(forecast.source,'NWS');
  assert.equal(forecast.current.temp,40);
  assert.equal(forecast.days.length,2);
  assert.equal(forecast.days[0].partial,true);
  assert.deepEqual(forecast.days[1],{
    date:'2026-03-08',partial:false,high:65,low:43,rain:null,prob:25,wind:10,code:null
  });
});

test('invalid location, failed forecast and untrusted grid cannot cause unexpected requests', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('open-meteo')) return reply({timezone:'UTC', daily:{time:['2000-01-01']}});
    return reply({properties:{forecastHourly:'https://unrelated.example/data'}});
  });
  await assert.rejects(getWeather(null,0),/coordinates/);
  await assert.rejects(getWeather(1,-181),/coordinates/);
  assert.equal(fetch.mock.callCount(),0);
  await assert.rejects(getWeather(51,1),/calendar/);
  assert.equal(fetch.mock.callCount(),1);
  await assert.rejects(getWeather(44,-72),/grid/);
  assert.equal(fetch.mock.callCount(),3);
});

test('an outdated provider response cannot be re-stamped as a current forecast', async t => {
  t.mock.method(Date, 'now', () => now);
  const data = meteo();
  data.current.time = '2026-03-06T21:00';
  t.mock.method(globalThis, 'fetch', async () => reply(data));
  await assert.rejects(getWeather(45,2),/Outdated/);
});

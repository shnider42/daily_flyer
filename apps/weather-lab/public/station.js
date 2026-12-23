'use strict';
const Station = (() => {
  const finite = Number.isFinite;
  const minute = 60000;
  const validId = id => typeof id === 'string' && /^[A-Z][A-Z0-9]{3}$/.test(id);
  const escape = s => String(s).replace(/[&<>"']/g, ch =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]));

  // Reject failed or questioned MADIS checks without losing good fields in the same report.
  // https://madis.ncep.noaa.gov/madis_sfc_qc_notes.shtml
  function read(q, unit, min, max, convert = n => n) {
    if (!finite(q?.value) || q.value < min || q.value > max ||
        q.unitCode !== 'wmoUnit:' + unit || ['B','Q','X'].includes(q.qualityControl)) return null;
    return convert(q.value);
  }

  function parse(payload, station, now = Date.now()) {
    const p = payload?.properties;
    const stationURL = 'https://api.weather.gov/stations/' + station;
    if (!validId(station) || !p || (p.stationId ?? p.station?.split?.('/').pop()) !== station ||
        (p.station && p.station !== stationURL)) throw Error('Unexpected NWS station');
    const at = Date.parse(p.timestamp);
    if (!finite(at) || !/(?:Z|[+-]\d\d:\d\d)$/.test(p.timestamp) || at > now + 5 * minute)
      throw Error('Invalid NWS observation time');
    const report = {
      station, at,
      description: typeof p.textDescription === 'string' ? p.textDescription.trim() : '',
      temp: read(p.temperature,'degC',-95,60,n => n*9/5 + 32),
      wind: read(p.windSpeed,'km_h-1',0,500,n => n/1.609344),
      direction: read(p.windDirection,'degree_(angle)',0,360),
      humidity: read(p.relativeHumidity,'percent',0,100),
      visibility: read(p.visibility,'m',0,200000,n => n/1609.344),
      pressure: read(p.barometricPressure,'Pa',30000,115000,n => n/100)
    };
    if (![report.temp,report.wind,report.humidity,report.visibility,report.pressure].some(finite))
      throw Error('No usable NWS measurements');
    return report;
  }

  async function load(city,signal) {
    const id = city?.station;
    if (!validId(id)) throw Error('Unknown NWS station');
    const response = await fetch('https://api.weather.gov/stations/' + id + '/observations/latest',
      {signal,headers:{Accept:'application/geo+json'}});
    if (!response.ok) throw Error('NWS returned ' + response.status);
    return parse(await response.json(),id);
  }

  function windText(data,metric) {
    if (!finite(data.wind)) return '—';
    if (data.wind === 0) return 'Calm';
    const speed = data.wind * (metric ? 1.609344 : 1);
    const points = ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
    const dir = finite(data.direction) ? points[Math.round(data.direction/22.5)%16] + ' ' : '';
    return dir + (speed < 0.5 ? '&lt;1' : Math.round(speed)) + (metric ? ' km/h' : ' mph');
  }

  function html(data, city, unit, now = Date.now()) {
    if (!validId(city?.station)) return '';
    const id = city.station;
    const shell = body => `<section class="panel station" aria-label="Station observation">
      <div class="between"><h2>Observed</h2>
        <a href="https://forecast.weather.gov/data/obhistory/${id}.html" target="_blank" rel="noopener"
           aria-label="NWS observation history for ${id}">NWS · ${id} ↗︎</a></div>${body}</section>`;
    const note = msg => shell(`<p class="station-note">${msg}</p>`);
    if (data === undefined) return note('Getting the latest station report…');
    const age = (now - data?.at) / minute;
    if (!data || data.station !== id || !finite(age) || age < -5)
      return note('Station readings are unavailable. Try refreshing in a few minutes.');
    if (age > 360) return note('No station report in the last six hours.');
    const metric = unit === 'C';
    const temp = finite(data.temp) ? Math.round(metric ? (data.temp-32)*5/9 : data.temp) + '°' + (metric?'C':'F') : '—';
    const date = new Date(data.at);
    const local = date.toLocaleString('en-US',{timeZone:city.tz,month:'short',day:'numeric',
      hour:'numeric',minute:'2-digit',timeZoneName:'short'});
    const visibility = data.visibility*(metric ? 1.609344 : 1);
    const rows = [
      ['Wind',windText(data,metric)],
      ['Humidity',finite(data.humidity) ? Math.round(data.humidity)+'%' : '—'],
      ['Visibility',finite(data.visibility) ? (visibility>0 && visibility<0.05 ? '&lt;0.1' : +visibility.toFixed(1)) + (metric?' km':' mi') : '—'],
      ['Pressure',finite(data.pressure) ? metric ? Math.round(data.pressure)+' hPa' : (data.pressure/33.8638866667).toFixed(2)+' inHg' : '—']
    ];
    return shell(`<div class="station-main"><strong>${temp}</strong>
        <div>${data.description ? '<b>'+escape(data.description)+'</b>' : ''}
          <time datetime="${date.toISOString()}">${escape(local)}</time>
          ${age>90 ? '<small>Delayed report · '+Math.floor(age)+' min old</small>' : ''}</div></div>
      <dl>${rows.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`);
  }
  return {load,html,parse};
})();
if (typeof module !== 'undefined') module.exports=Station;

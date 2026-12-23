// Weather Lab conventions: dates belong to the plot, invalid values stay null,
// and precipitation is total liquid equivalent (mm), including snow.
const hour = 3_600_000;
const pending = new Map();
const memory = new Map();
const value = (x, min, max) => Number.isFinite(x) && x >= min && x <= max ? x : null;
const wmo = new Map([
  [0,'Clear'], [1,'Mostly clear'], [2,'Partly cloudy'], [3,'Overcast'], [45,'Fog'], [48,'Icy fog'],
  [51,'Drizzle'], [53,'Drizzle'], [55,'Drizzle'], [56,'Freezing drizzle'], [57,'Freezing drizzle'],
  [61,'Light rain'], [63,'Rain'], [65,'Heavy rain'], [66,'Freezing rain'], [67,'Freezing rain'],
  [71,'Light snow'], [73,'Snow'], [75,'Heavy snow'], [77,'Snow grains'],
  [80,'Showers'], [81,'Showers'], [82,'Heavy showers'], [85,'Snow showers'], [86,'Snow showers'],
  [95,'Thunderstorms'], [96,'Storms with hail'], [99,'Storms with hail']
]);

export function weatherLabel(code) {
  return wmo.get(code) || 'Unavailable';
}

function calendar(timeZone) {
  if (typeof timeZone !== 'string' || !timeZone) throw Error('Missing weather time zone');
  const { format } = new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
  });
  return format;
}

async function request(url, timeout = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      signal: controller.signal, cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer'
    });
    if (!response.ok) throw Error('Weather service returned ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function meteo(latitude, longitude) {
  const query = new URLSearchParams({
    latitude, longitude, timezone: 'auto', temperature_unit: 'fahrenheit',
    wind_speed_unit: 'mph', precipitation_unit: 'mm', past_days: 7, forecast_days: 10,
    current: 'temperature_2m,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,weather_code'
  });
  const {timezone, daily, daily_units: units, current, current_units, utc_offset_seconds} =
    await request('https://api.open-meteo.com/v1/forecast?' + query);
  const today = calendar(timezone)(Date.now());
  const dates = daily?.time;
  if (!Array.isArray(dates) || !dates.includes(today) || new Set(dates).size !== dates.length) {
    throw Error('Outdated weather calendar');
  }
  const days = [];
  for (const [i, date] of dates.entries()) {
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) continue;
    const field = (key, unit, min, max) => units?.[key] === unit && daily[key]?.length === dates.length
      ? value(daily[key][i], min, max) : null;
    const high = field('temperature_2m_max', '°F', -150, 150);
    const low = field('temperature_2m_min', '°F', -150, 150);
    if (high === null || low === null || high < low) continue;
    const code = field('weather_code', 'wmo code', 0, 99);
    days.push({
      date, high, low, rain: field('precipitation_sum', 'mm', 0, 3000),
      prob: field('precipitation_probability_max', '%', 0, 100),
      wind: field('wind_speed_10m_max', 'mp/h', 0, 300), code: wmo.has(code) ? code : null
    });
  }
  if (!days.some(d => d.date === today) || !days.some(d => d.date > today)) {
    throw Error('Incomplete weather forecast');
  }
  const stamp = Date.parse(current?.time + 'Z') - utc_offset_seconds * 1000;
  const age = Date.now() - stamp;
  if (age > 6 * hour || age < -hour) throw Error('Outdated weather response');
  const recent = Math.abs(age) <= hour;
  return {
    timezone, days, source: 'Open-Meteo',
    current: {
      temp: recent && current_units?.temperature_2m === '°F' ? value(current.temperature_2m, -150, 150) : null,
      code: recent && current_units?.weather_code === 'wmo code' && wmo.has(current.weather_code) ? current.weather_code : null
    }
  };
}

// NWS hourly fallback. No measured rainfall, past days or numeric condition
// codes are inferred from descriptive text. Today's range covers remaining hours.
async function nws(lat, lon) {
  const { properties } = await request('https://api.weather.gov/points/' + lat + ',' + lon, 5500);
  const { timeZone: timezone, forecastHourly } = properties;
  if (!/^https:\/\/api\.weather\.gov\/gridpoints\/[A-Z]{3}\/\d+,\d+\/forecast\/hourly$/.test(forecastHourly)) {
    throw Error('Missing NWS grid');
  }
  const localDate = calendar(timezone);
  const { properties: { periods, updateTime } } = await request(forecastHourly, 6500);
  const now = Date.now();
  if (value(now - Date.parse(updateTime), -hour / 6, 24 * hour) === null) throw Error('Old NWS data');
  const today = localDate(now);
  const groups = new Map();
  let temp = null;
  let lastEnd;
  for (const p of periods) {
    const start = Date.parse(p.startTime);
    const end = Date.parse(p.endTime);
    if (end - start !== hour || (lastEnd && start !== lastEnd)) throw Error('Incomplete NWS hours');
    lastEnd = end;
    const date = localDate(start);
    if (!groups.has(date)) groups.set(date, { start, temps: [], winds: [], chances: [] });
    const g = groups.get(date);
    g.end = end;
    const t = p.temperatureUnit === 'F' ? value(p.temperature, -150, 150) : null;
    if (start <= now && end > now) temp = t;
    g.temps.push(t);
    const mph = /^(?:\d+ to )?(\d+) mph$/.exec(p.windSpeed);
    g.winds.push(mph ? value(+mph[1], 0, 300) : null);
    const prob = p.probabilityOfPrecipitation;
    g.chances.push(prob?.unitCode === 'wmoUnit:percent' ? value(prob.value, 0, 100) : null);
  }
  const peak = a => a.includes(null) ? null : Math.max(...a);
  const days = [];
  for (const [date, g] of groups) {
    // Adjacent local dates handle 23-hour and 25-hour days without fixed offsets.
    if (date < today || localDate(g.end) === date || g.temps.includes(null)) continue;
    const partial = localDate(g.start - 1) === date;
    if (partial && date !== today) continue;
    days.push({
      date, partial, high: peak(g.temps), low: Math.min(...g.temps), rain: null,
      prob: peak(g.chances), wind: peak(g.winds), code: null
    });
  }
  if (days.length < 2 || days[0].date !== today) throw Error('Missing NWS outlook');
  return { source: 'NWS', timezone, days, current: { temp, code: null } };
}

function cached(key) {
  try {
    const record = memory.get(key) || JSON.parse(sessionStorage.getItem(key));
    if (!record || value(Date.now() - record.fetchedAt, 0, 12 * hour) === null) return;
    if (!['Open-Meteo', 'NWS'].includes(record.source) || !record.current) return;
    const today = calendar(record.timezone)(Date.now());
    if (record.days.some(d => d.date === today)) return record;
  } catch { /* Session storage is optional. */ }
}

async function load(key, lat, lon, previous) {
  try {
    let result;
    try {
      result = await meteo(lat, lon);
    } catch (error) {
      // Only try the US service for points in or near its coverage area.
      if (!(lat >= 17 && lat <= 72 && lon >= -180 && lon <= -64)) throw error;
      result = await nws(lat, lon);
    }
    const record = { ...result, fetchedAt: Date.now(), stale: false };
    memory.set(key, record);
    try { sessionStorage.setItem(key, JSON.stringify(record)); } catch { /* Memory only. */ }
    return record;
  } catch (error) {
    if (!previous || Date.now() - previous.fetchedAt > 12 * hour) throw error;
    return { ...previous, current: {temp: null, code: null}, stale: true };
  }
}

export async function getWeather(lat, lon, { force = false } = {}) {
  if (value(lat, -90, 90) === null || value(lon, -180, 180) === null) throw Error('Invalid coordinates');
  // Share one forecast between nearby plots. Never send names, notes or exact GPS.
  const y = lat.toFixed(2), x = lon.toFixed(2);
  const key = 'plant-plot:weather:v1:' + y + ',' + x;
  if (pending.has(key)) return pending.get(key);
  const previous = cached(key);
  if (!force && previous && Date.now() - previous.fetchedAt < hour / 2) return previous;
  const next = load(key, y, x, previous).finally(() => pending.delete(key));
  pending.set(key, next);
  return next;
}

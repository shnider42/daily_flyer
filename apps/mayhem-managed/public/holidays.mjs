export const holidayMarkets = [
  ['US', 'United States'], ['CA', 'Canada'], ['GB', 'United Kingdom'],
  ['IE', 'Ireland'], ['BR', 'Brazil'], ['PL', 'Poland']
];

export async function loadHolidays(country, year, request = fetch) {
  if (!holidayMarkets.some(([code]) => code === country) || !/^\d{4}$/.test(String(year))) {
    throw Error('Choose a listed market and year.');
  }
  const url = 'https://nagerholidays.com/api/v4/Holidays/' + country + '/' + year;
  let response;
  try {
    response = await request(url, {
      credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000)
    });
  } catch {
    throw Error('The holiday calendar could not be reached. Try again.');
  }
  if (response.status === 429) {
    const retry=response.headers.get('retry-after');
    const seconds=retry ? (/^\d+$/.test(retry) ? Number(retry) : Math.ceil((Date.parse(retry)-Date.now())/1000)) : NaN;
    const wait=Number.isFinite(seconds) && seconds > 0 && seconds <= 86400 ? ' Retry in '+Math.ceil(seconds)+' seconds.' : ' Wait before retrying.';
    throw Error('The holiday service reached its request limit.'+wait);
  }
  if (!response.ok) throw Error('The holiday calendar could not be reached. Try again.');
  let data;
  try { data=await response.json(); } catch { throw Error('The holiday provider returned an unreadable calendar. Try again later.'); }
  if (!Array.isArray(data)) throw Error('The holiday provider returned an unreadable calendar.');
  const rows = new Map();
  for (const day of data) {
    if (!day || typeof day !== 'object' || Array.isArray(day) || day.countryCode !== country ||
        typeof day.date !== 'string' || !day.date.startsWith(year + '-') || !/^\d{4}-\d{2}-\d{2}$/.test(day.date) ||
        !Number.isFinite(Date.parse(day.date+'T00:00:00Z')) || new Date(day.date+'T00:00:00Z').toISOString().slice(0,10) !== day.date ||
        typeof day.name !== 'string' || !day.name.trim() || !Array.isArray(day.holidayTypes) ||
        !day.holidayTypes.every(type=>typeof type === 'string') ||
        (day.nationalHoliday != null && typeof day.nationalHoliday !== 'boolean') ||
        (day.subdivisionCodes != null && (!Array.isArray(day.subdivisionCodes) ||
          !day.subdivisionCodes.every(code=>typeof code === 'string' && code.trim())))) {
      throw Error('The holiday provider returned an unexpected entry. Try again later.');
    }
    if (!day.holidayTypes.includes('Public')) continue;
    const importKey = JSON.stringify(['nager', country, day.date, day.name]);
    const scope = day.nationalHoliday ? 'Nationwide' : (day.subdivisionCodes || []).join(', ') || 'Regional';
    const existing = rows.get(importKey);
    const coverage = existing && existing.scope !== scope ? existing.scope + ' / ' + scope : scope;
    rows.set(importKey, {
      kind: 'event', title: day.name.trim(), date: day.date, url, importKey,
      body: 'Nager Holidays · ' + country + ' · ' + coverage,
      scope: coverage
    });
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

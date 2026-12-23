// NYSE regular cash equity sessions. Extend this published schedule before
// projecting into a new year. Unscheduled closures require a calendar update.
// https://www.nyse.com/trade/hours-calendars
// ICE holiday bulletins dated Dec 27 2021, Dec 21 2022, Nov 8 2024 and
// Dec 22 2026, plus the Dec 30 2024 announcement closing Jan 9 2025.
(() => {
  'use strict';
  // Each year lists full closures and then 1 pm closes. Dates are MM-DD.
  const schedule = {
    2022: ['01-17 02-21 04-15 05-30 06-20 07-04 09-05 11-24 12-26', '11-25'],
    2023: ['01-02 01-16 02-20 04-07 05-29 06-19 07-04 09-04 11-23 12-25', '07-03 11-24'],
    2024: ['01-01 01-15 02-19 03-29 05-27 06-19 07-04 09-02 11-28 12-25', '07-03 11-29 12-24'],
    2025: ['01-01 01-09 01-20 02-17 04-18 05-26 06-19 07-04 09-01 11-27 12-25', '07-03 11-28 12-24'],
    2026: ['01-01 01-19 02-16 04-03 05-25 06-19 07-03 09-07 11-26 12-25', '11-27 12-24'],
    2027: ['01-01 01-18 02-15 03-26 05-31 06-18 07-05 09-06 11-25 12-24', '11-26'],
    2028: ['01-17 02-21 04-14 05-29 06-19 07-04 09-04 11-23 12-25', '07-03 11-24'],
    2029: ['01-01 01-15 02-19 03-30 05-28 06-19 07-04 09-03 11-22 12-25', '07-03 11-23 12-24']
  };

  const sessions = [], index = new Map(), early = new Set();
  const day = 86400000;
  for (const [year, [closed, short]] of Object.entries(schedule)) {
    const holidays = new Set(closed.split(' '));
    for (const d of short.split(' ')) early.add(year+'-'+d);
    const end = Date.UTC(+year+1, 0, 1);
    for (let t=Date.UTC(+year, 0, 1); t<end; t+=day) {
      const stamp = new Date(t);
      if ([0,6].includes(stamp.getUTCDay())) continue;
      const date = stamp.toISOString().slice(0,10);
      if (holidays.has(date.slice(5))) continue;
      index.set(date,sessions.length);
      sessions.push(date);
    }
  }
  const isSession = date => index.has(date);
  function offset(date,n) {
    if (!isSession(date)) throw new RangeError('Expected an NYSE session in the published calendar.');
    const target = index.get(date)+n;
    if (!Number.isSafeInteger(n) || !sessions[target]) throw new RangeError('Invalid or unsupported session offset.');
    return sessions[target];
  }

  // At noon UTC the clock in New York has already adjusted for any DST
  // transition. No reliance on the machine's local time zone or date format.
  const localHour = new Intl.DateTimeFormat('en-US', {
    timeZone:'America/New_York', hour:'2-digit', hourCycle:'h23'
  });
  function easternTime(date,hour) {
    if (!isSession(date)) throw new RangeError('Expected an NYSE session in the published calendar.');
    const noon = Date.parse(date+'T12:00:00Z');
    return new Date(noon+(hour-Number(localHour.format(noon)))*3600000);
  }
  const openTime = date => easternTime(date,9.5);
  const closeTime = date => easternTime(date,early.has(date)?13:16);

  function latestClose(now=new Date()) {
    const stamp = now.getTime();
    if (!Number.isFinite(stamp)) throw new RangeError('Invalid current time.');
    // US core sessions open and close within one UTC date.
    for (let t=stamp; t>=stamp-7*day; t-=day) {
      const date = new Date(t).toISOString().slice(0,10);
      if (date > sessions.at(-1)) break;
      if (isSession(date) && stamp>=closeTime(date).getTime()) return date;
    }
    throw new RangeError('No published NYSE session for this time.');
  }

  globalThis.MarketCalendar = Object.freeze({latestClose,offset,isSession,closeTime,openTime});
})();

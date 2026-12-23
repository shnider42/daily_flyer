// Arithmetic on the plot's calendar days, independent of device timezone and DST.
export function addDays(iso, days) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + Number(days));
  return d.toISOString().slice(0, 10);
}

export function latestVisit(plot, today = '9999-12-31') {
  let latest = null;
  for (const visit of plot.visits ?? []) {
    if (visit.task === plot.task && visit.date <= today && (!latest || visit.date > latest.date)) {
      latest = visit;
    }
  }
  return latest;
}

const mmToInches = mm => (mm / 25.4).toFixed(2) + ' in';
const bounds = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const hasAmount = d => bounds(d?.rain, 0, 3000);

function complete(d, nws) {
  // The NWS fallback supplies probability but no precipitation amount or WMO code.
  return bounds(d?.high, -150, 150) && bounds(d.low, -150, d.high)
    && bounds(d.prob, 0, 100) && bounds(d.wind, 0, 300)
    && (nws || (hasAmount(d) && Number.isInteger(d.code) && bounds(d.code, 0, 99)));
}

// Scheduling heuristics, not measurements of soil moisture or plant health.
// Each test explains what would make a later visit preferable.
function conflict(task, day, days) {
  const { date, high, low, rain, wind, prob, code } = day;
  if (code >= 95) return 'Thunderstorms in the forecast';
  if ([56, 57, 66, 67, 71, 73, 75, 77, 85, 86].includes(code)) return 'Snow or ice in the forecast';
  if (wind >= (['Pruning', 'Cleanup'].includes(task) ? 18 : 28)) return `${Math.round(wind)} mph winds`;
  if (['Watering', 'Planting'].includes(task) && low <= 32) return `Low of ${Math.round(low)}°F`;
  if (task === 'Mowing' && high < 45) return `High of just ${Math.round(high)}°F`;
  if (task === 'Planting' && high >= 95) return `High of ${Math.round(high)}°F`;
  const dryWork = task === 'Mowing' || task === 'Pruning';
  if (hasAmount(day) && rain >= (dryWork ? 1 : task === 'Watering' ? 4 : 8)) return `${mmToInches(rain)} of precipitation expected`;
  if (prob >= (dryWork ? 55 : 80)) return `${Math.round(prob)}% chance of precipitation`;
  const previous = days.get(addDays(date, -1));
  if (task === 'Mowing' && hasAmount(previous) && previous.rain >= 12) {
    return `${mmToInches(previous.rain)} the day before may leave turf wet`;
  }
  if (task === 'Watering') {
    const prior = days.get(addDays(date, -2));
    if (hasAmount(previous) && hasAmount(prior) && previous.rain + prior.rain >= 10) {
      return `${mmToInches(previous.rain + prior.rain)} over the preceding two days`;
    }
  }
  return '';
}

// A provider response must be fresh when passed in. A null or partial forecast
// never counts as a dry day. The original due date is retained for comparisons.
export function plan(plot, weather, today) {
  const last = latestVisit(plot, today);
  const due = last ? addDays(last.date, plot.interval) : plot.anchor;
  const result = (suggested, basis, reason) => ({
    due, suggested, basis, reason, adjusted: suggested !== due
  });
  const schedule = last
    ? `${plot.interval} day${+plot.interval === 1 ? '' : 's'} after the last visit for this task.`
    : 'First visit set in the plot schedule.';
  if (plot.override) return result(plot.override, 'Manual', 'You set this return date.');
  const days = new Map();
  if (!weather?.stale && Array.isArray(weather?.days)) {
    for (const d of weather.days) {
      if (d?.date) days.set(d.date, days.has(d.date) ? null : d);
    }
  }
  const target = due < today ? today : due;
  const day = days.get(target);
  const nws = weather?.source === 'NWS';
  if (!complete(days.get(today), nws) || !complete(day, nws)) {
    return result(due, 'Schedule', schedule + ' No complete forecast for this visit.');
  }

  const why = conflict(plot.task, day, days);
  if (why) {
    for (let offset = 1; offset <= 3; offset++) {
      const next = days.get(addDays(target, offset));
      if (!complete(next, nws)) break;
      if (!conflict(plot.task, next, days)) {
        return result(next.date, 'Weather', why + (nws ? '. NWS suggests a better window. Check rainfall.' : '. A better window follows.'));
      }
    }
    return result(due, 'Review', why + '. Check conditions before returning.');
  }

  // A dry spell just before a hot day can justify an earlier moisture check.
  if (!nws && plot.task === 'Watering' && due > today && day.high >= 90) {
    const early = days.get(addDays(due, -1));
    const prior = days.get(addDays(due, -2));
    if (complete(early) && (!last || early.date > last.date) && hasAmount(prior)
        && prior.rain + early.rain + day.rain < 1 && day.prob < 30 && early.prob < 30
        && !conflict(plot.task, early, days)) {
      return result(early.date, 'Weather', `Dry spell and a ${Math.round(day.high)}°F high. Check soil a day early.`);
    }
  }
  const timing = due < today ? 'Past due. Today' : 'On schedule';
  if (nws) {
    return result(target, 'Weather', `${timing} · ${Math.round(day.prob)}% peak precipitation chance${day.partial ? ' for the rest of today' : ''}. No NWS rainfall total.`);
  }
  return result(target, 'Weather', `${timing} · High of ${Math.round(day.high)}°F with a ${Math.round(day.prob)}% peak chance of precipitation.`);
}

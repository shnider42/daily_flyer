import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, latestVisit, plan } from '../public/plan.mjs';

const today = '2026-06-20';
const date = delta => addDays(today, delta);
const plot = { task: 'Mowing', interval: 7, anchor: today, visits: [] };
const day = (delta, patch) => ({
  date: date(delta), high: 80, low: 55, prob: 10, rain: 0, wind: 8, code: 1, ...patch
});
const forecast = (...days) => ({ days });
const estimate = (patch, ...days) => plan({ ...plot, ...patch }, forecast(...days), today);

test('calendar intervals cross daylight saving, leap days and year boundaries', () => {
  assert.equal(addDays('2026-03-07', 2), '2026-03-09');
  assert.equal(addDays('2026-10-31', '2'), '2026-11-02');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('only the most recent completed visit for this task starts the clock', () => {
  const visits = [
    { task: 'Watering', date: today },
    { task: 'Mowing', date: date(-4) },
    { task: 'Mowing', date: date(-10) },
    { task: 'Mowing', date: date(2) }
  ];
  const item = { ...plot, visits };
  assert.equal(latestVisit(item, today), visits[1]);
  const answer = plan(item, null, today);
  assert.equal(answer.due, date(3));
  assert.equal(answer.suggested, answer.due);
  assert.equal(answer.adjusted, false);
  assert.equal(answer.basis, 'Schedule');
  assert.equal(estimate({ visits: [visits[0]] }).due, plot.anchor);
});

test('explicit return date wins even when it conflicts with a forecast', () => {
  const result = estimate({ override: date(1) }, day(0), day(1, { code: 95 }));
  assert.equal(result.basis, 'Manual');
  assert.equal(result.due, today);
  assert.equal(result.suggested, date(1));
  assert.equal(result.adjusted, true);
});

test('missing, stale, duplicated or invalid weather never passes as dry', () => {
  for (const wx of [
    null, { stale: true, days: [day(0)] }, forecast(day(-1)), forecast(day(1)),
    forecast(day(0), day(0)), forecast(day(0, { rain: null })),
    forecast(day(0, { wind: NaN })), forecast(day(0, { prob: -1 })),
    forecast(day(0, { low: 85 })), forecast(day(0, { code: null }))
  ]) {
    assert.equal(plan(plot, wx, today).basis, 'Schedule');
  }
  const outside = estimate({ anchor: date(40) }, day(0), day(1));
  assert.equal(outside.basis, 'Schedule');
  assert.equal(outside.suggested, date(40));
});

test('heavy rain can push mowing back a second day while the turf dries', () => {
  const result = estimate({}, day(2), day(0, { rain: 13 }), day(1));
  assert.equal(result.due, today);
  assert.equal(result.suggested, date(2));
  assert.match(result.reason, /0.51 in/);
  assert.equal(result.basis, 'Weather');
});

test('NWS uses only temperature, wind and precipitation chance when totals are unavailable', () => {
  const nws = { rain: null, code: null, partial: true };
  const wx = { source: 'NWS', days: [day(0, nws), day(1, { ...nws, high: 98 })] };
  assert.match(plan(plot, wx, today).reason, /rest of today/);
  wx.days[0].prob = 85;
  assert.equal(plan(plot, wx, today).suggested, date(1));
  wx.days[0].prob = null;
  assert.equal(plan(plot, wx, today).basis, 'Schedule');
});

test('recent rain informs watering and missing history stays unknown', () => {
  const task = 'Watering';
  const wet = day(-1, { rain: 7 });
  assert.equal(estimate({ task }, day(-2, { rain: 4 }), wet, day(0), day(1)).suggested, date(1));
  assert.equal(estimate({ task }, wet, day(0), day(1)).suggested, today);
  assert.equal(estimate({ task: 'Weeding' }, day(-2, { rain: 4 }), wet, day(0), day(1)).suggested, today);
});

test('a dry spell before heat brings a moisture check forward without repeating a visit', () => {
  const task = 'Watering';
  const hot = day(1, { high: 93 });
  const result = estimate({ task, anchor: date(1) }, day(-1), day(0), hot);
  assert.equal(result.suggested, today);
  assert.equal(result.due, date(1));
  assert.match(result.reason, /soil/);
  assert.equal(estimate({ task, anchor: date(1) }, day(0), hot).suggested, date(1));
  const repeated = estimate({ task, visits: [{ task, date: today }], interval: 1 }, day(-1), day(0), hot);
  assert.equal(repeated.suggested, date(1));
});

test('conditions are specific to the work and never override the original due date', () => {
  for (const [task, patch] of [
    ['Cleanup', { wind: 21 }], ['Pruning', { wind: 21 }], ['Planting', { low: 29 }],
    ['Mowing', { prob: 70 }], ['Watering', { rain: 6 }], ['Other', { code: 95 }],
    ['Weeding', { code: 71 }]
  ]) {
    const result = estimate({ task }, day(0, patch), day(1));
    assert.equal(result.due, today);
    assert.equal(result.suggested, date(1), task);
  }
  assert.equal(estimate({ task: 'Weeding' }, day(0, { wind: 21 }), day(1)).suggested, today);
});

test('do not jump across a gap, invent a day, or search beyond three days', () => {
  const storm = delta => day(delta, { code: 95 });
  for (const days of [
    [storm(0)], [storm(0), day(2)], [storm(0), day(1, { rain: null }), day(2)],
    [storm(0), storm(1), storm(2), storm(3), day(4)]
  ]) {
    const result = estimate({}, ...days);
    assert.equal(result.suggested, today);
    assert.equal(result.basis, 'Review');
  }
});

test('overdue work remains overdue even when there is a later window', () => {
  const anchor = date(-5);
  assert.equal(estimate({ anchor }, day(0)).suggested, today);
  assert.equal(estimate({ anchor }, day(0)).due, anchor);
  const result = estimate({ anchor }, day(0, { prob: 75 }), day(1));
  assert.equal(result.suggested, date(1));
  assert.equal(result.due, anchor);
});

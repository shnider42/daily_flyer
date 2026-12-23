const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../public/calendar.js');
const {latestClose,offset,isSession,closeTime,openTime} = globalThis.MarketCalendar;
const at = iso => latestClose(new Date(iso));

test('Christmas Eve closes at 1 pm in New York and Christmas Day is excluded', () => {
  assert.equal(closeTime('2026-12-24').toISOString(), '2026-12-24T18:00:00.000Z');
  assert.equal(at('2026-12-24T17:59:59.999Z'), '2026-12-23');
  assert.equal(at('2026-12-24T18:00:00.000Z'), '2026-12-24');
  assert.equal(at('2026-12-25T21:00:00Z'), '2026-12-24');
  assert.equal(at('2026-12-27T16:03:00Z'), '2026-12-24');
  assert.equal(at('2026-12-28T20:59:59Z'), '2026-12-24');
  assert.equal(at('2026-12-28T21:00:00Z'), '2026-12-28');
  assert.equal(offset('2026-12-22',5), '2026-12-30');
});

test('session offsets skip New Year closures and weekends in both directions', () => {
  assert.equal(at('2027-01-01T00:00:00Z'), '2026-12-31');
  assert.equal(offset('2026-12-31',1),'2027-01-04');
  assert.equal(offset('2027-01-04',-1),'2026-12-31');
  assert.equal(offset('2026-12-31',0),'2026-12-31');
  // New Year 2028 is a Saturday with no observed closure on Friday.
  assert.equal(offset('2027-12-30',1),'2027-12-31');
  assert.equal(offset('2027-12-31',1),'2028-01-03');
});

test('New York trading hours shift in March and November regardless of host time zone', () => {
  for (const [date,open,close] of [
    ['2026-03-06','14:30','21:00'], ['2026-03-09','13:30','20:00'],
    ['2026-10-30','13:30','20:00'], ['2026-11-02','14:30','21:00'],
    ['2028-07-03','13:30','17:00'], ['2029-11-23','14:30','18:00']
  ]) {
    assert.equal(openTime(date).toISOString(),date+'T'+open+':00.000Z');
    assert.equal(closeTime(date).toISOString(),date+'T'+close+':00.000Z');
    assert.equal(at(date+'T'+open+':00Z'),offset(date,-1));
    assert.equal(at(date+'T'+close+':00Z'),date);
  }
});

test('scheduled and exceptional closures do not consume a session', () => {
  assert.equal(offset('2025-01-08',1),'2025-01-10');
  assert.equal(offset('2026-04-02',1),'2026-04-06');
  assert.equal(offset('2026-07-02',1),'2026-07-06');
  assert.equal(offset('2027-06-17',1),'2027-06-21');
  assert.equal(offset('2029-07-03',1),'2029-07-05');
  for (const d of ['2026-02-31','2026-12-25','2026-12-26','2030-01-01','bad date']) {
    assert.equal(isSession(d),false);
    assert.throws(()=>closeTime(d),RangeError);
    assert.throws(()=>openTime(d),RangeError);
    assert.throws(()=>offset(d,1),RangeError);
  }
  assert.throws(()=>offset('2026-12-22',1.5),RangeError);
  assert.throws(()=>offset('2029-12-31',1),RangeError);
  assert.throws(()=>at('2030-01-03T21:00Z'),RangeError);
});

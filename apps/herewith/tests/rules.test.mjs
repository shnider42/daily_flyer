import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, fresh, notes } from '../src/family.ts';
import { candidates } from '../backend/rules.ts';

const minute = 60_000;
const start = Date.parse('2026-12-24T08:00:00-05:00');
const at = minutes => start + minutes * minute;
const empty = () => fresh(start, false);
const alerts = (s, role, time, channel = 'push', hasPush = true, since = start) =>
  candidates(s, role, at(time), since, channel, hasPush);
const count = (...args) => alerts(...args).length;

test('unanswered requests escalate 15 minutes from the request even when read', () => {
  const first = apply(empty(), 'client', {type:'call'}, at(1));
  const original = alerts(first, 'caregiver', 1);
  assert.equal(original.length, 1);
  assert.deepEqual(alerts(first, 'caregiver', 2), original);
  assert.equal(count(first, 'client', 1), 0);
  assert.equal(count(first, 'caregiver', 2, 'email'), 0);
  assert.deepEqual(alerts(first, 'caregiver', 2, 'email', false), original);
  assert.equal(count(first, 'caregiver', 2, 'push', true, at(1) + 1), 0);
  const read = apply(first, 'caregiver', {type:'read'}, at(3));
  assert.equal(count(read, 'caregiver', 3), 0);
  assert.equal(count(read, 'client', 3), 1);
  assert.equal(count(read, 'caregiver', 15.99, 'email'), 0);
  const escalation = alerts(read, 'caregiver', 16, 'email');
  assert.equal(escalation.length, 1);
  assert.notDeepEqual(escalation, original);
  assert.deepEqual(alerts(read, 'caregiver', 25, 'email'), escalation);
  assert.equal(count(read, 'caregiver', 25, 'email', true, at(17)), 0);
  assert.equal(count(read, 'caregiver', 140, 'email'), 0);
});

test('new commitments, retries and confirmations supersede earlier due times', () => {
  let s = apply(empty(), 'client', {type:'help'}, at(1));
  const id = s.requests[0].id;
  s = apply(s, 'caregiver', {type:'promise',id,minutes:30}, at(3));
  const promised = alerts(s, 'client', 3);
  assert.equal(promised.length, 1);
  assert.equal(count(s, 'client', 3, 'email'), 0);
  assert.equal(count(s, 'caregiver', 16, 'email'), 0);
  assert.equal(count(s, 'caregiver', 33, 'email'), 1);
  s = apply(s, 'caregiver', {type:'try',id}, at(34));
  assert.equal(count(s, 'caregiver', 35, 'email'), 0);
  assert.notDeepEqual(alerts(s, 'client', 35), promised);
  assert.equal(count(s, 'caregiver', 49, 'email'), 1);
  s = apply(s, 'caregiver', {type:'report',id}, at(50));
  assert.equal(count(s, 'client', 50), 1);
  assert.equal(count(s, 'caregiver', 78), 0);
  assert.equal(count(s, 'client', 80, 'email'), 1);
  assert.equal(count(s, 'caregiver', 80, 'email'), 1);
  const closed = apply(s, 'client', {type:'close',id}, at(81));
  for (const role of ['client','caregiver']) {
    assert.deepEqual(alerts(closed, role, 82), []);
    assert.deepEqual(alerts(closed, role, 82, 'email'), []);
  }
  const again = apply(s, 'client', {type:'again',id}, at(81));
  assert.equal(count(again, 'caregiver', 82), 1);
  assert.equal(count(again, 'caregiver', 82, 'email'), 0);
  assert.equal(count(again, 'caregiver', 96, 'email'), 1);
  const cancelled = apply(again, 'client', {type:'cancel',id}, at(83));
  assert.equal(count(cancelled, 'caregiver', 96, 'email'), 0);
});

test('independent requests produce distinct keys and self activity stays silent', () => {
  let s = apply(empty(), 'client', {type:'call'}, at(1));
  s = apply(s, 'client', {type:'help'}, at(1));
  const notifications = alerts(s, 'caregiver', 16, 'email');
  assert.equal(new Set(notifications).size, 2);
  assert.equal(count(s, 'client', 16), 0);
  const cancelled = apply(s, 'client', {type:'cancel',id:s.requests[0].id}, at(17));
  assert.deepEqual(alerts(cancelled, 'caregiver', 17, 'email'), notifications.slice(1));
});

test('check-ins and notes are current, unread, anonymous and limited to opt-in time', () => {
  let s = apply(empty(), 'caregiver', {type:'ask'}, at(1));
  assert.equal(count(s, 'client', 1), 1);
  s = apply(s, 'client', {type:'ok'}, at(2));
  assert.equal(count(s, 'client', 2), 0);
  assert.equal(count(s, 'caregiver', 2), 1);
  s = apply(s, 'caregiver', {type:'ack'}, at(3));
  assert.equal(count(s, 'client', 3), 1);
  assert.equal(count(s, 'caregiver', 3), 0);
  s = apply(s, 'caregiver', {type:'note',value:notes[0]}, at(4));
  const events = alerts(s, 'client', 4);
  assert.equal(events.length, 2);
  assert.ok(events.every(key => /^client:update:\d+$/.test(key)));
  assert.deepEqual(alerts(s, 'client', 4, 'email', false), events);
  assert.equal(count(s, 'client', 4, 'email'), 0);
  assert.equal(count(s, 'client', 5, 'push', true, at(4) + 1), 0);
  assert.equal(count(s, 'client', 130), 0);
  s = apply(s, 'client', {type:'read'}, at(6));
  assert.equal(count(s, 'client', 6), 0);
  s = apply(s, 'client', {type:'heart'}, at(7));
  assert.equal(count(s, 'caregiver', 7), 1);
  assert.equal(count(s, 'client', 7), 0);
});

test('daily reminders use Eastern days, give 30 minutes and resume after missed days', () => {
  const s = empty();
  assert.equal(count(s, 'client', 119), 0);
  const first = alerts(s, 'client', 120);
  assert.equal(first.length, 1);
  assert.equal(count(s, 'client', 120, 'email'), 0);
  assert.deepEqual(alerts(s, 'client', 120, 'email', false), first);
  assert.equal(count(s, 'caregiver', 149), 0);
  assert.equal(count(s, 'caregiver', 150, 'email'), 1);
  assert.equal(count(s, 'client', 960), 0);
  assert.equal(count(s, 'caregiver', 960), 0);
  assert.equal(count(s, 'client', 1440 + 119), 0);
  assert.equal(count(s, 'client', 1440 + 120), 1);
  assert.notDeepEqual(alerts(s, 'client', 1440 + 120), first);
  const checked = apply(s, 'client', {type:'ok'}, at(130));
  assert.equal(count(checked, 'caregiver', 151, 'email'), 0);
  assert.equal(count(checked, 'client', 151), 0);
  assert.equal(count(fresh(at(124), false), 'caregiver', 151), 0);
  const late = {...s, checkTime:1435};
  assert.equal(count(late, 'caregiver', 960 + 24), 0);
  assert.equal(count(late, 'caregiver', 960 + 25), 1);
});

test('task reminders stop on completion or removal', () => {
  const task = {type:'add', value:'Feed the cat', minutes:490, day:0};
  const s = apply(empty(), 'caregiver', task, at(1));
  const id = s.tasks[0].id;
  assert.equal(count(s, 'client', 9), 0);
  assert.equal(count(s, 'client', 10), 1);
  assert.equal(count(s, 'client', 10, 'email', false), 1);
  assert.equal(count(s, 'caregiver', 39, 'email'), 0);
  assert.equal(count(s, 'caregiver', 40, 'email'), 1);
  const completed = apply(s, 'client', {type:'done',id}, at(12));
  const removed = apply(s, 'caregiver', {type:'remove',id}, at(12));
  for (const updated of [completed,removed]) {
    assert.equal(count(updated, 'client', 13), 0);
    assert.equal(count(updated, 'caregiver', 40, 'email'), 0);
  }
});

test('spring gap triggers calendar reminders at the jump and response times stay elapsed', () => {
  const before = Date.parse('2026-03-08T01:55:00-05:00');
  let s = {...fresh(before,false), checkTime:150};
  const get = (role,minutes,channel = 'push') =>
    candidates(s, role, before + minutes * minute, before, channel, true);
  assert.equal(get('client', 4).length, 0);
  assert.equal(get('client', 5).length, 1);
  assert.equal(get('caregiver', 5).length, 1);
  s = apply({...s,checkTime:600}, 'client', {type:'call'}, before);
  assert.equal(get('caregiver', 14, 'email').length, 0);
  assert.equal(get('caregiver', 15, 'email').length, 1);
});

test('repeated 1:30 AM has one key and no replay for a new opt-in', () => {
  const before = Date.parse('2026-11-01T00:55:00-04:00');
  const first = Date.parse('2026-11-01T01:30:00-04:00');
  const second = Date.parse('2026-11-01T01:30:00-05:00');
  const s = {...fresh(before,false),checkTime:90};
  const get = (time,since = before) => candidates(s,'client',time,since,'push',true);
  assert.equal(get(first).length, 1);
  assert.deepEqual(get(second), get(first));
  assert.deepEqual(get(second, second - 5 * minute), []);
  const after = {...s,checkTime:130};
  assert.equal(candidates(after,'client',second + 40 * minute,before,'push',true).length, 1);
});

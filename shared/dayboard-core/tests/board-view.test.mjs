import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTask} from '../model.mjs';
import {renderTaskCard, renderBoard, renderUrgencyBadge, STATUS_NAMES} from '../board-view.mjs';

const day = '2026-12-12';
const stamp = `${day}T12:00:00.000Z`;
const task = fields => makeTask({id: 't1', title: 'Prepare the brief', number: 1, ...fields}, stamp);
const options = {today: day, dateLabel: value => value, areaById: id => ({id, name: 'Client work', color: 'blue'})};

test('task content, host text and attributes are escaped; unsafe links are absent', () => {
  const item = task({id: 'id" data-injected="true', title: '<img src=x onerror=alert(1)>', notes: '<script>bad()</script>', projectId: 'p'});
  const html = renderTaskCard({...item, url: 'javascript:bad()'}, {...options, projectById: () => ({name: '<b>Project</b>'}), issueKey: () => '<b>Key</b>'});
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&lt;script&gt;bad()&lt;/script&gt;'));
  assert.ok(html.includes('data-task-id="id&quot; data-injected=&quot;true"'));
  assert.ok(html.includes('&lt;b&gt;Project&lt;/b&gt;'));
  assert.ok(html.includes('&lt;b&gt;Key&lt;/b&gt;'));
  assert.doesNotMatch(html, /<img|<script|javascript:|href=/);
});

test('task cards expose shared fields and host event names without changing task data', () => {
  const item = Object.freeze(task({status: 'waiting', due: '2026-12-20', followUp: '2026-12-11', priority: 'high', today: true, effort: 30, repeat: 'weekly', checklist: [{id: 'c1', text: 'Draft', done: true}, {id: 'c2', text: 'Review', done: false}]}));
  const before = JSON.stringify(item);
  const html = renderTaskCard(item, {...options, actions: {edit: 'project-edit', pin: 'project-pin'}, assignmentLine: () => '<p class="host-metadata">Built-in</p>'});
  assert.match(html, /data-action="project-edit"/);
  assert.match(html, /data-action="project-pin"/);
  assert.match(html, /data-status-id="t1"/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /High priority|30m/);
  assert.match(html, /Checklist progress">1\/2/);
  assert.match(html, /Repeats weekly/);
  assert.match(html, /Follow-up overdue/);
  assert.match(html, /class="host-metadata"/);
  assert.equal(JSON.stringify(item), before);
});

test('completed and archived cards have quiet urgency despite old deadlines', () => {
  for (const fields of [{status: 'done'}, {archived: true}]) {
    const html = renderUrgencyBadge(task({due: '2020-01-01', ...fields}), options);
    assert.doesNotMatch(html, /Overdue|2020-01-01/);
    assert.match(html, fields.archived ? /data-urgency="archived"/ : /data-urgency="done"/);
  }
});

test('board excludes archived and omitted statuses, preserves order and keeps accessible move controls', () => {
  const items = [task({id: 'second', title: 'Second supplied', status: 'next'}), task({id: 'first', title: 'First supplied', status: 'next'}), task({id: 'archived', title: 'Hidden archived', archived: true}), task({id: 'someday', title: 'Hidden someday', status: 'someday'})];
  const html = renderBoard(items, {...options, mobileStatus: 'waiting'});
  assert.doesNotMatch(html, /Hidden archived|Hidden someday/);
  assert.ok(html.indexOf('data-task-id="second"') < html.indexOf('data-task-id="first"'));
  assert.match(html, /data-mobile-status="waiting" class="active" aria-pressed="true"/);
  assert.match(html, /class="column mobile-active" data-drop-status="waiting"/);
  assert.match(html, /data-status-id="second" aria-label="Status for Second supplied"/);
  assert.equal((html.match(/data-drop-status=/g) || []).length, 5);
  assert.match(html, /Next<span class="column-count">2<\/span>/);
});

test('board supports a requested Someday view and rejects unknown or duplicate columns', () => {
  const html = renderBoard([task({status: 'someday'})], {...options, columns: ['someday'], mobileStatus: 'invalid'});
  assert.match(html, /data-drop-status="someday"/);
  assert.match(html, /data-mobile-status="someday" class="active"/);
  assert.match(html, /Prepare the brief/);
  for (const columns of [[], ['next', 'next'], ['injected']]) assert.throws(() => renderBoard([], {columns}), /unique supported/);
  assert.equal(STATUS_NAMES.doing, 'In progress');
});

test('empty guidance and excess-work hint use the same board implementation', () => {
  const empty = renderBoard([], options);
  assert.match(empty, /Nothing to sort/);
  assert.match(empty, /Give it a follow-up date/);
  assert.match(empty, /data-action="new-task" data-new-status="doing"/);
  const busy = renderBoard(Array.from({length: 4}, (_, index) => task({id: `t${index}`, status: 'doing'})), options);
  assert.match(busy, /More than three active\. Finish one before adding another/);
});

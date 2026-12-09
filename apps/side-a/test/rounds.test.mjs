import test from 'node:test';
import assert from 'node:assert/strict';
import { newSession, answerSession, advanceSession, validSession, forEra } from '../public/trivia.mjs';
import { emptyState, normalizeState, parseBackup, backupText } from '../public/storage.mjs';

const records = Array.from({ length: 12 }, (_, i) => ({ id: `track-${i}`, year: 1964 + i * 2 % 21, question: 'A question?', options: ['First', 'Second', 'Third', 'Fourth'], answerIndex: i % 4 }));

test('rounds contain unique eligible records and preserve answer identity after shuffling', () => {
  const session = newSession([...records, records[0]], 10);
  assert.equal(session.queue.length, 10);
  assert.equal(new Set(session.queue).size, 10);
  assert.equal(validSession(session, records), true);
  for (const id of session.queue) {
    assert.deepEqual([...session.orders[id]].sort(), [0, 1, 2, 3]);
  }
  const filtered = forEra(records, 'sixties');
  assert.ok(filtered.every(track => track.year <= 1969 && track.year >= 1964));
  assert.equal(newSession(filtered, 10).queue.length, filtered.length);
});

test('each answer counts once and advancement requires answering or skipping', () => {
  let session = newSession(records, 5);
  const first = records.find(t => t.id === session.queue[0]);
  assert.equal(advanceSession(session).at, 0);
  session = answerSession(session, first, first.answerIndex);
  assert.equal(session.answers.length, 1);
  assert.equal(session.answers[0].correct, true);
  session = answerSession(session, first, (first.answerIndex + 1) % 4);
  assert.equal(session.answers.length, 1);
  assert.equal(session.answers[0].correct, true);
  session = advanceSession(session);
  assert.equal(session.at, 1);
  const second = records.find(t => t.id === session.queue[1]);
  session = answerSession(session, second, null);
  assert.equal(session.answers[1].skipped, true);
  assert.equal(session.answers[1].correct, false);
  assert.equal(validSession(session, records), true);
});

test('invalid restored queues and answer indices are rejected', () => {
  const session = newSession(records, 5);
  assert.equal(validSession({ ...session, queue: ['missing'] }, records), false);
  assert.equal(validSession({ ...session, at: 9 }, records), false);
  assert.equal(validSession({ ...session, answers: [{ id: session.queue[0], selected: 99 }] }, records), false);
});

test('backup imports merge favorites and preserve newer existing memories', () => {
  const current = emptyState();
  current.favorites = ['track-1'];
  current.memories['track-1'] = { text: 'Newer memory', updatedAt: 200 };
  const incoming = emptyState();
  incoming.favorites = ['track-2'];
  incoming.memories['track-1'] = { text: 'Older memory', updatedAt: 100 };
  incoming.memories['track-2'] = { text: 'Another memory', updatedAt: 150 };
  const merged = parseBackup(backupText(incoming), current);
  assert.deepEqual(merged.favorites, ['track-1', 'track-2']);
  assert.equal(merged.memories['track-1'].text, 'Newer memory');
  assert.equal(merged.memories['track-2'].text, 'Another memory');
  assert.throws(() => parseBackup('{invalid', current), /readable JSON/);
  assert.throws(() => parseBackup('{"application":"Something else"}', current), /does not look/);
  assert.deepEqual(current.favorites, ['track-1']);
});

test('storage normalization discards unsafe IDs and limits large memory text', () => {
  const state = normalizeState(JSON.parse('{"favorites":["track-1","track-1","__proto__"],"memories":{"__proto__":{"text":"bad"},"track-1":{"text":"good"}}}'));
  assert.deepEqual(state.favorites, ['track-1']);
  assert.deepEqual(Object.keys(state.memories), ['track-1']);
  assert.equal(normalizeState({ memories: { 'track-1': 'x'.repeat(9000) } }).memories['track-1'].text.length, 4000);
});

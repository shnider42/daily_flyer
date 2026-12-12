import test from 'node:test';
import assert from 'node:assert/strict';
import { blank, editRecord, savePersona, validateBackup, verify, coverage, signature } from '../dist/account.mjs';
import {
  projectBoardState, updateTask, changeTaskStatus, saveProject,
  setTaskToday, setTaskArchived, toggleTaskChecklist
} from '../dist/project-board.mjs';
import { example } from '../dist/seed.mjs';
import { parseTaskSource } from '../dist/source-inputs.mjs';
import { candidateRecord } from '../dist/source-review.mjs';

const NOW = '2026-12-12T15:00:00.000Z';
function client(name = 'Client A') {
  const account = blank(name);
  savePersona(account, { id: 'buyer', name: 'Buyer' });
  return account;
}
function add(account, id = 'task', overrides = {}) {
  return editRecord(account, {
    id, kind: 'task', title: 'Review the launch', persona: 'buyer',
    status: 'next', provider: 'ClickUp', body: 'Keep the original client brief.',
    ...overrides
  });
}

test('legacy workspaces project into Dayboard without changing records or reviewed evidence', () => {
  const account = example(), before = JSON.stringify(account), reviewed = coverage(account).reviewed;
  const view = projectBoardState(account);
  assert.deepEqual(view.areas, [{ id: 'work', name: 'Client work', color: 'blue' }]);
  assert.equal(view.tasks.length, account.records.filter(record => record.kind === 'task').length);
  assert.ok(view.tasks.every(task => task.number > 0 && task.priority === 'normal'));
  assert.equal(JSON.stringify(account), before);
  const restored = validateBackup(JSON.parse(before));
  assert.deepEqual(restored, account);
  assert.equal(coverage(restored).reviewed, reviewed);
  assert.ok(restored.records.filter(record => record.kind === 'task').every(record => !Object.hasOwn(record, 'dayboard')));
  assert.equal(Object.hasOwn(restored, 'projects'), false);
  assert.equal(Object.hasOwn(restored, 'projectAreas'), false);
});

test('rich task and project state survives host edits, backup validation and review signatures', () => {
  const account = client();
  add(account, 'task', { importKey: 'clickup/42', gap: 'task', url: 'https://example.com/brief' });
  const project = saveProject(account, { name: 'Launch delivery', description: 'A real client project.', url: 'https://example.com/project' });
  updateTask(account, 'task', {
    priority: 'high', projectId: project.id, followUp: '2026-12-18', due: '2026-12-20',
    effort: 60, today: true, repeat: 'weekly', checklist: [{ id: 'brief', text: 'Read the brief', done: true }],
    source: { provider: 'clickup', scope: 'Launch', itemId: '42', importedAt: NOW,
      original: { Status: 'Open', 'Task Name': 'Review the launch' }, baseline: {} }
  }, NOW);
  const rich = account.records[0];
  assert.equal(rich.persona, 'buyer');
  assert.equal(rich.provider, 'ClickUp');
  assert.equal(rich.importKey, 'clickup/42');
  assert.equal(rich.gap, 'task');
  assert.equal(rich.date, '2026-12-20');
  assert.equal(rich.dayboard.createdAt, NOW);
  const originalDetails = structuredClone(rich.dayboard);
  editRecord(account, { ...rich, title: 'Review the revised launch', body: 'The edited client brief.' });
  assert.deepEqual(account.records[0].dayboard, {
    ...originalDetails, title: 'Review the revised launch', notes: 'The edited client brief.'
  });
  updateTask(account, 'task', { notes: '\n ' + 'x'.repeat(19990) + ' \n' }, NOW);
  // A completed follow-up is admissible audit evidence, so review it after a real transition.
  changeTaskStatus(account, 'task', 'done', NOW);
  verify(account, 'buyer', 'task', 'task', 'Checked the approved client brief.');
  assert.ok(account.reviews[0].signature.length > 40000);
  const before = structuredClone(account);
  const restored = validateBackup(JSON.parse(JSON.stringify(account)));
  assert.deepEqual(restored, before);
  assert.equal(signature(restored.records[0]), signature(before.records[0]));
  assert.equal(coverage(restored).reviewed, 1);
  assert.deepEqual(restored.projects, account.projects);
  assert.equal(projectBoardState(restored).tasks[0].projectId, project.id);
});

test('imports keep source references and client associations when promoted to richer tasks', () => {
  const account = client();
  const parsed = parseTaskSource({ provider: 'clickup', scope: 'Launch',
    text: 'Task ID,Task Name,Status,Due Date\n42,Approve launch copy,Open,2026-12-20' });
  const imported = editRecord(account, candidateRecord(parsed.candidates[0], {
    provider: 'ClickUp', scope: 'Launch', persona: 'buyer'
  }));
  const originalKey = imported.importKey;
  const originalNotes = imported.body;
  updateTask(account, imported.id, { priority: 'high', today: true }, NOW);
  const restored = validateBackup(JSON.parse(JSON.stringify(account)));
  assert.equal(restored.records[0].importKey, originalKey);
  assert.equal(restored.records[0].body, originalNotes);
  assert.equal(restored.records[0].persona, 'buyer');
  assert.equal(restored.records[0].provider, 'ClickUp');
  assert.equal(restored.records[0].dayboard.priority, 'high');
  const duplicate = parseTaskSource({ provider: 'clickup', scope: 'Launch',
    text: 'Task ID,Task Name,Status,Due Date\n42,Approve launch copy,Open,2026-12-20',
    existingKeys: restored.records.map(record => record.importKey) });
  assert.equal(duplicate.candidates[0].duplicate, true);
});

test('explicit rich task input receives a stable number before it can be reviewed', () => {
  const account = client();
  const record = add(account, 'task', { dayboard: { priority: 'high' } });
  assert.equal(record.dayboard.number, 1);
  verify(account, 'buyer', 'task', record.id, 'Checked the delivery task.');
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(account))), account);
});

test('shared recurrence creates exactly one separate occurrence without duplicated import or audit identity', () => {
  const account = client();
  add(account, 'task', { importKey: 'clickup/42', gap: 'task' });
  updateTask(account, 'task', {
    repeat: 'weekly', due: '2026-12-14', today: true, followUp: '2026-12-13',
    checklist: [{ id: 'review', text: 'Review copy', done: true }],
    source: { provider: 'clickup', scope: 'Launch', itemId: '42', importedAt: NOW, original: {}, baseline: {} }
  }, NOW);
  changeTaskStatus(account, 'task', 'done', NOW);
  assert.equal(account.records.length, 2);
  const [original, next] = account.records;
  assert.equal(original.dayboard.completedAt, NOW);
  assert.equal(original.dayboard.repeatNextId, next.id);
  assert.equal(next.status, 'next');
  assert.equal(next.date, '2026-12-21');
  assert.equal(next.persona, 'buyer');
  assert.equal(next.provider, 'ClickUp');
  assert.equal(next.dayboard.today, false);
  assert.equal(next.dayboard.followUp, '');
  assert.equal(next.dayboard.checklist[0].done, false);
  assert.equal(Object.hasOwn(next, 'importKey'), false);
  assert.equal(Object.hasOwn(next, 'gap'), false);
  assert.equal(Object.hasOwn(next.dayboard, 'source'), false);
  const serialized = JSON.stringify(account);
  changeTaskStatus(account, 'task', 'done', '2026-12-12T16:00:00.000Z');
  assert.equal(JSON.stringify(account), serialized);
  changeTaskStatus(account, 'task', 'doing', '2026-12-12T16:00:00.000Z');
  changeTaskStatus(account, 'task', 'done', '2026-12-12T17:00:00.000Z');
  assert.equal(account.records.length, 2);
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(account))), account);
});

test('board actions retain task state and reject stale references before changing the account', () => {
  const account = client();
  add(account);
  updateTask(account, 'task', { checklist: [{ id: 'one', text: 'First step', done: false }] }, NOW);
  setTaskToday(account, 'task', true, NOW);
  toggleTaskChecklist(account, 'task', 'one', NOW);
  setTaskArchived(account, 'task', true, NOW);
  const task = projectBoardState(account).tasks[0];
  assert.equal(task.today, true);
  assert.equal(task.archived, true);
  assert.equal(task.checklist[0].done, true);
  const before = JSON.stringify(account);
  assert.throws(() => updateTask(account, 'missing', { title: 'Stale form' }, NOW), /no longer exists/);
  assert.throws(() => changeTaskStatus(account, 'missing', 'done', NOW), /no longer exists/);
  assert.throws(() => toggleTaskChecklist(account, 'task', 'missing', NOW), /no longer exists/);
  assert.throws(() => saveProject(account, { id: 'missing', name: 'Stale project' }), /no longer exists/);
  assert.throws(() => updateTask(account, 'task', { id: 'changed' }, NOW), /identity/);
  assert.equal(JSON.stringify(account), before);
});

test('invalid nested data, project references and duplicate numbers are rejected without partial mutation', () => {
  const account = client();
  add(account, 'first'); add(account, 'second');
  updateTask(account, 'first', { priority: 'high' }, NOW);
  updateTask(account, 'second', { priority: 'low' }, NOW);
  const before = JSON.stringify(account), firstNumber = account.records[0].dayboard.number;
  assert.throws(() => updateTask(account, 'second', { number: firstNumber }, NOW), /number is duplicated/);
  assert.throws(() => updateTask(account, 'first', { projectId: 'missing' }, NOW), /missing project/);
  assert.throws(() => updateTask(account, 'first', { unsupported: true }, NOW), /unsupported field/);
  assert.throws(() => updateTask(account, 'first', { notes: 'x'.repeat(20001) }, NOW), /20,000/);
  assert.throws(() => saveProject(account, { name: 'Invalid', script: 'not executable' }), /unsupported field/);
  assert.equal(JSON.stringify(account), before);
  const broken = JSON.parse(before);
  broken.records[0].dayboard.unrecognized = true;
  assert.throws(() => validateBackup(broken), /unsupported field/);
  delete broken.records[0].dayboard.unrecognized;
  broken.records[0].dayboard.title = 'A different record';
  assert.throws(() => validateBackup(broken), /do not match/);
});

test('projects and rich tasks stay scoped to the supplied client with no global persistence', () => {
  const first = client('First client'), second = client('Second client');
  add(first, 'same-id'); add(second, 'same-id');
  const untouched = JSON.stringify(second);
  const project = saveProject(first, { name: 'First client delivery' });
  updateTask(first, 'same-id', { projectId: project.id, priority: 'high' }, NOW);
  saveProject(first, { id: project.id, name: 'Renamed delivery', archived: true });
  assert.equal(JSON.stringify(second), untouched);
  assert.equal(projectBoardState(second).projects.length, 0);
  assert.equal(projectBoardState(first).projects[0].name, 'Renamed delivery');
  assert.equal(projectBoardState(first).projects[0].archived, true);
  assert.throws(() => updateTask(second, 'same-id', { projectId: project.id }, NOW), /missing project/);
  assert.equal(JSON.stringify(second), untouched);
  const restored = validateBackup(JSON.parse(JSON.stringify(first)));
  assert.equal(restored.name, 'First client');
  assert.equal(restored.projects[0].id, project.id);
});

test('optional project areas survive validation without promoting legacy tasks', () => {
  const account = client();
  add(account);
  account.projectAreas = [{ id: 'work', name: 'Delivery', color: 'teal' }, { id: 'ops', name: 'Operations', color: 'slate' }];
  const project = saveProject(account, { name: 'Client operations', area: 'ops' });
  const restored = validateBackup(JSON.parse(JSON.stringify(account)));
  assert.deepEqual(restored.projectAreas, account.projectAreas);
  assert.equal(restored.projects[0].area, 'ops');
  assert.equal(restored.projects[0].id, project.id);
  assert.equal(Object.hasOwn(restored.records[0], 'dayboard'), false);
});

test('a client with only a custom project area can create tasks and projects', () => {
  const account = client();
  account.projectAreas = [{ id: 'ops', name: 'Operations', color: 'slate' }];
  add(account);
  const project = saveProject(account, { name: 'Operations work' });
  assert.equal(project.area, 'ops');
  updateTask(account, 'task', { projectId: project.id, priority: 'high' }, NOW);
  assert.equal(account.records[0].dayboard.area, 'ops');
  assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(account))), account);
});

test('existing Mayhem Managed backups above 10,000 tasks retain their original capacity', () => {
  const account = blank('Large existing client');
  account.records = Array.from({ length: 10001 }, (_, index) => ({
    id: 'task-' + index, kind: 'task', title: 'Existing task ' + index,
    body: '', url: '', persona: '', provider: 'Built-in', status: 'next'
  }));
  assert.equal(projectBoardState(account).tasks.length, 10001);
  const restored = validateBackup(account);
  assert.deepEqual(restored, account);
  assert.ok(restored.records.every(record => !Object.hasOwn(record, 'dayboard')));
});

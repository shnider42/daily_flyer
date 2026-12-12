import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {copyDayboardCore, dayboardCoreManifest, DAYBOARD_CORE_FILES} from '../build.mjs';
import * as canonical from '../model.mjs';
import * as dayboard from '../../../apps/dayboard/public/model.mjs';
import {readDisplayPreferences, DISPLAY_KEY} from '../display.mjs';

test('Dayboard compatibility imports resolve to the canonical implementation', () => {
  assert.equal(dayboard.makeTask, canonical.makeTask);
  assert.equal(dayboard.BoardStore, canonical.BoardStore);
  assert.equal(dayboard.transitionTask, canonical.transitionTask);
  assert.equal(typeof canonical.mergeWorkspaces, 'function');
  assert.equal(dayboard.mergeWorkspaces, canonical.mergeWorkspaces);
});

test('build copies exactly the canonical modules and emits reproducible compatibility metadata', () => {
  const destination = mkdtempSync(join(tmpdir(), 'dayboard-core-'));
  try {
    const expected = dayboardCoreManifest();
    const actual = copyDayboardCore(destination);
    assert.deepEqual(actual, expected);
    assert.equal(actual.version, '1.0.0');
    assert.equal(actual.apiVersion, 1);
    assert.deepEqual(actual.supportedWorkspaceSchemas, [1, 2, 3]);
    assert.match(actual.contentHash, /^[0-9a-f]{64}$/);
    assert.deepEqual(JSON.parse(readFileSync(join(destination, 'manifest.json'), 'utf8')), expected);
    for (const name of DAYBOARD_CORE_FILES) assert.deepEqual(readFileSync(join(destination, name)), readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url))));
    assert.deepEqual(dayboardCoreManifest(), expected);
  } finally {
    rmSync(destination, {recursive: true, force: true});
  }
});

test('display preferences use an explicit host key without reading another app namespace', () => {
  const keys = [];
  const storage = {getItem(key) { keys.push(key); return JSON.stringify({textSize: 'largest'}); }};
  assert.equal(readDisplayPreferences(storage, 'mayhem.project.display.v1').textSize, 'largest');
  assert.deepEqual(keys, ['mayhem.project.display.v1']);
  readDisplayPreferences(storage);
  assert.equal(keys[1], DISPLAY_KEY);
});

test('a host can preserve its existing larger task capacity without raising Dayboard defaults', () => {
  const workspace = {
    schemaVersion: 2, projects: [], settings: {},
    areas: [{id: 'work', name: 'Client work', color: 'blue'}],
    tasks: Array.from({length: 10001}, (_, index) => ({id: `task-${index}`, title: `Task ${index}`, number: index + 1, area: 'work'})),
  };
  assert.throws(() => canonical.normalizeWorkspace(workspace), /at most 10000/);
  const normalized = canonical.normalizeWorkspace(workspace, {maxTasks: 20000});
  assert.equal(normalized.tasks.length, 10001);
  assert.equal(normalized.tasks[10000].id, 'task-10000');
  assert.throws(() => canonical.normalizeWorkspace(normalized), /at most 10000/);
  for (const maxTasks of [0, -1, 10000.5, 20001, Infinity, '20000', null]) {
    assert.throws(() => canonical.normalizeWorkspace(workspace, {maxTasks}), /whole number from 1 to 20,000/);
  }
});

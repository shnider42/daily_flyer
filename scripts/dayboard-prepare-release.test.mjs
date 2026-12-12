import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {prepareCoreRelease} from './dayboard-prepare-release.mjs';

const git = (repo, ...args) => execFileSync('git', ['-C', repo, '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], {encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe']}).trim();
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'dayboard-release-test-'));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  const repo = join(directory, 'repo');
  mkdirSync(join(repo, 'shared/dayboard-core'), {recursive: true});
  mkdirSync(join(repo, 'apps/dayboard'), {recursive: true});
  git(repo, 'init', '-b', 'upstream');
  git(repo, 'config', 'user.name', 'Dayboard release fixture');
  git(repo, 'config', 'user.email', 'fixture@example.invalid');
  writeFileSync(join(repo, 'shared/dayboard-core/release.mjs'), 'export const version = 1;\n');
  writeFileSync(join(repo, 'apps/dayboard/host.txt'), 'original host\n');
  git(repo, 'add', '.');git(repo, 'commit', '-m', 'baseline');
  const baseline = git(repo, 'rev-parse', 'HEAD');
  git(repo, 'branch', 'consumer', baseline);
  const update = (number, host = false) => {
    writeFileSync(join(repo, 'shared/dayboard-core/release.mjs'), `export const version = ${number};\n`);
    if (host) writeFileSync(join(repo, 'apps/dayboard/host.txt'), 'unrelated upstream host change\n');
    git(repo, 'add', '.');git(repo, 'commit', '-m', `upstream ${number}`);
    return git(repo, 'rev-parse', 'HEAD');
  };
  const options = {repo, source: 'upstream', target: 'consumer', baseline, branch: 'review/core', directory: join(directory, 'release')};
  return {directory, repo, baseline, update, options};
}

test('prepares only canonical core and tracking metadata without altering source checkout or committing', t => {
  const f = fixture(t);f.update(2, true);
  writeFileSync(join(f.repo, 'draft.txt'), 'unsaved work\n');
  const status = git(f.repo, 'status', '--porcelain'), head = git(f.repo, 'rev-parse', 'HEAD');
  const result = prepareCoreRelease(f.options);
  assert.equal(result.changed, true);
  assert.equal(readFileSync(join(result.directory, 'shared/dayboard-core/release.mjs'), 'utf8'), 'export const version = 2;\n');
  assert.equal(readFileSync(join(result.directory, 'apps/dayboard/host.txt'), 'utf8'), 'original host\n');
  assert.deepEqual(result.changedPaths.sort(), ['scripts/dayboard-core-upstream.json', 'shared/dayboard-core/release.mjs']);
  assert.equal(git(result.directory, 'rev-parse', 'HEAD'), f.baseline);
  assert.equal(git(f.repo, 'rev-parse', 'HEAD'), head);
  assert.equal(git(f.repo, 'status', '--porcelain'), status);
  assert.equal(git(f.repo, 'branch', '--show-current'), 'upstream');
});

test('the recorded baseline supports a later promotion without replaying prior changes', t => {
  const f = fixture(t);f.update(2);
  const first = prepareCoreRelease(f.options);
  git(first.directory, 'commit', '-m', 'accept core 2');
  f.update(3);
  const second = prepareCoreRelease({...f.options, baseline: undefined, target: 'review/core', branch: 'review/core-next', directory: join(f.directory, 'next')});
  assert.equal(readFileSync(join(second.directory, 'shared/dayboard-core/release.mjs'), 'utf8'), 'export const version = 3;\n');
  assert.equal(second.baselineCommit, first.sourceCommit);
});

test('rejects consumer core drift instead of overwriting local changes', t => {
  const f = fixture(t);f.update(2);
  git(f.repo, 'switch', 'consumer');
  writeFileSync(join(f.repo, 'shared/dayboard-core/release.mjs'), 'export const version = "client customization";\n');
  git(f.repo, 'add', '.');git(f.repo, 'commit', '-m', 'consumer-only change');
  git(f.repo, 'switch', 'upstream');
  assert.throws(() => prepareCoreRelease(f.options), /diverged/);
  assert.equal(existsSync(f.options.directory), false);
  assert.equal(git(f.repo, 'branch', '--show-current'), 'upstream');
});

test('an unchanged core produces no worktree even when host code differs', t => {
  const f = fixture(t);
  writeFileSync(join(f.repo, 'apps/dayboard/host.txt'), 'host-only change\n');
  git(f.repo, 'add', '.');git(f.repo, 'commit', '-m', 'host only');
  assert.equal(prepareCoreRelease(f.options).changed, false);
  assert.equal(existsSync(f.options.directory), false);
});

test('rejects an explicit baseline that contradicts accepted tracking metadata', t => {
  const f = fixture(t);f.update(2);
  const first = prepareCoreRelease(f.options);
  git(first.directory, 'commit', '-m', 'accept core 2');
  f.update(3);
  assert.throws(() => prepareCoreRelease({...f.options, target: 'review/core', branch: 'review/incorrect', directory: join(f.directory, 'incorrect')}), /differs from the target/);
  assert.equal(existsSync(join(f.directory, 'incorrect')), false);
});

test('refuses an existing destination so another working directory cannot be overwritten', t => {
  const f = fixture(t);f.update(2);
  mkdirSync(f.options.directory);writeFileSync(join(f.options.directory, 'keep.txt'), 'keep');
  assert.throws(() => prepareCoreRelease(f.options), /already exists/);
  assert.equal(readFileSync(join(f.options.directory, 'keep.txt'), 'utf8'), 'keep');
});

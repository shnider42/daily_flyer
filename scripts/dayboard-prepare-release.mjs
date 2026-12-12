#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const CORE_PATH = 'shared/dayboard-core';
const TRACKING_PATH = 'scripts/dayboard-core-upstream.json';

function git(repo, args, options = {}) {
  const result = spawnSync('git', ['-C', repo, ...args], {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, ...options});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || `git ${args[0]} failed`).trim());
  return result.stdout.trim();
}

/** Prepare only a core update in a NEW worktree. Never commit, push or deploy. */
export function prepareCoreRelease({repo, source, target, baseline, branch, directory}) {
  repo = resolve(repo);
  directory = resolve(directory);
  if (existsSync(directory)) throw new Error('The release worktree directory already exists; choose a new directory.');
  git(repo, ['check-ref-format', '--branch', branch]);
  const commit = ref => git(repo, ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`]);
  const sourceCommit = commit(source), targetCommit = commit(target);
  const fileAt = (sha, path) => {
    const result = spawnSync('git', ['-C', repo, 'show', `${sha}:${path}`], {encoding: 'utf8'});
    return result.status === 0 ? result.stdout : null;
  };
  const trackingText = fileAt(targetCommit, TRACKING_PATH);
  let tracking;
  if (trackingText !== null) {
    tracking = JSON.parse(trackingText);
    if (tracking.schemaVersion !== 1 || !/^[a-f0-9]{40,64}$/.test(tracking.sourceCommit || '') || !/^[a-f0-9]{40,64}$/.test(tracking.sourceTree || '')) {
      throw new Error('The target has invalid upstream tracking metadata. Reconcile it manually.');
    }
    if (baseline && commit(baseline) !== tracking.sourceCommit) throw new Error('The explicit baseline differs from the target’s recorded upstream release.');
    baseline = tracking.sourceCommit;
  }
  if (!baseline) throw new Error('First promotion requires --baseline: the exact shared-core commit already accepted by the target.');
  const baselineCommit = commit(baseline);
  git(repo, ['merge-base', '--is-ancestor', baselineCommit, sourceCommit]);
  const tree = sha => git(repo, ['rev-parse', '--verify', `${sha}:${CORE_PATH}`]);
  let baselineTree, sourceTree, targetTree;
  try { baselineTree = tree(baselineCommit); sourceTree = tree(sourceCommit); targetTree = tree(targetCommit); }
  catch { throw new Error('All refs must already contain the shared core. Bootstrap each consumer with the integration PR before promoting core updates.'); }
  if (tracking && tracking.sourceTree !== baselineTree) throw new Error('The recorded upstream tree does not match its commit.');
  if (targetTree !== baselineTree) throw new Error('The target shared core diverged from its accepted baseline. Reconcile those edits upstream before promoting; no files were overwritten.');
  if (sourceTree === baselineTree) return {changed: false, sourceCommit, targetCommit, message: 'The target already has this core content.'};

  const patch = spawnSync('git', ['-C', repo, 'diff', '--binary', '--full-index', baselineCommit, sourceCommit, '--', CORE_PATH], {maxBuffer: 16 * 1024 * 1024});
  if (patch.status !== 0 || patch.error) throw patch.error || new Error('Could not generate the scoped core patch.');
  mkdirSync(dirname(directory), {recursive: true});
  git(repo, ['worktree', 'add', '-b', branch, directory, targetCommit]);
  try {
    git(directory, ['apply', '--3way', '--index', '-'], {input: patch.stdout});
    mkdirSync(join(directory, 'scripts'), {recursive: true});
    writeFileSync(join(directory, TRACKING_PATH), JSON.stringify({schemaVersion: 1, sourceCommit, sourceTree}, null, 2) + '\n');
    git(directory, ['add', '--', TRACKING_PATH]);
    const changedPaths = git(directory, ['diff', '--cached', '--name-only']).split('\n').filter(Boolean);
    if (changedPaths.some(path => !path.startsWith(`${CORE_PATH}/`) && path !== TRACKING_PATH)) {
      throw new Error('Unexpected files entered the release; inspect the isolated worktree before continuing.');
    }
    return {changed: true, sourceCommit, targetCommit, baselineCommit, branch, directory, changedPaths};
  } catch (error) {
    throw new Error(`${error.message}\nThe isolated worktree remains at ${directory} for inspection. Nothing was committed or pushed.`);
  }
}

const invoked = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  try {
    const values = {}, valid = new Set(['repo', 'source', 'target', 'baseline', 'branch', 'directory']);
    const args = process.argv.slice(2);
    for (let i = 0; i < args.length; i += 2) {
      const key = args[i].replace(/^--/, '');
      if (!args[i].startsWith('--') || !valid.has(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('Use --source REF --target REF --branch NEW_BRANCH --directory NEW_PATH [--baseline SHA] [--repo PATH].');
      values[key] = args[i + 1];
    }
    values.repo ||= dirname(dirname(fileURLToPath(import.meta.url)));
    for (const key of ['source', 'target', 'branch', 'directory']) if (!values[key]) throw new Error(`Missing --${key}.`);
    const result = prepareCoreRelease(values);
    console.log(JSON.stringify(result, null, 2));
    if (result.changed) console.log('Review the staged diff and run node scripts/dayboard-verify.mjs --build in the release worktree before committing or opening a pull request.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, appendFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {dayboardCoreManifest} from '../shared/dayboard-core/build.mjs';
import {compatibilityBuildEnvironment} from './dayboard-build-env.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const allowed = new Set(['--build', '--output']);
let build = false, output;
for (let i = 0; i < args.length; i++) {
  if (!allowed.has(args[i])) throw new Error(`Unknown option: ${args[i]}`);
  if (args[i] === '--build') build = true;
  else if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error('--output needs a filename.');
  else output = resolve(args[++i]);
}

function runNode(arguments_, env = process.env) {
  const result = spawnSync(process.execPath, arguments_, {cwd: root, env, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Validation command failed: node ${arguments_.join(' ')}`);
}

if (build) {
  const tests = readdirSync(join(root, 'shared/dayboard-core/tests'))
    .filter(name => name.endsWith('.test.mjs')).map(name => `shared/dayboard-core/tests/${name}`);
  const pipelineTests = readdirSync(join(root, 'scripts'))
    .filter(name => /^dayboard-.*\.test\.mjs$/.test(name)).map(name => `scripts/${name}`);
  if (!tests.length) throw new Error('The shared core must have contract tests.');
  runNode(['--test', ...tests, ...pipelineTests]);

  // Compatibility builds use no production credentials or live account services.
  // Each app build runs its own tests, including its database-isolation fixtures.
  const env = compatibilityBuildEnvironment(process.env);
  runNode(['apps/dayboard/build.mjs'], env);
  runNode(['apps/mayhem-managed/build.mjs'], env);
}

const expected = dayboardCoreManifest();
const consumers = [
  {name: 'Dayboard', directory: 'apps/dayboard/dist'},
  {name: 'Mayhem Managed', directory: 'apps/mayhem-managed/dist/dayboard'},
];

// This is precisely the inverse of Mayhem Managed's generated import suffix.
// Other source differences, missing files, or arbitrary query changes still fail.
const withoutBuildCache = text => text.replace(
  /((?:from\s+|src=|href=)['"]\.\/[^'"]+\.(?:mjs|js|css|svg))\?v=[a-f0-9]{12}(['"])/g,
  '$1$2',
);

for (const consumer of consumers) {
  const directory = join(root, consumer.directory);
  const manifestPath = join(directory, 'manifest.json');
  if (!existsSync(manifestPath)) throw new Error(`${consumer.name} has no built core manifest. Run with --build first.`);
  const actual = JSON.parse(readFileSync(manifestPath, 'utf8'));
  assert.deepEqual(actual, expected, `${consumer.name} was built from a different shared core.`);
  for (const file of expected.files) {
    const source = readFileSync(join(root, 'shared/dayboard-core', file), 'utf8');
    const built = readFileSync(join(directory, file), 'utf8');
    assert.equal(withoutBuildCache(built), source, `${consumer.name} has a stale or modified core module: ${file}`);
  }
}

const report = {
  result: 'passed',
  builtAndTested: build,
  core: expected,
  consumers: consumers.map(({name, directory}) => ({name, directory, result: 'matches canonical source'})),
};
if (output) {
  mkdirSync(dirname(output), {recursive: true});
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  `## Dayboard consumer compatibility\n\nBoth consumers contain Dayboard Core ${expected.version} and match its canonical module bytes.\n\n` +
  `- API version: ${expected.apiVersion}\n- Source hash: \`${expected.contentHash}\`\n` +
  `- Validation: ${build ? 'Shared tests plus both complete application builds and test suites' : 'Existing build manifests and module bytes only'}\n`);
console.log(`Dayboard and Mayhem Managed both match core ${expected.version} (${expected.contentHash.slice(0, 12)}).`);

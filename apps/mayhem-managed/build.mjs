import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'dist');
rmSync(out, { recursive: true, force: true });
cpSync(join(root, 'public'), out, { recursive: true });
mkdirSync(join(out, 'dayboard'), { recursive: true });
for (const file of ['model.mjs', 'importers.mjs']) {
  cpSync(join(root, '..', 'dayboard', 'public', file), join(out, 'dayboard', file));
}

// A new build gives its entry points and relative imports the same cache version.
const files = readdirSync(out, { recursive: true }).filter(name => /\.(mjs|css|html|svg)$/.test(name)).sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(join(out, file)));
const version = hash.digest('hex').slice(0, 12);
for (const file of files.filter(name => /\.(mjs|html)$/.test(name))) {
  const path = join(out, file);
  const source = readFileSync(path, 'utf8').replace(/((?:from\s+|src=|href=)['"]\.\/[^'"]+\.(?:mjs|css|svg))(['"])/g, '$1?v=' + version + '$2');
  writeFileSync(path, source);
}

const checks = spawnSync(process.execPath, ['--test', join(root, 'tests', 'account.test.mjs')], { stdio: 'inherit' });
if (checks.status !== 0) process.exit(checks.status || 1);

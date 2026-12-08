import {
  cpSync,
  mkdirSync,
  rmSync
} from 'node:fs';
import {
  fileURLToPath
} from 'node:url';
import {
  dirname,
  join
} from 'node:path';
import {
  spawnSync
} from 'node:child_process';
const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'dist');
rmSync(out, {
  recursive: true,
  force: true
});
cpSync(join(root, 'public'), out, {
  recursive: true
});
mkdirSync(join(out, 'dayboard'), {
  recursive: true
});
for (const file of ['model.mjs', 'importers.mjs']) {
  cpSync(join(root, '..', 'dayboard', 'public', file), join(out, 'dayboard', file));
}
const checks = spawnSync(process.execPath, ['--test', join(root, 'tests', 'account.test.mjs')], {
  stdio: 'inherit'
});
if (checks.status !== 0) process.exit(checks.status || 1);

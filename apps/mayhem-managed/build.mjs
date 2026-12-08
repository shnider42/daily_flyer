import { existsSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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

// Render runs this entry point directly. Install exactly the app lockfile.
if (process.env.RENDER || !existsSync(join(root, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'))) {
  const install = spawnSync('npm', ['ci', '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund'], {cwd:root, stdio:'inherit'});
  if (install.status !== 0) process.exit(install.status || 1);
}
cpSync(join(root, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'), join(out, 'supabase.js'));
const url = process.env.MAYHEM_SUPABASE_URL || '';
const key = process.env.MAYHEM_SUPABASE_PUBLISHABLE_KEY || '';
if ((url || key || process.env.RENDER) && (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key))) {
  throw Error('Provide the project URL and a Supabase publishable key for this build.');
}
writeFileSync(join(out, 'config.mjs'), 'export const config = '+JSON.stringify({url,key})+';\n');
const page = join(out, 'index.html');
writeFileSync(page, readFileSync(page, 'utf8').replace('__AUTH_ORIGIN__',url));
// A new build gives its entry points and relative imports the same cache version.
const files = readdirSync(out, { recursive: true }).filter(name => /\.(mjs|js|css|html|svg)$/.test(name)).sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(join(out, file)));
const version = hash.digest('hex').slice(0, 12);
for (const file of files.filter(name => /\.(mjs|html)$/.test(name))) {
  const path = join(out, file);
  const source = readFileSync(path, 'utf8').replace(/((?:from\s+|src=|href=)['"]\.\/[^'"]+\.(?:mjs|js|css|svg))(['"])/g, '$1?v=' + version + '$2');
  writeFileSync(path, source);
}

const checks = spawnSync(process.execPath, ['--test', ...readdirSync(join(root, 'tests')).filter(n => n.endsWith('.test.mjs')).map(n => join(root, 'tests', n))], { stdio: 'inherit' });
if (checks.status !== 0) process.exit(checks.status || 1);

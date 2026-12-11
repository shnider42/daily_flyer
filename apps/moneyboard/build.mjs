import {existsSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, 'dist');
rmSync(out, {recursive: true, force: true});
mkdirSync(out, {recursive: true});
cpSync(join(root, 'public'), out, {recursive: true});

// Scripts and typefaces are served by this site. Install the committed lockfile.
const fontFamilies = ['dm-sans', 'space-grotesk'];
const fontFiles = fontFamilies.flatMap(family => ['latin', 'latin-ext'].map(subset => ({
  source: join(root, 'node_modules/@fontsource-variable', family, 'files', `${family}-${subset}-wght-normal.woff2`),
  name: `${family}-${subset}-wght-normal.woff2`
})));
if (process.env.RENDER || !existsSync(join(root, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js')) || fontFiles.some(file => !existsSync(file.source))) {
  const install = spawnSync('npm', ['ci', '--include=dev', '--ignore-scripts', '--no-audit', '--no-fund'], {cwd: root, stdio: 'inherit'});
  if (install.status !== 0) process.exit(install.status || 1);
}
cpSync(join(root, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'), join(out, 'supabase.js'));
mkdirSync(join(out, 'fonts'), {recursive: true});
for (const file of fontFiles) cpSync(file.source, join(out, 'fonts', file.name));
for (const family of fontFamilies) cpSync(join(root, 'node_modules/@fontsource-variable', family, 'LICENSE'), join(out, 'fonts', `${family}-OFL.txt`));
const url = process.env.MONEYBOARD_SUPABASE_URL || '';
const key = process.env.MONEYBOARD_SUPABASE_PUBLISHABLE_KEY || '';
const callbackSetting = process.env.MONEYBOARD_EMAIL_CALLBACKS_READY || 'false';
if (!['true', 'false'].includes(callbackSetting)) throw Error('MONEYBOARD_EMAIL_CALLBACKS_READY must be true or false.');
const emailCallbacksReady = callbackSetting === 'true';
if ((url || key || process.env.RENDER) && (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key))) {
  throw Error('Provide MONEYBOARD_SUPABASE_URL and MONEYBOARD_SUPABASE_PUBLISHABLE_KEY. Only a publishable key is allowed.');
}
writeFileSync(join(out, 'config.mjs'), 'export const config = ' + JSON.stringify({url, key, emailCallbacksReady}) + ';\n');
const page = join(out, 'index.html');
if (existsSync(page)) writeFileSync(page, readFileSync(page, 'utf8').replaceAll('__AUTH_ORIGIN__', url));

const files = readdirSync(out, {recursive: true}).filter(n => /\.(mjs|js|css|html|svg|webp|woff2)$/.test(n)).sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(readFileSync(join(out, file)));
const version = hash.digest('hex').slice(0, 12);
for (const file of files.filter(n => /\.(mjs|html|css)$/.test(n))) {
  const path = join(out, file);
  writeFileSync(path, readFileSync(path, 'utf8')
    .replace(/((?:from\s+|src=|href=)['"]\.\/[^'"]+\.(?:mjs|js|css|svg|webp|woff2))(['"])/g, '$1?v=' + version + '$2')
    .replace(/(url\(['"]?\.\/[^)'"\s]+\.(?:woff2|svg|webp))(['"]?\))/g, '$1?v=' + version + '$2'));
}
const tests = readdirSync(join(root, 'tests')).filter(n => n.endsWith('.test.mjs')).map(n => join(root, 'tests', n));
if (tests.length) {
  const checks = spawnSync(process.execPath, ['--test', ...tests], {cwd: root, stdio: 'inherit'});
  if (checks.status !== 0) process.exit(checks.status || 1);
}
console.log('Budgetboard build ready: ' + version);

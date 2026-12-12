// A separate, read-only authentication check. This never builds or enables the
// production Dayboard application and does not attest to release readiness.
import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from '../node_modules/esbuild/lib/main.js';

const root = dirname(fileURLToPath(import.meta.url));
const output = join(root, 'auth-dist');
const backend = new URL(process.env.DAYBOARD_SUPABASE_URL || '');
const key = process.env.DAYBOARD_SUPABASE_PUBLISHABLE_KEY || '';
if (backend.protocol !== 'https:' || backend.username || backend.password || backend.pathname !== '/' || backend.search || backend.hash || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) throw new Error('Use the approved backend origin and its public publishable key.');
rmSync(output, {recursive: true, force: true});
mkdirSync(output, {recursive: true});
cpSync(join(root, '../public/privacy.css'), join(output, 'privacy.css'));
cpSync(join(root, 'hosted-auth.css'), join(output, 'auth.css'));
writeFileSync(join(output, 'index.html'), readFileSync(join(root, 'hosted-auth.html'), 'utf8').replace('BACKEND_ORIGIN', backend.origin));
await build({entryPoints: [join(root, 'hosted-auth.mjs')], outfile: join(output, 'auth.js'), bundle: true, format: 'esm', platform: 'browser', target: ['es2022'], minify: true, define: {DAYBOARD_CHECK_URL: JSON.stringify(backend.origin), DAYBOARD_CHECK_KEY: JSON.stringify(key)}});
if (process.env.DAYBOARD_QA_INCLUDE_UI === 'true') cpSync(join(root, 'dist'), join(output, 'ui'), {recursive: true});
console.log('Built read-only Dayboard sign-in verification. No board creation or upload action is present.');

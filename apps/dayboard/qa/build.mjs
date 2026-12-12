import {cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {build} from '../node_modules/esbuild/lib/main.js';
import {copyDayboardCore} from '../../../shared/dayboard-core/build.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const source = join(root, '../public');
const output = join(root, 'dist');
const personal = process.env.DAYBOARD_QA_PERSONAL === 'true';
rmSync(output, {recursive: true, force: true});
mkdirSync(output, {recursive: true});
cpSync(source, output, {recursive: true});
copyDayboardCore(output);
cpSync(join(root, 'qa.css'), join(output, 'qa.css'));
const config = {enabled:true,url:'https://dayboard-qa.invalid',publishableKey:'sb_publishable_synthetic_qa_no_backend',...(personal ? {personalEnabled:true,sharedEnabled:false,hostingMode:'shared-project',authMode:'password'} : {})};
writeFileSync(join(output, 'team-config.mjs'), `export const TEAM_CONFIG = Object.freeze(${JSON.stringify(config)});\n`);
await build({
  entryPoints: [join(root, 'qa-entry.mjs')], outfile: join(output, 'app.js'),
  bundle: true, format: 'esm', platform: 'browser', target: ['es2022'],
  alias: {'@supabase/supabase-js': join(root, 'fake-supabase.mjs')},
  define: {'__DAYBOARD_QA_PERSONAL__': JSON.stringify(personal)},
  external: ['./team-config.mjs'], sourcemap: true,
});
const html = readFileSync(join(source, 'index.html'), 'utf8')
  .replace('<title>Dayboard — personal workspace</title>', `<title>Dayboard — SYNTHETIC ${personal ? 'PRIVATE' : 'TEAM'} QA</title>`)
  .replace("connect-src 'self'", "connect-src 'none'")
  .replace('<link rel="stylesheet" href="./style.css">', '<link rel="stylesheet" href="./style.css">\n  <link rel="stylesheet" href="./qa.css">');
writeFileSync(join(output, 'index.html'), html);
const hashes = Object.fromEntries(['app.js', 'shared.mjs', 'teams-ui.mjs', 'connection-status.mjs'].map(name => [name, createHash('sha256').update(readFileSync(join(source, name))).digest('hex')]));
writeFileSync(join(output, 'qa-build-info.json'), JSON.stringify({synthetic: true, mode:personal?'personal':'shared', backendSecurityTest: false, builtAt: new Date().toISOString(), productionSourceSHA256: hashes}, null, 2));
console.log(`Synthetic ${personal ? 'private-board' : 'team'} client/UI fixture built at ${output}. No hosted calls; connect-src is none.${personal ? ' Use ?empty=1 to review an explicit first upload. Test sign-in: owner@example.test / synthetic-ui-only.' : ''}`);

import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { copyDayboardCore } from '../../shared/dayboard-core/build.mjs';

const root=dirname(fileURLToPath(import.meta.url)), out=join(root,'sources-preview-dist');
rmSync(out,{recursive:true,force:true});mkdirSync(join(out,'dayboard'),{recursive:true});
// Explicitly copy only the practice UI and pure shared modules. No account
// client, credentials, config, auth SDK, workspace store or client seed data.
const files=['sources-preview.html','sources-preview.mjs','source-workshop.mjs','source-workshop.css','source-practice.mjs','source-review.mjs','source-guides.mjs','source-guides.css','source-inputs.mjs','connections.mjs','connections.css','account.mjs','project-board.mjs','report-import.mjs','github-issue.mjs','holidays.mjs','ui.mjs','style.css','mark.svg'];
for(const file of files)cpSync(join(root,'public',file),join(out,file==='sources-preview.html'?'index.html':file));
copyDayboardCore(join(out,'dayboard'));
const hash=createHash('sha256');
for(const file of readdirSync(out,{recursive:true}).sort())if(/\.(?:mjs|css|html|svg)$/.test(file))hash.update(readFileSync(join(out,file)));
const version=hash.digest('hex').slice(0,12);
for(const file of readdirSync(out,{recursive:true}).filter(name=>/\.(mjs|html)$/.test(name))){
  const path=join(out,file);
  writeFileSync(path,readFileSync(path,'utf8').replace(/((?:from\s+|src=|href=)['"]\.\/[^'"]+\.(?:mjs|js|css|svg))(['"])/g,'$1?v='+version+'$2'));
}
console.log('Built isolated Sources preview with no account service or stored client data.');

import { readdir, readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('./',import.meta.url));
for(const file of await readdir(root+'public')) if(file.endsWith('.mjs')) execFileSync(process.execPath,['--check',root+'public/'+file],{stdio:'inherit'});
const {CHAPTERS,SOURCES}=await import('./public/campaign.mjs');
const sourceIds=new Set(SOURCES.map(s=>s.id));
const ids=new Set();
for(const c of CHAPTERS){
  if(ids.has(c.id)||!c.title||!c.scenes?.length) throw Error('Invalid chapter '+c.id);
  ids.add(c.id);
  for(const id of [...(c.sourceIds||[]),...(c.facts||[]).flatMap(f=>f.sourceIds||[])]) if(!sourceIds.has(id))throw Error('Missing source '+id+' in '+c.id);
  if(c.kind==='combat'&&!c.mission)throw Error('Missing mission '+c.id);
}
const html=await readFile(root+'public/index.html','utf8');
if(!html.includes('app.mjs'))throw Error('Missing app entrypoint');
const audioManifest=JSON.parse(await readFile(root+'public/audio/SOURCES.json','utf8'));
for(const clip of audioManifest.clips){
  const bytes=await readFile(root+'public/audio/'+clip.filename);
  if(bytes.length!==clip.bytes||createHash('sha256').update(bytes).digest('hex')!==clip.sha256)throw Error('Audio asset does not match manifest: '+clip.filename);
}
console.log(`The Long Reckoning: ${CHAPTERS.length} chapters, ${CHAPTERS.filter(c=>c.mission).length} combat scenarios, ${SOURCES.length} historical sources. Static build verified.`);

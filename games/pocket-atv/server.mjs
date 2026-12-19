import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { extname } from 'node:path';
import { attachRooms } from './rooms.mjs';

const mime = { '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript', '.woff2':'font/woff2','.svg':'image/svg+xml' };
const files = new Map();
function cache(url, path) {
  const data=readFileSync(new URL(path,import.meta.url));
  const type=mime[extname(url)];
  files.set(url, {type, data, gz:data.length>1300&&type.startsWith('text/')?gzipSync(data):null});
}
for(const name of readdirSync(new URL('./public/',import.meta.url))) {
  if(mime[extname(name)]) cache('/'+name,'./public/'+name);
}
for (const file of ['three.core.js','three.module.js']) cache('/lib/'+file,'./node_modules/three/build/'+file);
cache('/lib/addons/utils/BufferGeometryUtils.js','./node_modules/three/examples/jsm/utils/BufferGeometryUtils.js');
for (const [family,weight] of [['barlow-condensed','900-italic'],['barlow-condensed','800-normal'],['barlow','600-normal'],['barlow','800-normal']]) {
  cache('/lib/'+family+'-'+weight+'.woff2','./node_modules/@fontsource/'+family+'/files/'+family+'-latin-'+weight+'.woff2');
}
const server=createServer((req,res)=>{
  const path=req.url.split('?')[0];
  if(path==='/healthz') {
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    return res.end(JSON.stringify({ok:true, game:'Pocket ATV', build:process.env.RENDER_GIT_COMMIT?.slice(0,10)||'local'}));
  }
  const asset=files.get(path==='/'?'/index.html':path);
  if(!asset||!['GET','HEAD'].includes(req.method)) { res.writeHead(404);return res.end(); }
  const gz=asset.gz && /\bgzip\b/.test(req.headers['accept-encoding']);
  if(gz) res.setHeader('Content-Encoding','gzip');
  res.writeHead(200,{
    'Content-Type':asset.type, 'Vary':'Accept-Encoding',
    'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
    'Cache-Control':path.startsWith('/lib/')?'public,max-age=86400':'no-cache',
    'Content-Length':(gz?asset.gz:asset.data).length
  });
  res.end(gz?asset.gz:asset.data);
});
attachRooms(server);
server.listen(Number(process.env.PORT||8080),'0.0.0.0',()=>console.log('Pocket ATV ready on',server.address().port));

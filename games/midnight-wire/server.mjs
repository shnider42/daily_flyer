import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { Rooms } from './rooms.mjs';

const types = {'.html':'text/html', '.css':'text/css', '.mjs':'text/javascript', '.woff':'font/woff', '.txt':'text/plain', '.svg':'image/svg+xml'};
const assets = new Map();
const root = new URL('./public/',import.meta.url);
for(const file of readdirSync(root)) {
  const mime = types[extname(file)];
  if(!mime || file.startsWith('.')) continue;
  const data=readFileSync(new URL(file,root));
  assets.set('/'+file,{data, mime, gzip: mime==='font/woff' ? null : gzipSync(data)});
}
function fail(status,message){throw Object.assign(new Error(message),{status})}
function json(res, body, status=200) {
  if(res.destroyed || res.writableEnded) return;
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
}
async function decode(req) {
  if(req.headers['sec-fetch-site']==='cross-site') fail(403,'Open the game to send a move.');
  if(req.headers['content-type']?.split(';')[0] !== 'application/json') fail(415,'Expected JSON.');
  let raw='';
  req.setEncoding('utf8');
  for await(const chunk of req) {
    raw+=chunk;
    if(raw.length>1024) fail(413,'Message too long.');
  }
  let body;
  try {body=JSON.parse(raw)} catch {fail(400,'Invalid JSON.')}
  if(!body || Array.isArray(body) || typeof body!=='object') fail(400,'Invalid message.');
  return body;
}

export function makeServer(rooms = new Rooms()){
  // Each tab can leave one short request open. Notify immediately on a change.
  const listeners = new Map();
  function wake(code,only){ for(const [token,done] of listeners.get(code) || []) if(!only || token===only) done() }
  function wait(code,token,res){
    return new Promise(resolve=>{
      const peers = listeners.get(code) || new Map();
      peers.get(token)?.();
      listeners.set(code,peers);
      const timer=setTimeout(done,18000);
      function done(){
        clearTimeout(timer);
        res.off('close',done);
        peers.delete(token);
        if(!peers.size) listeners.delete(code);
        resolve();
      }
      peers.set(token,done);
      res.once('close',done);
    });
  }
  const cleanup=setInterval(()=>rooms.sweep(),60_000).unref();
  const server=createServer({requestTimeout:15000,headersTimeout:10000}, async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      const path=req.url.split('?')[0];
      if(req.method==='GET'||req.method==='HEAD'){
        if(path==='/healthz') return json(res,{ok:true});
        const item = assets.get(path==='/'?'/index.html':path);
        if(!item) fail(404,'No such page.');
        const compressed = item.gzip && /\bgzip\b/.test(req.headers['accept-encoding']);
        const data=compressed?item.gzip:item.data;
        if(compressed) res.setHeader('Content-Encoding','gzip');
        res.writeHead(200,{'Content-Type':item.mime,'Vary':'Accept-Encoding','Content-Length':data.length,'Cache-Control':'no-cache'});
        return res.end(data);
      }
      if(req.method!=='POST'||!path.startsWith('/api/')) fail(405,'Invalid method.');
      const {code,token,mode,revision,action} = await decode(req);
      if(path==='/api/create') return json(res,rooms.create(mode));
      if(typeof code!=='string'||!/^[A-Z0-9]{6}$/.test(code)) fail(400,'Enter all six characters of your room code.');
      if(path==='/api/join'){
        const result=rooms.join(code);
        wake(code);
        return json(res,result);
      }
      if(typeof token!=='string'||!token) fail(403,'This seat needs a key.');
      if(path==='/api/view'){
        let state=rooms.view(code,token);
        if(state.revision===revision){
          await wait(code,token,res);
          if(res.destroyed) return;
          state=rooms.view(code,token);
        }
        return json(res,state);
      }
      if(path==='/api/act'){
        if(!action || typeof action!=='object') fail(400,'Missing action.');
        const state=rooms.act(code,token,action);
        wake(code, state.mode==='duel' && action.type==='consult' ? token : null);
        return json(res,state);
      }
      if(path==='/api/leave'){
        rooms.leave(code,token);
        wake(code);
        return json(res,{ok:true});
      }
      fail(404,'Unknown request.');
    }catch(err){
      if(!err.status)console.error('Request failed',err.name);
      json(res,{error:err.status?err.message:'Line unavailable.'},err.status||500);
    }
  });
  server.on('close',()=>clearInterval(cleanup));
  return server;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  makeServer().listen(Number(process.env.PORT)||3000,'0.0.0.0',()=>console.log('Midnight Wire online.'));
}

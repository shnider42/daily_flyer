import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile,stat} from 'node:fs/promises';
import {isIP} from 'node:net';
import {WebSocketServer,WebSocket} from 'ws';
import {RoomManager} from './rooms.mjs';

const dirname=path.dirname(fileURLToPath(import.meta.url));
const defaultPublic=path.resolve(dirname,'../public');
const MIME={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.json':'application/json; charset=utf-8','.ico':'image/x-icon','.woff2':'font/woff2'};

function originAllowlist(value) {
  const values=Array.isArray(value)?value:String(value||'').split(',');
  return new Set(values.flatMap(entry=>{
    try { const url=new URL(entry.trim());return ['http:','https:'].includes(url.protocol)&&url.pathname==='/'&&!url.search&&!url.hash&&!url.username&&!url.password?[url.origin]:[]; }
    catch { return []; }
  }));
}

/** Importing this module never opens a port. Tests and deployments use the same server factory. */
export function createFishingServer({
  publicDirectory=defaultPublic,manager=new RoomManager(),tickMs=50,snapshotMs=100,
  maxConnections=220,allowedOrigins=process.env.ALLOWED_ORIGINS||'',logger=console,
}={}) {
  let stopping=false,lastTick=performance.now(),closePromise=null;
  const root=path.resolve(publicDirectory),trustedOrigins=originAllowlist(allowedOrigins);
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'");
    if(!['GET','HEAD'].includes(req.method)) { res.writeHead(405,{'Allow':'GET, HEAD'});res.end();return; }
    let pathname;
    try { pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname); }
    catch { res.writeHead(400);res.end('Bad request');return; }
    if(pathname==='/healthz'||pathname==='/api/status') {
      res.writeHead(stopping?503:200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
      res.end(req.method==='HEAD'?'':JSON.stringify({ok:!stopping,game:'tight-lines',version:'0.2.0',multiplayer:true,maxPlayers:manager.maxPlayers,...manager.stats()}));return;
    }
    if(pathname==='/ws') { res.writeHead(426,{'Upgrade':'websocket'});res.end('WebSocket required');return; }
    if(pathname.includes('\0')||pathname.split('/').some(v=>v.startsWith('.'))) { res.writeHead(404);res.end('Not found');return; }
    const target=path.resolve(root,pathname==='/'?'index.html':`.${pathname}`);
    if(target!==root&&!target.startsWith(root+path.sep)) { res.writeHead(404);res.end('Not found');return; }
    try {
      const info=await stat(target);
      if(!info.isFile()||!MIME[path.extname(target)])throw new Error('not public');
      const contents=await readFile(target);
      res.writeHead(200,{'Content-Type':MIME[path.extname(target)],'Content-Length':contents.length,'Cache-Control':'no-cache'});
      res.end(req.method==='HEAD'?undefined:contents);
    } catch { res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});res.end('Not found'); }
  });
  server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=5000;
  const wss=new WebSocketServer({noServer:true,maxPayload:8192,perMessageDeflate:false});
  function validOrigin(req) {
    // Nonbrowser clients may omit Origin. Browsers must use this service or an explicit trusted mirror.
    if(!req.headers.origin)return true;
    try {
      const origin=new URL(req.headers.origin),host=new URL(`http://${req.headers.host}`).host;
      return ['http:','https:'].includes(origin.protocol)&&(origin.host===host||trustedOrigins.has(origin.origin));
    } catch { return false; }
  }
  server.on('upgrade',(req,socket,head)=>{
    let pathname;
    try { pathname=new URL(req.url,'http://localhost').pathname; }
    catch { socket.destroy();return; }
    if(stopping||pathname!=='/ws'||!validOrigin(req)||wss.clients.size>=maxConnections) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return;
    }
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
  });
  wss.on('connection',ws=>{
    ws.isAlive=true;
    const connection=manager.connect({
      send:message=>{
        if(ws.readyState!==WebSocket.OPEN)return false;
        if(ws.bufferedAmount>512*1024) { ws.close(4007,'Connection too slow');return false; }
        ws.send(JSON.stringify(message));return true;
      },
      close:(code,reason)=>{if(ws.readyState===WebSocket.OPEN||ws.readyState===WebSocket.CONNECTING)ws.close(code,reason);},
    });
    ws.on('pong',()=>{ws.isAlive=true;});
    ws.on('message',(data,binary)=>{
      if(binary) { ws.close(1003,'Text messages only');return; }
      try { manager.handle(connection,JSON.parse(data.toString())); }
      catch(error) {
        if(error instanceof SyntaxError) {
          if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'error',code:'BAD_JSON',message:'The game message could not be read.'}));
          ws.close(1007,'Invalid JSON');
        } else {
          logger.error('Room message failed:',error.message);
          if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({type:'error',code:'SERVER_ERROR',message:'That action could not be completed. Please reconnect.'}));
        }
      }
    });
    ws.on('close',()=>manager.disconnect(connection));
    ws.on('error',()=>manager.disconnect(connection));
  });
  const ticker=setInterval(()=>{
    const now=performance.now(),dt=Math.min(.25,(now-lastTick)/1000);lastTick=now;manager.tick(dt);
  },tickMs);ticker.unref();
  const snapshots=setInterval(()=>{for(const room of manager.rooms.values())manager.broadcast(room);},snapshotMs);snapshots.unref();
  const heartbeat=setInterval(()=>{
    for(const ws of wss.clients) { if(!ws.isAlive){ws.terminate();continue;}ws.isAlive=false;ws.ping(); }
  },25000);heartbeat.unref();
  function close() {
    if(closePromise)return closePromise;
    stopping=true;clearInterval(ticker);clearInterval(snapshots);clearInterval(heartbeat);manager.shutdown();
    closePromise=(async()=>{
      const kill=setTimeout(()=>{for(const ws of wss.clients)ws.terminate();server.closeAllConnections?.();},1500);kill.unref();
      await Promise.all([new Promise(resolve=>wss.close(resolve)),new Promise(resolve=>server.close(resolve))]);
      clearTimeout(kill);
    })();
    return closePromise;
  }
  return {server,wss,manager,close,listen:({port=Number(process.env.PORT)||10000,host='0.0.0.0'}={})=>new Promise((resolve,reject)=>{
    server.once('error',reject);server.listen(port,host,()=>{server.off('error',reject);resolve(server.address());});
  })};
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try {
    const options={},args=process.argv.slice(2);
    for(let i=0;i<args.length;i++) {
      const [flag,inline]=args[i].split('=',2);
      if(flag==='--strictPort')continue;
      if(!['--host','--port'].includes(flag))throw new Error(`Unknown server option: ${flag}`);
      const value=inline??args[++i];
      if(flag==='--port') {
        if(!/^\d+$/.test(value||'')||Number(value)>65535)throw new Error('--port must be an integer from 0 through 65535');
        options.port=Number(value);
      } else {
        if(typeof value!=='string'||!(isIP(value)||/^(?=.{1,253}$)[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*$/.test(value)))throw new Error('--host must be a valid IP address or hostname');
        options.host=value;
      }
    }
    const app=createFishingServer();
    app.listen(options).then(address=>console.log(`Tight Lines 0.2 listening on ${address.address}:${address.port}`)).catch(error=>{console.error(error.message);process.exitCode=1;});
    const shutdown=()=>app.close().then(()=>process.exit(0));
    process.once('SIGTERM',shutdown);process.once('SIGINT',shutdown);
  } catch(error) { console.error(error.message);process.exitCode=1; }
}

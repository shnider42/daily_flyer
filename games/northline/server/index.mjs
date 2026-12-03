import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { createGame, publicDirectory } from './game.mjs';

const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2'};
const boundedEnv=(name,fallback,min,max)=>{const value=Number(process.env[name]);return Number.isFinite(value)&&value>=min&&value<=max?Math.floor(value):fallback;};

export async function makeServer({port=Number(process.env.PORT)||3000,host='0.0.0.0',allowedOrigins=(process.env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean),maxConnections=128,maxConnectionsPerIp=24,game=createGame(),autoTick=true,staticDirectory=publicDirectory}={}) {
  const peers=new Set(),ipUsage=new Map(),started=Date.now();
  let closing=false,tickTimer,heartbeatTimer,lastTick=performance.now(),accumulator=0,frame=0;
  const http=createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    let pathname;try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400).end('Invalid path');return;}
    if(pathname==='/healthz'){
      const healthy=!closing;res.writeHead(healthy?200:503,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify({ok:healthy,service:'northline-online',protocol:1,rooms:game.rooms.size,connections:peers.size,uptime:Math.floor((Date.now()-started)/1000)}));return;
    }
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'}).end('Method not allowed');return;}
    if(pathname==='/ws'){res.writeHead(426,{'Content-Type':'text/plain','Upgrade':'websocket'}).end('Use a WebSocket connection.');return;}
    const filename=resolve(staticDirectory,pathname==='/'?'index.html':`.${pathname}`),root=resolve(staticDirectory);
    if(!filename.startsWith(root+sep)){res.writeHead(403).end('Forbidden');return;}
    if(!mime[extname(filename)]){res.writeHead(404).end('Not found');return;}
    try{
      const info=await stat(filename);if(!info.isFile()){res.writeHead(404).end('Not found');return;}
      const body=req.method==='HEAD'?null:await readFile(filename);
      res.writeHead(200,{'Content-Type':mime[extname(filename)],'Content-Length':info.size,'Cache-Control':'no-store'});res.end(body);
    }catch(error){res.writeHead(error.code==='ENOENT'?404:500).end(error.code==='ENOENT'?'Not found':'Unable to load game');}
  });
  http.requestTimeout=10_000;http.headersTimeout=10_000;http.keepAliveTimeout=5_000;
  const wss=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false,clientTracking:false});
  const bucket=(ip,now)=>{
    let usage=ipUsage.get(ip);
    if(!usage){if(ipUsage.size>2048){for(const [key,value] of ipUsage)if(now-value.last>60_000&&value.connections===0)ipUsage.delete(key);}usage={connections:0,attempts:0,creates:0,last:now,window:now};ipUsage.set(ip,usage);}
    if(now-usage.window>60_000){usage.attempts=0;usage.creates=0;usage.window=now;}usage.last=now;return usage;
  };
  http.on('upgrade',(req,socket,head)=>{
    let url;try{url=new URL(req.url,'http://localhost');}catch{socket.destroy();return;}
    const origin=req.headers.origin,now=Date.now();
    // Render supplies the forwarded address; this bucket is resource protection,
    // never an authentication decision. Room identity uses an opaque random token.
    const forwarded=typeof req.headers['x-forwarded-for']==='string'?req.headers['x-forwarded-for'].split(',')[0].trim():'';
    const ip=(forwarded||req.socket.remoteAddress||'unknown').slice(0,64),usage=bucket(ip,now);usage.attempts++;
    const deny=(status,message)=>{socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: ${Buffer.byteLength(message)}\r\n\r\n${message}`);socket.destroy();};
    if(closing||url.pathname!=='/ws'){deny('404 Not Found','Not found');return;}
    if(origin&&allowedOrigins.length&&!allowedOrigins.includes(origin)){deny('403 Forbidden','Origin is not allowed');return;}
    if(peers.size>=maxConnections||usage.connections>=maxConnectionsPerIp||usage.attempts>60){deny('429 Too Many Requests','Too many connections. Try again shortly.');return;}
    wss.handleUpgrade(req,socket,head,ws=>{
      usage.connections++;
      const peer={socket:ws,roomCode:null,playerId:null,closed:false,alive:true,joinedAt:now,tokens:100,lastRate:now,
        send:message=>{if(ws.readyState!==WebSocket.OPEN)return;if(ws.bufferedAmount>512*1024){ws.close(1013,'Connection too slow');return;}ws.send(JSON.stringify(message));},
        close:(code,reason)=>ws.close(code,reason)};
      peers.add(peer);
      ws.on('pong',()=>{peer.alive=true;});
      ws.on('error',()=>{});
      ws.on('message',(buffer,isBinary)=>{
        const now=Date.now();peer.tokens=Math.min(100,peer.tokens+(now-peer.lastRate)*.07);peer.lastRate=now;
        if(--peer.tokens<0){peer.send({type:'error',code:'RATE_LIMIT',message:'Too many requests. Reconnect in a moment.',recoverable:false});ws.close(1008,'Rate limit');return;}
        if(isBinary){peer.send({type:'error',code:'BAD_MESSAGE',message:'Game messages must be JSON text.',recoverable:true});return;}
        let data;try{data=JSON.parse(buffer.toString());}catch{peer.send({type:'error',code:'BAD_MESSAGE',message:'That game message was not valid JSON.',recoverable:true});return;}
        if(data?.type==='create'){
          const current=bucket(ip,now);if(++current.creates>8){peer.send({type:'error',code:'CREATE_LIMIT',message:'Too many new rooms. Wait a minute before creating another.',recoverable:false});return;}
        }
        try{game.receive(peer,data);}catch(error){console.error('Game action failed:',error?.stack||error);peer.send({type:'error',code:'SERVER_ERROR',message:'The server could not complete that action. Leave and rejoin the room.',recoverable:true});}
      });
      ws.once('close',()=>{peer.closed=true;peers.delete(peer);usage.connections=Math.max(0,usage.connections-1);game.disconnect(peer);});
    });
  });
  if(autoTick){
    tickTimer=setInterval(()=>{
      const now=performance.now(),wall=Date.now();accumulator+=Math.min(.2,(now-lastTick)/1000);lastTick=now;
      // A slow host catches up at most six fixed ticks; never a giant physics step.
      let steps=0;while(accumulator>=1/30&&steps++<6){game.tick(1/30,wall);accumulator-=1/30;if(++frame%2===0)game.broadcastSnapshots(wall);}
    },1000/60);
    tickTimer.unref();
  }
  heartbeatTimer=setInterval(()=>{
    const now=Date.now();
    for(const peer of peers){
      if(!peer.alive||(!peer.roomCode&&now-peer.joinedAt>20_000)){peer.socket.terminate();continue;}
      peer.alive=false;peer.socket.ping();
    }
    for(const [key,value] of ipUsage)if(value.connections===0&&now-value.last>120_000)ipUsage.delete(key);
  },20_000);heartbeatTimer.unref();
  await new Promise((resolve,reject)=>{http.once('error',reject);http.listen(port,host,()=>{http.off('error',reject);resolve();});});
  const close=async()=>{
    if(closing)return;closing=true;clearInterval(tickTimer);clearInterval(heartbeatTimer);game.shutdown();
    for(const peer of peers)peer.socket.close(1012,'Server restarting');
    const force=setTimeout(()=>{for(const peer of peers)peer.socket.terminate();http.closeAllConnections();},250);force.unref();
    await new Promise(resolve=>http.close(resolve));clearTimeout(force);wss.close();
  };
  return {http,wss,game,peers,address:()=>http.address(),close};
}

export function listenOptions(args=process.argv.slice(2),env=process.env) {
  let host='0.0.0.0',port=env.PORT===undefined?3000:Number(env.PORT);
  for(let i=0;i<args.length;i++){
    const [key,inline]=args[i].split('=',2);
    if(key==='--port'||key==='--host'){
      const value=inline??args[++i];
      if(value===undefined||value.startsWith('--'))throw new Error(`${key} needs a value`);
      if(key==='--port')port=Number(value);else host=value;
    }
    // --strictPort is the default: Node fails if the requested port is busy.
  }
  if(!Number.isInteger(port)||port<0||port>65535)throw new Error('PORT / --port must be an integer from 0 to 65535');
  if(!host||host.length>253||/[\s/]/.test(host))throw new Error('--host must be a hostname or IP address');
  return {host,port};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const server=await makeServer({...listenOptions(),game:createGame({limits:{maxRooms:boundedEnv('MAX_ROOMS',16,1,64)}})});
  console.log(`Northline online listening on ${server.address().address}:${server.address().port}`);
  let stopping=false;
  const stop=async()=>{if(stopping)return;stopping=true;await server.close();process.exit(0);};
  process.on('SIGTERM',stop);process.on('SIGINT',stop);
}

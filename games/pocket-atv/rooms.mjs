import { randomBytes, randomInt } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createWorld, tracks, rideMode, isRace } from './public/world.js';
import { readState } from './public/net.js';

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MODES = ['free','race','chaos','style','mayhem'];
const REJOIN_MS = 90_000, SEATS = 6;
const worlds = new Map();
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const uid = n => randomBytes(n).toString('base64url');
const online = p => p.ws?.readyState === WebSocket.OPEN;
const racing = r => isRace(r.track,r.mode);

function roster(r) {
  const {code,mode,track,host,phase,round,startAt,endAt} = r;
  return {code,mode,track,host,phase,round,startAt,endAt,
    players:r.players.map(p => {
      const {id,name,color,slot,next,lap,rank,finish,score} = p;
      return {id,name,color,slot,next,lap,rank,finish,score,online:online(p)};
    })};
}
function rows(r) {
  return r.players.map(p => {
    const row=[p.id,p.sample,p.pose,p.next,p.lap,p.rank,p.finish,p.score];
    // Optional tail preserves the compact motion format and older clients.
    if(p.state?.brake || p.extra)row.push(p.state.brake);
    if(p.extra)row.push(p.extra);
    return row;
  });
}
function post(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}
function broadcast(r, data, except) {
  const encoded = JSON.stringify(data);
  for (const p of r.players) {
    // Keep only a couple of snapshots in flight. The next one is complete.
    if (p === except || !online(p) || (data.type === 'sync' && p.ws.bufferedAmount > 4096)) continue;
    p.ws.send(encoded);
  }
}
function announce(r, except) {
  rank(r);
  broadcast(r, {type:'room',room:roster(r),rows:rows(r),mines:r.mines},except);
}
function clearRider(r,p,at) {
  Object.assign(p,{passed:0,next:r.world.open?0:1,lap:1,finish:null,rank:1,score:0,pose:null,
    state:null,extra:null,at:0,sample:0,lastGateAt:Math.max(at,r.startAt),mineAt:0});
}
function rank(r) {
  const gates = r.world.gates;
  const gap = p => p.state ? distance(p.state, gates[p.next]) : Infinity;
  const sorted = [...r.players].sort((a,b) => {
    if (racing(r)) return (a.finish ?? Infinity) - (b.finish ?? Infinity) ||
      b.passed-a.passed || gap(a)-gap(b) || a.slot-b.slot;
    return b.score-a.score || a.slot-b.slot;
  });
  sorted.forEach((p,i) => p.rank = i+1);
}
function endIfDone(r,now) {
  if (r.phase !== 'playing') return false;
  if (r.mode === 'style') {
    if (now < r.startAt+120000) return false;
    r.endAt = r.startAt+120000;
  } else {
    if (!racing(r) || !r.players.some(p=>p.finish != null) ||
        r.players.some(p => p.finish == null && (online(p) || now-p.lostAt < 15000))) return false;
    r.endAt = now;
  }
  r.phase = 'ended';
  r.mines = [];
  announce(r);
  return true;
}

// Sweep the most recent segment as well as the current point, so a rider
// crossing at high speed can still catch a gate when one snapshot is late.
function throughGate(a,b,g) {
  const dx = b.x-a.x, dz = b.z-a.z;
  const t = Math.max(0,Math.min(1, ((g.x-a.x)*dx+(g.z-a.z)*dz)/(dx*dx+dz*dz || 1)));
  return Math.hypot(g.x-a.x-dx*t,g.z-a.z-dz*t)<=10;
}
function riding(s) {
  return s && !s.foot && !s.down && !s.crash && s.hp>0;
}
function progress(r,p,s,now) {
  if (!racing(r) || p.finish != null || now < r.startAt || !riding(s)) return;
  const gates = r.world.gates;
  const target = gates[p.next], prev = gates[(p.next+gates.length-1)%gates.length];
  // Both checkpoints have a 10m radius. A respawn can move the quad across
  // the map but must never skip a gate, or give credit for the reset itself.
  if ((now-p.lastGateAt)*.065 + 20 < distance(prev,target)) return;
  const dt = now-p.at;
  const swept = riding(p.state) && dt>0 && dt<500 && distance(p.state,s) <= dt*.065 + 5;
  if (distance(s,target)>10 && !(swept && throughGate(p.state,s,target))) return;
  p.lastGateAt = now;
  p.passed++;
  if (p.passed === gates.length*2) {
    p.finish = (now-r.startAt)/1000;
    return;
  }
  p.next = (p.next+1)%gates.length;
  if (p.next === 1) p.lap++;
}
function inBounds(r,s) {
  return Math.abs(s.x)<=r.world.limit+120 && Math.abs(s.z)<=r.world.limit+120 &&
    Math.abs(s.y)<600 && Math.abs(s.speed)<150;
}
function validPose(r,s) {
  return s && inBounds(r,s) && (!s.foot || inBounds(r,s.foot)) && s.score>=0 && s.score<=1e9 &&
    Number.isInteger(s.score) && s.crash>=0 && s.crash<60 &&
    Object.values(s).every(n => typeof n!=='number' || Math.abs(n)<=1e9);
}
function putMine(r,p,m,now) {
  const carrier=p.state?.foot || p.state;
  if (!carrier || carrier.crash || carrier.tumble || carrier.down || carrier.hp===0 ||
      now-p.mineAt<3000 || now-p.at>1000 || ![m.x,m.y,m.z].every(Number.isFinite) ||
      distance(m,carrier)>10 || Math.abs(carrier.y-m.y)>12 ||
      r.mines.filter(m=>m.owner===p.id).length>=3) return;
  p.mineAt = now;
  r.mines.push({id:uid(5),owner:p.id,x:m.x,y:m.y,z:m.z,expires:now+15000});
  broadcast(r,{type:'mines',mines:r.mines,round:r.round});
}
function hitMine(r,p,m,now) {
  const i = r.mines.findIndex(a=>a.id===m.id && a.owner!==p.id && a.expires>now);
  if (i<0 || !p.state || now-p.at>1000) return;
  const mine = r.mines[i];
  // Include a short travel allowance for the last packet still in flight.
  const touches = body => body && !body.down && !body.crash && !body.tumble &&
    Math.abs(body.y-mine.y)<=5 && distance(body,mine)<=3+Math.min(5,Math.abs(body.speed)*.095);
  const {foot}=p.state;
  const quad=p.state.hp>0 && touches(p.state), runner=touches(foot);
  if (!quad && !runner) return;
  // Use the client's precise point of contact only when both bodies are
  // plausible within the last packet's travel allowance.
  let target=runner?'foot':'quad';
  if (runner && quad) {
    const nearest=distance(foot,mine)<=distance(p.state,mine)?'foot':'quad';
    target=m.target==='foot'||m.target==='quad' ? m.target : nearest;
  }
  r.mines.splice(i,1);
  broadcast(r,{type:'blast',blast:{...mine,victim:p.id,target},mines:r.mines,round:r.round});
}

// One in-memory authority per invitation code. The local device simulates its
// own quad. The room owns timing, ordered race progress, results and mines.
export function attachRooms(server,{clock=Date.now}={}) {
  const rooms = new Map();
  const wss = new WebSocketServer({server,path:'/ws',maxPayload:1024,perMessageDeflate:false});
  function makeRoom(m) {
    if (!Number.isInteger(m.track) || !tracks[m.track] || !MODES.includes(m.mode)) return null;
    if (!worlds.has(m.track)) worlds.set(m.track,createWorld(m.track));
    let code;
    do { code = Array.from({length:5},()=>ABC[randomInt(ABC.length)]).join(''); } while (rooms.has(code));
    const r = {code,mode:rideMode(m.track,m.mode),track:m.track,world:worlds.get(m.track),players:[],mines:[],
      host:null,round:0,phase:'lobby',startAt:0,endAt:0};
    rooms.set(code,r);
    return r;
  }
  function detach(r,p,quit) {
    p.ws = null;
    p.lostAt = clock();
    if (quit) {
      if (p.finish == null || r.phase === 'lobby') r.players = r.players.filter(q=>q!==p);
      else p.retired = true;
      if (!r.players.some(q=>!q.retired)) { rooms.delete(r.code); return; }
      if (p.id===r.host) r.host = r.players.find(online)?.id ?? null;
    }
    if (!endIfDone(r,p.lostAt)) announce(r);
  }
  wss.on('connection', ws => {
    let room, rider;
    let tokens=50, last=clock();
    ws.live = true;
    ws.on('pong',()=>ws.live=true);
    ws.on('error',()=>ws.terminate());
    const deadline = setTimeout(()=>{if (!rider) ws.terminate();},10000);
    ws.on('close',()=>{
      clearTimeout(deadline);
      if (rider?.ws === ws) detach(room,rider,false);
    });
    const error = (message,fatal=false) => {
      post(ws,{type:'error',message,fatal});
      if (fatal) ws.close(1008);
    };
    function enter(m,now) {
      const r = m.type==='create' ? makeRoom(m) : rooms.get(m.code);
      if (!r) return error('Room not found. Check the five-character code.',true);
      let p;
      if (m.type==='resume') {
        p = r.players.find(q => q.id===m.id && q.secret===m.secret && !q.retired);
        if (!p) return error('Your seat expired. Join again using the room code.',true);
        const old = p.ws;
        p.ws = ws;
        old?.terminate();
      } else {
        if (r.players.length >= SEATS) return error('All six seats are taken.',true);
        let slot=0;
        while (r.players.some(p=>p.slot===slot)) slot++;
        const name = typeof m.name === 'string' ? m.name.replace(/[^\p{L}\p{N} ._-]/gu,'').trim().slice(0,16) : '';
        const color = typeof m.color === 'string' && /^#[a-f0-9]{6}$/i.test(m.color) ? m.color : '#ff5b24';
        p = {ws,id:uid(6),secret:uid(24),name:name||'Rider '+(slot+1),color,slot};
        clearRider(r,p,now);
        r.players.push(p);
      }
      if (!r.host || !r.players.find(q=>q.id===r.host)) r.host = p.id;
      room = r;
      rider = p;
      rank(r);
      post(ws,{type:'welcome',id:p.id,secret:p.secret,room:roster(r),rows:rows(r),
        mines:r.mines,at:clock(),c:m.c});
      announce(r,p);
    }
    ws.on('message',(bytes,binary)=>{
      if (ws.readyState!==WebSocket.OPEN) return;
      const now=clock();
      tokens = Math.min(50,tokens+(now-last)*.032)-1;
      last=now;
      if (tokens<0 || binary) return ws.close(1008);
      let m;
      try { m=JSON.parse(bytes); } catch { return ws.close(1007); }
      if (!m || typeof m !== 'object') return;
      if (!rider) {
        if (!['create','join','resume'].includes(m.type)) return ws.close(1008);
        return enter(m,now);
      }
      const r=room, p=rider;
      if (p.ws!==ws) return;
      if (m.type==='leave') { detach(r,p,true); ws.close(); return; }
      if (m.type==='ping') return post(ws,{type:'pong',at:now,c:m.c});
      if (m.round!==r.round) return;
      if (m.type==='setup') {
        if (r.host!==p.id || r.phase!=='lobby') return error('Only the host can change the lobby setup.');
        if (!Number.isInteger(m.track) || !tracks[m.track] || !MODES.includes(m.mode)) return;
        if (!worlds.has(m.track)) worlds.set(m.track,createWorld(m.track));
        Object.assign(r,{world:worlds.get(m.track),track:m.track,mode:rideMode(m.track,m.mode)});
        for(const q of r.players)clearRider(r,q,now);
        announce(r);
        return;
      }
      if (m.type==='start' || m.type==='lobby') {
        if (r.host!==p.id) return error('Only the host can start or reset this room.');
        r.phase = m.type==='start' ? 'playing' : 'lobby';
        if (r.phase==='playing') r.round++;
        r.startAt = r.phase==='playing' ? now+3000 : 0;
        r.endAt = 0;
        r.mines = [];
        r.players = r.players.filter(q=>!q.retired);
        for (const q of r.players) clearRider(r,q,now);
        announce(r);
        return;
      }
      if (r.phase!=='playing' || endIfDone(r,now)) return;
      if (m.type==='rider') {
        const s=readState(m.s);
        if (!validPose(r,s)) return;
        progress(r,p,s,now);
        if (now>=r.startAt) p.score=Math.max(p.score,s.score);
        // Forward the legacy pose untouched and append optional rider data
        // once, after the brake column. Older peers ignore unknown columns.
        p.extra=Array.isArray(m.s.at(-1)) ? m.s.pop() : null;
        p.pose=m.s;
        s.brake=Number.isInteger(m.brake)&&m.brake>0&&m.brake<=100?m.brake:0;
        p.state=s;
        p.at=now;
        // Compensate for upstream delay only in the presentation timestamp.
        // All scoring, checkpoint validation and timeouts use the server clock.
        p.sample=Number.isFinite(m.sample)
          ? Math.min(now,Math.max(now-140,p.sample+1,m.sample)) : now;
        r.dirty=true;
        if (p.finish!=null) endIfDone(r,now);
      } else if ((r.mode==='chaos' || r.mode==='mayhem') && now>=r.startAt && p.finish==null) {
        if (m.type==='mine') putMine(r,p,m,now);
        if (m.type==='hit') hitMine(r,p,m,now);
      }
    });
  });
  const sync=setInterval(()=>{
    const now=clock();
    for (const r of rooms.values()) {
      if (r.phase!=='playing' || endIfDone(r,now)) continue;
      if (r.dirty) {
        rank(r);
        broadcast(r,{type:'sync',round:r.round,rows:rows(r)});
        r.dirty=false;
      }
      if (r.mines.some(m=>m.expires<=now)) {
        r.mines=r.mines.filter(m=>m.expires>now);
        broadcast(r,{type:'mines',round:r.round,mines:r.mines});
      }
    }
  },50);
  const clean=setInterval(()=>{
    const now=clock();
    for (const r of rooms.values()) {
      const stale=p=>!online(p) && (p.retired || now-p.lostAt>=REJOIN_MS);
      if (r.players.every(stale)) { rooms.delete(r.code); continue; }
      const oldLength=r.players.length;
      // Finished times remain visible until a restart, even after leaving.
      r.players=r.players.filter(p=>!stale(p) || p.finish!=null);
      for (const p of r.players) if (stale(p)) p.retired=true;
      const host=r.players.find(p=>p.id===r.host);
      const next=r.players.find(online);
      if (next && (!host || (!online(host) && now-host.lostAt>=3000))) {
        r.host=next.id;
        announce(r);
      } else if (oldLength!==r.players.length) announce(r);
    }
  },1000);
  const heartbeat=setInterval(()=>{
    for (const ws of wss.clients) {
      if (!ws.live) { ws.terminate(); continue; }
      if (ws.readyState===WebSocket.OPEN) {
        ws.live=false;
        ws.ping();
      }
    }
  },12000);
  wss.on('close',()=>{
    clearInterval(sync);
    clearInterval(clean);
    clearInterval(heartbeat);
    rooms.clear();
  });
  return wss;
}

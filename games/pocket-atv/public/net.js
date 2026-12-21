import {moves} from './stunts.js'
// Wire format shared with the room server. Position updates stay small even
// during a six-way pileup. Only send the extra ragdoll pose while tumbling.
const core = ['x','y','z','yaw','pitch','roll','speed','steer','air','crash',
  'crashAge','boost','compression','score','nitro','vx','vy','vz','safety'];
const rag = ['ragX','ragY','ragZ','hitYaw','impact'];
// Keep normal traffic compact and accept the original ordinary crash shape.
const split = ['ragSpin','ragRoll','launched'];
const keys = core.concat(rag,split);
const tricks = ['', 'nac', 'superman', 'nohands'];
for (const [id] of moves) if(!tricks.includes(id))tricks.push(id);
const angles = new Set(['yaw','pitch','roll','hitYaw']);
const lerpKeys = keys.filter(k => k !== 'score' && k !== 'launched');
const walker = ['x','y','z','yaw','vx','vy','vz','speed','air','tumble','dive'];
const rounded = n => Math.round(n * 100) / 100;

// Only changed quads or detached riders need this tail. On the way back the
// server moves it after the brake column so legacy clients still see the ATV.
function extraState(s) {
  const hp=s.hp??100, f=s.foot;
  if (!f && !s.down && !s.fire && !s.boom) return hp===100 ? null : [rounded(hp)];
  const data=[rounded(hp),rounded(s.fire??0),rounded(s.boom??0),s.down?1:0];
  if (f) {
    // Runner velocities already include moving platforms.
    for (const k of walker) data.push(rounded(f[k]??0));
    data.push(f.down?1:0);
  }
  return data;
}
function readExtra(s,a) {
  if (!Array.isArray(a) || ![1,4,5+walker.length].includes(a.length) ||
      !a.every(Number.isFinite) || a[0]<0 || a[0]>100) return false;
  s.hp=a[0];
  if (a.length===1) return true;
  if (a[1]<0 || a[1]>60 || a[2]<0 || a[2]>1.8 || (a[3]!==0 && a[3]!==1)) return false;
  s.fire=a[1]; s.boom=a[2]; s.down=!!a[3];
  if (a.length===4) return true;
  const f={};
  for (let i=0;i<walker.length;i++) f[walker[i]]=a[i+4];
  const down=a.at(-1);
  if ((down!==0 && down!==1) || Math.abs(f.yaw)>1e6 ||
      Math.max(Math.abs(f.vx),Math.abs(f.vy),Math.abs(f.vz),Math.abs(f.speed))>150 ||
      Math.min(f.air,f.tumble,f.dive)<0 || Math.max(f.air,f.tumble,f.dive)>60) return false;
  f.down=!!down;
  s.foot=f;
  return true;
}

export function packState(s) {
  // A rider on a freight car uses deck-relative physics. Other clients
  // predict the next position in world space, including the moving floor.
  if (s.deck) s = {...s, vx:s.vx+s.deck.speed*Math.sin(s.deck.yaw),
                        vz:s.vz-s.deck.speed*Math.cos(s.deck.yaw)};
  const data = [Math.max(0, tricks.indexOf(s.trick))];
  const n = s.crash > 0 ? (s.launched ? keys.length : core.length+rag.length) : core.length;
  for (let i = 0; i < n; i++) {
    const k = keys[i];
    const scale = angles.has(k) ? 1000 : k === 'score' ? 1 : 100;
    const value = s[k] ?? (k === 'ragX' ? s.x : k === 'ragY' ? s.y : k === 'ragZ' ? s.z : 0);
    data.push(Math.round(value * scale) / scale);
  }
  const extra=extraState(s);
  if (extra) data.push(extra);
  return data;
}
export function readState(data,extra) {
  if (!Array.isArray(data)) return null;
  let n=data.length;
  if (Array.isArray(data[n-1]) && extra===undefined) extra=data[--n];
  if ((n!==core.length+1 && n!==core.length+rag.length+1 && n!==keys.length+1) ||
      !Number.isInteger(data[0]) || tricks[data[0]]===undefined) return null;
  const state={trick:tricks[data[0]],hp:100,fire:0,boom:0,down:false,foot:null};
  for (let i=1;i<n;i++) {
    if (!Number.isFinite(data[i])) return null;
    state[keys[i-1]]=data[i];
  }
  if (extra!==undefined && !readExtra(state,extra)) return null;
  state.crossUp = state.air && !state.trick ? state.steer : 0;
  return state;
}

const now = () => performance.now();
const cleanCode = code => String(code || '').trim().toUpperCase();
// Keep a short interpolation buffer to absorb uneven packet spacing, then
// project the smoothed pose forward. Using the buffered pose directly would
// put another quad several metres behind its real position at race speed.
function advance(s,dt) {
  s.x+=s.vx*dt;
  s.y+=s.vy*dt;
  s.z+=s.vz*dt;
}
function project(s,ms) {
  if (ms<=0) return s;
  const dt=Math.min(.16,ms/1000);
  if (!s.crash && !s.down) advance(s,dt);
  if (s.foot && !s.foot.down) advance(s.foot,dt);
  return s;
}
function copyPose(s) {
  return s.foot ? {...s,foot:{...s.foot}} : {...s};
}
function discontinuity(a,b) {
  if (a.down!==b.down || !!a.foot!==!!b.foot || Math.hypot(a.x-b.x,a.z-b.z)>16) return true;
  if (!a.foot) return false;
  return a.foot.down!==b.foot.down || Math.hypot(a.foot.x-b.foot.x,a.foot.z-b.foot.z)>16;
}
function interpolate(result,a,b,fields,t) {
  for (const k of fields) {
    if (a[k]===undefined || b[k]===undefined) continue;
    let d=b[k]-a[k];
    if (angles.has(k)) d=Math.atan2(Math.sin(d),Math.cos(d));
    result[k]=a[k]+d*t;
  }
}

export class Network {
  constructor(callback, url) {
    this._emit = callback || (() => {});
    this.url = url || (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
    this.status = 'offline';
    this.room = this.id = this._ws = null;
    this.mines = [];
    this.ping = 0;
    this._samples = [];
    this._poses = new Map();
    this._hits = new Map();
  }
  get me() { return this.room?.players.find(p => p.id === this.id) || null; }
  get elapsed() {
    const r = this.room;
    return r && r.phase !== 'lobby' ? ((r.endAt || this._time()) - r.startAt) / 1000 : 0;
  }
  _time() { return now() + this._offset; }
  _status(value) {
    if (this.status === value) return;
    this.status = value;
    this._emit('status', value);
  }
  create({name,color,track=0,mode='free'}) { this._begin({type:'create',name,color,track,mode}); }
  join({code,name,color}) { this._begin({type:'join',code:cleanCode(code),name,color}); }
  _begin(request) {
    this.leave();
    this._request = request;
    this._attempt = 0;
    this._connect();
  }
  leave() {
    clearTimeout(this._retry);
    clearInterval(this._watch);
    if (this._ws) {
      const socket = this._ws;
      this._ws = null;
      if (socket.readyState === 1) socket.send('{"type":"leave"}');
      socket.close();
    }
    this._request = this.id = this.room = null;
    this._samples.length = 0;
    this._poses.clear();
    this._hits.clear();
    this.mines = [];
    this._status('offline');
  }
  _connect() {
    this._status(this.id ? 'reconnecting' : 'connecting');
    const socket = this._ws = new WebSocket(this.url);
    let last = now(), lastPing = last;
    const retry = () => {
      if (socket !== this._ws) return;
      clearInterval(this._watch);
      this._ws = null;
      socket.close();
      if (++this._attempt > (this.id ? 20 : 3)) {
        this.leave();
        this._emit('error','Lost the room connection. Check your signal and try again.');
        return;
      }
      this._status('reconnecting');
      const wait = Math.min(3500, 300 * 2 ** (this._attempt - 1)) + Math.random()*140;
      this._retry = setTimeout(() => this._connect(), wait);
    };
    socket.onopen = () => {
      if (socket === this._ws) socket.send(JSON.stringify({...this._request, c:now()}));
    };
    socket.onmessage = event => {
      if (socket !== this._ws) return;
      last = now();
      this._message(JSON.parse(event.data));
    };
    socket.onclose = retry;
    socket.onerror = () => {}; // close follows error
    this._watch = setInterval(() => {
      if (now() - last > 12000) return retry();
      if (now() - lastPing > 3000 && this.status === 'online') {
        this._post({type:'ping',c:lastPing=now()});
      }
    },1000);
  }
  _clock(packet) {
    const arrival = now(), rtt = Math.max(0, arrival - packet.c);
    this.ping = Math.round(rtt);
    // Anchor to monotonic time and favor the least delayed recent sample.
    this._samples.push({offset:packet.at - (packet.c + arrival) / 2, rtt});
    if (this._samples.length > 6) this._samples.shift();
    const best = this._samples.reduce((a,b) => a.rtt < b.rtt ? a : b);
    this._offset = best.offset;
    this._lag = Math.min(150, 84 + best.rtt*.6 + Math.min(25, (rtt - best.rtt) / 2));
  }
  _message(p) {
    if (p.type === 'error') {
      if (p.fatal) this.leave();
      this._emit('error',p.message);
    } else if (p.type === 'pong') {
      this._clock(p);
    } else if (p.type === 'welcome' || p.type === 'room') {
      const prev = this.room;
      if (p.type === 'welcome') {
        this._samples.length = 0;
        this._clock(p);
        this.id = p.id;
        this._attempt = 0;
        this._request = {type:'resume',code:p.room.code,id:p.id,secret:p.secret};
      }
      this.room = p.room;
      this.mines = p.mines || [];
      const isNew = prev?.round !== this.room.round;
      if (isNew || p.type === 'welcome' || this.room.phase === 'lobby') {
        this._poses.clear();
        this._hits.clear();
        this._lastSend = -Infinity;
      }
      const online = new Set(this.room.players.filter(r => r.online).map(r => r.id));
      for (const id of this._poses.keys()) if (!online.has(id)) this._poses.delete(id);
      if (p.rows) this._rows(p.rows);
      this._status('online');
      this._emit('room',this.room);
      if (isNew && this.room?.phase === 'playing') this._emit('start',this.room);
      if (this.room?.phase === 'ended' && (isNew || prev?.phase !== 'ended')) this._emit('end',this.room);
    } else if (p.round === this.room?.round) {
      if (p.type === 'sync') this._rows(p.rows);
      if (p.type === 'mines' || p.type === 'blast') {
        this.mines = p.mines;
        for (const id of this._hits.keys()) if (!p.mines.some(m => m.id === id)) this._hits.delete(id);
        if (p.type === 'blast') this._emit('blast',p.blast);
      }
    }
  }
  _rows(rows) {
    for (const [id,at,pose,next,lap,rank,finish,score,braking=0,extra] of rows) {
      const rider = this.room.players.find(x => x.id === id);
      if (!rider) continue;
      Object.assign(rider,{next,lap,rank,finish,score});
      if (!pose || id === this.id || !rider.online) continue;
      let buffer = this._poses.get(id);
      if (!buffer) this._poses.set(id,buffer=[]);
      const last = buffer[buffer.length - 1];
      if (last && last.at >= at) continue;
      const s = readState(pose,extra);
      if (!s) continue;
      s.braking=braking/100;
      // Never interpolate across a reset or connection gap.
      if (last && (at - last.at > 500 || discontinuity(last.s,s))) buffer.length=0;
      buffer.push({at,s});
      if (buffer.length > 10) buffer.shift();
    }
  }
  remote(id) {
    const b = this._poses.get(id);
    if (!b?.length) return null;
    const current = this._time(), time = current - this._lag;
    let i = b.length-1;
    while (i > 0 && b[i].at > time) i--;
    const a = b[i], end = b[i+1];
    if (!end) {
      // Brief prediction hides an occasional late update. Freeze on long stalls.
      return project(copyPose(a.s),current-a.at-16);
    }
    const t = Math.max(0,(time-a.at)/(end.at-a.at));
    const result = copyPose(t<0.5?a.s:end.s);
    if (!!a.s.crash !== !!end.s.crash || !!a.s.launched !== !!end.s.launched) return result;
    interpolate(result,a.s,end.s,lerpKeys,t);
    if (result.foot) interpolate(result.foot,a.s.foot,end.s.foot,walker,t);
    return project(result,current-Math.max(time,a.at)-16);
  }
  _post(data) {
    if (this.status !== 'online' || this._ws?.readyState !== 1) return false;
    this._ws.send(JSON.stringify({...data,round:this.room.round}));
    return true;
  }
  setup(track,mode) { return this._post({type:'setup',track,mode}); }
  start() { return this._post({type:'start'}); }
  lobby() { return this._post({type:'lobby'}); }
  send(s) {
    const at = now();
    if (this.status !== 'online' || this.room.phase !== 'playing' || at-this._lastSend < 62 ||
      this._ws?.bufferedAmount > 4096) return;
    if (this._post({type:'rider',sample:Math.round(this._time()),s:packState(s),brake:s.braking?Math.round(s.braking*100):undefined})) this._lastSend = at;
  }
  mine({x,y,z}) { return this._post({type:'mine',x,y,z}); }
  hit(id,target) {
    if (now() - (this._hits.get(id) ?? -Infinity) < 400) return false;
    if (!this._post({type:'hit',id,target})) return false;
    this._hits.set(id,now());
    return true;
  }
}

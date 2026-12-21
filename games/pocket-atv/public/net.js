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
  return data;
}
export function readState(data) {
  if (!Array.isArray(data) || (data.length !== core.length+1 && data.length !== core.length+rag.length+1 && data.length !== keys.length+1)
    || !data.every(Number.isFinite) || !Number.isInteger(data[0]) || tricks[data[0]] === undefined) return null;
  const state = {trick:tricks[data[0]]};
  for (let i = 1; i < data.length; i++) state[keys[i-1]] = data[i];
  state.crossUp = state.air && !state.trick ? state.steer : 0;
  return state;
}

const now = () => performance.now();
const cleanCode = code => String(code || '').trim().toUpperCase();
// Keep a short interpolation buffer to absorb uneven packet spacing, then
// project the smoothed pose forward. Using the buffered pose directly would
// put another quad several metres behind its real position at race speed.
function project(s,ms) {
  if (s.crash || ms<=0) return s;
  const dt=Math.min(.16,ms/1000);
  s.x+=s.vx*dt;
  s.y+=s.vy*dt;
  s.z+=s.vz*dt;
  return s;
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
    for (const [id,at,pose,next,lap,rank,finish,score,braking=0] of rows) {
      const rider = this.room.players.find(x => x.id === id);
      if (!rider) continue;
      Object.assign(rider,{next,lap,rank,finish,score});
      if (!pose || id === this.id || !rider.online) continue;
      let buffer = this._poses.get(id);
      if (!buffer) this._poses.set(id,buffer=[]);
      const last = buffer[buffer.length - 1];
      if (last && last.at >= at) continue;
      const s = readState(pose);
      if (!s) continue;
      s.braking=braking/100;
      // Never interpolate across a reset or connection gap.
      if (last && (at - last.at > 500 || Math.hypot(last.s.x-s.x,last.s.z-s.z)>16)) buffer.length=0;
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
      return project({...a.s},current-a.at-16);
    }
    const t = Math.max(0,(time-a.at)/(end.at-a.at));
    const result = {...(t<0.5?a.s:end.s)};
    if (!!a.s.crash !== !!end.s.crash || !!a.s.launched !== !!end.s.launched) return result;
    for (const k of lerpKeys) {
      if (a.s[k] === undefined || end.s[k] === undefined) continue;
      let d = end.s[k]-a.s[k];
      if (angles.has(k)) d = Math.atan2(Math.sin(d),Math.cos(d));
      result[k] = a.s[k] + d*t;
    }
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
  hit(id) {
    if (now() - (this._hits.get(id) ?? -Infinity) < 400) return false;
    if (!this._post({type:'hit',id})) return false;
    this._hits.set(id,now());
    return true;
  }
}

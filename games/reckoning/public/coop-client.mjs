import { PROTOCOL, INPUT_HZ, ONE_SHOT_ACTIONS, cleanInput, EMPTY_INPUT, normalizeRoomCode, validRoomCode } from './coop-protocol.mjs';
import { SnapshotDeltaDecoder } from './snapshot-delta.mjs';
import { coopServerURL } from './network-config.mjs';

// Adapted from CHALK @ bd9645a and Farwake @ 756fee9ba7456b028fda0dc714829edf33a713ed:
// authenticated room recovery, bounded input coalescing and lossless snapshot recovery.
// The transport never simulates a battle or touches the DOM. coop-engine owns prediction.
export const COOP_SESSION_KEY = 'dfe-reckoning-coop-v1';
const ACTOR_IDS = new Set(['leader', 'squad-0', 'squad-1']);
const ROOM_STATUSES = new Set(['lobby', 'playing', 'won', 'lost']);
const INPUT_INTERVAL_MS = 1000 / INPUT_HZ;
const INPUT_STALE_MS = 250;
const EDGE_LIFETIME_MS = 350;
const MAX_INCOMING_BYTES = 4 * 1024 * 1024;
const noop = () => {};
const monotonicNow = () => globalThis.performance?.now?.() ?? Date.now();
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = value => structuredClone(value);
const defaultStorage = () => { try { return globalThis.sessionStorage; } catch { return undefined; } };
const defaultTimers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms), clearTimeout: id => globalThis.clearTimeout(id),
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms), clearInterval: id => globalThis.clearInterval(id),
};
const safeName = name => String(name ?? 'Player').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 24) || 'Player';

function validSession(value) {
  return object(value) && validRoomCode(value.code) && typeof value.playerId === 'string' && value.playerId.length > 0 && value.playerId.length <= 120 &&
    typeof value.token === 'string' && value.token.length >= 16 && value.token.length <= 512;
}
function sessionValue(value) {
  return validSession(value) ? { code: normalizeRoomCode(value.code), playerId: value.playerId, token: value.token } : null;
}
function storedSessions(storage) {
  try {
    const raw = storage?.getItem(COOP_SESSION_KEY);
    if (!raw || raw.length > 16384) return { activeCode: null, sessions: {} };
    const value = JSON.parse(raw);
    // Accept the original flat CHALK-style shape for early test/development sessions.
    if (validSession(value)) { const session = sessionValue(value); return { activeCode: session.code, sessions: { [session.code]: session } }; }
    if (!object(value) || !object(value.sessions)) return { activeCode: null, sessions: {} };
    const sessions = {};
    for (const candidate of Object.values(value.sessions).slice(-8)) {
      const session = sessionValue(candidate);
      if (session) sessions[session.code] = session;
    }
    return { activeCode: validRoomCode(value.activeCode) ? normalizeRoomCode(value.activeCode) : null, sessions };
  } catch { return { activeCode: null, sessions: {} }; }
}

/** Credentials stay in this tab's session storage, never in an invitation URL. */
export function readCoopSession(storage = defaultStorage(), code) {
  const saved = storedSessions(storage);
  const key = code === undefined ? saved.activeCode : normalizeRoomCode(code);
  return key && saved.sessions[key] ? { ...saved.sessions[key] } : null;
}

export function socketURL(value = coopServerURL()) {
  const url = new URL(value || coopServerURL(), globalThis.location?.href || 'http://localhost:3000');
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol) || url.username || url.password) throw new Error('The squad server address is invalid.');
  url.protocol = ['https:', 'wss:'].includes(url.protocol) ? 'wss:' : 'ws:';
  if (!url.pathname || url.pathname === '/') url.pathname = '/ws';
  url.hash = ''; url.search = '';
  return url.href;
}

function validRoom(room) {
  if (!object(room) || !validRoomCode(room.code) || !ROOM_STATUSES.has(room.status) || !Number.isSafeInteger(room.epoch) || room.epoch < 0 ||
    typeof room.hostId !== 'string' || !Array.isArray(room.players) || room.players.length > 3 || !room.players.length) return false;
  const ids = new Set(), actors = new Set();
  for (const player of room.players) {
    if (!object(player) || typeof player.id !== 'string' || !player.id || ids.has(player.id) || !ACTOR_IDS.has(player.actorId) || actors.has(player.actorId)) return false;
    ids.add(player.id); actors.add(player.actorId);
  }
  return true;
}

/** Three-player battle transport. Room and snapshot callbacks contain no reconnect token. */
export class CoopClient {
  constructor({ url = coopServerURL(), onConnection = noop, onRoom = noop, onSnapshot = noop, onEvents = noop,
    onResult = noop, onError = noop, onState = noop, onStatus = noop,
    WebSocketImpl = globalThis.WebSocket, storage = defaultStorage(), now = monotonicNow, wallNow = () => Date.now(),
    timers = defaultTimers, autoReconnect = true, autoTimers = true, connectTimeoutMs = 65000, commandTimeoutMs = 15000 } = {}) {
    this.url = socketURL(url); this.WebSocketImpl = WebSocketImpl; this.storage = storage; this.now = now; this.wallNow = wallNow;
    this.timers = timers; this.autoReconnect = autoReconnect; this.autoTimers = autoTimers;
    this.connectTimeoutMs = connectTimeoutMs; this.commandTimeoutMs = commandTimeoutMs;
    this.onConnection = onConnection; this.onRoom = onRoom; this.onSnapshot = onSnapshot; this.onEvents = onEvents;
    this.onResult = onResult; this.onError = onError; this.onState = onState; this.onStatus = onStatus;
    this.connected = false; this.socket = null; this.decoder = new SnapshotDeltaDecoder();
    this._session = readCoopSession(storage); this._room = null; this._roomSignature = ''; this._snapshotPacket = null;
    this._generation = 0; this._commandSequence = 0; this._sequence = 0; this._pending = new Map();
    this._connecting = false; this._manualClose = false; this._reconnecting = false; this._reconnectAttempt = 0;
    this._status = 'idle'; this._cancelConnect = null; this._resyncRequested = false;
    this._receivedAt = null; this._lastMessageAt = 0; this._lastPingAt = -Infinity; this._rtt = 0;
    this._latestTick = -1; this._latestEpoch = -1; this._eventCursors = new Map(); this._needsEventBaseline = true;
    this.skippedInputs = 0; this._resetInput();
  }
  get room() { return this._room; }
  get session() { return this._session ? { ...this._session } : null; }
  get savedSession() { return this.session; }
  get active() { return !!this._session || this._connecting; }
  get status() { return this._status; }
  get isHost() { return !!this._session && this._room?.hostId === this._session.playerId; }
  get localPlayer() { return this._room?.players.find(player => player.id === this._session?.playerId) || null; }
  get actorId() { return this.localPlayer?.actorId ?? null; }
  get role() { return this.localPlayer?.role ?? (this.actorId === 'leader' ? 'leader' : 'member'); }
  get snapshot() { return this._snapshotPacket; }
  get latency() {
    return { rtt: this._rtt, snapshotAgeMs: this._receivedAt === null ? 0 : Math.max(0, this.now() - this._receivedAt),
      skippedInputs: this.skippedInputs, bufferedBytes: this.socket?.bufferedAmount || 0 };
  }

  async createRoom({ name = 'Player', battleId, difficulty = 'standard' } = {}) {
    this._abandon();
    return this._open({ type: 'create', protocol: PROTOCOL, name: safeName(name), ...(battleId ? { battleId } : {}), difficulty });
  }
  async joinRoom({ code, name = 'Player' } = {}) {
    code = normalizeRoomCode(code);
    if (!validRoomCode(code)) throw this._report('Enter the six-character squad code your friend shared.');
    this._abandon();
    return this._open({ type: 'join', protocol: PROTOCOL, code, name: safeName(name) });
  }
  async resume(code) {
    const normalized = code === undefined ? this._session?.code : normalizeRoomCode(code);
    const session = this._session?.code === normalized ? this._session : readCoopSession(this.storage, normalized);
    if (!session) {
      if (code !== undefined) throw this._report('This tab no longer has that reconnect session. Join with the room code again.');
      return false;
    }
    if (this._session?.code !== session.code && (this.connected || this._connecting)) this._abandon();
    this._session = { ...session };
    return this._open({ type: 'resume', protocol: PROTOCOL, ...session });
  }
  create(options) { return this.createRoom(options); }
  join(options) { return this.joinRoom(options); }

  _saveSession(session) {
    const saved = storedSessions(this.storage), previousCode = this._session?.code;
    this._session = session ? sessionValue(session) : null;
    if (this._session) {
      saved.sessions[this._session.code] = { ...this._session }; saved.activeCode = this._session.code;
      const codes = Object.keys(saved.sessions);
      for (const code of codes.slice(0, Math.max(0, codes.length - 8))) if (code !== saved.activeCode) delete saved.sessions[code];
    } else {
      if (previousCode) delete saved.sessions[previousCode];
      if (saved.activeCode === previousCode) saved.activeCode = null;
    }
    try {
      if (Object.keys(saved.sessions).length) this.storage?.setItem(COOP_SESSION_KEY, JSON.stringify(saved));
      else this.storage?.removeItem(COOP_SESSION_KEY);
    } catch { /* An in-memory reconnect still works when Safari storage is unavailable. */ }
  }
  _connection(status, message = '') {
    this._status = status;
    const detail = { status, message, attempt: this._reconnectAttempt, rtt: this._rtt };
    this.onConnection(detail); this.onStatus({ ...detail, state: status, reason: message });
  }
  _report(reason) { const error = reason instanceof Error ? reason : new Error(String(reason)); this.onError(error); return error; }
  _updateRoom(room) {
    if (!room) { const hadRoom = this._room !== null; this._room = null; this._roomSignature = ''; if (hadRoom) this.onRoom(null); return; }
    const previousActor = this.actorId, previousEpoch = this._room?.epoch, previousStatus = this._room?.status;
    const signature = JSON.stringify(room);
    this._room = clone(room);
    if (previousEpoch !== undefined && (previousEpoch !== room.epoch || previousActor !== this.actorId || previousStatus !== room.status)) this.clearInput();
    if (signature !== this._roomSignature) { this._roomSignature = signature; this.onRoom(this._room); }
  }

  _open(request) {
    if (!this.WebSocketImpl) return Promise.reject(this._report('Online co-op is unavailable in this browser.'));
    this._cancelConnect?.(new Error('The previous squad connection was cancelled.'));
    this._rejectCommands('The squad connection changed before the command was confirmed.');
    this.timers.clearTimeout(this._reconnectTimer); this._stopTimers();
    const previous = this.socket, generation = ++this._generation;
    this._manualClose = false; this._connecting = true; this.connected = false;
    this.decoder.reset(); this._resyncRequested = false; this._resetInput(); this._needsEventBaseline = true;
    try { previous?.close(1000, 'Opening squad connection'); } catch {}
    this._connection(this._reconnecting ? 'reconnecting' : 'connecting', this._reconnecting ? 'Rejoining your squad…' : 'Connecting to the squad server…');
    return new Promise((resolve, reject) => {
      let settled = false, joined = false, timeout, socket;
      const settle = (error, room) => {
        if (settled) return; settled = true; this.timers.clearTimeout(timeout);
        if (generation === this._generation) this._cancelConnect = null;
        error ? reject(error) : resolve(room);
      };
      try { socket = new this.WebSocketImpl(this.url); this.socket = socket; }
      catch (error) {
        this._connecting = false; this._connection('error', 'Could not reach the squad server.');
        settle(this._report(error)); if (this._reconnecting && this.autoReconnect) this._scheduleReconnect(); return;
      }
      this._cancelConnect = error => settle(error);
      timeout = this.timers.setTimeout(() => {
        if (generation !== this._generation || joined) return;
        const error = this._report('The squad server has not answered yet. Try connecting again in a moment.');
        settle(error); this._connecting = false; this._connection('error', error.message);
        try { socket.close(4000, 'Connection timed out'); } catch {}
      }, this.connectTimeoutMs);
      socket.addEventListener('open', () => {
        if (generation !== this._generation) return;
        if (!this._send(request)) { settle(this._report('Could not send the squad connection request.')); try { socket.close(4000, 'Request failed'); } catch {} }
      });
      socket.addEventListener('message', event => {
        if (generation !== this._generation || typeof event.data !== 'string' || event.data.length > MAX_INCOMING_BYTES) return;
        let packet; try { packet = JSON.parse(event.data); } catch { return; }
        if (!object(packet) || typeof packet.type !== 'string') return;
        this._lastMessageAt = this.now();
        if (packet.type === 'joined') {
          const session = sessionValue(packet.session);
          if (joined || !session || !validRoom(packet.room) || packet.room.code !== session.code ||
            !packet.room.players.some(player => player.id === session.playerId) || (request.code && request.code !== session.code)) {
            const error = this._report('The squad server returned an invalid room.'); this._manualClose = true;
            this._connecting = false; settle(error); this._connection('error', error.message); try { socket.close(4002, 'Invalid room'); } catch {} return;
          }
          joined = true; this.connected = true; this._connecting = false; this._reconnecting = false; this._reconnectAttempt = 0;
          this._saveSession(session); this._resetInput(); this._sequence = 0; this._latestTick = -1; this._latestEpoch = packet.room.epoch;
          this._updateRoom(packet.room); this._startTimers(); this._connection('connected', 'Squad connected.'); settle(null, this._room);
        } else if (packet.type === 'snapshot' && joined) this._receiveSnapshot(packet);
        else if (packet.type === 'room' && joined && validRoom(packet.room) && packet.room.code === this._session?.code && packet.room.epoch >= (this._room?.epoch ?? 0)) this._updateRoom(packet.room);
        else if (packet.type === 'result' && joined) this._receiveResult(packet);
        else if (packet.type === 'pong' && joined && Number.isFinite(packet.sentAt)) this._rtt = Math.max(0, Math.min(30000, this.wallNow() - packet.sentAt));
        else if (['closed', 'replaced', 'left'].includes(packet.type)) {
          const reason = typeof packet.reason === 'string' ? packet.reason : 'The squad session ended.';
          this._manualClose = true; this.connected = false; this._connecting = false; this._stopTimers(); this._resetInput();
          this._rejectCommands(reason); this._saveSession(null); this._updateRoom(null); this._connection('closed', reason);
          if (!joined) settle(new Error(reason)); try { socket.close(1000, 'Squad session ended'); } catch {}
        } else if (packet.type === 'error') {
          const error = this._report(typeof packet.reason === 'string' ? packet.reason : 'The squad server could not accept that request.');
          if (!joined) {
            this._manualClose = true; this._connecting = false;
            if (request.type === 'resume') this._saveSession(null);
            this._updateRoom(null); this._connection('error', error.message); settle(error); try { socket.close(1000, 'Request rejected'); } catch {}
          }
        }
      });
      socket.addEventListener('error', () => {
        if (generation !== this._generation || joined) return;
        settle(new Error('Could not reach the squad server.'));
        // A browser emits close after error. Recovery is scheduled exactly once there.
      });
      socket.addEventListener('close', event => {
        if (generation !== this._generation) return;
        this.timers.clearTimeout(timeout); this.connected = false; this._connecting = false; this._stopTimers(); this._resetInput();
        this._rejectCommands('Connection lost before the server confirmed this command.');
        if (!joined) settle(new Error(event.reason || 'The squad connection closed.'));
        if (this._manualClose) return;
        if ([4001, 4004, 4009].includes(event.code)) {
          this._saveSession(null); this._updateRoom(null); this._connection('error', event.reason || 'The squad session is no longer available.'); return;
        }
        if (this._session && this.autoReconnect) {
          this._reconnecting = true; this._connection('reconnecting', 'Connection interrupted. AI covers your soldier while you reconnect.'); this._scheduleReconnect();
        } else this._connection('error', event.reason || 'Could not connect to the squad server.');
      });
    });
  }
  _scheduleReconnect() {
    this.timers.clearTimeout(this._reconnectTimer);
    const delay = Math.min(8000, 500 * 2 ** Math.min(8, this._reconnectAttempt++));
    this._reconnectTimer = this.timers.setTimeout(() => {
      if (!this._manualClose && this._session) this.resume().catch(noop);
    }, delay);
  }
  _startTimers() {
    this._stopTimers(); if (!this.autoTimers) return;
    this._inputTimer = this.timers.setInterval(() => this.update(), INPUT_INTERVAL_MS);
    this._heartbeatTimer = this.timers.setInterval(() => this._heartbeat(), 2500);
  }
  _stopTimers() { this.timers.clearInterval(this._inputTimer); this.timers.clearInterval(this._heartbeatTimer); }
  _heartbeat() {
    if (!this.connected) return;
    const now = this.now();
    if (now - this._lastMessageAt > 10000) { try { this.socket?.close(4000, 'Connection stalled'); } catch {} return; }
    if (now - this._lastPingAt < 2400 || (this.socket?.bufferedAmount || 0) > 0) return;
    this._lastPingAt = now; this._send({ type: 'ping', sentAt: this.wallNow() });
  }
  _send(packet) {
    if (this.socket?.readyState !== 1) return false;
    try { this.socket.send(JSON.stringify(packet)); return true; } catch { return false; }
  }

  /** Sample current controls every render frame; transport sends only the newest sample. */
  sendInput(controls = {}) {
    if (!object(controls) || !Object.keys(controls).length) { this.clearInput(); return; }
    const input = cleanInput(controls), now = this.now();
    this._passiveCrouch = false;
    for (const action of ONE_SHOT_ACTIONS) {
      if (input[action] && !this._buttons[action]) this._edges[action] = now;
      this._buttons[action] = !!input[action];
    }
    this._input = input; this._lastInputAt = now;
  }
  input(controls) { this.sendInput(controls); }
  updateInputs(controls) { this.sendInput(controls); }
  update(_delta = 0, controls) {
    if (controls !== undefined) this.sendInput(controls);
    const sent = this._sendInput();
    if (!this.autoTimers) this._heartbeat();
    return sent;
  }
  tick(_now, controls) { return this.update(0, controls); }
  clearInput({ preserveCrouch = false } = {}) {
    // Menus may retain only posture. Fresh controls or any ordinary lifecycle
    // reset leave this passive state; no movement or action is kept alive.
    const crouch = preserveCrouch === true && this._input.crouch === true;
    this._passiveCrouch = crouch; this._cancelCrouch = crouch;
    this._input = { ...EMPTY_INPUT, crouch }; this._edges = {}; this._buttons = {}; this._lastInputAt = this.now();
    this._cancelActionsPending = true;
    if (this.connected) this._sendInput(true);
  }
  cancelActions() { this.clearInput(); }
  _resetInput() {
    this._input = { ...EMPTY_INPUT }; this._edges = {}; this._buttons = {}; this._lastInputAt = -Infinity;
    this._lastInputSentAt = -Infinity; this._cancelActionsPending = false;
    this._passiveCrouch = false; this._cancelCrouch = false;
  }
  _sendInput(forceNeutral = false) {
    if (forceNeutral) this._cancelActionsPending = true;
    if (!this.connected || this._room?.status !== 'playing') return false;
    const now = this.now();
    if (!forceNeutral && now - this._lastInputSentAt < INPUT_INTERVAL_MS - .1) return false;
    if ((this.socket?.bufferedAmount || 0) > 0) { this.skippedInputs++; return false; }
    const stale = now - this._lastInputAt > INPUT_STALE_MS, cancelActions = this._cancelActionsPending || stale || this._passiveCrouch;
    const input = cancelActions ? { ...EMPTY_INPUT, crouch: this._cancelActionsPending ? this._cancelCrouch : this._passiveCrouch } : { ...this._input };
    for (const action of ONE_SHOT_ACTIONS) input[action] = !cancelActions && Number.isFinite(this._edges[action]) && now - this._edges[action] < EDGE_LIFETIME_MS;
    const frame = { type: 'input', seq: this._sequence + 1, epoch: this._room.epoch, input, ...(cancelActions ? { cancelActions: true } : {}) };
    if (!this._send(frame)) return false;
    this._sequence = frame.seq; this._lastInputSentAt = now; this._cancelActionsPending = false; this._cancelCrouch = false;
    // Cancellation must arrive before a newly pressed action after a menu closes.
    if (!cancelActions || stale) this._edges = {};
    return true;
  }

  _receiveSnapshot(wire) {
    let packet;
    try { packet = this.decoder.decode(wire); } catch { packet = null; }
    if (!packet || !validRoom(packet.room) || packet.room.code !== this._session?.code || !object(packet.init) ||
      packet.init.epoch !== packet.room.epoch || !object(packet.init.spec) || !object(packet.state) ||
      (packet.init.roundId !== undefined && (!Number.isSafeInteger(packet.init.roundId) || packet.init.roundId < 1)) ||
      !Number.isSafeInteger(packet.tick) || packet.tick < 0 || !ACTOR_IDS.has(packet.actorId) || packet.selfId !== this._session?.playerId) {
      this.decoder.reset();
      if (!this._resyncRequested) { this._resyncRequested = true; this._send({ type: 'resync' }); }
      return;
    }
    const epoch = packet.init.epoch;
    if (epoch < this._latestEpoch || epoch === this._latestEpoch && packet.tick < this._latestTick) return;
    const own = packet.room.players.find(player => player.id === this._session?.playerId);
    if (!own || own.actorId !== packet.actorId) return;
    this._resyncRequested = false; this._latestEpoch = epoch; this._latestTick = packet.tick;
    this._receivedAt = this.now(); this._snapshotPacket = packet;
    if (Number.isSafeInteger(packet.ack) && packet.ack >= 0) this._sequence = Math.max(this._sequence, packet.ack);
    this._updateRoom(packet.room);
    // Callback mutation cannot corrupt SnapshotDeltaDecoder's separate wire baseline.
    this.onSnapshot(packet); this.onState(packet.state);
    const events = this._newEvents(packet);
    if (events.length) this.onEvents(events);
  }
  _newEvents(packet) {
    const code = packet.room.code, cursor = this._eventCursors.get(code) ?? -1;
    let next = cursor; const fresh = [], seen = new Set();
    for (const event of Array.isArray(packet.events) ? packet.events.slice(0, 512) : []) {
      if (!object(event) || !Number.isSafeInteger(event.id) || event.id < 0) continue;
      next = Math.max(next, event.id);
      if (this._needsEventBaseline || event.id <= cursor || seen.has(event.id) || !['sound', 'event', 'complete'].includes(event.type)) continue;
      seen.add(event.id);
      fresh.push({ ...clone(event), ...(event.type === 'sound' ? { kind: event.kind || event.name } : {}) });
    }
    this._needsEventBaseline = false; this._eventCursors.set(code, next);
    if (this._eventCursors.size > 8) this._eventCursors.delete(this._eventCursors.keys().next().value);
    return fresh;
  }
  _receiveResult(packet) {
    if (typeof packet.id !== 'string' || typeof packet.ok !== 'boolean') return;
    const pending = this._pending.get(packet.id);
    if (!pending) return;
    this._pending.delete(packet.id); this.timers.clearTimeout(pending.timer);
    if (packet.ok) pending.resolve(packet);
    else pending.reject(this._report(typeof packet.reason === 'string' ? packet.reason : 'The squad could not accept that command.'));
    this.onResult(packet);
  }
  _command(type, args = {}) {
    if (!this.connected || !this._room) return Promise.reject(this._report('Reconnect to your squad before issuing a command.'));
    if (this._pending.size >= 16 || (this.socket?.bufferedAmount || 0) > 16384) return Promise.reject(this._report('The connection is busy. Wait a moment before trying that command.'));
    const id = `${this._generation}-${++this._commandSequence}`;
    return new Promise((resolve, reject) => {
      const timer = this.timers.setTimeout(() => {
        this._pending.delete(id); reject(this._report('The server has not confirmed this command. Check the squad connection before trying again.'));
      }, this.commandTimeoutMs);
      this._pending.set(id, { resolve, reject, timer });
      if (!this._send({ type, id, epoch: this._room.epoch, ...args })) {
        this.timers.clearTimeout(timer); this._pending.delete(id); reject(this._report('The squad connection was interrupted.'));
      }
    });
  }
  setReady(ready = true) { return this._command('ready', { ready: ready === true }); }
  selectBattle(battleId, difficulty) {
    return this._command('configure', { battleId, ...(difficulty ? { difficulty } : {}) });
  }
  configure({ battleId, difficulty } = {}) { return this._command('configure', { ...(battleId ? { battleId } : {}), ...(difficulty ? { difficulty } : {}) }); }
  startBattle() { this.clearInput(); return this._command('start'); }
  restartBattle() { this.clearInput(); return this._command('restart'); }
  returnToLobby() { this.clearInput(); return this._command('return_lobby'); }
  order(type, point) {
    if (!['move', 'follow', 'hold', 'assist'].includes(type)) return Promise.reject(this._report('Choose a valid squad order.'));
    if (point !== undefined && (!object(point) || !Number.isFinite(point.x) || !Number.isFinite(point.y))) return Promise.reject(this._report('Choose a valid point on the battlefield.'));
    return this._command('order', { order: type, ...(point ? { point: { x: point.x, y: point.y } } : {}) });
  }
  selectActor(actorId) {
    if (!ACTOR_IDS.has(actorId)) return Promise.reject(this._report('Choose one of the three soldiers in your squad.'));
    this.clearInput(); return this._command('select_soldier', { actorId });
  }
  start() { return this.startBattle(); }
  restart() { return this.restartBattle(); }
  selectSoldier(actorId) { return this.selectActor(actorId); }
  _rejectCommands(reason) {
    for (const pending of this._pending.values()) { this.timers.clearTimeout(pending.timer); pending.reject(new Error(reason)); }
    this._pending.clear();
  }
  _abandon() {
    this._cancelConnect?.(new Error('You left the squad before connecting.')); this._cancelConnect = null;
    this._manualClose = true; this.timers.clearTimeout(this._reconnectTimer); this._stopTimers();
    if (this.connected) { this.clearInput(); this._send({ type: 'leave' }); }
    this.connected = false; this._connecting = false; ++this._generation;
    try { this.socket?.close(1000, 'Left squad'); } catch {}
    this.socket = null; this._saveSession(null); this._rejectCommands('You left the squad.'); this._resetInput();
    this.decoder.reset(); this._snapshotPacket = null; this._receivedAt = null; this._latestTick = -1; this._latestEpoch = -1;
    this._resyncRequested = false; this._needsEventBaseline = true; this._eventCursors.clear();
    this._updateRoom(null); this._reconnecting = false; this._reconnectAttempt = 0;
  }
  leave() { this._abandon(); this._connection('idle'); }
  destroy() { this.leave(); }
}

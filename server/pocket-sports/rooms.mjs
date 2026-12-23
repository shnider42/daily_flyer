import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { Match, ENGINE_VERSION } from "../../daily_flyer/themes/pocket_sports_assets/core/engine.js";

import { encodeHockeyFrame, hockeyBaseline } from "../../daily_flyer/themes/pocket_sports_assets/core/hockey-wire.js";

export const PROTOCOL = 1;
export const INPUT_TTL = 350;
export const CONNECTION_TTL = 3000;
export const RECONNECT_TTL = 60000;
const ACTIONS = new Set([
  "hockey-pass", "hockey-shot", "hockey-dump", "hockey-saucer",
  "hockey-poke", "hockey-hit", "switch",
  "hockey-lines-f", "hockey-lines-d", "hockey-forecheck", "hockey-breakout",
  "hockey-toe", "hockey-lacrosse", "hockey-legs", "hockey-reverse",
  "hockey-deke", "hockey-lift", "hockey-pin", "hockey-hip", "hockey-block", "hockey-vision",
  "hockey-icon-a", "hockey-icon-b", "hockey-icon-x", "hockey-icon-y",
]);
const teamCatalogues = new Map(["hockey", "soccer"].map(sport => {
  const catalogue = JSON.parse(readFileSync(new URL(`../../daily_flyer/themes/pocket_sports_assets/data/teams-${sport}.json`, import.meta.url), "utf8"));
  return [sport, new Map(catalogue.teams.map(team => [team.id, team]))];
}));
const SOCCER_ACTIONS = new Set(["pass", "ground", "shoot", "lob", "through", "slide", "switch"]);
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const tokenMatches = (a, b) => {
  if (typeof b !== "string") return false;
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};
const cleanName = (value, fallback = "Skater") => (typeof value === "string" ? value : fallback).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 24) || fallback;
const neutral = () => ({ x: 0, y: 0, sprint: false, shotHeld: false, dumpHeld: false, fightHeld: false });
export function safeInput(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) value = {};
  const x = clamp(finite(value.x), -1, 1), y = clamp(finite(value.y), -1, 1);
  const n = Math.max(1, Math.hypot(x, y));
  return { x: x / n, y: y / n, sprint: value.sprint === true,
    shotHeld: value.shotHeld === true, dumpHeld: value.dumpHeld === true,
    fightHeld: value.fightHeld === true };
}
const soccerNeutral = () => ({ x: 0, y: 0, sprint: false, shotHeld: false, contain: false, keeperRush: false });
export function safeSoccerInput(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) value = {};
  const { x, y, sprint, shotHeld } = safeInput(value);
  return { x, y, sprint, shotHeld, contain: value.contain === true, keeperRush: value.keeperRush === true };
}
export class RoomError extends Error {
  constructor(message, status = 400, code = "INVALID_REQUEST") {
    super(message); this.status = status; this.code = code;
  }
}

// One authority owns all clocks, movement, puck contact, penalties and scoring.
// Clients submit bounded inputs, never player positions or scores.
export class HockeyRooms {
  constructor({ now = () => Date.now(), maxRooms = 8, matchClass = Match, sport = "hockey" } = {}) {
    if (!teamCatalogues.has(sport)) throw new RoomError("Unknown sport.");
    this.sport = sport;
    this.teamById = teamCatalogues.get(sport);
    this.maxPlayers = sport === "soccer" ? 2 : 12;
    this.neutral = sport === "soccer" ? soccerNeutral : neutral;
    this.safeInput = sport === "soccer" ? safeSoccerInput : safeInput;
    this.actions = sport === "soccer" ? SOCCER_ACTIONS : ACTIONS;
    this.now = now; this.maxRooms = maxRooms; this.Match = matchClass;
    this.rooms = new Map(); this.shuttingDown = false; this.replySequence = 0; this.pollHint = 0;
  }
  controlContext(game, actor) {
    return this.sport === "soccer" ? game.soccerControlContext(actor) : game.puckControlContext(actor);
  }
  newSeat(room, options = {}) {
    const seat = {
      id: randomBytes(6).toString("hex"), token: randomBytes(24).toString("base64url"),
      name: cleanName(options.name, this.sport === "soccer" ? "Player" : "Skater"), side: options.side === 1 ? 1 : 0,
      mode: this.sport === "hockey" && options.mode === "skater" ? "skater" : "team", playerId: null,
      ready: false, lastSeen: this.now(), disconnectedAt: null,
      seq: -1, appliedSeq: -1, actionSeq: -1, lastInput: 0,
      input: this.neutral(), commands: [], holds: {}, released: {},
      actionWindow: 0, actionCount: 0,
    };
    this.assignPlayer(room, seat, options.playerId);
    return seat;
  }
  assignPlayer(room, seat, requested) {
    if (seat.mode === "team" && room.players.some(p => p.id !== seat.id && p.side === seat.side && p.mode === "team"))
      throw new RoomError(this.sport === "soccer" ? "Each player controls a different team in online 1v1." : "That side already has a team controller. Choose Skater to play alongside them.", 409, "TEAM_CONTROLLER_TAKEN");
    const teammates = room.players.filter(p => p.id !== seat.id && p.side === seat.side);
    const switching = teammates.find(p => p.mode === "team");
    const reserved = new Set(teammates.map(p => p.playerId));
    const choices = room.lineups.filter(p => p.side === seat.side && (!p.keeper || seat.mode === "skater"));
    const open = choices.filter(p => !reserved.has(p.id));
    if (!open.length)
      throw new RoomError(this.sport === "soccer" ? "Choose the other side." :
        "No open position on this side. Pick a different side or lock the goalie.", 409, "SIDE_FULL");
    const candidate = choices.find(p => p.id === requested);
    if (seat.mode === "skater" && requested != null) {
      // A switching teammate does not own the opening center. Move their start
      // only after checking a non-goalie position is free; a lock is exclusive.
      if (!candidate || reserved.has(requested) && !(switching?.playerId === requested && open.some(p => !p.keeper)))
        throw new RoomError("That player is taken or belongs to the other side.", 409, "PLAYER_TAKEN");
      if (switching?.playerId === requested) switching.playerId = open.find(p => !p.keeper).id;
      seat.playerId = requested;
    } else {
      seat.playerId = open.find(p => p.id === seat.playerId)?.id ?? open.at(-1).id;
    }
  }
  create(options = {}) {
    this.prune();
    if (this.shuttingDown || this.rooms.size >= this.maxRooms)
      throw new RoomError(`All ${this.sport} rooms are busy. Try again shortly.`, 503, "ROOMS_BUSY");
    const homeTeamId = options.homeTeamId ?? options.home;
    const awayTeamId = options.awayTeamId ?? options.away;
    if (!this.teamById.has(homeTeamId) || !this.teamById.has(awayTeamId) || homeTeamId === awayTeamId)
      throw new RoomError(this.sport === "soccer" ? "Choose two different soccer teams." : "Choose two different NHL teams.");
    const config = { homeTeamId, awayTeamId,
      difficulty: ["casual", "club", "pro"].includes(options.difficulty) ? options.difficulty : "club",
      duration: [45, 90, 180].includes(Number(options.duration)) ? Number(options.duration) : 45 };
    const teams = [this.teamById.get(homeTeamId), this.teamById.get(awayTeamId)];
    const preview = new this.Match({ sport: this.sport, home: teams[0], away: teams[1] });
    let code;
    do { code = randomBytes(4).toString("hex").slice(0, 6).toUpperCase(); } while (this.rooms.has(code));
    const room = { code, config, teams, hostId: null, players: [], game: null,
      lineups: preview.players.map(({ id, side, slot, name, number, role, keeper }) => ({ id, side, slot, name, number, role, keeper })),
      status: "lobby", reason: this.sport === "soccer" ? "Share the code with a friend. Both players mark ready, then the host kicks off." : "Choose sides and control styles, then mark ready.",
      created: this.now(), lastActivity: this.now(), changed: this.now(), tick: 0,
      matchId: null, eventId: 0, events: [], seenEvents: new WeakSet() };
    const seat = this.newSeat(room, this.sport === "soccer" ? { ...options, side: 0, mode: "team" } : options);
    room.hostId = seat.id; room.players.push(seat); this.rooms.set(code, room);
    return this.reply(room, seat, true);
  }
  find(code) {
    const key = typeof code === "string" ? code.trim().toUpperCase() : "";
    const room = this.rooms.get(key);
    if (!room) throw new RoomError(`That ${this.sport} room has ended or does not exist. Ask for a new code.`, 404, "ROOM_ENDED");
    return room;
  }
  authenticate(room, token) {
    const seat = room.players.find(p => tokenMatches(p.token, token));
    if (!seat) throw new RoomError("This room needs the private reconnect pass from your own tab.", 403, "INVALID_TOKEN");
    if (seat.disconnectedAt != null && this.now() - seat.disconnectedAt > RECONNECT_TTL)
      throw new RoomError("Your reconnect window expired. Create a new room.", 410, "ROOM_ENDED");
    if (seat.disconnectedAt != null) this.setDetached(room, seat, false);
    seat.lastSeen = this.now(); seat.disconnectedAt = null; room.lastActivity = this.now();
    return seat;
  }
  join(code, options = {}) {
    const room = this.find(code);
    if (typeof options.token === "string") {
      const seat = this.authenticate(room, options.token);
      seat.input = this.neutral(); seat.commands = []; seat.holds = {}; seat.released = {};
      if (!room.largeRoom && room.game && room.status === "playing") this.pause(room, "A player reconnected. Everyone chooses Resume when ready.");
      return this.reply(room, seat, true);
    }
    if (room.status !== "lobby" || room.players.length >= this.maxPlayers)
      throw new RoomError(room.status === "lobby" ? (this.sport === "soccer" ? "This 1v1 room already has two players." : "All 12 positions are taken.") : "This match has already started. Use your reconnect pass or create another room.", 409);
    const side = this.sport === "soccer" ? (room.players.some(p => p.side === 0) ? 1 : 0)
      : options.side === 0 || options.side === 1 ? options.side
      : room.players.filter(p => p.side === 0).length <= room.players.filter(p => p.side === 1).length ? 0 : 1;
    const teammates = room.players.filter(p => p.side === side);
    const canSwitch = !teammates.some(p => p.mode === "team") &&
      room.lineups.some(p => p.side === side && !p.keeper && !teammates.some(t => t.playerId === p.id));
    const mode = this.sport === "soccer" ? "team" : options.mode ?? (canSwitch ? "team" : "skater");
    const seat = this.newSeat(room, { ...options, side, mode });
    room.players.push(seat);
    if (this.sport === "soccer") room.players.forEach(p => { p.ready = false; });
    return this.reply(room, seat, true);
  }
  configure(room, seat, options) {
    if (room.status !== "lobby") throw new RoomError("Choose your side and control style before the match starts.", 409);
    if (this.sport === "soccer" && ((options.side != null && options.side !== seat.side) ||
        (options.mode != null && options.mode !== "team") || options.playerId != null))
      throw new RoomError("Online 1v1 assigns one team to each player. Use Switch during play to change footballer.", 409, "FIXED_TEAM");
    const next = { ...seat, side: options.side === 0 || options.side === 1 ? options.side : seat.side,
      mode: ["team", "skater"].includes(options.mode) ? options.mode : seat.mode,
      name: options.name == null ? seat.name : cleanName(options.name, this.sport === "soccer" ? "Player" : "Skater") };
    this.assignPlayer(room, next, options.playerId);
    Object.assign(seat, { side: next.side, mode: next.mode, playerId: next.playerId, name: next.name, ready: false });
    if (this.sport === "soccer") room.players.forEach(p => { p.ready = false; });
  }
  start(room, seat) {
    if (seat.id !== room.hostId) throw new RoomError("The room creator starts the match.", 403);
    if (room.status !== "lobby" && room.status !== "finished") throw new RoomError("The match is already underway.", 409);
    if (room.players.length < 2) throw new RoomError("A friend needs to join before this private match starts.", 409);
    if (!room.players.every(p => p.ready && this.connected(p))) throw new RoomError("Every player must be connected and ready.", 409);
    const c = room.config;
    const game = new this.Match({ sport: this.sport, home: room.teams[0], away: room.teams[1],
      difficulty: c.difficulty, seconds: c.duration, seed: randomBytes(4).readUInt32LE(), controlMode: "touch", touchAssist: this.sport !== "soccer" });
    game.setControllers(room.players.map(p => ({ id: p.id, side: p.side, mode: p.mode, playerId: p.playerId })), null);
    if (game.controllers.length !== room.players.length || new Set(game.controllers.map(c => c.playerId)).size !== room.players.length)
      throw new RoomError("Check the selected positions and try again.", 409, "INVALID_LINEUP");
    room.largeRoom = this.sport === "hockey" && room.players.length > 2;
    room.game = game; room.status = "playing"; room.reason = ""; room.changed = this.now();
    room.tick = 0; room.matchId = randomBytes(8).toString("hex");
    room.eventId = 0; room.events = []; room.seenEvents = new WeakSet();
    for (const p of room.players) this.clearSeatInput(p);
  }
  clearSeatInput(seat) {
    seat.ready = false; seat.input = this.neutral(); seat.commands = [];
    seat.holds = {}; seat.released = {}; seat.lastInput = this.now();
  }
  pause(room, reason = "Match paused. Everyone chooses Resume when ready.") {
    if (!room.game || room.status !== "playing") return;
    room.status = "paused"; room.reason = reason; room.changed = this.now();
    room.players.forEach(p => this.clearSeatInput(p));
  }
  resume(room, seat) {
    if (room.status !== "paused") return;
    seat.ready = true;
    this.resumeIfReady(room);
  }
  resumeIfReady(room) {
    const required = room.largeRoom ? room.players.filter(p => p.disconnectedAt == null && !p.away) : room.players;
    if (required.length && required.every(p => p.ready && this.connected(p))) {
      room.status = "playing"; room.reason = ""; room.changed = this.now();
      room.players.forEach(p => this.clearSeatInput(p));
    }
  }
  setDetached(room, seat, detached) {
    this.clearSeatInput(seat);
    seat.away = detached;
    const controller = room.game?.controllers.find(c => c.id === seat.id);
    if (controller && room.largeRoom) controller.detached = detached;
  }
  removeSeat(room, seat) {
    room.players = room.players.filter(p => p !== seat);
    if (!room.players.length) { this.rooms.delete(room.code); return; }
    if (room.hostId === seat.id) room.hostId = room.players[0].id;
    if (room.game) room.game.controllers = room.game.controllers.filter(c => c.id !== seat.id);
    else if (this.sport === "soccer") room.players.forEach(p => { p.ready = false; });
    if (room.status === "paused") this.resumeIfReady(room);
  }
  connected(seat) { return this.now() - seat.lastSeen <= CONNECTION_TTL; }
  receiveInput(room, seat, message) {
    if (!Number.isSafeInteger(message.seq) || message.seq <= seat.seq) return;
    seat.seq = message.seq; seat.lastInput = this.now();
    const value = room.status === "playing" ? this.safeInput(message.input) : this.neutral();
    const actorId = room.game?.controllers?.find(p => p.id === seat.id)?.playerId;
    const actor = room.game?.players[actorId];
    const context = actor ? this.controlContext(room.game, actor) : null;
    for (const name of (this.sport === "soccer" ? ["shot"] : ["shot", "dump"])) {
      const held = value[`${name}Held`] && actor && (this.sport === "soccer" ? context !== null : room.game.canPlayPuck(actor));
      if (held && (!seat.holds[name] || seat.holds[name].context !== context))
        seat.holds[name] = { started: this.now(), actorId, context };
      else if (!held && seat.holds[name]) {
        const old = seat.holds[name];
        if (context === old.context) seat.released[name] = { seconds: (this.now() - old.started) / 1000, actorId: old.actorId, context, at: this.now() };
        else delete seat.released[name];
        delete seat.holds[name];
      }
    }
    seat.input = value;
  }
  receiveActions(room, seat, actions) {
    if (!Array.isArray(actions) || actions.length > 6 || room.status !== "playing") return;
    if (this.now() - seat.actionWindow > 1000) { seat.actionWindow = this.now(); seat.actionCount = 0; }
    for (const action of actions) {
      if (!action || !Number.isSafeInteger(action.seq) || action.seq <= seat.actionSeq) continue;
      seat.actionSeq = action.seq;
      if (!this.actions.has(action.name) || ++seat.actionCount > 18 || seat.commands.length >= 8) continue;
      const actorId = room.game.controllers.find(c => c.id === seat.id)?.playerId;
      const actor = room.game.players[actorId];
      const rosterIndex = actor?.rosterIndex;
      if (this.sport === "hockey" && ((action.actorId != null && action.actorId !== actorId) ||
          (action.rosterIndex != null && action.rosterIndex !== rosterIndex))) continue;
      const context = this.controlContext(room.game, actor);
      let heldSeconds = 0;
      const charge = action.name === "hockey-shot" || action.name === "shoot" ? "shot" : action.name === "hockey-dump" ? "dump" : null;
      if (charge) {
        const held = seat.holds[charge], released = seat.released[charge];
        if (context && held?.context === context) heldSeconds = (this.now() - held.started) / 1000;
        else if (context && released?.context === context && this.now() - released.at < 500) heldSeconds = released.seconds;
        delete seat.holds[charge]; delete seat.released[charge];
      }
      seat.commands.push({ name: action.name, actorId, rosterIndex, charge, context, input: this.safeInput(action.input || seat.input),
        power: this.sport === "soccer" && !charge ? 0.65 : clamp(heldSeconds / (charge === "dump" ? 1.4 : 0.85), charge === "dump" ? 0.08 : 0.22, 1),
        details: { heldSeconds: clamp(heldSeconds, 0, 4) } });
    }
  }
  request(message) {
    if (!message || typeof message !== "object" || Array.isArray(message)) throw new RoomError("Invalid room request.");
    if (message.op === "health") return { ok: true, protocol: PROTOCOL, engineVersion: ENGINE_VERSION,
      activeRooms: this.rooms.size, maxRooms: this.maxRooms, maxPlayers: this.maxPlayers, sport: this.sport, authority: "server" };
    if (message.protocol != null && message.protocol !== PROTOCOL) throw new RoomError("Refresh the game to use the current multiplayer version.", 409, "VERSION_MISMATCH");
    if (message.op === "create") return this.create(message);
    if (message.op === "join") return this.join(message.code, message);
    const room = this.find(message.code), seat = this.authenticate(room, message.token);
    if (message.op === "configure") this.configure(room, seat, message);
    else if (message.op === "ready") {
      if (room.status === "lobby" || room.status === "finished") seat.ready = message.ready !== false;
      else if (room.status === "paused") this.resume(room, seat);
    } else if (message.op === "start") this.start(room, seat);
    else if (message.op === "pause") this.pause(room);
    else if (message.op === "resume") this.resume(room, seat);
    else if (message.op === "leave") {
      if (room.game && !room.largeRoom) this.rooms.delete(room.code);
      else this.removeSeat(room, seat);
      return { ok: true, closed: true, reason: `You left the ${this.sport} room.` };
    } else if (message.op !== "poll") throw new RoomError("Unknown room action.");
    if (message.op === "poll") {
      if (room.largeRoom && !!seat.away !== (message.away === true)) {
        this.setDetached(room, seat, message.away === true);
        if (room.status === "paused") this.resumeIfReady(room);
      }
      // Discard delayed packets from pre-disconnect play. The next response
      // acknowledges a fresh clock without turning an old release into a shot.
      const stale = seat.away || this.sport === "hockey" && Number.isSafeInteger(message.tick) &&
        (message.matchId !== room.matchId || room.tick - message.tick > 42);
      this.receiveInput(room, seat, stale ? { seq: message.seq } : message);
      if (stale) {
        this.clearSeatInput(seat);
        if (Array.isArray(message.actions)) for (const action of message.actions.slice(0, 6))
          if (Number.isSafeInteger(action?.seq)) seat.actionSeq = Math.max(seat.actionSeq, action.seq);
      } else this.receiveActions(room, seat, message.actions);
    }
    return this.reply(room, seat, false, message);
  }
  collectEvents(room) {
    for (const event of room.game.events) if (!room.seenEvents.has(event)) {
      room.seenEvents.add(event); room.events.push({ ...event, networkId: ++room.eventId });
    }
    room.events = room.events.slice(-50);
  }
  step(dt) {
    for (const room of this.rooms.values()) {
      for (const p of room.players) if (!this.connected(p) && p.disconnectedAt == null) {
        p.disconnectedAt = this.now();
        this.setDetached(room, p, true);
        if (room.largeRoom) {
          if (room.status === "paused") this.resumeIfReady(room);
        } else if (room.status === "playing") this.pause(room, "A connection stalled. Places are held for 60 seconds; everyone chooses Resume after reconnecting.");
      }
      if (room.status !== "playing" || room.players.every(p => p.disconnectedAt != null || p.away)) continue;
      const inputs = {};
      for (const p of room.players) {
        if (this.now() - p.lastInput > INPUT_TTL) {
          p.input = this.neutral(); p.commands = []; p.holds = {}; p.released = {};
        }
        inputs[p.id] = p.input;
        for (const command of p.commands.splice(0)) {
          const actorId = room.game.controllers.find(c => c.id === p.id)?.playerId;
          const actor = room.game.players[actorId];
          if (this.sport === "hockey" && (actorId !== command.actorId || actor?.rosterIndex !== command.rosterIndex)) continue;
          if (command.charge && this.controlContext(room.game, actor) !== command.context) continue;
          room.game.controllerAction(p.id, command.name, command.input, command.power, command.details);
        }
      }
      room.game.step(dt, this.neutral(), inputs);
      room.tick++;
      for (const p of room.players) {
        p.appliedSeq = p.seq;
        const c = room.game.controllers.find(c => c.id === p.id);
        if (c) p.playerId = c.playerId;
      }
      this.collectEvents(room);
      if (room.game.phase === "finished") {
        room.status = "finished"; room.reason = this.sport === "soccer" ? "Full time. Both players mark ready for a rematch." : "Final. Leave this room to create another match.";
        room.changed = this.now(); room.players.forEach(p => this.clearSeatInput(p));
      }
    }
    this.prune();
  }
  prune() {
    const now = this.now();
    for (const room of this.rooms.values()) {
      if (room.largeRoom || (this.sport === "hockey" && room.status === "lobby" && room.players.length > 2)) {
        for (const p of room.players) {
          if (p.disconnectedAt != null && now - p.disconnectedAt > RECONNECT_TTL) this.removeSeat(room, p);
        }
      }
      if (now - room.created > 2 * 60 * 60 * 1000 ||
          room.status === "lobby" && now - room.lastActivity > 10 * 60 * 1000 ||
          room.status === "finished" && now - room.lastActivity > 3 * 60 * 1000 ||
          room.players.some(p => p.disconnectedAt != null && now - p.disconnectedAt > RECONNECT_TTL))
        this.rooms.delete(room.code);
    }
  }
  reply(room, seat, includeToken = false, message = {}) {
    const envelope = { ok: true, protocol: PROTOCOL, seatId: seat.id, matchId: room.matchId,
      ack: seat.appliedSeq, inputSeq: seat.seq, actionAck: seat.actionSeq, replySeq: ++this.replySequence,
      tick: room.tick, serverTime: this.now() };
    if (this.sport === "hockey" && this.pollHint > 0) envelope.pollHint = this.pollHint;
    if (this.sport === "hockey" && message.op === "poll" && message.matchId === room.matchId &&
        room.status === "playing" && message.baseline === hockeyBaseline(room.game)) {
      return { ...envelope, frame: encodeHockeyFrame(room.game, room.events, message.eventId) };
    }
    const roomData = { code: room.code, sport: this.sport, status: room.status, hostId: room.hostId, reason: room.reason,
      config: { ...room.config }, teams: room.teams, lineups: room.lineups, largeRoom: !!room.largeRoom,
      players: room.players.map(p => ({ id: p.id, name: p.name, side: p.side, mode: p.mode,
        playerId: p.playerId, ready: p.ready, connected: this.connected(p) && !p.away })) };
    const state = room.game ? JSON.parse(JSON.stringify(room.game)) : null;
    if (state) state.events = room.events;
    return { ...envelope, room: roomData, state, ...(includeToken ? { token: seat.token } : {}) };
  }
}

// Soccer uses the same bounded room lifecycle and private-seat protocol, with
// its own authority process, catalogue and exactly one team per player.
export class SoccerRooms extends HockeyRooms {
  constructor(options = {}) { super({ ...options, sport: "soccer" }); }
}

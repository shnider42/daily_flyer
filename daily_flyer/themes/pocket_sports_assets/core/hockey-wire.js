import { applyHockeyIdentity } from "../sports/hockey-lines.js";

// Full snapshots establish slot identities. The number of seats only decreases
// during play, and extra penalty substitutes only append to the player list.
// A changed shape refreshes the baseline. Regular line changes need just the
// roster index. No chain of incremental position deltas can drift.
export function hockeyBaseline(game) {
  return `ice1:${game.controllers.length}:${game.players.length}`;
}

const round = n => Math.round(n * 1000) / 1000;
const playerFields = [
  "x", "y", "vx", "vy", "fx", "fy", "stamina", "stun", "shift", "butterfly",
  "shotHold", "fightHold", "hitTime", "pokeTime", "shotPoseTime", "callFlash",
  "shotWindup", "freeze", "tackleCooldown", "fightCooldown", "callCooldown",
];
const identityFields = [
  "id", "side", "slot", "keeper", "role", "name", "number", "position", "hand",
  "speedRating", "physical", "defense", "overall", "ratings", "rosterIndex",
  "line", "replacementFor",
];
const skipped = new Set([
  ...playerFields, ...identityFields,
  // AI deliberation and charge validation remain private to the authority.
  "decision", "tackleTarget", "tackleReadyIn", "shotChargeContext",
  "shotChargeBlocked", "fightTriggered", "fightBlocked", "pendingShot",
]);
const packPlayer = p => {
  const row = playerFields.map(key => round(p[key] || 0));
  const flags = {};
  for (const key in p) if (!skipped.has(key)) flags[key] = p[key];
  row.push(flags, p.rosterIndex ?? null);
  return row;
};
const unpackPlayer = (game, row, i) => {
  const previous = game.players[i];
  const p = { ...row[playerFields.length] };
  for (const key of identityFields) if (key in previous) p[key] = previous[key];
  playerFields.forEach((key, i) => { p[key] = row[i]; });
  const index = row[playerFields.length + 1];
  if (index != null && previous.rosterIndex !== index) applyHockeyIdentity(game, p, index);
  return p;
};

export function encodeHockeyFrame(game, events, eventId) {
  const { rules, teams, random, difficulty, sport, autoplay, duration, difficultyName,
    controlMode, touchAssist, practice, cup, aimAssist, localControllerId, controlled,
    players, controllers, benches, events: ignored, ...state } = game;
  return {
    ...state,
    p: players.map(packPlayer),
    c: controllers.map(({ id, side, mode, energy, ...seat }) => ({
      ...seat, ...(energy === undefined ? {} : { energy: round(energy) }),
    })),
    ...(benches ? { benches: benches.map(b => ({ ...b, energy: b.energy.map(round) })) } : {}),
    events: events.filter(event => event.networkId > (Number.isSafeInteger(eventId) ? eventId : 0)),
  };
}

export function decodeHockeyFrame(game, room, frame) {
  const { p, c, events, ...state } = frame;
  const controllers = c.map((seat, i) => ({ ...game.controllers[i], ...seat }));
  return {
    state: {
      ...state, controllers, players: p.map((row, i) => unpackPlayer(game, row, i)),
      events: [...game.events, ...events.filter(e => e.networkId > (game.events.at(-1)?.networkId ?? 0))].slice(-50),
    },
    room: {
      ...room, status: "playing", reason: "",
      players: room.players.map(seat => {
        const controller = controllers.find(c => c.id === seat.id);
        return { ...seat, ready: false, connected: !controller.detached, playerId: controller.playerId };
      }),
    },
  };
}

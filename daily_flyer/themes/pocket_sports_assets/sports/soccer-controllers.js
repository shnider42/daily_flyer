import { distance } from "../core/math.js";

const neutral = () => ({ x: 0, y: 0, sprint: false, contain: false, keeperRush: false });

export const soccerSeatForSide = (g, side) =>
  g.controllers?.find((seat) => seat.side === side) || null;

export function syncSoccerLocalPlayer(g) {
  if (!g.controllers?.length) return;
  const local = g.controllers.find((seat) => seat.id === g.localControllerId);
  g.controlled = local?.playerId ?? -1;
}

export function setSoccerControllers(g, seats = [], localSeatId = null) {
  if (g.sport !== "soccer") return false;
  const previous = new Map((g.controllers || []).map((seat) => [seat.id, seat]));
  const ids = new Set(), sides = new Set(), controllers = [];
  for (const proposed of seats.slice(0, 2)) {
    const id = String(proposed.id || "").slice(0, 80), side = proposed.side === 1 ? 1 : 0;
    if (!id || ids.has(id) || sides.has(side)) continue;
    const prior = previous.get(id);
    const valid = (p) => p && p.side === side && !p.keeper;
    let player = g.players.find((p) => p.id === proposed.playerId && valid(p));
    if (!player && prior?.side === side) player = g.players.find((p) => p.id === prior.playerId && valid(p));
    if (!player) player = g.players.filter(valid).at(-1);
    if (!player) continue;
    ids.add(id); sides.add(side);
    controllers.push({ id, side, mode: "team", playerId: player.id,
      defensiveHeld: { contain: false, keeperRush: false },
      blockedDefensiveHolds: { contain: false, keeperRush: false } });
  }
  g.controllers = controllers;
  g.localControllerId = controllers.some((seat) => seat.id === localSeatId) ? localSeatId : null;
  if (["restart", "restart_ready"].includes(g.phase) && g.restartData) {
    const seat = soccerSeatForSide(g, g.restartData.side);
    if (seat) seat.playerId = g.restartData.taker;
  } else if (g.owner) soccerPossessionControl(g, g.owner);
  syncSoccerLocalPlayer(g);
  return true;
}

export function soccerHumanInputs(g, input = neutral(), inputsBySeat = {}) {
  const result = new Map();
  if (g.controllers?.length) {
    for (const seat of g.controllers) {
      const value = inputsBySeat[seat.id] || (seat.id === g.localControllerId ? input : neutral());
      result.set(seat.playerId, value);
    }
    syncSoccerLocalPlayer(g);
  } else if (!g.autoplay && g.controlled >= 0) result.set(g.controlled, input);
  return result;
}

export function soccerSwitchPlayer(g, seat) {
  const side = seat.side, current = g.players[seat.playerId];
  if (["restart", "restart_ready"].includes(g.phase) && g.restartData?.side === side) {
    seat.playerId = g.restartData.taker;
    syncSoccerLocalPlayer(g);
    return false;
  }
  const choices = g.players.filter((p) => p.side === side && !p.keeper);
  let next = g.owner?.side === side && !g.owner.keeper ? g.owner : null;
  if (!next) next = choices.filter((p) => p.id !== current?.id)
    .sort((a, b) => distance(a, g.ball) - distance(b, g.ball))[0] || choices[0];
  if (!next) return false;
  seat.playerId = next.id;
  syncSoccerLocalPlayer(g);
  return true;
}

export function soccerPossessionControl(g, player) {
  if (!player || player.keeper) return;
  if (g.controllers?.length) {
    const seat = soccerSeatForSide(g, player.side);
    if (seat) seat.playerId = player.id;
    syncSoccerLocalPlayer(g);
  } else if (!g.autoplay && player.side === 0) g.controlled = player.id;
}

export function soccerControlContext(g, player = g.user) {
  if (!player || g.sport !== "soccer" || player.stun > 0 || player.slideTimer > 0) return null;
  const restart = ["restart", "restart_ready"].includes(g.phase) && g.restartData?.taker === player.id;
  if (!restart && !(g.phase === "play" && g.ball.owner === player.id)) return null;
  return `${player.id}:${g.soccerBallEpoch || 0}:${restart ? "restart" : "play"}`;
}

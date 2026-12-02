import { HockeyNetwork } from "./hockey-network.js";

// The transport, reconnect credentials and reconciliation are shared. Soccer
// has its own API, storage namespace and two-team match rules.
export class SoccerNetwork extends HockeyNetwork {
  constructor(options = {}) { super({ ...options, sport: "soccer" }); }
  static savedRoom(storage = null) { return HockeyNetwork.savedRoom(storage, "soccer"); }
}

export function soccerShotContext(game) {
  if (!game?.network) return game?.phase === "play" ? game.owner : game?.restartData;
  return game.soccerControlContext();
}

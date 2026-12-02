import readline from "node:readline";
import { performance } from "node:perf_hooks";
import { HockeyRooms, SoccerRooms, RoomError } from "./rooms.mjs";

// A bridge owns one sport only. Room codes and tokens never cross APIs.
const sport = process.argv[2] === "soccer" ? "soccer" : "hockey";
const RoomAuthority = sport === "soccer" ? SoccerRooms : HockeyRooms;
const configuredLimit = process.env[sport === "soccer" ? "SOCCER_MAX_ROOMS" : "HOCKEY_MAX_ROOMS"];
const rooms = new RoomAuthority({ maxRooms: Math.max(1, Math.min(16, Number(configuredLimit) || 8)) });
const lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
let last = performance.now(), accumulator = 0;
const timer = setInterval(() => {
  const now = performance.now();
  accumulator += Math.min(0.12, Math.max(0, (now - last) / 1000)); last = now;
  try {
    while (accumulator >= 1 / 60) { rooms.step(1 / 60); accumulator -= 1 / 60; }
  } catch {
    // A failed authority must never keep serving a partly advanced match.
    rooms.rooms.clear(); accumulator = 0;
  }
}, 1000 / 60);
lines.on("line", line => {
  let request;
  try {
    if (line.length > 20000) throw new RoomError("Room request is too large.", 413);
    request = JSON.parse(line);
    const result = rooms.request(request.payload);
    process.stdout.write(JSON.stringify({ id: request.id, result }) + "\n");
  } catch (error) {
    const known = error instanceof RoomError;
    process.stdout.write(JSON.stringify({ id: request?.id ?? null, error: {
      status: known ? error.status : 503,
      code: known ? error.code : "AUTHORITY_ERROR",
      message: known ? error.message : `The ${sport} authority could not complete that request. Reconnect or create a new room.`,
    } }) + "\n");
  }
});
lines.on("close", () => { clearInterval(timer); process.exit(0); });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { clearInterval(timer); process.exit(0); });

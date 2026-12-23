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
let intervalStart = last, stalledMs = 0;
const timer = setInterval(() => {
  const now = performance.now();
  // Bursty CPU throttling delays timers. Reduce background polls across the
  // worker until the loop is healthy again. Action edges still go immediately.
  if (sport === "hockey") {
    stalledMs += Math.max(0, now - last - 38);
    if (now - intervalStart >= 1500) {
      const pressure = stalledMs / (now - intervalStart);
      if (pressure > .12) rooms.pollHint = Math.min(190, Math.max(110, rooms.pollHint + 25));
      else if (pressure < .025) rooms.pollHint = Math.max(0, rooms.pollHint - 15);
      intervalStart = now; stalledMs = 0;
    }
  }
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
    if (request.forwardFrame && result.frame)
      process.stdout.write(`frame ${request.id}\t${JSON.stringify(result)}\n`);
    else process.stdout.write(JSON.stringify({ id: request.id, result }) + "\n");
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

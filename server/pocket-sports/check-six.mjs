// Usage: start the local Flask/Gunicorn service, then node check-six.mjs [port] [oneWayMs].
// Uses real HockeyNetwork clients and their ordinary timers, against localhost.
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { HockeyNetwork } from "../../daily_flyer/themes/pocket_sports_assets/core/hockey-network.js";

const port = Number(process.argv[2] || 8000);
const delayMs = Number(process.argv[3] || 0);
assert.ok(delayMs >= 0 && delayMs <= 80, "One-way delay must be 0 to 80 ms.");
const origin = `http://127.0.0.1:${port}`;
const errors = [], samples = [];
let frames = 0;
const clients = Array.from({ length: 12 }, () => new HockeyNetwork({
  fetchImpl: async (path, options) => {
    const start = performance.now();
    if (delayMs) await wait(delayMs);
    const response = await fetch(origin + path, options);
    if (delayMs) await wait(delayMs);
    if (JSON.parse(options.body).baseline) {
      samples.push({ ms: performance.now() - start, bytes: Number(response.headers.get("content-length")) });
    }
    return response;
  },
  onError: error => errors.push(error.message),
}));

const host = clients[0];
try {
  await host.create({ homeTeamId: "bos", awayTeamId: "tor", name: "Home" });
  await Promise.all(clients.slice(1).map((c, i) => c.join(host.room.code, { name: `Guest ${i}` })));
  await Promise.all(clients.map(c => c.ready()));
  await host.start();
  for (let i = 0; i < 50 && clients.some(c => !c.game); i++) await wait(100);
  assert.equal(new Set(clients.map(c => c.game.user.id)).size, 12);
  assert.equal(clients.filter(c => c.game.user.keeper).length, 2);
  const startTick = host.tick;
  const begin = performance.now();
  while (performance.now() - begin < 10000) {
    for (const [i, c] of clients.entries()) {
      const angle = frames / 45 + i;
      const input = { x: Math.cos(angle), y: Math.sin(angle), sprint: i % 3 === 0 };
      c.setInput(input);
      c.step(1 / 60);
      if (frames === 120) c.action(c.game.user.keeper ? "hockey-block" : "hockey-lines-f", input);
      if (frames % 100 === 0 && c.game.ball.owner === c.game.user.id) c.action("hockey-pass", input);
    }
    frames++;
    await wait(16);
  }
  const rate = 1000 * (host.tick - startTick) / (performance.now() - begin);
  assert.deepEqual(errors, []);
  assert.ok(clients.every(c => c.connected && c.room.status === "playing" && c.game.controllers.length === 12));
  assert.ok(clients.every(c => c.tick > startTick + 480), "A client fell far behind.");
  assert.ok(samples.length > 500, "Too few successful live polls.");
  const metric = name => {
    const values = samples.map(s => s[name]).sort((a, b) => a - b);
    return { median: values[Math.floor(values.length / 2)], p95: values[Math.floor(.95 * values.length)] };
  };
  console.log(JSON.stringify({ clients: clients.length, simulatedOneWayMs: delayMs, polls: samples.length, ticksPerSecond: rate,
    pollMs: metric("ms"), responseBytes: metric("bytes"), errors }, null, 2));
} finally {
  await Promise.all(clients.map(c => c.leave()));
}

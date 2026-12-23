import test from "node:test";
import assert from "node:assert/strict";
import { SkateIce } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-ice.js";

function fixture() {
  const ice = new SkateIce();
  const ctx = {
    paths: [], save() {}, restore() {}, beginPath() {}, stroke() {},
    moveTo(x,y) { this.start = [x,y]; },
    lineTo(x,y) { this.paths.push([...this.start,x,y]); },
  };
  const frame = (x, vx = 200, extra = {}, dt = .05) => {
    const player = Object.freeze({ id: 0, rosterIndex: 2, x, y: 80, vx, vy: 0, ...extra });
    ctx.paths = [];
    ice.draw(ctx, { players: [player] }, dt);
    return ctx.paths;
  };
  return { ice, frame };
}

test("gliding draws blade pairs in rink space and all cuts fade on stopping", () => {
  const { frame } = fixture();
  frame(100);
  assert.deepEqual(frame(110), [[100, 90, 110, 90], [100, 70, 110, 70]]);
  for (let i = 0; i < 12; i++) frame(110, 0);
  assert.deepEqual(frame(110, 0), []);
});

test("braking, sharp cuts and a burst throw short-lived spray opposite acceleration", () => {
  for (const [vx, vy] of [[0,0], [190,80], [275,0]]) {
    const { ice, frame } = fixture();
    frame(100);
    frame(106, vx, { vy });
    assert.equal(ice.spray.length, 1);
    const { angle } = ice.spray[0];
    assert.ok(Math.cos(angle) * (200 - vx) - Math.sin(angle) * vy > 0);
    for (let i = 0; i < 6; i++) frame(106 + 8*i, vx, { vy });
    assert.equal(ice.spray.length, 0);
  }
});

test("slot reuse, jumps, going off the ice and resets never join unrelated tracks", () => {
  for (const change of [{ rosterIndex: 9 }, { offIce: true }, { retired: true }, { x: 700 }]) {
    const { ice, frame } = fixture();
    frame(100);
    frame(110);
    assert.deepEqual(frame(120, 200, change), []);
    ice.reset();
    assert.deepEqual(frame(130), []);
  }
});

test("cut history and rendering stay bounded at high refresh rates", () => {
  const { frame } = fixture();
  for (let i = 0; i < 720; i++) {
    const lines = frame(100 + i * 200 / 120, 200, {}, 1/120);
    assert.ok(lines.length <= 22);
  }
});

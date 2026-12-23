import test from "node:test";
import assert from "node:assert/strict";
import { drawRinkDepth } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-rink.js";
import { SPORTS } from "../../daily_flyer/themes/pocket_sports_assets/sports/rules.js";

for (const rotated of [false,true]) {
  test(`rink depth keeps goal feet on the ice and projects height up in ${rotated ? "landscape" : "portrait"}`, () => {
    const { goal, width } = SPORTS.hockey;
    const goalWidth = goal * 680 / width;
    const teams = [0,1].map(() => Object.freeze({ colors: Object.freeze(["#000000", "#ffffff"]) }));
    const strokes = [];
    let depth = 0, current;
    const c = {
      save() { depth++; },
      restore() { depth--; },
      beginPath() { current = []; },
      moveTo(x,y) { current.push([x,y]); },
      lineTo(x,y) { current.push([x,y]); },
      stroke() { strokes.push(current); },
      createLinearGradient() { return { addColorStop() {} }; },
      closePath() {}, fill() {}, fillRect() {}, arc() {}, rotate() {}, translate() {}, fillText() {},
    };
    drawRinkDepth(c, { rotated, goalWidth, teams });
    assert.equal(depth,0);
    assert.ok(strokes.flat(2).every(Number.isFinite));
    for (const y of [0,1080]) {
      const left = 340 - goalWidth/2, right = 340 + goalWidth/2;
      const frame = strokes.find(pts => pts.length === 4 &&
        pts[0][0] === left && pts[0][1] === y && pts[3][0] === right && pts[3][1] === y);
      assert.ok(frame);
      const rise = rotated ? left - frame[1][0] : y - frame[1][1];
      assert.ok(rise > 0);
      assert.deepEqual(frame.slice(1,3), [left,right].map(x=>rotated ? [x-rise,y] : [x,y-rise]));
    }
  });
}

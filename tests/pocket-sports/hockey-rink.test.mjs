import test from "node:test";
import assert from "node:assert/strict";
import { drawRinkDepth } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-rink.js";
import { GOAL_INSET, NET_DEPTH, goalY, CAGE_DEPTH } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-geometry.js";
import { Arena } from "../../daily_flyer/themes/pocket_sports_assets/core/view.js";
import { SPORTS } from "../../daily_flyer/themes/pocket_sports_assets/sports/rules.js";

const { goal, width, height } = SPORTS.hockey;
const goalWidth = goal * 680 / width;
const teams = [0,1].map(() => Object.freeze({ colors: Object.freeze(["#000000", "#ffffff"]) }));

function recorder() {
  let current;
  return {
    depth: 0, strokes: [], rectangles: [],
    save() { this.depth++; },
    restore() { this.depth--; },
    beginPath() { current = []; },
    moveTo(x,y) { current.push([x,y]); },
    lineTo(x,y) { current.push([x,y]); },
    stroke() { this.strokes.push(current); },
    strokeRect(...r) { this.rectangles.push(r); },
    createLinearGradient() { return { addColorStop() {} }; },
    closePath() {}, fill() {}, fillRect() {}, arc() {}, rotate() {}, translate() {}, fillText() {}, scale() {},
  };
}

for (const rotated of [false,true]) {
  test(`rink depth keeps goal feet on the ice and projects height up in ${rotated ? "landscape" : "portrait"}`, () => {
    const c = recorder();
    drawRinkDepth(c, { rotated, goalWidth, teams });
    assert.equal(c.depth,0);
    assert.ok(c.strokes.flat(2).every(Number.isFinite));
    for (const side of [0,1]) {
      const y = side ? GOAL_INSET : 1080-GOAL_INSET;
      const left = 340 - goalWidth/2, right = 340 + goalWidth/2;
      const frame = c.strokes.find(pts => pts.length === 4 &&
        pts[0][0] === left && pts[0][1] === y && pts[3][0] === right && pts[3][1] === y);
      assert.ok(frame);
      assert.ok(Math.abs(y*height/1080-goalY(side))<1e-6);
      const rearY = y + (side ? -1 : 1)*NET_DEPTH;
      assert.ok(c.strokes.some(pts => pts.length === 2 && pts.every(p => p[1] === rearY)));
      assert.ok(Math.abs(Math.abs(rearY*height/1080-goalY(side))-CAGE_DEPTH)<1e-6);
      assert.ok(Math.min(rearY,1080-rearY)>60);
      const rise = rotated ? left - frame[1][0] : y - frame[1][1];
      assert.ok(rise > 0);
      // The camera sees some of each opening even in a side-on view.
      const crossY = frame[1][1];
      if (rotated) assert.ok(side ? crossY < y && crossY > rearY : crossY > y && crossY < rearY);
      assert.deepEqual(frame.slice(1,3), [left,right].map(x=>rotated ? [x-rise,crossY] : [x,y-rise]));
    }
  });

  test(`mesh appears over a skater on the far side only, rotated=${rotated}`, () => {
    const c = recorder();
    const arena = { rules:SPORTS.hockey, rotated };
    const y = goalY(1) - CAGE_DEPTH/2;
    const player = rotated ? {x:width/2 - goal/2-20,y} : {x:width/2,y:goalY(1)-CAGE_DEPTH-25};
    const draw = players => Arena.prototype.nearNet.call(arena,c,{players,controlled:7});
    draw([{...player,id:7}]);
    draw([{...player,offIce:true}]);
    draw([rotated ? {x:width/2+goal/2+20,y} : {x:width/2,y:goalY(1)+25}]);
    assert.equal(c.strokes.length,0);
    draw([player]);
    assert.ok(c.strokes.length>0);
    assert.equal(c.depth,0);
  });
}

test("classic artwork keeps the same wraparound lane, soccer nets remain on the ends", () => {
  const ice = recorder(), pitch = recorder();
  Arena.prototype.net.call({tilt:0}, ice, goalWidth, true);
  Arena.prototype.net.call({tilt:0}, pitch, 120, false);
  const rects = c => c.rectangles.map(([x,y,w,h])=>[y,h]);
  assert.deepEqual(rects(ice), [[GOAL_INSET,-NET_DEPTH],[1080-GOAL_INSET,NET_DEPTH]]);
  assert.deepEqual(rects(pitch), [[0,-29],[1080,29]]);
});

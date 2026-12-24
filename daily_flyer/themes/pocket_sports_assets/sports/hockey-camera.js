import { easeValue } from "../core/camera.js";

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Use skater velocity on a carry. The puck sits just ahead of the stick and
// swings across the body when turning, which would give a noisy derivative.
export function hockeyMotion({ state, selected, lock, focus, zoom, fullScale, across, along }) {
  const puck = state.ball;
  const playerFirst = selected && (focus === "player" || (lock && focus !== "ball"));
  const carrier = state.players?.[puck.owner];
  const mover = playerFirst ? selected : carrier || puck;
  const vx = mover.vx || 0, vy = mover.vy || 0;
  const speed = Math.hypot(vx, vy);
  const goalie = playerFirst && selected.keeper;
  const rush = clamp((speed - 65) / (carrier || playerFirst ? 235 : 550), 0, 1);
  const distance = selected && focus === "play" ? Math.max(
    Math.abs(puck.x - selected.x) / across,
    Math.abs(puck.y - selected.y) / along,
  ) * fullScale * zoom : 0;
  // Widen early for a breakaway or long pass, but don't chase a dump-in
  // away from the crease when the local player is in net.
  const pull = goalie ? 0 : Math.max(.17 * rush, .21 * clamp((distance - .26) / .44, 0, 1));
  const lead = goalie ? 0 : Math.min(carrier || playerFirst ? .39 : .19, 125 / Math.max(speed, 1));
  return { zoom: Math.max(1, zoom * (1 - pull)), dx: vx * lead, dy: vy * lead };
}

// Leave enough of the apron visible to keep the net and puck above the
// thumb controls. The camera never rotates when possession changes.
export function hockeyBounds(point, camera) {
  const { viewWidth: w, viewHeight: h, rules: r, rotated } = camera;
  const sidePad = clamp(254 / camera.width, .21, .36);
  const farPad = rotated ? sidePad : clamp(122 / camera.height, .185, .25);
  const nearPad = rotated ? sidePad : clamp(242 / camera.height, .24, .39);
  const bound = (n, a, b, mid) => a > b ? mid : clamp(n, a, b);
  if (camera.framed) {
    // The thumb space is already excluded. Allow just enough overhang for
    // the full boards, player silhouettes and the lanes behind both goals.
    const xPad = rotated ? .21 : .22, yPad = rotated ? .2 : .16;
    return {
      x:bound(point.x,w*(.5-xPad),r.width-w*(.5-xPad),r.width/2),
      y:bound(point.y,h*(.5-yPad),r.height-h*(.5-yPad),r.height/2),
    };
  }
  return {
    x: bound(point.x, w * (rotated ? .34 : .36), r.width - w * (rotated ? .32 : .36), r.width / 2),
    y: bound(point.y, h * (.5 - farPad), r.height - h * (.5 - nearPad), r.height / 2),
  };
}

export function followHockey(center, target, camera, motion, dt) {
  const { viewWidth, viewHeight } = camera;
  const desired = hockeyBounds({
    x: target.x + clamp(motion.dx, -viewWidth * .18, viewWidth * .18),
    y: target.y + clamp(motion.dy, -viewHeight * .18, viewHeight * .18),
  }, camera);
  if (!center) return desired;
  const axis = (from, to, size) => {
    const gap = to - from, slack = size * .025;
    if (Math.abs(gap) <= slack) return from;
    const fast = clamp((Math.abs(gap) / size - .09) / .33, 0, 1);
    const next = easeValue(from, to - Math.sign(gap) * slack, dt, .22 - .13 * fast);
    const limit = size * (1.2 + fast) * clamp(dt, 0, .1);
    return from + clamp(next - from, -limit, limit);
  };
  return {
    x: axis(center.x, desired.x, viewWidth),
    y: axis(center.y, desired.y, viewHeight),
  };
}

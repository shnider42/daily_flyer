import { constrainSkater, GOAL_LINE } from "../sports/hockey-geometry.js";
import { clamp } from "./math.js";
// Callers supply normalized axes. Shared by live play and dead-ball marking.
export function movePlayer(p, rules, dt, input, carrying = false) {
  let tx = Number.isFinite(input.x) ? input.x : 0;
  let ty = Number.isFinite(input.y) ? input.y : 0;
  const burst = input.sprint && p.stamina > 0.12;
  if (p.stun > 0) tx = ty = 0;
  const ice = rules.id === "hockey";
  const effort = Math.min(1, Math.hypot(tx,ty));
  // Glide to conserve the shift. Full recovery requires the bench.
  const rate = !ice ? (burst ? -.24 : .13) : p.keeper ? (burst ? -.13 : .055)
    : -.012 - effort * .024 - (burst ? .064 : 0) - (carrying ? .005 : 0);
  p.stamina = clamp(p.stamina + rate * dt,0,1);
  const legs = ice ? .72 + .28 * Math.min(1,p.stamina/.72) : 1;
  const skill = ice ? 1 + ((p.speedRating ?? 80) - 80)*.0045 : 1;
  const speed =
    (p.keeper ? rules.keeperSpeed : rules.speed) *
    legs * skill * (p.butterfly > 0 ? .48 : 1) * (burst ? 1.32 : 1) *
    (carrying ? 0.93 : 1);
  const gain = 1 - Math.exp(-rules.accel * legs * (ice && p.keeper ? 2.4 : 1) * dt);
  if (Math.hypot(tx, ty) > 0.02) {
    p.vx += (tx * speed - p.vx) * gain;
    p.vy += (ty * speed - p.vy) * gain;
    if (!(p.visionTime > 0 || p.blockTime > 0)) { p.fx = tx; p.fy = ty; }
  } else {
    const drag = Math.exp(-rules.drag * (ice && p.keeper ? 5 : 1) * dt);
    p.vx *= drag;
    p.vy *= drag;
  }
  const start = ice ? { x:p.x, y:p.y } : null;
  p.x = clamp(p.x + p.vx * dt, 18, rules.width - 18);
  p.y = clamp(p.y + p.vy * dt, 18, rules.height - 18);
  if (ice && p.keeper && !(p.stun > 0)) {
    p.x = clamp(p.x, rules.width/2 - 195, rules.width/2 + 195);
    p.y = p.side ? Math.min(p.y,GOAL_LINE+195) : Math.max(p.y,rules.height-GOAL_LINE-195);
  }
  if (ice) constrainSkater(p,start);
}

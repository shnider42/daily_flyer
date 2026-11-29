import { segmentRectEntry } from './sim.mjs';
import { getSolidWalls } from './building-geometry.mjs';

const pointIsFinite = point => !!point && Number.isFinite(point.x) && Number.isFinite(point.y);

/** Wheel notches change the saved desktop camera setting in 5% steps. Pixel
 * deltas accumulate so a fine trackpad gesture is not treated as many notches.
 * Return null for browser shortcuts/horizontal input; a number consumes the
 * gesture even when no full step has accumulated or the zoom is at a limit.
 */
export class DesktopWheelZoom {
  constructor() { this.reset(); }
  reset() { this.remainder = 0; this.lastTime = null; }
  apply(event, currentZoom) {
    const delta = event?.deltaY, mode = event?.deltaMode ?? 0;
    const unit = Number.isInteger(mode) && mode >= 0 && mode <= 2 ? [100, 3, 1][mode] : 0;
    // CSS pixels, lines or pages per wheel step.
    if (!Number.isFinite(currentZoom) || !Number.isFinite(delta) || !delta || !unit ||
        event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
        Math.abs(event.deltaX || 0) > Math.abs(delta)) {
      this.reset(); return null;
    }
    const amount = Math.max(-6, Math.min(6, -delta / unit));
    const zoom = Math.max(.8, Math.min(1.4, currentZoom));
    const now = Number.isFinite(event.timeStamp) ? event.timeStamp : null;
    if ((now !== null && this.lastTime !== null && (now - this.lastTime > 250 || now < this.lastTime)) ||
        (this.remainder && Math.sign(this.remainder) !== Math.sign(amount))) this.remainder = 0;
    this.lastTime = now;
    if ((amount > 0 && zoom === 1.4) || (amount < 0 && zoom === .8)) { this.reset(); return zoom; }
    this.remainder += amount;
    const steps = Math.trunc(this.remainder + Math.sign(this.remainder) * 1e-9);
    this.remainder -= steps;
    if (!steps) return zoom;
    const next = Math.max(.8, Math.min(1.4, Math.round(zoom * 20 + steps) / 20));
    if (next === .8 || next === 1.4) this.remainder = 0;
    return next;
  }
}

/** Map a pointer with a cached DOM rectangle into the renderer's logical CSS pixels.
 * Pass renderer.width/height, never the canvas's backing-buffer dimensions.
 * Off-canvas coordinates are retained for pointer capture; `inside` distinguishes them.
 */
export function clientToCanvasPoint(clientX, clientY, rect, viewport = rect) {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY) || !rect || !viewport ||
      !Number.isFinite(rect.left) || !Number.isFinite(rect.top) ||
      !Number.isFinite(rect.width) || !Number.isFinite(rect.height) || rect.width <= 0 || rect.height <= 0 ||
      !Number.isFinite(viewport.width) || !Number.isFinite(viewport.height) || viewport.width <= 0 || viewport.height <= 0) return null;
  const x = (clientX - rect.left) * viewport.width / rect.width;
  const y = (clientY - rect.top) * viewport.height / rect.height;
  return { x, y, inside: x >= 0 && y >= 0 && x <= viewport.width && y <= viewport.height };
}

/** First building touched by a requested aim segment. Uses the simulation's exact
 * zero-padding wall geometry. This is a cover cue, not hit prediction or weapon range.
 */
export function traceAim(world, from, to) {
  if (!pointIsFinite(from) || !pointIsFinite(to)) return null;
  let fraction = Infinity, wall = null;
  for (const candidate of getSolidWalls(world)) {
    if (!pointIsFinite(candidate) || !Number.isFinite(candidate.w) || !Number.isFinite(candidate.h) || candidate.w < 0 || candidate.h < 0) continue;
    const entry = segmentRectEntry(from, to, candidate);
    if (entry < fraction) { fraction = entry; wall = candidate; }
  }
  const blocked = Number.isFinite(fraction);
  if (!blocked) fraction = 1;
  const point = { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
  return { blocked, point, wall, fraction, distance: Math.hypot(point.x - from.x, point.y - from.y) };
}

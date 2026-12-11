/* Presentation budgets never change sight, enemy AI, damage or saved remains. */
const PROFILES = Object.freeze({
  balanced: {pixels: 1440000, lightPixels: 420000, maxDpr: 1.5},
  performance: {pixels: 960000, lightPixels: 260000, maxDpr: 1.25},
  high: {pixels: 2800000, lightPixels: 700000, maxDpr: 1.65}
});
const AUTO_PIXELS = [1440000, 1100000, 820000];
const AUTO_LIGHT_PIXELS = [420000, 320000, 240000];
const positive = (value, fallback) => Number.isFinite(value) && value > 0 ? value : fallback;

export function renderBudget(width, height, dpr = 1, quality = 'auto', tier = 0) {
  width = positive(width, 1); height = positive(height, 1); dpr = positive(dpr, 1);
  quality = quality === 'auto' || PROFILES[quality] ? quality : 'auto';
  tier = Math.max(0, Math.min(2, Math.floor(Number(tier) || 0)));
  const profile = quality === 'auto' ? {...PROFILES.balanced, pixels: AUTO_PIXELS[tier], lightPixels: AUTO_LIGHT_PIXELS[tier]} : PROFILES[quality];
  const scale = Math.min(dpr, profile.maxDpr, Math.sqrt(profile.pixels / (width * height)));
  const lightScale = Math.min(.6, scale, Math.sqrt(profile.lightPixels / (width * height)));
  return {quality, tier, scale, lightScale,
    width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)),
    lightWidth: Math.max(1, Math.floor(width * lightScale)), lightHeight: Math.max(1, Math.floor(height * lightScale)),
    pixels: profile.pixels, lightPixels: profile.lightPixels};
}

/** Hysteresis prevents quality flicker; long browser scheduling gaps are ignored. */
export class AutoResolution {
  constructor() { this.tier = 0; this.reset(); }
  reset(now = 0) { this.average = 0; this.cadence = 0; this.samples = 0; this.slow = 0; this.fast = 0; this.lastChange = now; }
  observe(drawMs, intervalMs, now) {
    if (!Number.isFinite(drawMs) || drawMs < 0 || drawMs > 120 || intervalMs > 120) return false;
    if (this.samples === 0 && this.lastChange === 0) this.lastChange = now;
    this.samples++;
    this.average = this.samples === 1 ? drawMs : this.average * .96 + drawMs * .04;
    this.cadence = this.samples === 1 ? intervalMs : this.cadence * .96 + intervalMs * .04;
    this.slow = this.average > 12 || this.cadence > 24 && this.average > 4 ? this.slow + 1 : 0;
    this.fast = this.average < 6.5 && this.cadence < 19 ? this.fast + 1 : 0;
    if (this.samples > 90 && this.slow > 75 && now - this.lastChange > 4000 && this.tier < 2) {
      this.tier++; this.reset(now); return true;
    }
    if (this.fast > 360 && now - this.lastChange > 18000 && this.tier > 0) {
      this.tier--; this.reset(now); return true;
    }
    return false;
  }
}

/** Bounded rolling cadence, not the misleading average of instantaneous FPS. */
export class FrameTelemetry {
  constructor(size = 180) { this.intervals = new Float64Array(size); this.at = 0; this.count = 0; this.sum = 0; this.longCount = 0; }
  record(interval, stats) {
    if (!(interval > 0) || interval > 2000) return;
    const prior = this.count === this.intervals.length ? this.intervals[this.at] : 0;
    if (prior > 25) this.longCount--;
    this.sum -= prior; this.sum += interval;
    this.intervals[this.at] = interval; this.at = (this.at + 1) % this.intervals.length;
    this.count = Math.min(this.count + 1, this.intervals.length);
    if (interval > 25) this.longCount++;
    stats.fps = this.count * 1000 / this.sum;
    stats.longFrames = this.longCount;
    if (this.count < 10 || this.at % 30 === 0) {
      const sorted = Array.from(this.intervals.subarray(0, this.count)).sort((a, b) => a - b);
      stats.frameP95Ms = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * .95) - 1)];
    }
  }
}

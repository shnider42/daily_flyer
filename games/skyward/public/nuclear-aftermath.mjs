/* Fictional, compressed sortie effects. Intensities, doseRate and distances are
 * game values, never radiation measurements or real-world safe distances.
 * Pure sampling keeps authority, sound, and both graphics backends in agreement.
 */
import { getNuclearPayload } from './payloads.mjs';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const pointValid = point => point && ['x', 'y', 'z'].every(key => Number.isFinite(point[key]));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const falloff = (value, radius) => Math.pow(clamp(1 - value / Math.max(1, radius), 0, 1), 1.35);
export const MAX_NUCLEAR_SOURCES = 32;

/** Shared plume pose. Effects may use groundY for a high airburst; older dropped
 * payloads omit burst/groundY and retain their surface-burst interpretation. */
export function nuclearCloudState(effect, weather = {}) {
  const profile = effect?.type === 'nuclear' && getNuclearPayload(effect.payload);
  if (!profile || !pointValid(effect)) return null;
  const age = Math.max(0, finite(effect.age));
  const life = Math.max(1, finite(effect.life, profile.effectLife));
  const radius = clamp(finite(effect.radius, profile.blastRadius), 1, 12000);
  const burst = effect.burst === 'airburst' || effect.burst === 'air' ? 'airburst' : 'surface';
  const wind = weather.wind || weather;
  const windX = clamp(finite(wind?.x), -40, 40), windZ = clamp(finite(wind?.z), -40, 40);
  const growth = 1 - Math.exp(-age / 6.5);
  // The recognizable cap forms quickly, then widens slowly instead of remaining
  // frozen at its ten-second shape. Late smoke rolls more slowly as it cools.
  const spread = 1 + .32 * (1 - Math.exp(-Math.max(0, age - 14) / 70));
  const lift = radius * (.025 + .47 * growth + .085 * (1 - Math.exp(-age / 100)));
  const cap = radius * (.022 + .23 * growth) * spread;
  const driftX = windX * age * .8, driftZ = windZ * age * .8;
  const fade = clamp((life - age) / Math.max(4, life * .24), 0, 1);
  const groundY = finite(effect.groundY, burst === 'surface' ? effect.y : effect.y - radius * .7);
  return { profile, age, life, radius, burst, active: age < life, remaining: Math.max(0, life - age),
    x: effect.x, y: effect.y, z: effect.z, groundY, windX, windZ, driftX, driftZ,
    growth, lift, cap, fade,
    center: { x: effect.x + driftX, y: effect.y + lift, z: effect.z + driftZ },
    cloudAlpha: clamp((age - .65) / 1.8, 0, 1) * fade,
    residue: burst === 'airburst' ? .12 : 1 };
}

const clearExposure = () => ({ intensity: 0, radiation: 0, hazard: false, level: 'clear',
  nearest: null, sources: 0, doseRate: 0, clicksPerSecond: 0 });

/** A decaying, wind-biased local hazard rather than a permanent radius. Near the
 * ground a surface burst leaves a broad skirt; the suspended canopy and stem
 * remain hazardous higher up. An airburst has much less ground residue. */
export function sampleNuclearExposure(effects = [], position, weather = {}) {
  const result = clearExposure();
  if (!pointValid(position) || !Array.isArray(effects)) return result;
  let remainingClear = 1, sampled = 0, strongest = 0;
  for (let index = effects.length - 1; index >= 0; index--) {
    const effect = effects[index];
    if (effect?.type !== 'nuclear') continue;
    const cloud = nuclearCloudState(effect, weather);
    if (!cloud?.active) continue;
    if (++sampled > MAX_NUCLEAR_SOURCES) break;
    const { profile, age, life, radius, cap, lift, fade, residue } = cloud;
    const timeFraction = clamp(age / Math.min(life, profile.falloutLife), 0, 1);
    const decay = Math.pow(1 - timeFraction, .7) * fade / Math.pow(1 + age / (life * .22), .45);
    const windSpeed = Math.hypot(cloud.windX, cloud.windZ);
    const groundCenter = { x: effect.x + cloud.driftX * .28, y: cloud.groundY, z: effect.z + cloud.driftZ * .28 };
    const dx = position.x - groundCenter.x, dz = position.z - groundCenter.z;
    const along = windSpeed > .01 ? (dx * cloud.windX + dz * cloud.windZ) / windSpeed : dx;
    const across = windSpeed > .01 ? (dx * -cloud.windZ + dz * cloud.windX) / windSpeed : dz;
    const skirtRadius = profile.falloutRadius * (.68 + .32 * (1 - Math.exp(-age / 30)));
    const downwindStretch = 1 + clamp(windSpeed * age / (skirtRadius * 2), 0, .7);
    const groundDistance = Math.hypot(along / (along > 0 ? downwindStretch : 1), across);
    const altitude = Math.max(0, position.y - cloud.groundY);
    const ground = falloff(groundDistance, skirtRadius) * falloff(altitude, radius * .62)
      * (.55 + .45 * (1 - Math.exp(-age / 16))) * residue;

    const canopy = falloff(Math.hypot(position.x - cloud.center.x,
      (position.y - cloud.center.y) / .8, position.z - cloud.center.z), cap * 2.25);
    const stemFraction = clamp((position.y - effect.y) / Math.max(1, lift), 0, 1);
    const stemX = effect.x + cloud.driftX * stemFraction, stemZ = effect.z + cloud.driftZ * stemFraction;
    const stemAltitude = position.y >= effect.y - cap * .3 && position.y <= effect.y + lift + cap * .2;
    const stem = stemAltitude ? falloff(Math.hypot(position.x - stemX, position.z - stemZ), cap * .92) * .7 : 0;
    const suspended = Math.max(canopy, stem) * clamp(age / 2.5, 0, 1) * (cloud.burst === 'airburst' ? .72 : .9);
    const nearBurst = falloff(distance(effect, position), radius * 1.12) * Math.exp(-age / 3.6);
    const intensity = clamp(Math.max(ground, suspended) * decay + nearBurst * .7, 0, 1);
    if (intensity < .003) continue;
    result.sources++; remainingClear *= 1 - intensity;
    // The dominant hazard is more useful than the closest old, almost clear
    // detonation when several overlapping fields are present.
    if (intensity > strongest) {
      strongest = intensity;
      result.nearest = { id: effect.id ?? null, payload: profile.id, burst: cloud.burst,
        distance: distance(effect, position), age, remaining: cloud.remaining, intensity,
        source: { x: effect.x, y: effect.y, z: effect.z },
        cloudCenter: cloud.center, radius: skirtRadius, clearing: timeFraction > .6 };
    }
  }
  result.intensity = result.radiation = clamp(1 - remainingClear, 0, 1);
  result.hazard = result.intensity >= .055;
  result.level = result.intensity >= .66 ? 'extreme' : result.intensity >= .3 ? 'danger'
    : result.hazard ? 'elevated' : 'clear';
  result.doseRate = result.intensity * 4;
  result.clicksPerSecond = result.intensity < .012 ? 0 : .5 + 23.5 * Math.pow(result.intensity, 1.35);
  return result;
}

const clearFlash = () => ({ intensity: 0, afterimage: 0, exposure: 0, sourceId: null,
  distance: 0, facing: 0, remaining: 0, flashDuration: 0, afterimageDuration: 0, age: 0, payload: null });

/** Instantaneous camera sample. `exposure` is angle/distance strength before the
 * age envelope, but becomes zero once the luminous pulse ends. A presentation
 * controller must latch that value per effect ID for look-away afterimages and
 * must not generate an afterimage when first seeing an already old cloud. */
export function sampleNuclearFlash(effects = [], eye, forward, options = {}) {
  const result = clearFlash();
  if (!pointValid(eye) || !pointValid(forward) || !Array.isArray(effects)) return result;
  const forwardLength = Math.hypot(forward.x, forward.y, forward.z);
  if (forwardLength < 1e-7) return result;
  const flashScale = clamp(finite(options.flashIntensity, 1), 0, 1) * (options.reducedMotion ? .12 : 1);
  let strongest = 0, sampled = 0;
  for (let index = effects.length - 1; index >= 0; index--) {
    const effect = effects[index];
    if (effect?.type !== 'nuclear') continue;
    const cloud = nuclearCloudState(effect);
    if (!cloud?.active) continue;
    const { profile, age, radius } = cloud;
    const flashDuration = profile.flashSeconds, afterimageDuration = profile.afterimageSeconds;
    if (age >= afterimageDuration) continue;
    if (++sampled > MAX_NUCLEAR_SOURCES) break;
    const dx = effect.x - eye.x, dy = effect.y - eye.y, dz = effect.z - eye.z;
    const range = Math.hypot(dx, dy, dz);
    const facing = range < 1 ? 1 : clamp((dx * forward.x + dy * forward.y + dz * forward.z) / (range * forwardLength), -1, 1);
    // A strong frontal dazzle, a weak peripheral wash, and negligible spill
    // behind the camera. Range is intentionally a theatrical game scale.
    const direct = Math.pow(clamp((facing + .12) / 1.12, 0, 1), 2.5);
    const peripheral = facing > -.45 ? .018 : .002;
    const attenuation = 1 / (1 + Math.pow(range / (radius * 1.05), 1.7));
    const horizonFade = clamp((radius * 8 - range) / (radius * 2), 0, 1);
    const strength = clamp((direct + peripheral) * attenuation * 1.35 * horizonFade, 0, 1) * flashScale;
    const pulse = Math.pow(clamp(1 - age / flashDuration, 0, 1), 1.35);
    const recovery = Math.pow(clamp(1 - age / afterimageDuration, 0, 1), 1.65);
    const intensity = strength * pulse, afterimage = strength * recovery * .58;
    const importance = Math.max(intensity, afterimage);
    if (importance <= strongest) continue;
    strongest = importance;
    Object.assign(result, { intensity, afterimage, exposure: age < flashDuration ? strength : 0,
      sourceId: effect.id ?? null, distance: range, facing, remaining: afterimageDuration - age,
      flashDuration, afterimageDuration, age, payload: profile.id });
  }
  return result;
}

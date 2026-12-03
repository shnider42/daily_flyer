import { orientationOf, basis } from './orientation.mjs';
import { CREW_STATIONS, PORT_AIM_LIMITS, getCrewStation, getCrewStations } from './crew-aircraft.mjs';

// These weapon values are deliberately scaled for a browser game. The shared
// mount frame keeps the sight, exterior barrels and authoritative shots aligned.
export const GUNSHIP_SEATS = Object.freeze(['25mm', '40mm', '105mm']);
export const GUNSHIP_AIM_LIMITS = PORT_AIM_LIMITS;
export const GUNSHIP_INPUT_TIMEOUT = 0.35;
export const GUNSHIP_BASE_ELEVATION = -0.43;
export const GUNSHIP_STATIONS = Object.freeze(CREW_STATIONS.filter(station => GUNSHIP_SEATS.includes(station.id)));

const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export function getGunshipStation(id = '25mm') {
  return getCrewStation(id) || GUNSHIP_STATIONS[0];
}

/** Validate a complete local input and strip everything beyond the crew controls. */
export function clampCrewInput(input) {
  if (!input || !getCrewStation(input.seat) || !Number.isFinite(input.yaw)
    || !Number.isFinite(input.pitch) || typeof input.fire !== 'boolean') return null;
  const limits = getCrewStation(input.seat).aimLimits;
  return { seat: input.seat, yaw: clamp(input.yaw, limits.yawMin, limits.yawMax),
    pitch: clamp(input.pitch, limits.pitchMin, limits.pitchMax), fire: input.fire };
}

export function createGunshipCrewState(aircraft = null) {
  const stations = aircraft ? getCrewStations(aircraft) : GUNSHIP_STATIONS;
  return { seat: stations[0]?.id || '25mm', yaw: 0, pitch: 0, fire: false, gunnerId: null,
    stations: Object.fromEntries(stations.map(station => [station.id, { ammo: station.ammo, cooldown: 0, shots: 0 }])) };
}

/**
 * Aircraft +X is port, +Y is up and +Z is forward. Positive sight yaw moves
 * toward the nose (screen right from a port window); positive pitch raises it.
 * All vectors follow the plane quaternion, even through vertical/inverted flight.
 */
export function gunshipStationPose(plane = {}, seat = '25mm', aim = {}, groundOffset = 0) {
  const station = getGunshipStation(seat), axes = basis(orientationOf(plane));
  const limits = station.aimLimits || GUNSHIP_AIM_LIMITS;
  const yaw = clamp(finite(aim.yaw), limits.yawMin, limits.yawMax);
  const elevation = station.baseElevation + clamp(finite(aim.pitch), limits.pitchMin, limits.pitchMax);
  // Positive sight yaw turns screen-right. Local +X is port, hence subtract yaw.
  const azimuth = station.baseAzimuth - yaw;
  const ca = Math.cos(azimuth), sa = Math.sin(azimuth), ce = Math.cos(elevation), se = Math.sin(elevation);
  const localDirection = { x: ce * sa, y: se, z: ce * ca };
  const localUp = { x: -se * sa, y: ce, z: -se * ca };
  const rotate = point => ({
    x: -axes.right.x * point.x + axes.up.x * point.y + axes.forward.x * point.z,
    y: -axes.right.y * point.x + axes.up.y * point.y + axes.forward.y * point.z,
    z: -axes.right.z * point.x + axes.up.z * point.y + axes.forward.z * point.z,
  });
  const point = offset => {
    const rotated = rotate(offset);
    return { x: finite(plane.x) + rotated.x, y: finite(plane.y) - finite(groundOffset) + rotated.y, z: finite(plane.z) + rotated.z };
  };
  const direction = rotate(localDirection), up = rotate(localUp);
  const mount = point(station.mount);
  const origin = { x: mount.x + direction.x * station.barrelLength,
    y: mount.y + direction.y * station.barrelLength, z: mount.z + direction.z * station.barrelLength };
  // A close optical station at the window; the small eye/muzzle separation
  // retains a readable first-person interior without a chase-camera offset.
  const eye = point({ x: station.mount.x - 0.25, y: station.mount.y + 0.5, z: station.mount.z });
  const target = { x: eye.x + direction.x * 100, y: eye.y + direction.y * 100, z: eye.z + direction.z * 100 };
  return { station, mount, origin, eye, position: eye, target, direction, up,
    fov: aim.zoom ? station.zoomFov : station.fov, yaw, pitch: elevation - station.baseElevation };
}

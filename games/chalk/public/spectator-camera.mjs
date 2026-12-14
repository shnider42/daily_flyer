// Observers own a camera, never a combatant or sight source. Online viewing
// additionally requires the server's explicit neutral observer projection.
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const pointValid = point => Number.isFinite(point?.x) && Number.isFinite(point?.y);

export function isNetworkScenarioSpectator(state) {
  return state?.scenario === true && state.coop === true && state.networkObserver === true &&
    state.participantRole === 'spectator' && state.role === 'spectator' && state.playerId == null &&
    state.spectatorView === true && state.spectatorOmniscient === true && state.civilianObserverView !== true;
}

export function isScenarioSpectator(state) {
  return isNetworkScenarioSpectator(state) ||
    state?.spectatorView === true && state.scenarioConfig?.playMode === 'spectate' && !state.coop;
}

export function isSpectatorOmniscient(state) {
  return isScenarioSpectator(state) && state.spectatorOmniscient === true;
}

export function resolveSpectatorTarget(state, targetId) {
  const id = targetId ?? state?.spectatorTarget?.id;
  if (id == null) return pointValid(state?.spectatorTarget) ? state.spectatorTarget : null;
  for (const group of [state?.squad, state?.allies, state?.enemies, state?.vehicles, state?.civilians, state?.survivors, state?.spectatorRoster]) {
    const actor = group?.find(candidate => candidate.id === id && pointValid(candidate));
    if (actor) return actor;
  }
  return state?.spectatorTarget?.id === id && pointValid(state.spectatorTarget) ? state.spectatorTarget : null;
}

function frameRect(frame = {}) {
  const width = Math.max(1, finite(frame.width, 1)), height = Math.max(1, finite(frame.height, 1));
  const safe = frame.safeRect || {};
  return {
    width, height,
    safeWidth: Math.max(1, finite(safe.width, width)),
    safeHeight: Math.max(1, finite(safe.height, height)),
    cx: finite(safe.cx, width / 2), cy: finite(safe.cy, height / 2)
  };
}

export function spectatorZoomLimits(world, frame = {}) {
  const rect = frameRect(frame);
  const fit = clamp(Math.min(Math.max(1, rect.safeWidth - 36) / Math.max(1, finite(world?.width, 1)),
    Math.max(1, rect.safeHeight - 64) / Math.max(1, finite(world?.height, 1))), .02, 2.4);
  return { min: fit, max: 2.4, fit };
}

export function createSpectatorCamera(target, zoom = 1) {
  return { mode: 'follow', targetId: target?.id ?? null, x: finite(target?.x), y: finite(target?.y), zoom: finite(zoom, 1) };
}

function boundedPoint(point, world) {
  return {
    x: clamp(finite(point.x), 0, Math.max(1, finite(world?.width, Number.MAX_SAFE_INTEGER))),
    y: clamp(finite(point.y), 0, Math.max(1, finite(world?.height, Number.MAX_SAFE_INTEGER)))
  };
}

// Camera x/y are a world focus at the usable viewport's center. The renderer's
// x/y are instead the world point at the entire canvas center. Keep that offset
// explicit so mobile safe areas and CSS/backing-store resolutions cannot drift.
export function spectatorCameraFocus(frame = {}) {
  const rect = frameRect(frame), rendered = frame.camera || {}, zoom = Math.max(.001, finite(rendered.zoom, 1));
  return {
    x: finite(rendered.x) + (rect.cx - rect.width / 2) / zoom,
    y: finite(rendered.y) + (rect.cy - rect.height / 2) / zoom
  };
}

export function panSpectatorCamera(camera, dxPixels, dyPixels, frame = {}) {
  const focus = spectatorCameraFocus(frame), zoom = Math.max(.001, finite(frame.camera?.zoom, camera?.zoom || 1));
  const point = boundedPoint({ x: focus.x - finite(dxPixels) / zoom, y: focus.y - finite(dyPixels) / zoom }, frame.world);
  return { ...camera, mode: 'free', ...point, zoom };
}

export function zoomSpectatorCamera(camera, factor, point, frame = {}) {
  const oldZoom = Math.max(.001, finite(frame.camera?.zoom, camera?.zoom || 1));
  const limits = spectatorZoomLimits(frame.world, frame), zoom = clamp(oldZoom * Math.max(.001, finite(factor, 1)), limits.min, limits.max);
  const focus = spectatorCameraFocus(frame);
  // Buttons zoom a followed target in place. Wheel/pinch input keeps its world
  // point under the pointer, which deliberately releases automatic following.
  if (!pointValid(point) && camera?.mode !== 'overview') return { ...camera, zoom };
  const rect = frameRect(frame), anchor = pointValid(point) ? point : { x: rect.cx, y: rect.cy };
  const position = boundedPoint({
    x: focus.x + (anchor.x - rect.cx) * (1 / oldZoom - 1 / zoom),
    y: focus.y + (anchor.y - rect.cy) * (1 / oldZoom - 1 / zoom)
  }, frame.world);
  return { ...camera, mode: 'free', ...position, zoom };
}

export function pickSpectatorTarget(targets, worldPoint, zoom, radiusPixels = 32) {
  if (!pointValid(worldPoint)) return null;
  const scale = Math.max(.001, finite(zoom, 1)), radius = Math.max(1, finite(radiusPixels, 32));
  let picked = null, best = Infinity;
  for (const target of targets || []) {
    if (!pointValid(target) || target.alive === false || target.wreck === true) continue;
    const distance = Math.hypot(target.x - worldPoint.x, target.y - worldPoint.y) * scale;
    if (distance <= radius && distance < best) { picked = target; best = distance; }
  }
  return picked;
}

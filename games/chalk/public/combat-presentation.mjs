import { bleedFraction } from './casualties.mjs';
import { isScenarioSpectator } from './spectator-camera.mjs';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback) => Number.isFinite(value) ? value : fallback;

/** A civilian observes through one physical person's eyes, never a team. */
export function isCivilianObserverView(state) {
  const actor = state?.civilianObserver;
  const online = state?.coop === true && state.scenario === true && state.networkObserver === true &&
    state.participantRole === 'civilian' && state.role === 'civilian' && actor?.id != null && state.playerId === actor.id &&
    state.spectatorView === false && state.spectatorOmniscient === false;
  return state?.civilianObserverView === true && (!state.coop || online) && actor?.team === 'civilian' &&
    Number.isFinite(actor.x) && Number.isFinite(actor.y);
}

/** Scene annotations are separate from the accessible DOM controls. A civilian
 * never gains tactical labels by opening those controls. */
export function cleanBattlefield(state, view = {}) {
  return !view.menu && (view.cleanView === true || state?.cleanView === true || isCivilianObserverView(state));
}

export function presentationActor(state, view = {}) {
  if (!state || view.menu) return null;
  if (isCivilianObserverView(state)) return state.civilianObserver;
  if (isScenarioSpectator(state)) return null;
  return (state.squad || []).find(actor => actor.id === (view.followActorId || state.playerId)) || null;
}

/** Steady sensory impairment follows the casualty timer, with no heartbeat
 * flashes, camera movement or random flicker. Controls are never blurred. */
export function bleedPresentation(state, view = {}) {
  const actor = presentationActor(state, view);
  const danger = actor?.alive !== false ? clamp(bleedFraction(actor), 0, 1) : 0;
  const strength = danger ** 1.55;
  return {
    danger,
    blur: Number((strength * (view.reducedMotion ? 1.1 : 2.6)).toFixed(2)),
    saturation: Number((1 - strength * .68).toFixed(3)),
    vignette: strength * .66,
    tint: view.bloodEffects === false ? '24,27,25' : '42,22,19',
  };
}

/** Preserve the player's existing brightness/contrast when injury feedback
 * changes. All numbers are bounded even when called before normalization. */
export function battlefieldFilter(preferences = {}, state = null, view = {}) {
  const brightness = clamp(finite(preferences.battlefieldBrightness, 1), .6, 1.6);
  const contrast = clamp(finite(preferences.battlefieldContrast, 1), .6, 1.8);
  const injury = bleedPresentation(state, { reducedMotion: preferences.reducedMotion, bloodEffects: preferences.bloodEffects, ...view });
  const filters = [];
  if (brightness !== 1) filters.push(`brightness(${brightness})`);
  if (contrast !== 1) filters.push(`contrast(${contrast})`);
  if (injury.saturation < 1) filters.push(`saturate(${injury.saturation})`);
  if (injury.blur > 0) filters.push(`blur(${injury.blur}px)`);
  return filters.join(' ') || 'none';
}

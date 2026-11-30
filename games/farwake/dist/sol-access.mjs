/** Sol's physical expedition clearance is separate from a captain's evidence. */
import {solCordonReview} from './sol-conduct.mjs';
import {solBatteryScreenDestroyed} from './sol-screening.mjs';
export const SOL_SYSTEM_ID = 'sol';

export function personalSolClearance(game) {
  const flags = new Set(game?.state?.flags || []);
  const entry = flags.has('vault_recovered') && flags.has('homeward_signal');
  return { entry, landing: entry && flags.has('threshold_answered') };
}

export function solClearance(game) {
  const personal = personalSolClearance(game);
  const physical = typeof game?._solExpeditionClearance === 'function'
    ? game._solExpeditionClearance()
    : game?.state?.multiplayer?.solClearance;
  // A shared vessel actor may carry an absent owner's narrative state. Only
  // its actual hull and present crew can authorize that physical vessel.
  if(physical?.authoritative===true)return {entry:physical.entry===true,landing:physical.landing===true};
  return { entry: personal.entry || physical?.entry === true, landing: personal.landing || physical?.landing === true };
}

export function solEntryAccess(game, destinationId) {
  if(destinationId!==SOL_SYSTEM_ID)return {ok:true};
  const world=game.state.systemId==='sol'?game.system:game.state.worlds?.sol;
  const review=game._solConductReview?.()||game.state.multiplayer?.solReview||solCordonReview(world,game.netVesselId||game.state.multiplayer?.aboardVesselId||game.state.ship.id);
  const cleared=solClearance(game).entry&&!review.required;
  return {ok:true,cleared,quarantine:!cleared,...(!cleared?{warning:review.required?'Sol is reachable, but this hull has an unresolved attack record. Keep clear of Earth and visit Threshold for inspection. Your expedition evidence is unchanged. Keep fuel for the return jump.':'Sol is reachable. Quarantine interceptors may tractor a small unauthorized ship into the flagship’s holding deck; larger or aggressive ships draw fire. Earth’s orbital batteries cover descent. Keep fuel for the return jump.'}:{})};
}

export function solLandingAccess(game, body) {
  if (body?.id !== 'earth') return { ok: true };
  const permission = solClearance(game);
  // Clearing a physical battery screen is an exceptional alternative to a
  // recognized route. Merely arriving or clicking approach grants no permit.
  const review=solCordonReview(game.system,game.netVesselId||game.state.multiplayer?.aboardVesselId||game.state.ship.id);
  const screenDestroyed=solBatteryScreenDestroyed(game.system);
  if((!permission.landing||review.required)&&screenDestroyed)return {ok:true,breach:true};
  if(review.required)return {ok:false,code:'cordon-review',attemptable:true,reason:'This hull has an unresolved attack record. Visit Threshold for conduct review before using the protected descent. Your expedition evidence is unchanged.'};
  if(!permission.entry)return {ok:false,code:'cordon',attemptable:true,
    reason:'The quarantine controls Earth’s descent. A small unauthorized ship may be tractored into the flagship; larger or aggressive hulls draw overwhelming fire.'};
  if(!permission.landing)return {ok:false,code:'permission',reason:'Your screened approach is recognized. Answer Threshold’s arrival hail to arrange the landing.'};
  return { ok: true };
}

export const isPublicOrigin = system => !!system && system.id !== SOL_SYSTEM_ID;

// The engine owns the instant of contact. Begin reaching during glove travel
// and finish at the recorded point, including in slow motion and on a seek.
const smooth = u => {u=Math.min(1,Math.max(0,u));return u*u*(3-2*u);};
export function tagReach(state, actor) {
  if(!state || actor?.id == null) return null;
  const call=state.closePlay,now=state.time;
  const active=actor.action==='tag' && actor.tagRunnerId!=null &&
    now>=actor.actionStartedAt && now<actor.actionUntil && Number.isFinite(actor.tagReadyAt);
  const recorded=call?.type==='tag' && call.fielderId===actor.id && call.point &&
    now>=(call.tagAt??call.at) && now<(call.tagAt??call.at)+.30 &&
    (!active || call.runnerId===actor.tagRunnerId);
  if(!active&&!recorded)return null;
  const id=active?actor.tagRunnerId:call.runnerId;
  const runner=state.runners?.find(r=>r.id===id);
  const point=recorded?call.point:runner;
  if(!point)return null;
  const contact=recorded?(call.tagAt??call.at):actor.tagReadyAt;
  const start=active?actor.actionStartedAt:contact-.08;
  const sweep=smooth((now-start)/Math.max(.025,contact-start));
  const weight=sweep*(1-smooth((now-contact-.095)/.205));
  const low=runner?.sliding||runner?.outSliding||now<(runner?.slideUntil??-1);
  const dx=point.x-actor.x,dz=point.z-actor.z;
  const distance=Math.hypot(dx,dz);
  const scale=Math.min(1,.95/Math.max(.001,distance));
  // Covering the bag can put both simulation anchors on exactly the same
  // point. Plant the defender just beyond the glove, outside the runner's
  // body. The ball, the touch and the recorded play stay in field space.
  const base=recorded?call.base:runner?.targetBase;
  const lane=recorded&&call.lane!=null?call.lane:Math.max(0,Math.min(3,Math.floor(runner?.pathPosition??base-1)));
  const direction=base===lane?-1:1;
  const beyond=Math.max(0,.68-distance)*weight*direction*Math.SQRT1_2;
  const plantX=(lane===0||lane===3?1:-1)*beyond;
  const plantZ=(lane<2?1:-1)*beyond;
  const forward=.74+.26*sweep;
  return { x:actor.x+dx*scale*forward, z:actor.z+dz*scale*forward,
    y:(low ? .25 : .71)+.4*(1-sweep), weight, low, plantX, plantZ, facing:Math.atan2(plantX-dx,dz-plantZ) };
}

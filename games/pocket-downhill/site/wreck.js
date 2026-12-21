// Decide damage once, on the simulation tick which ends the run. Replaying
// the pose on a different renderer must never reroll an impact.
export const wreckKeys=['blast','wheelFL','wheelFR','wheelRL','wheelRR','helmet','shoeL','shoeR','eject'];
export function terrainFor(course){
  if(course.id==='prism')return 'space';
  if(['tide','coast','dam','glow'].includes(course.id))return 'water';
  return 'slope';
}

function ramp(x,a,b){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}

export function wreckOdds(r){
  const {speed=r.v||0,normal=Math.abs(r.vx||0),kind='rail',side=1,jump}=r.impact||{};
  const car=kind==='car',soft=kind==='rider';
  // A rider clipping a rail at a shallow angle still carries considerable
  // energy. A car contributes closing speed even if the board hardly moves.
  const load=Math.hypot(speed*(soft?.69:.86),normal*(car?.84:soft?.73:1.31));
  const hard=ramp(load,11,35);
  const slam=ramp(normal,2,14);
  const angle=car?ramp(normal,9,44):ramp(normal/Math.max(5,speed),.032,.42);
  const outward=car||soft?1:ramp(side*(r.vx||0),.2,4.4);
  // Each wheel takes its own hit. The leading truck and the side of
  // contact bear more load. Neither an explosion nor a missing wheel
  // changes any of the other rolls.
  const wheel=(left,front)=>hard*(.11+(side===(left?-1:1)?.12:0)+(front?.039:0)+.036*slam);
  const shoe=(left)=>ramp(load,8,39)*(.109+.041*slam+(side===(left?-1:1)?.046:0));
  return {
    blast:.0001*ramp(load,15,34),
    wheelFL:wheel(true,true),wheelFR:wheel(false,true),
    wheelRL:wheel(true,false),wheelRR:wheel(false,false),
    helmet:ramp(load,12,36)*(.44+.136*slam),
    shoeL:shoe(true),shoeR:shoe(false),
    eject:jump?ramp(load,10,33)*ramp(jump.reach,-1.5,5.5)*.78:
      ramp(load,9,31)*angle*outward*(car?.63:soft?.32:.73)
  };
}

export function rollWreck(r,override,rng=Math.random){
  const odds=override==null?wreckOdds(r):null;
  const events={};
  for(const key of wreckKeys)events[key]=odds?rng()<odds[key]:override[key]===true;
  return events;
}

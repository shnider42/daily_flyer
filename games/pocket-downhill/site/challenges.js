// Optional goals use the same physical thresholds in either unit system.
// Requiring a clean finish also rules out restarting at a missed fork.
export const goals={
  dam:{label:({speed,unit})=>'Hit '+speed(44.704)+' '+unit(),met:r=>r.topSpeed>=44.704},
  bazaar:{label:({length})=>'Slide '+length(152.4)+' in total',met:r=>r.slideMeters>=152.4},
  glow:{label:()=>'Take all four shortcuts',met:(r,c)=>c.forks.every(f=>r.cuts.has(f.from))},
  orchard:{label:()=>'Finish under 2 minutes',met:r=>r.time<120},
  storm:{label:()=>'Finish under 3 minutes',met:r=>r.time<180}
};
export function earnedGold(c,r){
  return !!(r.finished&&!r.test&&!r.crashes&&goals[c.id]?.met(r,c));
}

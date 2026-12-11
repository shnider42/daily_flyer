// A refresh interval just above 16.67ms must not double full simulation work.
// Bound each update below the world contract's 33ms limit, and stop catch-up
// after five steps so a stalled frame cannot spiral into more stalled frames.
export function frameStepPlan(seconds) {
  const elapsed=Math.min(.16,Math.max(0,Number.isFinite(seconds)?seconds:0));
  const steps=Math.max(1,Math.min(5,Math.ceil(elapsed/.032)));
  return {elapsed,steps,step:elapsed/steps};
}

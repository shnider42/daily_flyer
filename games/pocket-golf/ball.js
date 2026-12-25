// Distances are in yards. Only the displayed sphere and contact shadow get
// a visibility allowance. Spin, cup size and shot samples stay at true scale.
export const BALL_RADIUS=.02333

function smooth(x){
  const u=Math.max(0,Math.min(1,x))
  return u*u*(3-2*u)
}

export function ballDisplay({active,shortEdge,pixelRatio,unitsPerPx,sampleY,groundY,turfY,lift}){
  // The simulation uses the continuous height field. Follow the rendered
  // triangle near contact and blend back to the real trajectory in the air.
  const above=Math.max(0,sampleY-groundY),delta=groundY-turfY
  const clearance=above+delta*smooth(above/Math.max(.6,2*Math.abs(delta)))+lift
  // Use the short edge so the same phone gets the same apparent size after
  // rotation. Keep at least 2.4 framebuffer pixels even on low resolution.
  const groundPx=Math.max(1.4,Math.min(2.05,1+shortEdge*.001))
  const minPx=Math.max(1.2/pixelRatio,groundPx+.46*smooth(clearance/6))
  const radius=active?Math.max(BALL_RADIUS,minPx*unitsPerPx):BALL_RADIUS
  // An enlarged sphere must touch the grass at impact without swallowing
  // small bounces. Keep its actual center once it is clear of the turf.
  const center=radius-(radius-BALL_RADIUS)*smooth(clearance/Math.max(1,3*radius))
  return {radius,clearance,y:turfY+clearance+center}
}

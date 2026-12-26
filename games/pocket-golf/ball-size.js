import {clamp} from './physics.js'

// Yards. Gameplay, address and the position used for the shadow are independent
// of any magnification used to keep a distant shot legible.
export const ballRadius=.02333
export const defaultBallSize=1

export function displayRadius(size,unitsPerPixel,clearance,width,height,pixelRatio){
  if(size===0)return ballRadius
  // Keep the former follow-camera size as a visibility option.
  if(size===2)return Math.max(ballRadius,clamp(height*.0032,2.65,3.1)*unitsPerPixel)

  // A small core measured in CSS pixels. Use the shorter edge so rotating
  // a phone doesn't change the apparent size of a distant drive.
  const edge=Math.min(width,height)
  const ground=clamp(1.25+edge*.0015,1.8,3.2)
  const t=clamp((clearance-1)/11,0,1)
  const diameter=ground*(1+.34*t*t*(3-2*t))
  // At low graphics settings retain enough samples for the lit hemisphere.
  const pixels=Math.max(diameter,2.1/pixelRatio)
  return Math.max(ballRadius,.5*unitsPerPixel*pixels)
}

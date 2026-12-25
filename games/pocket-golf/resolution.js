// 0 and 1 are existing saved Battery and High preferences. Scale only the
// WebGL buffer. The HUD, controls and camera stay in CSS pixels.
export const AUTO=2
export function pixelScale(mode,width,height,dpr,budget){
  const pixels=mode===0?950000:mode===1?3000000:budget
  return Math.min(dpr,mode===0?1:1.8,Math.sqrt(pixels/(width*height)))
}
export class AutoResolution{
  constructor(width,height,dpr){
    const area=width*height
    this.max=Math.min(3000000,area*Math.min(dpr,1.8)**2)
    this.min=Math.min(this.max,Math.max(440000,Math.min(950000,area*.68)))
    this.budget=Math.min(1950000,this.max)
    this.reset()
  }
  reset(){
    this.frames=this.elapsed=this.slow=this.fast=0
  }
  sample(ms){
    // A single expensive frame, tab switch or hole load isn't a trend.
    if(ms<=0||ms>2500){this.reset();return false}
    // Limit the weight of a single stall, but still respond to a series
    // of very slow frames on a software renderer.
    ms=Math.min(125,ms)
    this.frames++
    this.elapsed+=ms
    if(ms>36)this.slow++
    if(ms<20)this.fast++
    if(this.frames<18||this.elapsed<1200)return false
    const before=this.budget
    if(this.slow>this.frames*.25)this.budget=Math.max(this.min,before*.78)
    else if(this.elapsed<4200&&this.fast>this.frames*.92)return false
    else if(this.fast>this.frames*.92)this.budget=Math.min(this.max,before*1.09)
    this.reset()
    return before!==this.budget
  }
}

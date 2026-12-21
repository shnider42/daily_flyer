// Coordinates in each clearing are metres along (u) and across (v) the approach.
// These are ordinary terrain. Launch velocity, clearance and landing all come
// from the suspension and contact model rather than scripted impulses.
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const mix=(a,b,t)=>a+(b-a)*smooth(t)

function sandstone(u,v) {
  // The chute has two exits. Aim high for the caprock or bank around its
  // narrow face along the dry riverbed. The outside banks work as quarterpipes.
  const bank=10*smooth((v-9)/18)
  if(u<64)return bank+mix(8,-4,(u-6)/58)
  if(u<96)return bank-4+7*((u-64)/32)**2
  const gully=bank+mix(3,-4,(u-96)/18)
  const shelf=8+8*smooth((u-172)/28)+5*smooth((u-212)/26)
  const rim=shelf-21*smooth((u-238)/66)
  return gully+(rim-gully)*Math.min(1,Math.max(0,(u-152)/10))*smooth((16-v)/8)
}

function trestle(u,v) {
  // A broken logging road. The close pair of gaps can be skipped in a
  // single charged jump or ridden as separate kickers.
  let rail=0
  if(u<=60)rail=mix(22,10,(u-4)/56)
  else if(u<=96)rail=10+6*((u-60)/36)**2
  else if(u<108)rail=mix(16,0,(u-96)/12)
  else if(u<126)rail=mix(0,13,(u-116)/10)
  else if(u<156)rail=13+4*(Math.max(0,u-132)/24)**2
  else if(u<162)rail=mix(17,0,(u-156)/6)
  else if(u<168)rail=mix(0,13,(u-162)/6)
  else if(u<216)rail=13+4*(Math.max(0,u-192)/24)**2
  else if(u<228)rail=mix(17,0,(u-216)/12)
  else rail=11*smooth((u-236)/10)*(1-smooth((u-246)/60))
  const width=10-4*smooth((u-30)/40)+4*smooth((u-228)/22)
  return mix(rail,0,(v-width)/mix(22,6,(u-16)/60))
}

export function backcountry(alpine) {
  const d=alpine?-1:1, x=-404*d, z=alpine?366:-360
  const point=(u,v)=>({x:x+u*d,z:z+v*d})
  function contains(px,pz,r=0){
    const u=(px-x)*d
    return u>=-32-r && u<=336+r && Math.abs(pz-z)<40+r
  }
  function terrain(px,pz,y){
    if(!contains(px,pz))return y
    const u=(px-x)*d,v=Math.abs(pz-z)
    const h=alpine?trestle(u,v):sandstone(u,v)
    return mix(y,h,Math.min((u+32)/30,(336-u)/32,(40-v)/16))
  }
  function clear(obstacles) {
    // Preserve the original seeded placement everywhere else, including
    // objects rejected during generation due to their neighbours.
    const kept=obstacles.filter(o=>!contains(o.x,o.z,o.r+2))
    if(!alpine)for(const side of [-1,1]){
      for(const [u,v,r,h] of [[94,24,6,24],[132,18,8,49],[152,26,6,27],[228,20,7,37]]){
        kept.push({...point(u,v*side),r,h:h+side*4,type:'mesa'})
      }
    }
    return kept
  }
  return {name:alpine?'Sawtooth Trestle':'Needle Gap',x,z,yaw:d*Math.PI/2,d,point,contains,terrain,clear}
}

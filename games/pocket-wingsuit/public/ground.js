import {smooth, mix, clamp, center, glide, pad} from './flight.js'
function hash(x,y){
  let h=Math.imul(x,1597334677)^Math.imul(y,3812015801)
  h=Math.imul(h^(h>>>16),2246822519)
  return ((h^(h>>>13))>>>0)/4294967296
}
export function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y)
  const u=smooth(0,1,x-i),v=smooth(0,1,y-j)
  return mix(mix(hash(i,j),hash(i+1,j),u),mix(hash(i,j+1),hash(i+1,j+1),u),v)
}
const ridge=(x,y)=>1-Math.abs(2*noise(x,y)-1)
export function ground(i){
  const axis=[0]
  for(let k=0;k<78;k++)axis.push(axis[k]+(k<32?14:k<53?34:k<68?89:310))
  const xs=axis.slice(1).reverse().map(x=>-x).concat(axis)
  const nx=xs.length,nz=269,z0=-800,dz=25
  const heights=new Float32Array(nx*nz)
  const channels=new Float32Array(nz)
  for(let j=0;j<nz;j++){
    const d=j*dz+z0,c=center(i,d)
    channels[j]=c
    for(let k=0;k<nx;k++){
      const x=xs[k],l=Math.abs(x-c),p=x+1401*i,q=d+600*i
      const A=noise(p/401,q/427),B=ridge(p/224,q/286),C=noise(p/117,q/91),F=ridge(p/55,q/53)
      const r=ridge(p/851+1.39,q/977-.7)
      const n=(A-.5)*170+B*117+C*54+F*28+noise(p/24,q/23)*16
      const opening=smooth(3470,4250,d)
      const edge=l+(A-.5)*100+15*(C-.5)
      let h
      if(i===0){
        const floor=glide(d)-148-42*Math.sin(d/330)-23*Math.cos(d/139)
        const flank=Math.max(0,edge-112-280*opening-80*(1-smooth(550,1700,d)))
        const range=(.61+r*r*.79)*(.63+A*.59)
        const mass=Math.min(flank*1.08,1050+470*r)*range
        h=floor+(15*C+9*F)+mass+(n-125)*smooth(22,375,flank)*1.79+smooth(110,510,l)*((r-.5)*215+22*F)
      }else if(i===1){
        const floor=glide(d)-126-38*Math.sin(d/301)
        const wall=edge-94-240*opening+(B-.5)*89+45*(F-.4)-95*(1-smooth(280,980,d))
        const rise=smooth(0,178,wall)*(290+170*A)+(Math.max(0,wall-165)*.3)+
          smooth(340,590,wall)*(r*410)+smooth(.48,.67,A)*smooth(44,90,wall)*212
        h=floor+rise+8*C+smooth(0,106,wall)*(n-115)*.6
      }else{
        const drop=smooth(0,3440,d)
        const base=glide(d)-218-drop*300
        const cliff=smooth(450,1600,edge)*(n+1150*r*r+420*A)
        h=base+cliff+Math.min(1,l/290)*(n-60)
        if(d>2900&&l<640)h*=1-smooth(2900,3410,d)
      }
      const platform=smooth(390,162,Math.hypot(x,d-pad.d))
      const back=smooth(4630,5620,d)
      h=Math.max(i===2?3:8,h+back*(150+875*r+2*n))
      heights[j*nx+k]=mix(h,pad.y,platform)
    }
  }
  function height(x,d){
    let lo=0,hi=nx-1
    while(hi-lo>1){const m=(lo+hi)>>1;if(x<xs[m])hi=m;else lo=m}
    const row=clamp((d-z0)/dz,0,nz-1.0001),j=Math.floor(row)
    const f=clamp((x-xs[lo])/(xs[hi]-xs[lo]),0,1),g=row-j
    const a=j*nx+lo,b=a+nx,h=heights
    // Same diagonal as the rendered terrain. No analytical approximation at impact.
    if(f+g<=1)return h[a]*(1-f-g)+f*h[a+1]+g*h[b]
    return h[b+1]*(f+g-1)+(1-f)*h[b]+(1-g)*h[a+1]
  }
  return {xs,nx,nz,dz,z0,heights,channels,height}
}

/** First segment hit on a finite vertical cylinder, or 1 if unobstructed. */
export function segmentCylinderHit(a,b,c,bottom=0,padding=.08){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  const ox=a.x-c.x,oz=a.z-c.z,r=c.r+padding,A=dx*dx+dz*dz,C=ox*ox+oz*oz-r*r;
  let lo=0,hi=1;
  if(A<1e-10){if(C>0)return 1;}
  else{
    const B=2*(ox*dx+oz*dz),disc=B*B-4*A*C;
    if(disc<0)return 1;
    const root=Math.sqrt(disc);
    lo=Math.max(lo,(-B-root)/(2*A));hi=Math.min(hi,(-B+root)/(2*A));
    if(lo>hi)return 1;
  }
  if(Math.abs(dy)<1e-10){if(a.y<bottom||a.y>c.height)return 1;}
  else{
    const y1=(bottom-a.y)/dy,y2=(c.height-a.y)/dy;
    lo=Math.max(lo,Math.min(y1,y2));hi=Math.min(hi,Math.max(y1,y2));
    if(lo>hi)return 1;
  }
  return lo>=0&&lo<=1?lo:1;
}

/**
 * First contact with a sphere along a segment, or 1 if unobstructed.
 * A segment starting on/inside the sphere contacts at 0. As with the cylinder
 * helper, contact exactly at the far endpoint shares the no-hit sentinel 1.
 */
export function segmentSphereHit(a,b,center,radius){
  if(!a||!b||!center||![a.x,a.y,a.z,b.x,b.y,b.z,center.x,center.y,center.z,radius].every(Number.isFinite)||radius<0)return 1;
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
  const ox=a.x-center.x,oy=a.y-center.y,oz=a.z-center.z;
  const A=dx*dx+dy*dy+dz*dz,C=ox*ox+oy*oy+oz*oz-radius*radius;
  if(C<=0)return 0;
  if(A<1e-16)return 1;
  const halfB=ox*dx+oy*dy+oz*dz;
  if(halfB>=0)return 1; // Outside and moving away from the center.
  let discriminant=halfB*halfB-A*C;
  const tolerance=Number.EPSILON*8*(halfB*halfB+A*Math.abs(C)+1);
  if(discriminant < -tolerance)return 1;
  discriminant=Math.max(0,discriminant);
  // C / q avoids cancellation for the nearer root when C is small.
  const q=-halfB+Math.sqrt(discriminant),t=C/q;
  return Number.isFinite(t)&&t>=0&&t<=1?t:1;
}

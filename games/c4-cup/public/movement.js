// Track space is only a way to locate a point, never a source of steering.
// World forward = (sin(yaw), -cos(yaw)), right = (cos(yaw), sin(yaw)).
export const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function moveWorld(track,obj,dx,dz,from=track.at(obj.s)){
 const sn=Math.sin(from.heading),cs=Math.cos(from.heading);
 const x=from.x+obj.d*cs+dx,z=from.z+obj.d*sn+dz;
 obj.s+=(sn*dx-cs*dz)/Math.max(.28,1-obj.d*from.curve);
 // Solve for the local road normal through the actual endpoint. Starting at
 // the previous station keeps the same branch through hairpins, leaves s
 // unwrapped over the timing line, and never selects a nearby parallel road.
 for(let pass=0;;pass++){
  const p=track.at(obj.s),s=Math.sin(p.heading),c=Math.cos(p.heading);
  const rx=x-p.x,rz=z-p.z;
  const error=rx*s-rz*c;
  obj.d=rx*c+rz*s;
  if(Math.abs(error)<1e-7||pass===4)return p;
  obj.s+=error/Math.max(.28,1-obj.d*p.curve)
 }
}

// Unit outward normal and penetration for the actual edge, including
// tapered run-off areas. The road's XZ frame is used for contact only.
export function rail(track,obj,p,margin,wallDistance){
 const sign=obj.d<0?-1:1,s=obj.s;
 const edge=wallDistance(track,s,sign)-margin;
 if(Math.abs(obj.d)<=edge)return null;
 const slope=sign*(wallDistance(track,s+.5,sign)-wallDistance(track,s-.5,sign));
 const yaw=p.heading+Math.atan2(slope,Math.max(.28,1-sign*edge*p.curve));
 obj.d=sign*edge;
 return {x:sign*Math.cos(yaw),z:sign*Math.sin(yaw)}
}

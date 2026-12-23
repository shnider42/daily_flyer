import {lime,laguna,daytona,glen,glenGP,roadProfile} from './route-data.js';
// Distances refer to the in-game centreline. Curvature is positive to the right.
const routes=[lime,laguna,daytona,glen,glenGP];
const wrap=(a,n)=>((a%n)+n)%n;
function uniform(pts,N){
 let ds=[0]; for(let i=0;i<pts.length;i++){let a=pts[i],b=pts[(i+1)%pts.length];ds.push(ds[i]+Math.hypot(a[0]-b[0],a[1]-b[1]));}
 const length=ds[pts.length]; let k=0;
 const out=Array.from({length:N},(_,i)=>{
  let s=i/N*length;while(ds[k+1]<s)k++;
  const a=pts[k],b=pts[(k+1)%pts.length],f=(s-ds[k])/(ds[k+1]-ds[k]);return [a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
 });return {out,length}
}
function course(info,id){
 const N=info.size;
 let ps=uniform(info.line,N).out;
 // Circular moving averages round corners before resampling by arc length.
 const r=Math.round(info.smooth*.87);
 for(let j=0;j<4;j++){
  let sum=[0,0],len=2*r+1;
  function add(k,sign){const p=ps[wrap(k,N)];sum[0]+=sign*p[0];sum[1]+=sign*p[1]}
  for(let l=-r;l<=r;l++)add(l,1);
  ps=ps.map((_,i)=>{let p=[sum[0]/len,sum[1]/len];add(i-r,-1);add(i+r+1,1);return p;});
 }
 let {out,length}=uniform(ps,N),scale=N/length;
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 const hh=out.map(([x,z],i)=>{let a=out[wrap(i-3,N)],b=out[(i+3)%N];return Math.atan2(b[0]-a[0],a[1]-b[1])});
 function delta(a,b){return wrap(b-a+Math.PI,Math.PI*2)-Math.PI}
 const points=out.map(([x,z],i)=>{
  x*=scale;z*=scale;minX=Math.min(minX,x);minZ=Math.min(minZ,z);maxX=Math.max(maxX,x);maxZ=Math.max(maxZ,z);
  let curve=delta(hh[wrap(i-7,N)],hh[(i+7)%N])/14;
  return {x,z,...roadProfile(info,i),heading:hh[i],curve};
 });
 const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;
 points.forEach(p=>{p.x-=cx;p.z-=cz});
 function at(s){
  const w=wrap(s,N),i=w|0,f=w-i,a=points[i],b=points[(i+1)%N];
  return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,y:a.y+(b.y-a.y)*f,heading:a.heading+delta(a.heading,b.heading)*f,curve:a.curve+(b.curve-a.curve)*f,bank:a.bank+(b.bank-a.bank)*f}
 }
 return {...info,id,length:N,at,points,w:maxX-minX,h:maxZ-minZ};
}
export const tracks=routes.map(course);

// Analytic free flight with linear drag. All parameters are game approximations.
export function advance(position, velocity, seconds, drag = 0, gravityScale = 1) {
  const decay = Math.exp(-drag * seconds);
  const travel = drag > 1e-7 ? (1 - decay) / drag : seconds;
  const fall = drag > 1e-7 ? (seconds - travel) / drag : seconds * seconds / 2;
  return {
    position: { x: position.x + velocity.x * travel, y: position.y + velocity.y * travel - 9.81 * gravityScale * fall, z: position.z + velocity.z * travel },
    velocity: { x: velocity.x * decay, y: velocity.y * decay - 9.81 * gravityScale * travel, z: velocity.z * decay },
  };
}
export function zeroAngle(distance, velocity, drag = 0, gravityScale = 1) {
  const ratio = Math.min(.95, drag * distance / velocity);
  const time = drag > 1e-7 ? -Math.log(1 - ratio) / drag : distance / velocity;
  const p = advance({x:0,y:0,z:0}, {x:0,y:0,z:-velocity}, time, drag, gravityScale).position;
  return Math.atan2(-p.y, distance);
}
export function groupSize(points) {
  let largest=0;
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++)largest=Math.max(largest,Math.hypot(points[i].x-points[j].x,points[i].y-points[j].y));
  return largest;
}
export class ShotSimulation {
  constructor({onImpact=()=>{},onComplete=()=>{},onTravel=()=>{}}={}){this.projectiles=[];this.shots=new Map();this.nextId=1;this.onImpact=onImpact;this.onComplete=onComplete;this.onTravel=onTravel;}
  fire(origin,direction,weapon,{aimed=true,steady=false,zero=50,heat=0,rng=Math.random}={}){
    const id=this.nextId++, pellets=weapon.pellets||1;
    const shot={id,weapon,remaining:pellets,score:0,hit:false,impacts:[],elapsed:0};this.shots.set(id,shot);
    const yaw=Math.atan2(-direction.x,-direction.z), pitch=Math.asin(Math.max(-1,Math.min(1,direction.y)))+zeroAngle(zero,weapon.velocity,weapon.drag,weapon.gravityScale??1);
    for(let i=0;i<pellets;i++){
      const spread=weapon.dispersion*(aimed?1:3.2)*(steady?.7:1)*(1+heat*.16)+(pellets>1?weapon.pelletSpread:0);
      const a=rng()*Math.PI*2,r=Math.sqrt(rng())*spread,yp=yaw+Math.cos(a)*r,pp=pitch+Math.sin(a)*r;
      const velocity={x:-Math.sin(yp)*Math.cos(pp)*weapon.velocity,y:Math.sin(pp)*weapon.velocity,z:-Math.cos(yp)*Math.cos(pp)*weapon.velocity};
      this.projectiles.push({shot,position:{...origin},velocity,age:0,travel:0});
    }
    return id;
  }
  step(dt,world){
    for(let i=this.projectiles.length-1;i>=0;i--){
      const p=this.projectiles[i];let remaining=dt,finished=false;
      while(remaining>1e-6&&!finished){
        const step=Math.min(remaining,1/120),prev=p.position,n=advance(prev,p.velocity,step,p.shot.weapon.drag,p.shot.weapon.gravityScale??1);
        const segmentLength=Math.hypot(n.position.x-prev.x,n.position.y-prev.y,n.position.z-prev.z);
        const hit=world.hitTest(prev,n.position);
        if(hit){
          const hitDistance=Number.isFinite(hit.distance)?hit.distance:hit.point?Math.hypot(hit.point.x-prev.x,hit.point.y-prev.y,hit.point.z-prev.z):segmentLength;
          const fraction=Math.max(0,Math.min(1,hitDistance/(segmentLength||1))),impactFlight=advance(prev,p.velocity,step*fraction,p.shot.weapon.drag,p.shot.weapon.gravityScale??1);
          p.position=hit.point?{x:hit.point.x,y:hit.point.y,z:hit.point.z}:impactFlight.position;p.velocity=impactFlight.velocity;p.age+=step*fraction;p.travel+=segmentLength*fraction;
          this.onTravel(prev,p.position,p.shot.weapon);
          p.shot.elapsed=Math.max(p.shot.elapsed,p.age);
          const context={velocity:{...p.velocity},normal:hit.normal?{x:hit.normal.x,y:hit.normal.y,z:hit.normal.z}:undefined,travel:p.travel,localX:hit.localX,localY:hit.localY,shotId:p.shot.id,pelletCount:p.shot.weapon.pellets||1};
          const result=world.impact(hit,p.shot.weapon,context)||{};
          if(result.response?.contact===false||result.response?.outcome==='pass-through'){
            // A target may have broken or opened since collision selection. A
            // rejected contact is empty space, with no score, flash or sound.
            this.onTravel(p.position,n.position,p.shot.weapon);p.position=n.position;p.velocity=n.velocity;p.age+=step*(1-fraction);p.travel+=segmentLength*(1-fraction);p.shot.elapsed=Math.max(p.shot.elapsed,p.age);
            remaining-=step;continue;
          }
          const targetHit=Boolean(hit.target);
          p.shot.hit ||= targetHit;p.shot.score=Math.max(p.shot.score,result.score??hit.score??0);
          const info={...hit,...result,flightTime:p.age,shotId:p.shot.id,weapon:p.shot.weapon,targetHit,impactVelocity:{...p.velocity},travel:p.travel};
          if(targetHit)p.shot.impacts.push(info);this.onImpact(info,p.shot);finished=true;
        }else{
          this.onTravel(prev,n.position,p.shot.weapon);
          p.position=n.position;p.velocity=n.velocity;p.age+=step;p.travel+=segmentLength;p.shot.elapsed=Math.max(p.shot.elapsed,p.age);
          if(p.age>8||p.travel>1100||p.position.y < -10)finished=true;
        }
        remaining-=step;
      }
      if(finished){this.projectiles.splice(i,1);p.shot.remaining--;if(!p.shot.remaining){this.shots.delete(p.shot.id);this.onComplete(p.shot);}}
    }
  }
  clear(){this.projectiles.length=0;this.shots.clear();}
}

// The authoritative simulation owns the rotation, bounce and landing. Angles
// are unwrapped for smooth interpolation between 15 Hz network snapshots.
const {abs,cos,sin,PI,min,max,exp}=Math;
const sat=x=>min(1,max(0,x));
export function launch(c,load,fore,side,source){
 const w=c.wear;
 if(!c.dnf||load<16)return;
 c.wreckAge=0;
 const energy=sat((load-15)/46),sideLoad=abs(side);
 const entry=source?.entry??load,along=abs(source?.tangent||0);
 // A corner catching while there is still a lot of forward momentum
 // levers the car over. Square impacts instead kick the far end up.
 const trip=source?.wall?
   sideLoad>.52 && (along>25||abs(fore)<.18&&entry>34) && load>25:
   sideLoad>.65&&load>30;
 const kick=trip?min(1,(entry-24)/40)*sat(load/39):0;
 c.vy=1.05+energy*3.8+kick*2.4;
 c.rollRate=-(side<0?-1:1)*(sideLoad*(.45+energy*.74)+kick*6.45);
 c.pitchRate=-fore*(.6+energy*1.18);
 c.wreckActive=true;
 if(trip){
  c.yawRate+=Math.sign(side)*(-1.25-2*energy)*Math.sign(fore||1);
  w.snag=!!source?.wall;
 }
 c.yawRate=Math.max(-6.3,Math.min(6.3,c.yawRate));
}
// Support height of a rounded cross-section, measured at a pivot 0.5 m above
// ground. Pitch raises the more intact end clear of the track at touchdown.
function support(c){
 const sr=abs(sin(c.roll)),sp=abs(sin(c.pitch));
 const roof=(1-cos(c.roll))*.5;
 const length=1.86-.79*c.wear.collapse[c.pitch>0?1:0];
 return (Math.hypot(.50,.74*sr)-.5)+roof*(.14-.08*c.wear.roof)+sp*length;
}
export function tumble(c,dt){
 c.wreckAge+=dt;
 c.landing=max(0,c.landing-3*dt);
 if(!c.wreckActive)return;
 const w=c.wear;
 c.vy-=9.81*dt;
 c.lift+=c.vy*dt;
 c.roll+=c.rollRate*dt;
 c.pitch+=c.pitchRate*dt;
 c.rollRate*=exp(-.26*dt);
 c.pitchRate*=exp(-1.1*dt);
 const height=support(c);
 if(c.lift>height)return;
 c.lift=height;
 const landing=max(0,-c.vy);
 if(landing>1.2){
  c.landing=min(1,landing/5.6);
  if(cos(c.roll)<-.33){
   w.roof=min(1,w.roof+landing*.16);
   w.glass[0]=min(1,w.glass[0]+.7);w.glass[1]=1;
  }
  c.speed*=.93;c.sideSpeed*=.89;
  c.yawRate*=.78;
  c.rollRate*=.66;
  c.pitchRate*=.46;
 }
 c.vy=landing>1.25?landing*.28:0;
 // Contact torque settles onto either the roof or the floor. The spring
 // term vanishes in flight, so there is no mid-air self-righting.
 const rest=PI*Math.round(c.roll/PI);
 c.rollRate+=(rest-c.roll)*65*dt;
 c.rollRate*=exp(-dt*9);
 c.pitchRate-=c.pitch*105*dt;
 c.pitchRate*=exp(-dt*12);
 if(c.wreckAge>4.7 || (c.wreckAge>.45&&abs(c.roll-rest)+abs(c.pitch)<.008&&abs(c.rollRate)+abs(c.pitchRate)+abs(c.vy)<.065)){
  c.roll=rest;c.pitch=c.pitchRate=c.rollRate=c.vy=0;
  c.lift=support(c);c.wreckActive=false
 }
}

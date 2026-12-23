// Early C4 impact model. All speeds are normal delta-v in m/s. This is game
// tuning, not measured crush data. Corner order FL, FR, RL, RR. Axles F, R.
// Skin order nose, front corners, doors, rear quarters, tail.
const corners=()=>[0,0,0,0];
const unit=x=>Math.min(1,Math.max(0,x));
const excess=(v,threshold)=>Math.max(0,v-threshold);
const add=(obj,key,dose)=>{obj[key]=unit(obj[key]+dose)};
const peak=a=>Math.max(...a);
export function newWear(){
 return {front:0,rear:0,left:0,right:0,skin:Array(8).fill(0),bumper:corners(),frame:corners(),
  wheels:corners(),suspension:corners(),brakes:corners(),springs:[0,0],glass:[0,0],axle:[0,0],
  hood:0,rack:0,engine:0,radiator:0,temp:0,oil:0,oilLeak:0,fire:false,failure:'',
  hits:0,zone:0,mph:0,shock:0};
}
// Only used to classify a damaged car. No handling force is derived from a
// global "health" pool. A missing wheel and an oil leak have distinct results.
function severity(c){
 const w=c.wear;
 c.damage=c.dnf?1:Math.min(.99,.17*peak(w.skin)+.05*peak(w.bumper)+.18*peak(w.frame)
  +.22*peak(w.wheels)+.1*peak(w.suspension)+.07*peak(w.brakes)+.08*peak(w.axle)
  +.18*w.engine+.1*w.radiator+.1*w.oil+.04*w.temp)
}
function retire(c,reason,fire=false){
 const w=c.wear;
 w.failure=reason;w.fire=fire;c.dnf=true;c.damage=1;
 c.clean=c.braking=c.drafting=false;c.rpm=c.throttle=0;
 // Preserve the post-collision velocity. The disabled car skids to rest.
 c.ghost=1
}
function fracture(w,j,dose){
 // Previous fractures propagate rather than healing between contacts.
 add(w.skin,j,dose*(1+.45*w.skin[j]))
}
export function strike(c,speed,fore=1,side=0,longOffset=0,latOffset=0){
 if(speed<=2||c.dnf||c.finishTime||c.serviceTime>0)return;
 const w=c.wear,magnitude=Math.hypot(fore,side)||1;
 fore/=magnitude;side/=magnitude;
 const x=Math.abs(fore),y=Math.abs(side);
 const bias=Math.max(-1,Math.min(1,side*2.4+latOffset*1.5));
 const end=Math.max(-1,Math.min(1,fore*2.4+longOffset*1.75));
 const location=Math.abs(end*bias),axle=end>=0?0:1,right=bias>0?1:0;
 const atDoor=y>.65&&Math.abs(end)<.55;
 const zone=atDoor?3+right:location>.32?(axle?5:1)+right:axle?7:0;
 const near=2*axle+right;
 const headOn=x>.72;
 // A fresh honeycomb and flexible fascia can take a bump. A spent section
 // passes a later blow directly to the bar, rail and radiator support.
 const share=Math.abs(bias),packed=w.bumper[near]*(.5+.5*share)+w.bumper[near^1]*(.5-.5*share);
 const shield=x*(1-.45*location)*(1-packed);
 const transmitted=excess(speed,1.65+shield*3.7);
 const load=speed-2;
 const cornerLoad=load*(.015+.0021*load)*(.18+.6*location+.28*y);
 const skinDose=transmitted*(.024+.00185*transmitted);
 const skin=w.skin;
 fracture(w,zone,skinDose);
 if(location>.32&&!atDoor){
  fracture(w,axle?7:0,skinDose*x*.42);
  fracture(w,3+right,skinDose*y*.22)
 }else if(!atDoor){
  fracture(w,axle?5:1,skinDose*.39*(1-bias));
  fracture(w,axle?6:2,skinDose*.39*(1+bias))
 }else{
  fracture(w,1+right,skinDose*.19);
  fracture(w,5+right,skinDose*.16)
 }
 w.front=Math.max(skin[0],.68*skin[1],.68*skin[2]);
 w.rear=Math.max(skin[7],.68*skin[5],.68*skin[6]);
 w.left=Math.max(skin[3],.86*skin[1],.86*skin[5]);
 w.right=Math.max(skin[4],.86*skin[2],.86*skin[6]);
 w.hits++;w.zone=zone;w.mph=Math.round(speed*2.23694);
 w.shock=unit(transmitted/(atDoor?18:28));
 for(let i=0;i<4;i++){
  const row=i<2?end:-end,col=i%2?bias:-bias;
  const local=(.55+.45*row)*(.58+.42*col);
  if((i>>1)===axle){
   const compression=excess(speed*x,1.8);
   add(w.bumper,i,compression*(.059+.005*compression)*(.77+.23*col)*(.88+.12*col))
  }
  // Rail ends and suspension pickup points move permanently at high loads.
  // An intrusion through the sill loads both ends on that side.
  const intrusion=atDoor?excess(speed,5.5)*(.75+.25*row)*(.55+.45*col):0;
  const rail=excess(transmitted,headOn?6:9)*Math.sqrt(local);
  add(w.frame,i,rail*rail*(headOn?.00305:.00214)+intrusion*intrusion*.00345);
  const dose=cornerLoad*local;
  const tire=w.wheels[i]+dose;
  w.wheels[i]=w.wheels[i]>=.98 || (tire>=.98&&dose>.38)?1:Math.min(.97,tire);
  const linkage=excess(load,2)*(.013+.00152*load)*local*(.31+.72*location+.1*y);
  add(w.suspension,i,linkage);
  // A hose can be pulled apart when the knuckle travels out of its arc.
  add(w.brakes,i,excess(linkage,.195)*1.29);
  if(w.wheels[i]>=.98)w.brakes[i]=1;
  add(w.springs,i>>1,excess(linkage,.29)*.94);
  if(i<2)w.rack=Math.max(-1,Math.min(1,w.rack+(i?1:-1)*excess(linkage,.09)*.87));
  else add(w.axle,i-2,excess(linkage,.21)*1.31);
 }
 // A damaged clamshell can rise on its mounts. Rear hatch glass lets go
 // earlier than the laminated front screen, which remains in its surround.
 add(w,'hood',excess(transmitted,6)*(.047+.002*transmitted)*Math.max(0,end));
 add(w.glass,0,excess(transmitted,8)*.056*(.35+.65*Math.max(0,end)));
 add(w.glass,1,excess(transmitted,7)*.076*(.38+.62*Math.max(0,-end)));
 const frontal=speed*Math.max(0,fore);
 const cooling=excess(frontal,6-3.5*packed),motor=excess(frontal,10-3*packed);
 add(w,'radiator',cooling*(.036+.0008*cooling));
 add(w,'engine',motor*(.014+.00095*motor));
 // A corner blow can crack a pan or line without crushing the radiator.
 add(w,'oilLeak',excess(frontal,17)*.038+excess(speed,13)*.068*location*Math.max(0,end));
 const fire=frontal>=41||(w.temp>.81&&frontal>=22);
 if(fire)retire(c,'Engine fire',true);
 else if(atDoor&&(speed>=16||peak(w.frame)>.69))retire(c,'Side intrusion');
 else if(peak(w.frame)>=.93 || (headOn&&transmitted>=21.25))retire(c,'Uniframe failure');
 else if(peak(w.springs)>=.97)retire(c,'Spring fractured');
 else if(w.wheels.filter(v=>v>=.98).length>=2)retire(c,'Suspension failure');
 else if(w.engine>=1)retire(c,'Engine failure');
 else severity(c)
}

// A bent wheel can rub through a tire even after a quick tire change.
// Leaks continue on a trailing throttle, while hard running hastens seizure.
export function advanceHeat(c,dt){
 const w=c.wear;
 if(!w.hits||c.finishTime||c.dnf||c.serviceTime>0)return;
 const v=Math.abs(c.speed);
 if(v>1)for(let i=0;i<4;i++){
  const rub=w.suspension[i]-.38;
  if(rub>0&&w.wheels[i]<.6)w.wheels[i]=Math.min(.79,w.wheels[i]+dt*rub*v*(.0027+.002*Math.abs(c.steer)))
 }
 if(w.oilLeak>0){
  add(w,'oil',dt*w.oilLeak*(.016+.043*c.rpm/6600+.033*c.throttle));
  if(w.oil>.55)add(w,'engine',dt*(w.oil-.55)*(.16+.54*c.throttle))
 }
 if(w.radiator||w.temp){
  const heat=w.radiator*(.002+.076*c.throttle*c.throttle+.018*(.18+.82*c.throttle)*c.rpm/6600);
  const cooling=(1-w.radiator)*(.02+.00065*v);
  w.temp=unit(w.temp+(heat-cooling)*dt);
  if(w.temp>.72)add(w,'engine',dt*(w.temp-.72)*.46)
 }
 if(w.engine>=1)retire(c,w.oil>.68?'Oil starvation':'Engine overheated');
 else severity(c)
}

export const tireLoss=v=>v>=.98?1:v>=.6?.62+.36*(v-.6):.43*v;
// The game groups the hydraulic lines by axle. Until a line lets go the
// damaged caliper alone loses force and braking pulls to the stronger side.
export const brakeLoss=(w,i)=>Math.max(w.brakes[i],w.brakes[i^1])>=.8?1:w.brakes[i];

export function canService(c,kind='full'){
 if(!c?.wear||c.finishTime||c.dnf||c.serviceTime>0)return false;
 const w=c.wear;
 if(kind==='quick'&&w.wheels.some(v=>v>=.98))return false;
 const quick=w.wheels.some(v=>v>=.07)||w.temp>.12||w.oil>.08;
 if(kind==='quick')return quick;
 return quick||w.radiator>.001||w.oilLeak>.001||peak(w.suspension)>.04||
   peak(w.brakes)>.001||peak(w.springs)>.001||peak(w.axle)>.001||w.hood>.18||Math.abs(w.rack)>.02
}
export function needsService(c){
 const w=c.wear;
 return canService(c)&&(peak(w.wheels)>=.6||peak(w.brakes)>.45||peak(w.suspension)>.55||
  peak(w.axle)>.4||w.temp>.55||w.oil>.48||w.oilLeak>.28||Math.abs(w.rack)>.38||w.hood>.75)
}
export function repairSeconds(c,kind='full'){
 const w=c.wear;
 const tires=w.wheels.filter(v=>v>=.07).length;
 const stop=4+tires*2+(w.oil>.08||w.temp>.12?2:0);
 if(kind==='quick')return stop;
 // Parallel work, with a separate time cost for a tow and hub replacement.
 const tow=w.wheels.some(v=>v>=.98)?10:0;
 const corners=Math.ceil(peak(w.suspension)*13+peak(w.brakes)*5+peak(w.springs)*7+peak(w.axle)*9);
 const motor=Math.ceil(w.radiator*11+w.oilLeak*8+w.hood*3);
 return Math.max(7,stop+tow+Math.max(corners,motor))
}
export function repair(c,kind='full'){
 const w=c.wear;
 w.wheels.fill(0);w.oil=w.temp=0;
 if(kind!=='quick'){
  for(const a of [w.suspension,w.brakes,w.springs,w.axle])a.fill(0);
  w.radiator=w.oilLeak=w.rack=w.hood=0
 }
 // The crew cannot straighten the uniframe, unseize a bearing or replace the
 // shell, broken glass or bumper core in a roadside stop.
 severity(c)
}

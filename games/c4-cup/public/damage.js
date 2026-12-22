// Wear runs from 0 (intact) to 1. Temperature is excess above operating
// temperature. A zero reading means no thermal penalty, not a cold engine.
export function newWear() {
  return { front:0, rear:0, left:0, right:0, engine:0, radiator:0,
    temp:0, wheels:[0,0,0,0], fire:false };
}

const unit = x => Math.min(1,Math.max(0,x));
const add = (parts,key,dose) => { parts[key] = unit(parts[key] + dose); };

function severity(c) {
  const w = c.wear, [fl,fr,rl,rr] = w.wheels;
  const body = Math.max(w.front,w.rear,w.left,w.right);
  const wheel = Math.max(fl,fr,rl,rr);
  c.damage = c.dnf ? 1 : Math.min(.99, .25*body + .25*wheel + .03*(fl+fr+rl+rr)
    + .20*w.engine + .12*w.radiator + .06*w.temp);
}

function retire(c,fire) {
  c.dnf = true;
  c.wear.fire = fire;
  c.damage = 1;
  c.clean = c.drafting = false;
  c.throttle = c.rpm = c.speed = c.sideSpeed = c.yawRate = c.slip = 0;
  c.braking = false;
  // The stopped car remains visible but cannot block the circuit.
  c.ghost = 1;
}

// Inward loads are measured by the normal component of closing speed in m/s.
// fore and side point out from the struck panel. Fore is positive toward the
// nose, side is positive to the driver's right. Offsets are fractions of the
// half-length / half-width for offset bumper contacts and side swipes.
export function strike(c,speed,fore=1,side=0,longOffset=0,latOffset=0) {
  if (speed<=2 || c.dnf || c.finishTime || c.serviceTime>0) return;
  const w=c.wear;
  const magnitude = Math.hypot(fore,side)||1;
  fore/=magnitude; side/=magnitude;
  const x=Math.abs(fore), y=Math.abs(side), load=speed-2;
  const crush = load*(.019+.00175*load);
  add(w,fore>0?'front':'rear',crush*x);
  add(w,side>0?'right':'left',crush*y);
  // Resolve the corner receiving the blow. A square hit on the bumper shares
  // the load across the axle. The middle of a door shields both wheels.
  const right = Math.max(-1,Math.min(1,side*2.5+latOffset*1.5));
  const front = Math.max(-1,Math.min(1,fore*2.5+longOffset*1.75));
  const corner = Math.abs(right*front);
  const cornerLoad = load*(.015+.0021*load) * (.18+.60*corner+.28*y);
  for(let k=0;k<4;k++){
    const axle = k<2 ? front : -front, face = k%2 ? right : -right;
    const impact = cornerLoad*(.55+.45*axle)*(.58+.42*face);
    const hit = w.wheels[k] + impact;
    // Repeated small knocks can cause a puncture but a wheel only separates
    // when a fresh blow is strong enough to tear out the suspension.
    w.wheels[k] = w.wheels[k]>=.98 || hit>=.98 && impact>.38 ? 1 : Math.min(.97,hit);
  }
  // The nose protects the engine until its crush space is used up.
  const frontal = speed*Math.max(0,fore);
  const cooling = Math.max(0,frontal-6), motor = Math.max(0,frontal-10);
  add(w,'radiator',cooling*(.036+.0008*cooling));
  add(w,'engine',motor*(.014+.00095*motor));
  const fire = frontal>=41 || (w.temp>.81 && frontal>=22);
  if(fire || w.engine>=1 || w.wheels.filter(v=>v>=.98).length>=2) retire(c,fire);
  else severity(c);
}

// Cooling loss turns sustained high load into delayed engine failure. Lifting
// off lets airflow reduce the heat, unless enough coolant has already escaped.
export function advanceHeat(c,dt) {
  const w=c.wear;
  if(!w.radiator || c.finishTime || c.dnf) return;
  const heat=w.radiator*(.002+.076*c.throttle*c.throttle+.018*(.18+.82*c.throttle)*c.rpm/6600);
  const cooling=(1-w.radiator)*(.02+.00065*Math.abs(c.speed));
  w.temp=unit(w.temp+(heat-cooling)*dt);
  if(w.temp>.72) add(w,'engine',dt*(w.temp-.72)*.46);
  if(w.engine>=1) retire(c,false);
  else severity(c);
}

// Below .6, toe and camber go progressively out of alignment. Losing pressure
// and losing the entire wheel each introduce a separate step in rolling drag.
export function tireLoss(wear) {
  return wear>=.98 ? 1 : wear>=.6 ? .62+.36*(wear-.6) : .43*wear;
}

export function canService(c) {
  if (!c || c.finishTime || c.dnf || c.serviceTime>0) return false;
  const w=c.wear;
  return !!w && (w.engine>0 || w.radiator>0 || w.wheels.some(v=>v>0));
}

export function repairSeconds(c) {
  const w=c.wear;
  return 6+Math.min(9,Math.round(w.engine*4+w.radiator*2+
    w.wheels.reduce((cost,v)=>cost+(v>=.98?6:v>=.6?3:v*.5),0)));
}

export function repair(c) {
  const w=c.wear;
  w.wheels.fill(0);
  w.engine = w.radiator = w.temp = 0;
  // Refit the crushed panels enough to clear the tires. The creases survive.
  for(const panel of ['front','rear','left','right']) w[panel] = Math.min(.4,w[panel]);
  severity(c);
}

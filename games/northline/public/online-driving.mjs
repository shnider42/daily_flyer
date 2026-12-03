import {createCar,stepCar,resolveObstacles} from './physics.mjs';
import {surfaceAt} from './world.mjs';

const angle = n => Math.atan2(Math.sin(n),Math.cos(n));
export const PARKED_INPUT = Object.freeze({steer:0,throttle:0,brake:0,handbrake:true,automatic:true});
const numericState = ['x','y','heading','vx','vy','speed','slip','rpm','gear','damage','steering','yawRate','throttle','reverseTimer','collisionCooldown'];
const booleanState = ['skidding','braking','reversing'];

function assignState(car,state={}) {
  for(const key of numericState) if(Number.isFinite(state[key]))car[key]=state[key];
  for(const key of booleanState)car[key]=!!state[key];
  car.automatic=true;
  return car;
}
function fromEntry(entry) {
  const car=createCar(entry.car,entry.state.x,entry.state.y,entry.state.heading);
  car.networkId=entry.id;car.driver=entry.name||'';car.color=entry.color;car.connected=entry.connected!==false;
  return assignState(car,entry.state);
}

/** Local controls are predicted; race progress always comes from the server.
 * Remote cars render 100ms behind the snapshot clock to absorb packet jitter.
 * Reconciliation replays only inputs the server has not acknowledged.
 */
export class OnlineDriving {
  constructor(world,playerId,{now=()=>performance.now()}={}) {
    this.world=world;this.playerId=playerId;this.now=now;
    this.physical=null;this.player=null;this.racers=[];this.traffic=[];
    this.frames=[];this.pending=[];this.lastSeq=0;this.latest=null;
    this.offset=null;this.correction={x:0,y:0,a:0};this.lastReceived=0;
  }
  ingest(snapshot) {
    const mine=snapshot.cars?.find(c=>c.id===this.playerId);
    if(!mine)return false;
    const now=this.now();this.lastReceived=now;
    if(this.latest&&snapshot.roundId!==this.latest.roundId){this.frames=[];this.pending=[];this.physical=null;this.lastSeq=0;}
    this.latest=snapshot;
    const sampleOffset=now-snapshot.serverTime;
    this.offset=this.offset===null?sampleOffset:Math.min(sampleOffset,this.offset*.97+sampleOffset*.03);
    this.frames.push({time:snapshot.serverTime,cars:snapshot.cars,traffic:snapshot.traffic||[]});
    while(this.frames.length>30)this.frames.shift();
    const old=this.player?{x:this.player.x,y:this.player.y,heading:this.player.heading}:null;
    if(!this.physical||this.physical.spec.id!==mine.car){this.physical=fromEntry(mine);this.player=fromEntry(mine);this.pending=[];}
    else assignState(this.physical,mine.state);
    this.physical.color=mine.color;this.physical.driver=mine.name;this.physical.connected=mine.connected!==false;
    this.pending=this.pending.filter(frame=>frame.seq>(mine.ack??0)&&now-frame.at<600);
    if(snapshot.phase==='racing'&&!mine.progress?.finished){
      for(const frame of this.pending)this.simulate(frame.input,frame.dt);
    }else this.pending=[];
    if(old){
      const dx=old.x-this.physical.x,dy=old.y-this.physical.y;
      this.correction=Math.hypot(dx,dy)<120?{x:dx,y:dy,a:angle(old.heading-this.physical.heading)}:{x:0,y:0,a:0};
    }
    this.updateVisual(0);return true;
  }
  resetPrediction() {
    // A lost link must never replay controls held before reconnecting.
    this.pending=[];
  }
  simulate(input,dt) {
    stepCar(this.physical,input,dt,surfaceAt(this.world,this.physical.x,this.physical.y));
    resolveObstacles(this.physical,this.world.obstacles,this.world);
  }
  advance(input,dt,seq=null,{predict=true}={}) {
    if(!this.physical||!this.latest)return;
    if(!predict)this.resetPrediction();
    if(Number.isInteger(seq))this.lastSeq=seq;
    const mine=this.latest.cars.find(c=>c.id===this.playerId);
    if(predict&&this.latest.phase==='racing'&&!mine?.progress?.finished&&this.now()-this.lastReceived<700){
      this.simulate(input,dt);
      this.pending.push({seq:this.lastSeq,input:{...input,automatic:true},dt,at:this.now()});
      if(this.pending.length>40)this.pending.shift();
    }
    this.updateVisual(dt);
  }
  updateVisual(dt) {
    if(!this.physical)return;
    const decay=Math.exp(-14*dt);
    this.correction.x*=decay;this.correction.y*=decay;this.correction.a*=decay;
    Object.assign(this.player,this.physical);
    this.player.x+=this.correction.x;this.player.y+=this.correction.y;this.player.heading+=this.correction.a;
    const target=this.now()-this.offset-100;
    let a=this.frames[0],b=this.frames.at(-1);
    for(let i=1;i<this.frames.length;i++){if(this.frames[i].time>=target){a=this.frames[i-1];b=this.frames[i];break;}a=this.frames[i];}
    if(!a||!b)return;
    const ratio=a===b?1:Math.max(0,Math.min(1,(target-a.time)/(b.time-a.time||1)));
    const interpolate=(entry,list)=>{
      const older=list.find(c=>c.id===entry.id)||entry,car=fromEntry(entry);
      if(Math.hypot(older.state.x-entry.state.x,older.state.y-entry.state.y)<200){
        for(const key of ['x','y','vx','vy','speed'])car[key]=older.state[key]+(entry.state[key]-older.state[key])*ratio;
        car.heading=older.state.heading+angle(entry.state.heading-older.state.heading)*ratio;
      }
      car.progress=entry.progress;car.position=entry.position;car.finishedAt=entry.finishedAt;
      return car;
    };
    this.racers=b.cars.filter(c=>c.id!==this.playerId).map(c=>interpolate(c,a.cars));
    this.traffic=b.traffic.map(c=>interpolate(c,a.traffic));
  }
}

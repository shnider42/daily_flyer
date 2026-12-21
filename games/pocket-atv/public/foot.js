// A rider has a separate origin at the soles of the boots. The unoccupied
// quad keeps its own position, velocity, damage and train contact.
import {trainAt,railDistance,deckHeight,wagonSpacing} from './rail.js'

const {abs,hypot,sin,cos,sign,min,max,PI}=Math
const gravity=18.5, radius=.34
const clamp=(n,lo,hi)=>max(lo,min(hi,n))
const wrap=a=>a-2*PI*Math.round(a/(2*PI))
const quiet=()=>{}

// Keep the inner collision loop local even when the quad is across the map.
const grids=new WeakMap()
function nearby(w,x,z){
  let grid=grids.get(w)
  if(!grid){
    grid=new Map()
    for(const o of w.obstacles||[]){
      const r=o.r+1
      for(let i=Math.floor((o.x-r)/24);i<=Math.floor((o.x+r)/24);i++){
        for(let j=Math.floor((o.z-r)/24);j<=Math.floor((o.z+r)/24);j++){
          const key=i+256*j
          if(!grid.has(key))grid.set(key,[])
          grid.get(key).push(o)
        }
      }
    }
    grids.set(w,grid)
  }
  return grid.get(Math.floor(x/24)+256*Math.floor(z/24))
}
const top=(w,o)=>w.height(o.x,o.z)+(o.h||2*o.r+1)
const trainX=d=>d?d.speed*sin(d.yaw):0
const trainZ=d=>d?-d.speed*cos(d.yaw):0
function inside(x,z,d,pad=0){
  const dx=x-d.x,dz=z-d.z
  return abs(dx*cos(d.yaw)+dz*sin(d.yaw))<1.7+pad&&
    abs(dx*sin(d.yaw)-dz*cos(d.yaw))<=wagonSpacing*.5+pad
}

export function dismount(s,w,emit=quiet){
  if(s.foot||s.crash)return false
  const v=hypot(s.vx,s.vz),leap=s.air>0||v>8
  const deck=s.deck,side=s.steer<0?-1:1
  let x=s.x,z=s.z,y=s.y
  // Prefer the side away from a wall. Between wagons there's more room
  // behind or in front of the seat than there is beside the wheel.
  const exit=deck?deck.yaw+PI:s.yaw+side*PI/2
  for(const turn of [0,PI,PI/2,-PI/2]){
    const px=s.x+1.44*sin(exit+turn),pz=s.z-1.44*cos(exit+turn)
    if(max(abs(px),abs(pz))>w.limit||deck&&!inside(px,pz,deck,-.08))continue
    const floor=deck?deckHeight(deck,px,pz):w.height(px,pz)
    if(floor>s.y+.85||nearby(w,px,pz)?.some(o=>
      hypot(o.x-px,o.z-pz)<o.r+radius&&s.y<top(w,o)))continue
    x=px;z=pz;y=floor
    break
  }
  const air=leap||s.y-y>.65
  const foot={
    x,z,y:air?max(y,s.y+.75):y,yaw:s.yaw,
    vx:s.vx+trainX(deck)+(leap?2*(x-s.x):0),
    vz:s.vz+trainZ(deck)+(leap?2*(z-s.z):0),
    vy:air?s.vy+(leap?3.8:0):0,speed:s.speed,air:air?1/60:0,
    deck:air?null:deck,tumble:0,dive:0,down:false,safety:0,exitTime:.4
  }
  s.foot=foot
  s.boost=s.clutch=s.preload=s.charge=s.spring=s.flickTime=s.braking=0
  s.trick='';s.pose=s.stunts=0
  emit('bail',leap?'Bailed out':'On foot')
  return true
}

export function mount(s,w,emit=quiet){
  const f=s.foot
  if(!f||f.down||f.tumble||s.crash||s.hp===0||hypot(s.x-f.x,s.y-f.y,s.z-f.z)>3.8)return false
  s.foot=null
  emit('mount','Back on board')
  return true
}

export function getUp(s){
  const f=s.foot
  if(!f?.down)return false
  f.down=false;f.safety=.8
  f.vx=trainX(f.deck);f.vz=trainZ(f.deck)
  f.vy=f.speed=f.tumble=f.air=f.dive=0
  return true
}

function tumble(f,vx,vz,lift){
  f.vx=vx;f.vz=vz;f.vy=lift
  f.dive=0;f.down=false;f.deck=null
  f.air=1/60;f.tumble=.85+2*max(0,lift)/gravity
}

export function hitFoot(s,vx,vz,lift,emit=quiet){
  const f=s.foot
  if(!f||f.down||f.tumble||f.safety>0)return false
  tumble(f,vx,vz,lift)
  emit('fall','Knocked down')
  return true
}

// Work in the local deck frame only during the walking step. Restore world
// motion for network prediction, bails and jumps across the couplers.
function carry(f,car){
  const prev=f.deck,dx=f.x-prev.x,dz=f.z-prev.z,a=car.yaw-prev.yaw
  const vx=f.vx-trainX(prev),vz=f.vz-trainZ(prev)
  f.x=car.x+dx*cos(a)-dz*sin(a)
  f.z=car.z+dx*sin(a)+dz*cos(a)
  f.yaw=wrap(f.yaw+a)
  f.vx=vx*cos(a)-vz*sin(a)
  f.vz=vx*sin(a)+vz*cos(a)
  f.deck=car
}

function move(f,c,dt,emit){
  const steer=clamp(c.steer||0,-1,1)
  // Sprint alone drives forward so one thumb can steer and the other can
  // run at full speed without pressing two buttons at once.
  const throttle=c.brake?-Number(c.brake):c.gas?Number(c.gas):c.lean||0
  const intent=c.boost&&throttle>=0?1:throttle
  const drive=clamp(intent,-1,1)
  f.yaw=wrap(f.yaw+steer*dt*(f.air?1.75:abs(f.speed)>7?2.7:3.7))
  const dx=sin(f.yaw),dz=-cos(f.yaw)
  if(!f.air){
    const speed=drive*(drive<0?4.6:c.boost?10.8:6.8)
    const blend=1-Math.exp(-dt*(drive?12:17))
    f.vx+=(dx*speed-f.vx)*blend
    f.vz+=(dz*speed-f.vz)*blend
  }else if(!f.tookDive){
    // A little air control, without erasing momentum from a moving platform.
    f.vx+=dt*drive*dx*4;f.vz+=dt*drive*dz*4
  }
  if(c.dive&&!f.tookDive){
    const force=max(11,hypot(f.vx,f.vz)+2)
    if(!f.air){
      f.vx=force*dx;f.vz=force*dz;f.vy=4.6
    }else{
      f.vx+=dx*4.5;f.vz+=dz*4.5
      f.vy=min(7,f.vy+1.4)
    }
    f.dive=.78;f.tookDive=true;f.air=max(f.air,dt)
    emit('dive','Dive')
  }else if(c.jump&&!f.air){
    f.vy=7.7;f.air=dt
    emit('footjump','Jump')
  }
}

// Hard walls stop lateral motion. Low obstacles also serve as stepping
// stones if the rider lands on them from above.
function solids(f,w){
  let h=w.height(f.x,f.z)
  const near=nearby(w,f.x,f.z)
  if(near)for(const o of near){
    const dx=f.x-o.x,dz=f.z-o.z,r=o.r+radius,d2=dx*dx+dz*dz
    if(d2>=r*r)continue
    const roof=top(w,o)
    if(f.y>=roof-(f.air ? .04 : .32)){
      if(d2<o.r*o.r)h=max(h,roof)
      continue
    }
    const d=Math.sqrt(d2),nx=d?dx/d:1,nz=d?dz/d:0
    f.x+=nx*(r-d);f.z+=nz*(r-d)
    const vn=min(0,f.vx*nx+f.vz*nz)
    f.vx-=nx*vn;f.vz-=nz*vn
    h=max(h,w.height(f.x,f.z))
  }
  return h
}

// The abandoned quad can knock its own rider over, or serve as a small
// launch platform. Compare velocity in the vehicle frame on a moving train.
function ownQuad(s,emit){
  const f=s.foot,dx=f.x-s.x,dz=f.z-s.z
  if(dx*dx+dz*dz>4||f.y+1.6<s.y)return -Infinity
  const sn=sin(s.yaw),cs=cos(s.yaw)
  const x=dx*cs+dz*sn,z=dx*sn-dz*cs
  const side=1.09-abs(x),end=1.45-abs(z)
  if(side<=0||end<=0)return -Infinity
  const top=s.y+1.06
  if(f.y>=top-.04){
    if(!s.air&&!s.crash&&abs(x)<.82&&abs(z)<1.11)return top
    return -Infinity
  }
  const k=side<end?(sign(x)||1):(sign(z)||1)
  const nx=k*(side<end?cs:sn),nz=k*(side<end?sn:-cs)
  const vx=s.vx+trainX(s.deck),vz=s.vz+trainZ(s.deck)
  const closing=(vx-f.vx)*nx+(vz-f.vz)*nz
  f.x+=nx*min(side,end);f.z+=nz*min(side,end)
  if(f.exitTime<=0&&closing>6&&vx*nx+vz*nz>4&&
    hitFoot(s,vx*.8+nx*5,vz*.8+nz*5,min(17,5+closing*.34),emit))return -Infinity
  if(closing>0){
    f.vx+=nx*closing;f.vz+=nz*closing
  }
  return -Infinity
}

function settle(f,h,dt,emit){
  const wasAir=f.air
  if(f.air||f.y>h+.26){
    f.air+=dt
    f.vy-=gravity*dt
    f.y+=f.vy*dt
    if(f.y>h){
      if(f.tumble)f.tumble=max(.38,f.tumble-dt)
      return
    }
  }
  const impact=-f.vy,run=hypot(f.vx,f.vz)
  if(!f.tumble&&wasAir&&(impact>(f.tookDive?20:16)||run>(f.tookDive?20:15))){
    f.tumble=.84;f.dive=0
    emit('fall','Hard landing')
  }
  f.y=h;f.air=f.vy=0;f.tookDive=false
  if(f.tumble){
    if(impact>7){
      f.vy=min(7,impact*.24);f.air=dt
      f.vx*=.56;f.vz*=.56
    }else{
      const drag=Math.exp(-dt*5)
      f.vx*=drag;f.vz*=drag
      f.tumble=max(0,f.tumble-dt)
      if(!f.tumble){
        f.down=true;f.vx=f.vz=0
      }
    }
  }else if(f.dive){
    const drag=Math.exp(-dt*7)
    f.vx*=drag;f.vz*=drag
  }
}

export function runFoot(s,c,w,dt,emit=quiet,seconds=0){
  const f=s.foot
  if(!f)return
  const cars=w.open&&(f.deck||abs(railDistance(f.x,f.z))<6)?trainAt(seconds):null
  const aboard=f.deck&&cars?.[f.deck.index]
  if(aboard)carry(f,aboard)
  if(f.down){
    if(aboard){f.vx=trainX(aboard);f.vz=trainZ(aboard)}
    return
  }
  f.safety=max(0,(f.safety||0)-dt)
  f.exitTime=max(0,(f.exitTime||0)-dt)
  f.dive=max(0,f.dive-dt)
  if(!f.dive&&!f.tumble)move(f,c,dt,emit)
  f.x+=f.vx*dt;f.z+=f.vz*dt
  if(aboard){f.vx+=trainX(aboard);f.vz+=trainZ(aboard)}
  f.deck=null
  if(max(abs(f.x),abs(f.z))>w.limit){
    const yaw=Math.atan2(-f.x,f.z)
    f.yaw=yaw
    tumble(f,50*sin(yaw),-50*cos(yaw),44)
    emit('launch','Out of bounds')
  }
  let h=max(ownQuad(s,emit),solids(f,w))
  if(cars){
    const d=cars.find(car=>inside(f.x,f.z,car))
    if(d){
      const roof=deckHeight(d,f.x,f.z)
      if(f.y>=roof-(aboard ? .25 : .05)){
        const contact=f.air ? f.y+(f.vy-gravity*dt)*dt<=roof : f.y<=roof+.26
        if(contact){
          f.deck=d
          f.vx-=trainX(d);f.vz-=trainZ(d)
        }
        h=max(h,roof)
      }else if(!f.tumble){
        const side=sign((f.x-d.x)*cos(d.yaw)+(f.z-d.z)*sin(d.yaw))||1
        tumble(f,trainX(d)+side*14*cos(d.yaw),trainZ(d)+side*14*sin(d.yaw),20)
        emit('fall','Train strike')
      }
    }
  }
  settle(f,h,dt,emit)
  f.surface=f.deck?'deck':w.surface?.(f.x,f.z)
  f.speed=f.vx*sin(f.yaw)-f.vz*cos(f.yaw)
  if(f.deck){
    f.vx+=trainX(f.deck);f.vz+=trainZ(f.deck)
    if(f.air)f.deck=null
  }
}

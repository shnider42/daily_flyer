/** Movement-led formations and individual observation for the two companions.
 * CHALK's travel heading, staggered goals and loose arrival behavior are the
 * reference. Its route-preserving separation and reachable arrival checks
 * are adapted from sim.mjs at c99f570253733b39ff796f929791037c5658322a.
 * Geometry can compress the formation; looking around cannot.
 */
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const difference=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const SLOTS=[{lateral:-92,back:82,watch:-1.08},{lateral:102,back:126,watch:1.42}];

export class SquadBehavior {
  constructor(game,geometry){this.game=game;Object.assign(this,geometry);}

  reset({reposition=true}={}){
    const {player:p,world:w,squad}=this.game;
    const next=w.tasks[0]||w.route[1]||{x:p.x+1,y:p.y};
    this.heading=Math.atan2(next.y-p.y,next.x-p.x);
    this.previous={x:p.x,y:p.y};this.trail=[{...this.previous}];this.mode='follow';
    const reserved=[];
    for(const [i,a] of squad.entries()){
      a.formationIndex=i;a.goalClock=0;a.following=false;a.targetId=null;
      a.threatPoint=null;a.threatUntil=0;a.stuckTime=0;a.pathGoal=null;
      a.guardHeading=this.heading;
      const point=this.formationPoint(a,i,reserved);
      if(reposition){a.x=point.x;a.y=point.y;a.angle=this.heading+SLOTS[i].watch;}
      a.formationGoal={...point};
      reserved.push(point);
    }
  }

  regroup(){
    for(const a of this.game.squad){a.goalClock=0;a.path=[];a.pathAge=0;a.following=false;}
  }

  clearSegment(a,b,radius=12){
    return !this.game.world.obstacles.some(o=>o.blocksMovement!==false&&this.segmentRectHit(a,b,o,radius)!==null);
  }

  trailPoint(back){
    let from=this.game.player,remaining=back;
    for(let i=this.trail.length-1;i>=0;i--){
      const to=this.trail[i],length=distance(from,to);
      if(length>=remaining&&length>0)return{x:from.x+(to.x-from.x)*remaining/length,y:from.y+(to.y-from.y)*remaining/length};
      remaining-=length;from=to;
    }
    return null;
  }

  formationPoint(actor,index,reserved=[]){
    const {player:p,world:w}=this.game,slot=SLOTS[index];
    const cos=Math.cos(this.heading),sin=Math.sin(this.heading);
    const free=point=>this.isWalkable(w,point.x,point.y,actor.r+2)&&reserved.every(other=>distance(point,other)>52);
    // Compress the flanks first, preserving useful following distance in lanes.
    for(const extra of [0,38,76])for(const width of [1,.75,.5,.25,0]){
      const back=slot.back+extra,lateral=slot.lateral*width;
      const point={x:p.x-cos*back-sin*lateral,y:p.y-sin*back+cos*lateral};
      if(free(point)&&this.clearSegment(p,point,actor.r))return point;
    }
    // At a corner, use ground the leader actually crossed, not a point through
    // the wall or the leader's center. This also preserves single-file spacing.
    for(const back of [slot.back+index*18,slot.back+54,slot.back+95]){
      const point=this.trailPoint(back);
      if(point&&free(point))return point;
    }
    // Starting at a map edge can leave no room behind the leader.
    for(const radius of [100,136,78])for(const turn of [Math.PI-.65,Math.PI+.65,-Math.PI/2,Math.PI/2,0]){
      const angle=this.heading+turn,point={x:p.x+Math.cos(angle)*radius,y:p.y+Math.sin(angle)*radius};
      if(free(point)&&this.clearSegment(p,point,actor.r))return point;
    }
    return{x:actor.x,y:actor.y};
  }

  updateTravel(dt){
    const p=this.game.player,dx=p.x-this.previous.x,dy=p.y-this.previous.y,moved=Math.hypot(dx,dy);
    if(moved>.1){
      this.heading+=difference(Math.atan2(dy,dx),this.heading)*(1-Math.exp(-dt*7));
      if(moved>100||!this.clearSegment(this.previous,p,p.r))this.trail=[];
      if(!this.trail.length||distance(p,this.trail.at(-1))>=18){
        this.trail.push({x:p.x,y:p.y});if(this.trail.length>84)this.trail.shift();
      }
    }
    this.previous={x:p.x,y:p.y};
  }

  route(actor,goal){
    const w=this.game.world,path=this.findPath(w,actor,goal,actor.r);
    if(!path.length||this.clearSegment(actor,path[0],actor.r))return path;
    // A grid path starts at a cell center. Connect to a visible nearby center
    // before following it, so the first leg cannot cut a doorway corner.
    const gx=Math.floor(actor.x/40),gy=Math.floor(actor.y/40),entries=[];
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      const point={x:(gx+x)*40+20,y:(gy+y)*40+20};
      if(this.isWalkable(w,point.x,point.y,actor.r)&&this.clearSegment(actor,point,actor.r))entries.push(point);
    }
    entries.sort((a,b)=>distance(actor,a)-distance(actor,b));
    for(const point of entries){
      const continuation=this.findPath(w,point,goal,actor.r);
      if(continuation.length)return[point,...continuation];
    }
    return [];
  }

  navigate(actor,goal,speed,dt){
    const d=distance(actor,goal),direct=this.clearSegment(actor,goal,actor.r);
    // CHALK only accepts arrival on the reachable side of a wall. A nearby
    // slot across a thin wall still needs its complete path around the corner.
    if(!actor.following&&(d>27||!direct))actor.following=true;
    if(d<13.5&&direct){actor.following=false;actor.path=[];}
    if(!actor.following)return;
    actor.pathAge-=dt;
    if(direct){
      actor.path=[goal];actor.pathGoal={...goal};
    }else if(actor.pathAge<=0||!actor.path?.length||!actor.pathGoal||distance(actor.pathGoal,goal)>38){
      actor.path=this.route(actor,goal);actor.pathGoal={...goal};actor.pathAge=.55+actor.formationIndex*.12;
    }
    while(actor.path.length>1&&distance(actor,actor.path[0])<18&&this.clearSegment(actor,actor.path[1],actor.r))actor.path.shift();
    const next=actor.path[0];if(!next)return;
    const dx=next.x-actor.x,dy=next.y-actor.y,length=Math.hypot(dx,dy);
    if(length<2){actor.path.shift();return;}
    // Slow at a clear final slot. Small analog movements then produce a walk
    // alongside the leader instead of repeated full-speed starts and stops.
    const arrivalSpeed=direct?Math.min(speed,Math.max(0,d-12)*5):speed;
    const x=actor.x,y=actor.y,step=Math.min(arrivalSpeed*dt,length);
    this.game.moveActor(actor,dx/length*step,dy/length*step);
    const moved=Math.hypot(actor.x-x,actor.y-y);
    actor.stuckTime=moved<step*.15?actor.stuckTime+dt:0;
    if(actor.stuckTime>.45){actor.path=[];actor.pathAge=0;actor.goalClock=0;actor.stuckTime=0;}
  }

  separate(actor,index,dt){
    const {player,squad,squadMode}=this.game;
    let vx=0,vy=0;
    for(const other of [player,...squad]){
      if(other===actor||other.health<=0)continue;
      const dx=actor.x-other.x,dy=actor.y-other.y,d=Math.hypot(dx,dy);
      // Holding only yields personal space if someone physically crowds it.
      const radius=squadMode==='hold'?30:other===player?78:54;
      if(d>=radius)continue;
      const fallback=this.heading+Math.PI+SLOTS[index].watch*.6;
      const nx=d>.001?dx/d:Math.cos(fallback),ny=d>.001?dy/d:Math.sin(fallback);
      const force=(1-d/radius)*(other===player?108:74);
      vx+=nx*force;vy+=ny*force;
    }
    const speed=Math.hypot(vx,vy),scale=speed>115?115/speed:1;
    if(speed>.01){
      const dx=vx*scale*dt,dy=vy*scale*dt,next=actor.path?.[0];
      // Ported CHALK guard: spacing must not push an otherwise clear doorway
      // approach behind its jamb and force another replan on the next frame.
      if(actor.following&&next&&this.clearSegment(actor,next,actor.r)&&!this.clearSegment({x:actor.x+dx,y:actor.y+dy},next,actor.r))return;
      this.game.moveActor(actor,dx,dy);
    }
  }

  observe(actor,index,dt,movement){
    const {world:w,time,ceasefire}=this.game;
    const visible=w.enemies.filter(e=>e.health>0&&distance(actor,e)<(actor.support?580:460)&&this.lineOfSight(w,actor,e,{cover:true}));
    visible.sort((a,b)=>distance(actor,a)-distance(actor,b));
    const retained=visible.find(e=>e.id===actor.targetId);
    const enemy=retained&&(!visible[0]||distance(actor,retained)<distance(actor,visible[0])+65)?retained:visible[0];
    let desired;
    if(enemy&&!ceasefire){
      actor.targetId=enemy.id;actor.threatPoint={x:enemy.x,y:enemy.y};actor.threatUntil=time+2.1+index*.45;
      desired=Math.atan2(enemy.y-actor.y,enemy.x-actor.x);
    }else{
      actor.targetId=null;
      if(actor.threatPoint&&time<actor.threatUntil&&!ceasefire)desired=Math.atan2(actor.threatPoint.y-actor.y,actor.threatPoint.x-actor.x);
      else if(movement.distance>dt*8)desired=Math.atan2(movement.dy,movement.dx)+SLOTS[index].watch*.18;
      else desired=actor.guardHeading+SLOTS[index].watch+Math.sin(time*(.33+index*.05)+index*2.4)*.22;
    }
    const turn=enemy&&!ceasefire?3.4:1.65;
    actor.angle+=clamp(difference(desired,actor.angle),-turn*dt,turn*dt);
    if(enemy&&!ceasefire&&actor.cooldown<=0&&Math.abs(difference(desired,actor.angle))<.12){
      // The projectile follows the drawn rifle, including while turning.
      if(this.game.companionFire)this.game.companionFire(actor,enemy);
      else{this.game.fire(actor,actor.angle,38,'ally');actor.cooldown=1.5+w.rng()*1.1;}
    }
  }

  update(dt){
    const {player:p,squad,squadMode}=this.game;
    this.updateTravel(dt);
    if(this.mode!==squadMode){
      this.mode=squadMode;this.regroup();
      for(const a of squad){a.holdPoint={x:a.x,y:a.y};a.guardHeading=this.heading;}
    }
    for(const [i,a] of squad.entries()){
      // A network-owned soldier receives input once in the authoritative
      // control pass. Formation, facing and automatic fire cannot steer them.
      if(a.health<=0||a.humanControlled)continue;
      a.cooldown-=dt;a.flash=Math.max(0,(a.flash||0)-dt);a.hurt=Math.max(0,(a.hurt||0)-dt);
      a.suppression=Math.max(0,a.suppression-dt*.15);
      const before={x:a.x,y:a.y};a.goalClock-=dt;
      if(squadMode==='follow'&&this.game.coop&&!this.game.commandAvailable){
        const goal=this.game.cooperativeGoal?.(a)||a.holdPoint;
        if(goal)this.navigate(a,goal,100,dt);
      }else if(squadMode==='follow'){
        if(a.goalClock<=0||!a.goalAnchor||distance(a.goalAnchor,p)>70){
          const reserved=squad.filter(other=>other!==a&&other.health>0&&other.formationGoal).map(other=>other.formationGoal);
          a.formationGoal=this.formationPoint(a,i,reserved);a.goalAnchor={x:p.x,y:p.y};a.goalClock=.28+i*.11;
          a.guardHeading=this.heading;
        }
        // Keep each soldier's staggered geometry decision, but translate an
        // unobstructed slot with its moving anchor between those decisions.
        // This removes the visible .28/.39-second stepping at slow thumb input.
        let goal=a.formationGoal;
        if(a.goalAnchor){
          const translated={x:goal.x+p.x-a.goalAnchor.x,y:goal.y+p.y-a.goalAnchor.y};
          if(this.isWalkable(this.game.world,translated.x,translated.y,a.r+2)&&this.clearSegment(p,translated,a.r)&&this.clearSegment(a,translated,a.r))goal=translated;
        }
        const pace=(p.crouch?80:p.sprinting?178:125)*(i?1.02:.99);
        this.navigate(a,goal,pace*(distance(a,p)>220?1.18:1),dt);
      }else if(squadMode==='move'&&this.game.squadOrder){
        const order=this.game.squadOrder;
        if(!a.orderGoal||a.orderSerial!==order.serial){
          const side=i?1:-1,angle=this.heading,points=[{x:order.x-Math.sin(angle)*side*49,y:order.y+Math.cos(angle)*side*49},{x:order.x-45+i*90,y:order.y+35},{x:order.x,y:order.y+(i?35:-35)}];
          a.orderGoal=points.find(point=>this.isWalkable(this.game.world,point.x,point.y,a.r+2))||{x:order.x,y:order.y};a.orderSerial=order.serial;
        }
        this.navigate(a,a.orderGoal,130,dt);
      }else if(squadMode==='assist'&&this.game.squadOrder?.helperId===a.id){
        const casualty=this.game.roster?.find(person=>person.id===this.game.squadOrder.targetId);
        if(casualty&&casualty.health<=0){
          if(distance(a,casualty)>42)this.navigate(a,casualty,125,dt);
          else{a.following=false;casualty.reviveProgress=(casualty.reviveProgress||0)+dt;if(casualty.reviveProgress>=2.4){casualty.health=60;casualty.down=false;casualty.reviveProgress=0;this.game.callbacks.onEvent(`${a.name} has helped ${casualty.name}.`);this.game.issueSquadOrder('follow');}}
        }
      }
      a.moving=distance(a,before)>dt*8;
      this.separate(a,i,dt);
      this.observe(a,i,dt,{dx:a.x-before.x,dy:a.y-before.y,distance:distance(a,before)});
    }
  }
}

/** Stateful, bounded battlefield detail shared by every operation.
 * Structure damage changes collision and sight geometry. Cosmetic debris is
 * separate from collision so a fallen wall cannot leave an invisible barrier.
 */
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const inside=(p,r,pad=0)=>p.x>=r.x-pad&&p.x<=r.x+r.w+pad&&p.y>=r.y-pad&&p.y<=r.y+r.h+pad;
const rectDistance=(p,r)=>Math.hypot(Math.max(r.x-p.x,0,p.x-r.x-r.w),Math.max(r.y-p.y,0,p.y-r.y-r.h));
const MATERIAL={house:['masonry',240],ruin:['masonry',185],wall:['masonry',115],hedge:['hedge',80],fence:['wood',65],timber:['wood',90],wire:['wire',52],sandbag:['earth',150],parapet:['earth',270],tree:['timber',175]};
export const BATTLEFIELD_LIMITS=Object.freeze({maxRubble:110,maxAircraft:2,maxCivilianPathsPerFrame:1,maxParatroopers:4});

export function prepareBattlefield(world,mission={}){
  for(const key of['roads','fields','floors','water','bridges','props','landmarks','rubble','civilians','vehicles','airEvents','vantageZones'])world[key]||=[];
  world.battlefield={revision:0,destroyedStructures:0,collapsedBridges:0,time:0,events:new Set(),activeAircraft:[],lastNoise:null,civilianPathCursor:0,missionId:mission.id};
  for(const o of world.obstacles){const material=MATERIAL[o.type];if(material&&!o.indestructible){o.material=material[0];o.maxIntegrity=o.maxIntegrity||material[1];o.integrity=Number.isFinite(o.integrity)?o.integrity:o.maxIntegrity;o.damageStage=0;}}
  for(const v of world.vehicles){v.r=v.type==='tank'?42:31;v.maxHealth=v.maxHealth||v.health||220;const rotated=Math.abs(Math.sin(v.angle||0))>.7;v.collider={id:`vehicle-${v.id}`,x:v.x-(rotated?26:49),y:v.y-(rotated?49:26),w:rotated?52:98,h:rotated?98:52,type:'vehicle',opaque:true,height:v.type==='tank'?2:1,indestructible:true,vehicleId:v.id};world.obstacles.push(v.collider);}
  return world.battlefield;
}
function debris(world,o){
  world.rubble.push({x:o.x,y:o.y,w:o.w,h:o.h,material:o.material||'masonry',seed:o.seed||.4,born:world.battlefield?.time||0});
  if(world.rubble.length>BATTLEFIELD_LIMITS.maxRubble)world.rubble.splice(0,world.rubble.length-BATTLEFIELD_LIMITS.maxRubble);
}
function collapseBridge(world,bridge,actors=[]){
  if(bridge.ford||bridge.state==='destroyed')return false;
  bridge.state='destroyed';bridge.health=0;
  world.obstacles.push({id:`collapsed-${bridge.id}`,x:bridge.waterX,y:bridge.y,w:bridge.waterW,h:bridge.h,type:'water',opaque:false,height:0,blocksShots:false,indestructible:true});
  // A collapse cannot strand the player inside newly impassable geometry.
  // Move surviving actors to their nearest bank; damage is handled by combat.
  for(const actor of actors){if(!actor||!inside(actor,{x:bridge.waterX,y:bridge.y,w:bridge.waterW,h:bridge.h},13))continue;const left=bridge.waterX-31,right=bridge.waterX+bridge.waterW+31;actor.x=Math.abs(actor.x-left)<Math.abs(actor.x-right)?left:right;actor.path=[];actor.pathAge=0;}
  world.battlefield.collapsedBridges++;world.battlefield.revision++;return true;
}
/** Explosion strength is gameplay tuning, not a simulation of explosive yield. */
export function damageBattlefield(world,blast,{actors=[]}={}){
  if(!world.battlefield)prepareBattlefield(world);
  const b=world.battlefield,radius=Math.max(25,Number(blast.radius)||135),power=Math.max(0,Number(blast.power)||radius*1.65),destroyed=[],events=[];
  b.lastNoise={x:blast.x,y:blast.y,at:b.time,radius:Math.max(420,radius*4)};
  let changed=false;
  for(const o of world.obstacles){if(!Number.isFinite(o.integrity)||o.indestructible)continue;const d=rectDistance(blast,o);if(d>radius)continue;const impact=power*Math.pow(1-d/radius,1.3);if(impact<6)continue;o.integrity=Math.max(0,o.integrity-impact);const stage=o.integrity<=0?2:o.integrity<o.maxIntegrity*.55?1:0;
    if(stage!==o.damageStage){o.damageStage=stage;changed=true;o.damaged=stage>0;if(stage===1&&['house','ruin'].includes(o.type))o.broken=true;}
    if(o.integrity<=0){destroyed.push(o.id||o);debris(world,o);b.destroyedStructures++;}
  }
  if(destroyed.length)world.obstacles=world.obstacles.filter(o=>!destroyed.includes(o.id||o));
  for(const v of world.vehicles){if(v.health<=0)continue;const d=Math.max(0,distance(blast,v)-45);if(d>=radius)continue;v.health=Math.max(0,v.health-power*(1-d/radius));if(v.health<=0){v.state='destroyed';v.destroyedAt=b.time;v.collider.opaque=false;v.collider.height=0;changed=true;events.push(`${v.type==='halftrack'?'Half-track':v.type==='truck'?'Lorry':'Armoured vehicle'} disabled.`);}}
  const bridges=[];
  for(const bridge of world.bridges){if(bridge.ford||bridge.state==='destroyed')continue;const d=rectDistance(blast,bridge);if(d>=radius)continue;bridge.health=Math.max(0,bridge.health-power*(1-d/radius));if(bridge.health<=0&&collapseBridge(world,bridge,actors)){changed=true;bridges.push(bridge.id);events.push('The bridge has collapsed. The southern crossing remains passable.');}}
  // Combat owns injury. This module owns their independent reaction and route.
  for(const c of world.civilians){if(c.status==='sheltered'||c.health<=0)continue;c.status='fleeing';c.pathAge=0;}
  if(changed)b.revision++;
  return{changed,destroyed:destroyed.length,bridges,events};
}
export function completeBattlefieldTask(world,task,{actors=[]}={}){
  if(task?.civilianAction==='evacuate'){
    const exit=world.tasks.findLast(t=>t.kind==='extract')||task;
    const residents=world.civilians.filter(c=>c.health>0&&!c.evacuated);
    residents.forEach((c,i)=>{c.assisted=true;c.status='fleeing';c.shelter={x:exit.x+(i-1)*28,y:exit.y+35};c.pathAge=0;c.path=[];});
    return{changed:false,events:residents.length?[`Passage opened. ${residents.length} civilians are making for the exit.`]:[]};
  }
  if(task?.bridgeAction!=='demolish')return{changed:false,events:[]};
  const bridge=world.bridges.find(b=>b.id===(task.bridgeId||'main-bridge'));
  if(!bridge||bridge.ford||bridge.state==='destroyed')return{changed:false,events:[]};
  const changed=collapseBridge(world,bridge,actors);
  return{changed,events:changed?['Demolition fired. The main span is down; use the southern crossing.']:[],blast:changed?{x:bridge.x+bridge.w/2,y:bridge.y+bridge.h/2,radius:150,power:0,environmentOnly:true}:null};
}
export function vantageAt(world,actor){return world.vantageZones?.find(z=>distance(z,actor)<=z.radius)||null;}
export function battlefieldSpeed(world,actor){if(world.rubble?.some(r=>inside(actor,r)))return.78;if(world.bridges?.some(b=>b.ford&&inside(actor,b)))return.82;return 1;}
function safePoint(world,p,isWalkable){if(!isWalkable||isWalkable(world,p.x,p.y,12))return p;for(let ring=1;ring<8;ring++)for(let i=0;i<12;i++){const a=i*TAU/12,q={x:p.x+Math.cos(a)*ring*30,y:p.y+Math.sin(a)*ring*30};if(isWalkable(world,q.x,q.y,12))return q;}return world.spawn;}
function addParatroopers(world,event,isWalkable){
  if(event.kind!=='paratroopers')return[];
  const result=[],count=Math.min(BATTLEFIELD_LIMITS.maxParatroopers,event.count||3);
  for(let i=0;i<count;i++){const p=safePoint(world,{x:(event.landingX||world.width*.75)+i*62-62,y:(event.landingY||event.y)+i*28},isWalkable),weapon=i===1?'thompson':'garand';result.push({id:`${event.id}-infantry-${i}`,...p,home:{...p},r:12,health:90,angle:Math.PI,cooldown:1.5+i*.3,ammo:weapon==='garand'?8:20,reload:0,alert:1,seen:false,path:[],pathAge:0,suppression:0,side:'enemy',nation:event.nation||'american',weapon,weaponId:weapon,role:'airborne',step:i,down:false});}
  world.enemies.push(...result);return result;
}
/** Context geometry is injected to keep this module independent of combat.mjs. */
export function updateBattlefield(world,dt,{player,players=[player],time,isWalkable,findPath,onEvent=()=>{},onSound=()=>{}}={}){
  if(!world.battlefield)prepareBattlefield(world);
  const b=world.battlefield;b.time=Number.isFinite(time)?time:b.time+Math.max(0,dt);dt=clamp(dt,0,.1);const now=b.time;
  for(const event of world.airEvents){
    if(now>=event.at&&!b.events.has(event.id)){b.events.add(event.id);b.activeAircraft.push({...event,started:now,landed:false});if(b.activeAircraft.length>BATTLEFIELD_LIMITS.maxAircraft)b.activeAircraft.shift();onSound('aircraft',.32,{sourceId:event.id,distance:90,sourcePosition:{x:world.width*.5,y:event.y},far:true});if(event.kind==='paratroopers')onEvent('Transport aircraft beyond the fields. New infantry may reach the road.');}
  }
  for(const event of b.activeAircraft){if(event.kind==='paratroopers'&&!event.landed&&now-event.started>=event.duration){event.landed=true;addParatroopers(world,event,isWalkable);}}
  b.activeAircraft=b.activeAircraft.filter(e=>now-e.started<e.duration+2);
  const shooters=players.filter(actor=>actor&&Number.isFinite(actor.lastShot)&&now-actor.lastShot<.25);
  let paths=0;
  for(const c of world.civilians){c.hurt=Math.max(0,(c.hurt||0)-dt);if(c.health<=0||c.status==='sheltered')continue;const alarm=shooters.some(actor=>distance(c,actor)<580)||(b.lastNoise&&now-b.lastNoise.at<3&&distance(c,b.lastNoise)<b.lastNoise.radius)||world.enemies.some(e=>e.health>0&&e.flash>0&&distance(e,c)<520);
    if(alarm&&c.status!=='fleeing'){c.status='fleeing';c.pathAge=0;if(!b.events.has('civilian-warning')){b.events.add('civilian-warning');onEvent('Civilians are seeking cover. Keep the exit clear.');}}
    if(c.status!=='fleeing'&&c.status!=='alert')continue;
    c.pathAge-=dt;
    if(c.pathAge<=0&&paths<BATTLEFIELD_LIMITS.maxCivilianPathsPerFrame){const target=safePoint(world,c.shelter,isWalkable);c.path=findPath?findPath(world,c,target,11):[target];c.pathAge=1.5;paths++;}
    const target=c.path?.[0];if(target){const d=distance(c,target),speed=c.wounded?55:94,step=Math.min(d,speed*dt),nx=c.x+(target.x-c.x)/Math.max(1,d)*step,ny=c.y+(target.y-c.y)/Math.max(1,d)*step;c.angle=Math.atan2(target.y-c.y,target.x-c.x);if(!isWalkable||isWalkable(world,nx,c.y,11))c.x=nx;if(!isWalkable||isWalkable(world,c.x,ny,11))c.y=ny;c.step+=(step||0)*.09;c.moving=true;if(d<13)c.path.shift();}else c.moving=false;
    if(distance(c,c.shelter)<40){c.status='sheltered';c.crouch=true;c.moving=false;if(c.assisted)c.evacuated=true;}
  }
  return{changed:false,activeAircraft:b.activeAircraft.length};
}

function line(g,points,width,color){g.beginPath();points.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.lineWidth=width;g.strokeStyle=color;g.stroke();}
const surfaceHash=(i,s)=>{const v=Math.sin(i*127.1+s*311.7)*43758.5453;return v-Math.floor(v);};
function paintRoad(g,road,p,roadIndex){
  g.save();g.lineCap='butt';g.lineJoin='round';
  if(road.surface==='rail'){line(g,road.points,17,'#5c5e50');line(g,road.points,3,'#bbb9a2');const a=road.points[0],b=road.points.at(-1);for(let t=0;t<1;t+=.018){const x=a.x+(b.x-a.x)*t,y=a.y+(b.y-a.y)*t;g.fillStyle='#484a40';g.fillRect(x-15,y-3,30,5);}g.restore();return;}
  const cobbled=road.surface==='cobbles',width=road.width,half=width/2;
  line(g,road.points,width+8,'rgba(46,47,34,.14)');line(g,road.points,width,cobbled?'#7d7b69':p.mud);
  for(let segment=1;segment<road.points.length;segment++){
    const a=road.points[segment-1],b=road.points[segment],length=distance(a,b);if(length<1)continue;
    g.save();g.translate(a.x,a.y);g.rotate(Math.atan2(b.y-a.y,b.x-a.x));
    g.beginPath();g.rect(0,-half-7,length,width+14);g.clip();
    // Narrow, staggered joints read as individual stones at play scale. They
    // are one cached path per segment rather than thousands of separate tiles.
    if(cobbled){g.strokeStyle='rgba(37,40,32,.24)';g.lineWidth=.75;g.beginPath();let row=0;for(let y=-half+4;y<half;y+=11,row++){g.moveTo(0,y);g.lineTo(length,y);for(let x=-(row%2)*11;x<length;x+=22){g.moveTo(x,y);g.lineTo(x+1,y+11);}}g.stroke();g.strokeStyle='rgba(195,188,157,.17)';g.lineWidth=.7;g.beginPath();for(let y=-half+5;y<half;y+=22){g.moveTo(0,y);g.lineTo(length,y);}g.stroke();}
    // Worn wheel tracks are uneven and translucent; there is no bright central
    // stripe or dark, uniformly outlined border around the road.
    for(const side of[-1,1]){g.strokeStyle=cobbled?'rgba(43,44,35,.12)':'rgba(39,43,31,.23)';g.lineWidth=cobbled?5:3;g.beginPath();for(let x=0;x<=length;x+=23){const y=side*width*.22+Math.sin(x*.019+segment)*2.8;x?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();}
    const patches=Math.ceil(length/18),seed=roadIndex*37+segment*11;
    for(let i=0;i<patches;i++){const x=i*18+surfaceHash(i,seed)*11,y=(surfaceHash(i+19,seed)-.5)*width;
      g.fillStyle=i%3===0?'rgba(33,40,29,.16)':'rgba(198,187,148,.14)';g.beginPath();g.ellipse(x,y,2+surfaceHash(i+7,seed)*5,1+surfaceHash(i+31,seed)*2,surfaceHash(i,seed)*2,0,TAU);g.fill();
      if(i%9===0){g.strokeStyle='rgba(37,42,31,.23)';g.lineWidth=1;g.beginPath();g.moveTo(x-8,y-4);g.lineTo(x,y+3);g.lineTo(x+9,y-2);g.lineTo(x+14,y+4);g.stroke();}
      // Broken shoulders: small incursions of earth and grass interrupt both
      // edges instead of leaving the rounded board-game-bar silhouette.
      for(const side of[-1,1]){const edge=side*(half-1+surfaceHash(i+side+8,seed)*5);g.fillStyle=i%2?p.ground:'rgba(67,65,43,.26)';g.beginPath();g.ellipse(x,edge,5+surfaceHash(i+3,seed)*8,2+surfaceHash(i+6,seed)*4,.2,0,TAU);g.fill();if(i%3===0){g.strokeStyle='rgba(75,86,48,.45)';g.lineWidth=1;g.beginPath();g.moveTo(x,edge);g.lineTo(x+3,edge-side*6);g.moveTo(x+3,edge);g.lineTo(x+7,edge-side*4);g.stroke();}}
    }
    g.restore();
  }
  g.restore();
}
export function paintBattlefieldGround(g,w){
  if(!w.authored&&!(w.rubble?.length))return;
  const p=w.palette;g.save();g.lineJoin='round';g.lineCap='round';
  for(const f of w.fields||[]){g.save();g.beginPath();g.rect(f.x,f.y,f.w,f.h);g.clip();g.fillStyle=f.kind==='marsh'?'#536a5e':f.kind==='beach'?'#b6aa85':f.kind==='dunes'?'#ad9c72':f.kind==='courtyard'?'#8b826a':['yard','camp'].includes(f.kind)?'rgba(74,66,44,.16)':f.kind==='snowfield'?'#d2d3c9':f.kind==='forest'?'rgba(31,54,35,.18)':'rgba(160,150,92,.24)';g.fillRect(f.x,f.y,f.w,f.h);g.strokeStyle=f.kind==='snowfield'?'rgba(102,116,108,.16)':'rgba(54,59,37,.23)';g.lineWidth=f.kind==='dunes'?11:2;
    if(['yard','camp'].includes(f.kind)){for(let i=0;i<75;i++){const x=f.x+surfaceHash(i,17)*f.w,y=f.y+surfaceHash(i,29)*f.h;g.fillStyle=i%2?'rgba(39,45,31,.13)':'rgba(192,178,136,.15)';g.beginPath();g.ellipse(x,y,2+surfaceHash(i,31)*6,1+surfaceHash(i,43)*2,.2,0,TAU);g.fill();}g.restore();continue;}const interval=f.kind==='dunes'?66:f.kind==='snowfield'?47:15;for(let y=f.y-60;y<f.y+f.h+70;y+=interval){g.beginPath();g.moveTo(f.x-30,y);g.bezierCurveTo(f.x+f.w*.28,y+22,f.x+f.w*.64,y-16,f.x+f.w+30,y+12);g.stroke();}g.restore();}
  (w.roads||[]).forEach((road,index)=>paintRoad(g,road,p,index));
  for(const water of w.water||[]){g.fillStyle='#4b6461';g.fillRect(water.x-10,water.y,water.w+20,water.h);g.fillStyle='#5d7973';g.fillRect(water.x,water.y,water.w,water.h);for(let y=water.y;y<water.y+water.h;y+=33){g.strokeStyle=y%2?'rgba(183,200,177,.19)':'rgba(32,60,56,.22)';g.lineWidth=2;g.beginPath();g.moveTo(water.x+12,y);g.bezierCurveTo(water.x+water.w*.3,y-9,water.x+water.w*.7,y+10,water.x+water.w-12,y-3);g.stroke();}g.fillStyle='rgba(49,54,34,.4)';g.fillRect(water.x-12,water.y,8,water.h);g.fillRect(water.x+water.w+4,water.y,8,water.h);}
  for(const bridge of w.bridges||[]){if(bridge.state==='destroyed'){g.fillStyle='#78796a';g.fillRect(bridge.x,bridge.y,37,bridge.h);g.fillRect(bridge.x+bridge.w-37,bridge.y,37,bridge.h);for(let i=0;i<12;i++){g.fillStyle=i%2?'#96937e':'#5b675d';g.fillRect(bridge.x+20+(i*37)%Math.max(1,bridge.w-40),bridge.y+13+(i*29)%(bridge.h-26),11,8);}continue;}g.fillStyle=bridge.ford?'rgba(161,151,111,.52)':'#8a8571';g.fillRect(bridge.x,bridge.y,bridge.w,bridge.h);if(!bridge.ford){g.fillStyle='#b2a78a';g.fillRect(bridge.x,bridge.y,bridge.w,13);g.fillRect(bridge.x,bridge.y+bridge.h-13,bridge.w,13);g.strokeStyle='#625f50';g.lineWidth=2;for(let x=bridge.x;x<bridge.x+bridge.w;x+=19){g.beginPath();g.moveTo(x,bridge.y+15);g.lineTo(x,bridge.y+bridge.h-15);g.stroke();}}else{g.fillStyle='rgba(222,219,179,.22)';for(let i=0;i<20;i++)g.fillRect(bridge.x+(i*31)%bridge.w,bridge.y+(i*43)%bridge.h,19,3);}}
  for(const floor of w.floors||[]){if(!floor.ruined)continue;g.fillStyle=floor.kind==='church'?'#8c8672':'#756f5e';g.fillRect(floor.x,floor.y,floor.w,floor.h);g.strokeStyle='rgba(39,46,37,.27)';g.lineWidth=1;for(let x=floor.x+12;x<floor.x+floor.w;x+=24){g.beginPath();g.moveTo(x,floor.y);g.lineTo(x,floor.y+floor.h);g.stroke();}for(let y=floor.y+15;y<floor.y+floor.h;y+=27){g.beginPath();g.moveTo(floor.x,y);g.lineTo(floor.x+floor.w,y);g.stroke();}}
  for(const r of w.rubble||[]){g.save();g.translate(r.x,r.y);g.fillStyle=r.material==='hedge'?'rgba(47,64,37,.6)':'rgba(59,54,43,.42)';g.fillRect(-6,-5,r.w+12,r.h+10);const n=Math.min(70,Math.max(12,(r.w*r.h)/140));for(let i=0;i<n;i++){const x=(i*37+r.seed*83)%Math.max(1,r.w),y=(i*61+r.seed*17)%Math.max(1,r.h);g.save();g.translate(x,y);g.rotate(i*1.27);g.fillStyle=r.material==='wood'||r.material==='timber'?'#8a7653':r.material==='hedge'?'#60704a':i%3?'#a49b82':'#6a6658';g.fillRect(-8,-3,16,6);g.fillStyle='rgba(218,204,166,.35)';g.fillRect(-7,-3,14,1);g.restore();}g.restore();}
  for(const prop of w.props||[])paintProp(g,prop,p);
  for(const zone of w.vantageZones||[]){g.strokeStyle='rgba(200,186,137,.25)';g.lineWidth=2;g.setLineDash([5,7]);g.beginPath();g.arc(zone.x,zone.y,zone.radius,0,TAU);g.stroke();g.setLineDash([]);}
  for(const l of w.landmarks||[]){if(!l.label)continue;g.font='600 13px Georgia, serif';g.textAlign='center';g.fillStyle='rgba(24,34,29,.55)';g.fillText(l.label,l.x+1,l.y+2);g.fillStyle='rgba(220,210,176,.68)';g.fillText(l.label,l.x,l.y);}
  g.restore();
}
/** Return true if handled, so the original obstacle painter can handle roofs,
 * vegetation and the opening's bespoke trench materials as before. */
export function paintBattlefieldObstacle(g,w,o){
  if(o.type==='water'||o.type==='vehicle')return true;
  if(!['wall','fence'].includes(o.type))return false;
  g.save();g.translate(o.x,o.y);g.fillStyle='rgba(20,29,22,.3)';g.fillRect(6,8,o.w,o.h);g.fillStyle=o.type==='fence'?'#807253':w.palette.wall;g.fillRect(0,0,o.w,o.h);g.fillStyle='rgba(33,39,32,.35)';g.fillRect(0,o.h-4,o.w,4);g.strokeStyle='rgba(58,54,43,.45)';g.lineWidth=1;
  if(o.w>o.h){for(let x=12;x<o.w;x+=24){g.beginPath();g.moveTo(x,0);g.lineTo(x,o.h);g.stroke();}}else for(let y=12;y<o.h;y+=24){g.beginPath();g.moveTo(0,y);g.lineTo(o.w,y);g.stroke();}
  if(o.damaged){g.strokeStyle='#4b4a3f';g.lineWidth=3;g.beginPath();g.moveTo(o.w*.3,1);g.lineTo(o.w*.49,o.h*.8);g.lineTo(o.w*.7,o.h*.3);g.stroke();}g.restore();return true;
}
function paintProp(g,o,p){
  g.save();g.translate(o.x,o.y);g.rotate(o.angle||0);g.fillStyle='rgba(19,28,22,.25)';g.beginPath();g.ellipse(5,7,38,23,0,0,TAU);g.fill();
  if(o.type==='fountain'){g.fillStyle='#aaa38b';g.beginPath();g.arc(0,0,43,0,TAU);g.fill();g.fillStyle='#586a60';g.beginPath();g.arc(0,0,34,0,TAU);g.fill();g.fillStyle='#c0b69a';g.beginPath();g.arc(0,0,10,0,TAU);g.fill();}
  else if(o.type==='stairs'){for(let i=0;i<7;i++){g.fillStyle=i%2?'#a29b82':'#8e8975';g.fillRect(-31,-31+i*9,62,8);}g.strokeStyle='#575d4e';g.lineWidth=3;g.beginPath();g.moveTo(-36,-34);g.lineTo(-36,34);g.moveTo(36,-34);g.lineTo(36,34);g.stroke();}
  else if(o.type==='gun-pit'){g.strokeStyle='#534e3a';g.lineWidth=15;g.beginPath();g.arc(0,0,52,.3,TAU-.3);g.stroke();g.strokeStyle='#a69972';g.lineWidth=6;g.stroke();g.fillStyle='#494f40';g.fillRect(-17,-10,34,20);g.fillRect(-6,-57,12,50);g.fillStyle='#7b7f64';g.fillRect(-28,1,56,5);}
  else if(o.type==='boat'){g.fillStyle='#5a5a49';g.beginPath();g.moveTo(-48,0);g.quadraticCurveTo(-25,-27,44,-14);g.lineTo(53,0);g.lineTo(44,14);g.quadraticCurveTo(-25,27,-48,0);g.fill();g.fillStyle='#95866a';g.fillRect(-18,-14,42,28);for(let x=-13;x<25;x+=12){g.fillStyle='#625a48';g.fillRect(x,-14,3,28);}}
  else if(o.type==='washing'){g.strokeStyle='#6c6a54';g.lineWidth=1.5;g.beginPath();g.moveTo(-66,0);g.lineTo(66,0);g.stroke();for(let i=0;i<5;i++){g.fillStyle=['#b3af93','#8b9485','#aba08a'][i%3];g.fillRect(-55+i*25,0,19,25+i%2*8);}}
  else if(o.type==='fuel'){for(let i=0;i<6;i++){g.fillStyle=i%2?'#6b7055':'#807c60';g.beginPath();g.ellipse(-25+(i%3)*24,-11+Math.floor(i/3)*24,10,11,0,0,TAU);g.fill();g.strokeStyle='#424b3e';g.lineWidth=2;g.stroke();}}
  else if(o.type==='tent'){g.fillStyle='#8d8e6c';g.beginPath();g.moveTo(-52,-35);g.lineTo(52,-35);g.lineTo(39,35);g.lineTo(-40,35);g.closePath();g.fill();g.strokeStyle='#4d5944';g.lineWidth=3;g.beginPath();g.moveTo(0,-35);g.lineTo(0,35);g.stroke();}
  else if(o.type==='crates'){for(const[x,y,size]of[[-28,-17,30],[5,-9,27],[-7,17,25]]){g.fillStyle='#695e43';g.fillRect(x,y,size,size*.7);g.fillStyle='#9a8963';g.fillRect(x+2,y+1,size-4,size*.7-4);g.strokeStyle='#514c39';g.lineWidth=2;g.strokeRect(x+4,y+2,size-8,size*.7-6);g.beginPath();g.moveTo(x+4,y+2);g.lineTo(x+size-4,y+size*.7-4);g.stroke();}}
  else if(o.type==='tram'){g.fillStyle='#5d6150';g.fillRect(-70,-29,140,58);g.fillStyle='#96927c';g.fillRect(-60,-22,120,44);g.fillStyle='#424e47';for(let i=0;i<6;i++)g.fillRect(-54+i*19,-20,14,9);g.fillStyle='#514f40';g.fillRect(-57,17,115,6);}
  else if(o.type==='barricade'||o.type==='timber-stack'){for(let i=0;i<5;i++){g.save();g.translate((i-2)*17,(i%2)*10-5);g.rotate(i%2?.8:-.6);g.fillStyle=i%2?'#817355':'#686249';g.fillRect(-8,-39,15,78);g.fillStyle='rgba(202,179,135,.23)';g.fillRect(-7,-35,3,69);g.restore();}}
  else{g.fillStyle='#746a50';g.fillRect(-35,-21,70,42);g.fillStyle='#9a8864';g.fillRect(-30,-16,60,32);g.strokeStyle='#393f35';g.lineWidth=6;g.beginPath();g.moveTo(-22,-27);g.lineTo(-22,27);g.moveTo(22,-27);g.lineTo(22,27);g.stroke();g.strokeStyle='#514d3c';g.lineWidth=2;for(let x=-22;x<28;x+=12){g.beginPath();g.moveTo(x,-16);g.lineTo(x,16);g.stroke();}}
  g.restore();
}
function drawVehicle(g,v,time){
  g.save();g.translate(v.x,v.y);g.rotate(v.angle||0);const tank=v.type==='tank'||v.type==='assault-gun',dead=v.health<=0;g.fillStyle='rgba(13,21,17,.4)';g.fillRect(-48,-24,103,59);g.fillStyle=dead?'#373d34':'#303b32';g.fillRect(-47,-28,94,12);g.fillRect(-47,17,94,12);g.fillStyle=dead?'#575b48':'#7d8260';g.fillRect(-42,-19,86,38);g.fillStyle=dead?'#6c6753':'#939173';g.fillRect(-26,-16,55,31);g.strokeStyle='#414b3c';g.lineWidth=2;for(let x=-40;x<48;x+=11){g.beginPath();g.moveTo(x,-26);g.lineTo(x,-18);g.moveTo(x,19);g.lineTo(x,27);g.stroke();}
  if(tank){
    const soviet=v.modelId==='t34'||v.nation==='soviet',fixed=v.type==='assault-gun';
    if(soviet){g.fillStyle=dead?'#575b48':'#6d7b55';g.beginPath();g.moveTo(-40,-18);g.lineTo(32,-19);g.lineTo(48,-9);g.lineTo(48,9);g.lineTo(32,19);g.lineTo(-40,18);g.closePath();g.fill();g.strokeStyle='#929a70';g.lineWidth=2;g.beginPath();g.moveTo(33,-17);g.lineTo(43,-8);g.moveTo(33,17);g.lineTo(43,8);g.stroke();}
    g.save();if(!fixed)g.rotate((Number.isFinite(v.turretAngle)?v.turretAngle:v.angle||0)-(v.angle||0));
    g.fillStyle=dead?'#68614e':soviet?'#61744d':'#78805b';g.beginPath();
    if(fixed){g.moveTo(-27,-18);g.lineTo(19,-15);g.lineTo(30,-9);g.lineTo(30,9);g.lineTo(19,15);g.lineTo(-27,18);g.closePath();}
    else if(soviet){g.moveTo(-24,-12);g.lineTo(-13,-20);g.lineTo(16,-16);g.lineTo(25,-7);g.lineTo(25,7);g.lineTo(16,16);g.lineTo(-13,20);g.lineTo(-24,12);g.closePath();}
    else g.ellipse(-2,0,26,19,0,0,TAU);
    g.fill();g.fillStyle='#555e48';const barrel=v.modelId==='panzer-iii'?43:57;g.fillRect(14,-4,barrel,8);g.fillStyle='#92967b';g.fillRect(16,-4,barrel-10,2);g.strokeStyle='#313e34';g.lineWidth=2;g.beginPath();g.arc(-8,-1,7,0,TAU);g.stroke();
    if(v.flash>0){g.fillStyle='#ecd29a';g.beginPath();g.moveTo(14+barrel,-5);g.lineTo(34+barrel,-9);g.lineTo(27+barrel,0);g.lineTo(36+barrel,7);g.lineTo(14+barrel,5);g.closePath();g.fill();}
    g.restore();
  }
  else{g.fillStyle=dead?'#383e35':'#445248';g.fillRect(-23,-13,33,26);g.fillStyle='#9b9879';g.fillRect(18,-16,19,32);g.fillStyle='#48594f';g.fillRect(30,-12,9,24);g.fillStyle='#343d33';g.fillRect(-31,-3,16,6);}
  if(dead){g.strokeStyle='#2b3029';g.lineWidth=4;g.beginPath();g.moveTo(-30,-10);g.lineTo(28,14);g.moveTo(-12,14);g.lineTo(18,-13);g.stroke();if(Number.isFinite(v.destroyedAt)&&time-v.destroyedAt<20){const a=.15*Math.max(0,1-(time-v.destroyedAt)/20);g.fillStyle=`rgba(52,56,46,${a})`;for(let i=0;i<4;i++){g.beginPath();g.arc(-8-i*7,-i*11,22+i*5,0,TAU);g.fill();}}}g.restore();
}
function drawAircraft(g,event,w,time,lowDetail){
  const age=time-event.started,t=clamp(age/event.duration,0,1),direction=event.direction||1,x=direction>0?-200+t*(w.width+400):w.width+200-t*(w.width+400),y=event.y;
  g.save();g.translate(x,y);g.rotate(direction>0?0:Math.PI);g.fillStyle='rgba(14,26,22,.18)';g.beginPath();g.moveTo(72,7);g.lineTo(-42,-3);g.lineTo(-53,-19);g.lineTo(-67,-19);g.lineTo(-60,8);g.lineTo(-67,32);g.lineTo(-53,32);g.lineTo(-42,17);g.lineTo(-13,18);g.lineTo(-20,78);g.lineTo(0,78);g.lineTo(21,20);g.lineTo(68,14);g.closePath();g.fill();g.beginPath();g.moveTo(-15,4);g.lineTo(-20,-58);g.lineTo(0,-58);g.lineTo(22,7);g.fill();g.restore();
  if(event.kind==='paratroopers'&&t>.25&&t<1){const count=event.count||3;for(let i=0;i<count;i++){const fall=clamp((t-.25)/.75,0,1),px=(event.landingX||w.width*.75)+i*62-62,py=(event.landingY||event.y)+i*28-110*(1-fall);g.save();g.translate(px,py);g.globalAlpha=1-fall*.25;g.fillStyle='#b8b8a0';g.beginPath();g.arc(0,-17,20*(1-fall*.5),Math.PI,0);g.quadraticCurveTo(0,-15,-20*(1-fall*.5),-17);g.fill();if(!lowDetail){g.strokeStyle='#89917d';g.lineWidth=1;g.beginPath();g.moveTo(-18*(1-fall*.5),-17);g.lineTo(0,13);g.lineTo(18*(1-fall*.5),-17);g.stroke();}g.fillStyle='#626f52';g.fillRect(-4,5,8,14);g.restore();}}
}
export function drawBattlefield(g,w,{time=0,player,drawActor,lowDetail=false,visible=()=>true}={}){
  for(const v of w.vehicles||[])if(visible(v))drawVehicle(g,v,time);
  for(const c of w.civilians||[]){if(c.health<=0||!visible(c))continue;if(drawActor)drawActor(c,{evacuee:true});else{g.save();g.translate(c.x,c.y);g.rotate(c.angle||0);g.fillStyle=c.clothing===1?'#7b7470':'#978d75';g.fillRect(-8,-7,15,14);g.fillStyle='#b49a77';g.beginPath();g.arc(4,0,4.5,0,TAU);g.fill();g.restore();}if(player&&distance(c,player)<130){g.save();g.font='11px Georgia,serif';g.textAlign='center';g.fillStyle='#c7c9b4';g.fillText(c.status==='sheltered'?'Taking shelter':c.wounded?'Wounded civilian':'Civilian',c.x,c.y-24);g.restore();}}
  for(const event of w.battlefield?.activeAircraft||[])drawAircraft(g,event,w,time,lowDetail);
}

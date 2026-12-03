/**
 * Authoritative, dependency-free simulation shared by offline and server play.
 * createMatch({roster:[{heroId,name,bot}],difficulty}) returns JSON-safe state.
 * step(state,seconds,{h0:{mx,my,ax,ay,attack,cast:[0..3],dash,recall,buy}}).
 * Entities: id,type,team,x,y,angle,hp,maxHp,radius. Hero ids h0..h5.
 * Projectiles add px,py,vx,vy,color,life. Zones add radius,color,life,maxLife,delay.
 * Effects add color,radius,life,maxLife,x2?,y2?,text?; no entity references.
 * Timers are seconds; event log capped at 16; projectiles/units/effects bounded.
 */
import {HEROES,ITEMS,MAP} from './data.mjs';

 const XP=[100,140,190,270,350,420,530,700,800,1000];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const finite=(v,f=0)=>Number.isFinite(v)?v:f;
const dist2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
const dist=(a,b)=>Math.sqrt(dist2(a,b));
const alive=e=>e&&e.hp>0&&!(e.respawn>0);
const def=h=>HEROES.find(v=>v.id===h.heroId)||HEROES[0];
const vector=(x,y)=>{const l=Math.hypot(x,y)||1;return{x:x/l,y:y/l};};
const nextId=(s,p)=>p+(s.nextId++);
function random(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296;}
function allTargets(s){return [...s.heroes,...s.units,...s.structures];}
function enemy(a,b){return a.team!==b.team&&alive(b);}
function bounded(e){e.x=clamp(e.x,55,MAP.width-55);e.y=clamp(e.y,55,MAP.height-55);}
function findEntity(s,id){return s.heroes.find(x=>x.id===id)||s.units.find(x=>x.id===id)||s.structures.find(x=>x.id===id);}
function effect(s,type,x,y,radius=40,color='#fff',extra={}){
 const life=extra.life??.45;s.effects.push({id:nextId(s,'e'),type,x,y,radius,color,life,maxLife:life,...extra});
}
function event(s,type,text,team=-1){s.events.push({id:nextId(s,'ev'),time:s.time,type,text,team});if(s.events.length>16)s.events.shift();}
function lineDistance(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay;const t=clamp(((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(px-ax-t*dx,py-ay-t*dy);}
function pathPoint(points,fraction){let total=0;const lengths=[];for(let i=1;i<points.length;i++){const n=dist(points[i-1],points[i]);lengths.push(n);total+=n;}let d=total*fraction;for(let i=0;i<lengths.length;i++){if(d<=lengths[i]){const t=d/lengths[i];return{x:points[i].x+(points[i+1].x-points[i].x)*t,y:points[i].y+(points[i+1].y-points[i].y)*t};}d-=lengths[i];}return{...points.at(-1)};}

export function sanitizeInput(obj={}){
 if(!obj||typeof obj!=='object')obj={};
 let mx=clamp(finite(obj.mx),-1,1),my=clamp(finite(obj.my),-1,1),ml=Math.hypot(mx,my);if(ml>1){mx/=ml;my/=ml;}
 let ax=clamp(finite(obj.ax,1),-1e5,1e5),ay=clamp(finite(obj.ay),-1e5,1e5),al=Math.hypot(ax,ay);if(al<.001){ax=1;ay=0;}else{ax/=al;ay/=al;}
 return{mx,my,ax,ay,attack:obj.attack===true,cast:Array.isArray(obj.cast)?[...new Set(obj.cast.filter(v=>Number.isInteger(v)&&v>=0&&v<4))].slice(0,4):[],dash:obj.dash===true,recall:obj.recall===true,buy:Number.isInteger(obj.buy)&&obj.buy>=0&&obj.buy<3?obj.buy:-1};
}

function refreshStats(h){const d=def(h);h.maxHp=d.stats.hp+(h.level-1)*70+h.items[2]*150;h.maxMana=d.stats.mana+(h.level-1)*18;h.damage=d.stats.damage+(h.level-1)*4+h.items[0]*12;h.speed=d.stats.speed;h.range=d.stats.range;h.attackInterval=d.stats.attackInterval;}
function giveXP(s,h,amount){if(!h||h.level>=10)return;h.xp+=amount;while(h.level<10&&h.xp>=h.nextXp){h.xp-=h.nextXp;h.level++;h.nextXp=XP[h.level-1]||1000;refreshStats(h);h.hp=Math.min(h.maxHp,h.hp+70);h.mana=Math.min(h.maxMana,h.mana+18);effect(s,'level',h.x,h.y,62,def(h).color,{text:String(h.level),life:.8});if(h.level===4)event(s,'ultimate',`${h.name}'s ultimate is ready to unlock.`,h.team);}if(h.level===10){h.xp=0;h.nextXp=0;}}
function createHero(s,entry,index){const d=HEROES.find(h=>h.id===entry?.heroId)||HEROES[index%HEROES.length],team=index<3?0:1,b=MAP.bases[team];const h={id:'h'+index,type:'hero',heroId:d.id,team,name:String(entry?.name||d.name).slice(0,24),bot:entry?.bot!==false,x:b.x+(index%3-1)*55,y:b.y+(index%3-1)*35,angle:team===0?-.6:2.5,radius:23,hp:d.stats.hp,maxHp:d.stats.hp,mana:d.stats.mana,maxMana:d.stats.mana,level:1,xp:0,nextXp:XP[0],gold:150,kills:0,deaths:0,assists:0,cs:0,respawn:0,cd:[0,0,0,0],dashCd:0,recall:0,items:[0,0,0],shield:0,shieldTime:0,attackCd:0,slow:0,slowAmount:0,root:0,stun:0,stealth:0,buff:0,damageReduction:0,lastHit:-100,hitBy:{},ai:{lane:index%3,timer:0,retreat:false,target:null,jungleTimer:0},input:{mx:0,my:0,ax:team===0?1:-1,ay:0,attack:false,cast:[],dash:false,recall:false,buy:-1}};refreshStats(h);return h;}
export function createMatch({roster=[],difficulty='standard'}={}){
 const normalizedDifficulty=({easy:'relaxed',hard:'veteran',relaxed:'relaxed',standard:'standard',veteran:'veteran'})[difficulty]||'standard';
 const s={time:0,phase:'playing',winner:null,difficulty:normalizedDifficulty,heroes:[],units:[],structures:[],projectiles:[],zones:[],effects:[],events:[],wave:0,waveTimer:2,nextId:1,seed:4271,teamBuff:[0,0],camps:MAP.camps.map(c=>({...c,spawnTimer:c.type==='boss'?90:0,active:false})),stats:{kills:[0,0],towers:[0,0]},endTime:null};
 for(let i=0;i<6;i++)s.heroes.push(createHero(s,roster[i],i));
 for(let team=0;team<2;team++){for(let lane=0;lane<3;lane++){const p=pathPoint(MAP.lanes[lane].points,team===0?.28:.72);s.structures.push({id:`t${team}${lane}`,type:'tower',team,lane,...p,angle:0,radius:42,hp:2400,maxHp:2400,range:410,damage:100,attackCd:0,aggro:null,aggroTime:0,protected:false});}const b=MAP.bases[team];s.structures.push({id:'core'+team,type:'core',team,lane:-1,x:b.x,y:b.y,angle:0,radius:64,hp:4800,maxHp:4800,range:330,damage:65,attackCd:0,protected:true,aggro:null,aggroTime:0});}
 for(const camp of s.camps)if(camp.spawnTimer===0)spawnCamp(s,camp);
 event(s,'start','Three lanes. Break a tower, then destroy the enemy core.');return s;
}

function spawnCamp(s,camp){camp.active=true;camp.spawnTimer=0;const boss=camp.type==='boss',count=boss?1:3;for(let i=0;i<count;i++){const lead=i===0;const hp=boss?2500:lead?550:180;s.units.push({id:nextId(s,'n'),type:boss?'boss':'monster',team:-1,x:camp.x+(i-1)*45,y:camp.y+(i%2?40:0),homeX:camp.x+(i-1)*45,homeY:camp.y+(i%2?40:0),angle:0,radius:boss?50:lead?29:20,hp,maxHp:hp,damage:boss?75:lead?30:17,range:boss?130:80,speed:boss?115:130,attackInterval:boss?1.25:1.1,attackCd:0,campId:camp.id,lead,aggro:null,aggroTime:0,slow:0,slowAmount:0,stun:0,root:0,shield:0});}}
function spawnWave(s){s.wave++;for(let team=0;team<2;team++)for(let lane=0;lane<3;lane++){const points=MAP.lanes[lane].points,b=points[team===0?0:points.length-1],siege=s.wave%3===0,empowered=s.teamBuff[team]>0;for(let i=0;i<(siege?5:4);i++){const type=i<3?'melee':i===3?'ranged':'siege',hp=(type==='melee'?280:type==='ranged'?180:520)+Math.min(s.time/15,100);s.units.push({id:nextId(s,'u'),type,team,lane,x:b.x+(i%2?18:-18),y:b.y+(i-2)*28,angle:0,radius:type==='siege'?22:15,hp:hp*(empowered?1.35:1),maxHp:hp*(empowered?1.35:1),damage:(type==='siege'?42:type==='ranged'?24:20)*(empowered?1.3:1),range:type==='melee'?62:type==='siege'?320:250,speed:type==='siege'?113:125,attackInterval:type==='siege'?1.4:1,attackCd:0,pathIndex:team===0?1:points.length-2,slow:0,slowAmount:0,root:0,stun:0,shield:0,empowered});}}}

function ownerHero(s,source){if(!source)return null;return source.type==='hero'?source:s.heroes.find(h=>h.id===source.ownerId)||null;}
function damage(s,target,amount,source,options={}){
 if(s.phase!=='playing'||!alive(target)||amount<=0||target.protected)return 0;
 if(source&&target.team===source.team)return 0;
 const sanctuary=target.type==='hero'&&s.zones.some(z=>z.type==='sanctuary'&&z.team===target.team&&z.life>0&&dist2(z,target)<z.radius*z.radius);
 const owner=ownerHero(s,source),reduction=target.type==='hero'?Math.min(.45,target.items[2]*.03+(sanctuary?.2:0)):0;
 let dealt=amount*(1-reduction);const blocked=Math.min(target.shield||0,dealt);target.shield=Math.max(0,(target.shield||0)-blocked);dealt-=blocked;target.hp=Math.max(0,target.hp-dealt);target.lastHit=s.time;
 if(target.type==='hero'){target.recall=0;if(owner){target.hitBy[owner.id]=s.time;for(const t of s.structures)if(t.type==='tower'&&t.team===target.team&&alive(t)&&dist2(t,owner)<t.range*t.range){t.aggro=owner.id;t.aggroTime=3;}}}
 if(target.team===-1&&source){target.aggro=source.id;target.aggroTime=6;for(const u of s.units)if(u.campId===target.campId){u.aggro=source.id;u.aggroTime=6;}}
 if(options.slow){target.slow=Math.max(target.slow||0,options.slow);target.slowAmount=Math.max(target.slowAmount||0,options.slowAmount||.3);}
 if(options.root)target.root=Math.max(target.root||0,options.root);
 if(options.stun)target.stun=Math.max(target.stun||0,options.stun);
 effect(s,'hit',target.x,target.y,Math.min(30,12+dealt/8),options.color||'#fff',{life:.16});
 if(target.hp<=0)kill(s,target,owner||source);
 return dealt;
}
function kill(s,target,source){
 if(target.dead)return;target.dead=true;effect(s,'death',target.x,target.y,target.radius*2,target.team===0?'#59cbd5':target.team===1?'#ed6f72':'#d0b66f',{life:.9});
 const killer=ownerHero(s,source);const team=source?.team??-1;
 if(target.type==='hero'){
  target.deaths++;target.respawn=6+target.level*1.5;target.recall=0;target.shield=0;target.stealth=0;target.buff=0;target.ai.retreat=false;
  if(killer&&killer.team!==target.team){killer.kills++;killer.gold+=90;giveXP(s,killer,80);s.stats.kills[killer.team]++;event(s,'kill',`${killer.name} defeated ${target.name}.`,killer.team);}else event(s,'kill',`${target.name} fell in battle.`,1-target.team);
  for(const h of s.heroes)if(h.team!==target.team&&h.id!==killer?.id&&target.hitBy[h.id]>s.time-8){h.assists++;h.gold+=40;giveXP(s,h,45);}
  target.hitBy={};
 }else if(target.type==='tower'){
  s.stats.towers[1-target.team]++;for(const h of s.heroes)if(h.team!==target.team){h.gold+=70;giveXP(s,h,55);}
  const core=s.structures.find(t=>t.type==='core'&&t.team===target.team);if(core)core.protected=false;
  event(s,'tower',`${target.team===0?'Cyan':'Ember'} ${MAP.lanes[target.lane].name} tower destroyed. Core exposed!`,1-target.team);
 }else if(target.type==='core'){
  s.phase='ended';s.winner=1-target.team;s.endTime=s.time;event(s,'victory',`${s.winner===0?'Cyan':'Ember'} wins the match.`,s.winner);effect(s,'explosion',target.x,target.y,260,'#fff',{life:2});
 }else if(target.type==='boss'){
  if(team>=0){s.teamBuff[team]=45;for(const h of s.heroes)if(h.team===team){h.gold+=90;giveXP(s,h,100);}event(s,'boss',`${team===0?'Cyan':'Ember'} secured the Rift Warden. Creeps empowered for 45 seconds.`,team);}
 }else if(target.type!=='turret'){
  if(killer){killer.gold+=target.team===-1?(target.lead?55:20):10;if(target.team!==-1)killer.cs++;}
  for(const h of s.heroes)if(alive(h)&&h.team!==target.team&&(target.team!==-1||h.team===team)&&dist2(h,target)<650*650){giveXP(s,h,target.team===-1?(target.lead?70:25):16);h.gold+=target.team===-1?0:5;}
 }
}
function heal(s,h,amount){if(!alive(h))return;h.hp=Math.min(h.maxHp,h.hp+amount);}
function shield(h,amount,seconds){h.shield=Math.max(h.shield||0,amount);h.shieldTime=Math.max(h.shieldTime||0,seconds);}
function power(h){return(1+(h.level-1)*.07)*(1+h.items[1]*.1);}
function targetsIn(s,h,x,y,r,includeStructures=false){return allTargets(s).filter(t=>enemy(h,t)&&(includeStructures||!['tower','core'].includes(t.type))&&dist2(t,{x,y})<=(r+t.radius)**2);}
function area(s,h,x,y,r,dmg,opts={}){for(const t of targetsIn(s,h,x,y,r,opts.structures))damage(s,t,dmg,h,opts);}
function pointAhead(s,h,range,input){const candidates=allTargets(s).filter(t=>enemy(h,t)&&dist(h,t)<=range&&((t.x-h.x)*input.ax+(t.y-h.y)*input.ay)>0&&lineDistance(t.x,t.y,h.x,h.y,h.x+input.ax*range,h.y+input.ay*range)<Math.max(65,t.radius));candidates.sort((a,b)=>dist2(a,h)-dist2(b,h));return candidates.length?{x:candidates[0].x,y:candidates[0].y}:{x:clamp(h.x+input.ax*range*.72,50,MAP.width-50),y:clamp(h.y+input.ay*range*.72,50,MAP.height-50)};}
function projectile(s,h,input,{damage:amount=30,speed=800,range=500,radius=7,color='#fff',type='bolt',...rest}={}){s.projectiles.push({id:nextId(s,'p'),type,team:h.team,ownerId:h.id,x:h.x+input.ax*(h.radius+5),y:h.y+input.ay*(h.radius+5),px:h.x,py:h.y,vx:input.ax*speed,vy:input.ay*speed,angle:Math.atan2(input.ay,input.ax),radius,color,life:range/speed,damage:amount,hit:[],...rest});}
function zone(s,h,type,p,radius,life,opts={}){s.zones.push({id:nextId(s,'z'),type,ownerId:h.id,team:h.team,x:p.x,y:p.y,radius,life,maxLife:life,color:def(h).color,tick:0,delay:0,...opts});}
function moveDash(s,h,ax,ay,length,type='dash'){const old={x:h.x,y:h.y};h.x+=ax*length;h.y+=ay*length;bounded(h);effect(s,type,old.x,old.y,22,def(h).color,{x2:h.x,y2:h.y,life:.35});h.recall=0;return old;}
function deployTurret(s,h,p,ultimate=false){for(const u of s.units)if(u.type==='turret'&&u.ownerId===h.id){u.hp=0;u.dead=true;}const hp=ultimate?400:240;s.units.push({id:nextId(s,'tur'),type:'turret',team:h.team,ownerId:h.id,x:p.x,y:p.y,angle:h.angle,radius:23,hp,maxHp:hp,damage:28*power(h),range:ultimate?420:350,speed:0,attackInterval:ultimate?.4:.8,attackCd:.3,life:ultimate?8:16,ultimate,slow:0,slowAmount:0,root:0,stun:0,shield:0});effect(s,'ring',p.x,p.y,60,def(h).color);}

function castAbility(s,h,index,input){
 const d=def(h),a=d.abilities[index];if(!a||h.cd[index]>0||h.mana<a.cost||h.stun>0||h.recall>0||(index===3&&h.level<4))return false;
 h.cd[index]=a.cooldown*(1-h.items[1]*.05);h.mana-=a.cost;h.stealth=0;const p=power(h),point=pointAhead(s,h,a.range,input),col=d.color;
 effect(s,'ring',h.x,h.y,35,col,{life:.22});
 switch(h.heroId){
 case'rook':
  if(index===0){for(const t of targetsIn(s,h,h.x,h.y,260))if(((t.x-h.x)*input.ax+(t.y-h.y)*input.ay)>-20)damage(s,t,90*p,h,{slow:1.5,slowAmount:.35,color:col});effect(s,'beam',h.x,h.y,90,col,{x2:h.x+input.ax*260,y2:h.y+input.ay*260,life:.3});}
  if(index===1){const old=moveDash(s,h,input.ax,input.ay,280);for(const t of targetsIn(s,h,h.x,h.y,320))if(lineDistance(t.x,t.y,old.x,old.y,h.x,h.y)<t.radius+35)damage(s,t,100*p,h,{stun:t.type==='hero'?.65:0,color:col});}
  if(index===2){for(const ally of [...s.heroes,...s.units])if(ally.team===h.team&&alive(ally)&&dist2(h,ally)<250**2)shield(ally,(ally.id===h.id?180:ally.type==='hero'?90:45)*p,4);effect(s,'ring',h.x,h.y,250,col,{life:.8});}
  if(index===3)zone(s,h,'quake',point,240,1.05,{delay:.7,damage:230*p,stun:1,burst:true});
  break;
 case'vesper':
  if(index===0)projectile(s,h,input,{damage:120*p,speed:1150,range:760,radius:9,color:col,type:'rail',pierce:true});
  if(index===1){const v=Math.hypot(input.mx,input.my)>.1?vector(input.mx,input.my):{x:input.ax,y:input.ay};moveDash(s,h,v.x,v.y,220);}
  if(index===2){s.zones=s.zones.filter(z=>!(z.ownerId===h.id&&z.type==='trap'));zone(s,h,'trap',point,90,14,{delay:.7,damage:75*p,slow:2,slowAmount:.5});}
  if(index===3){h.buff=4;effect(s,'ring',h.x,h.y,100,col,{life:1});}
  break;
 case'volt':
  if(index===0)projectile(s,h,input,{damage:80*p,speed:830,range:520,radius:11,color:col,type:'electric',chain:2,chainDamage:55*p});
  if(index===1)zone(s,h,'static',point,160,3,{damage:28*p,slow:.5,slowAmount:.3});
  if(index===2)h.buff=4;
  if(index===3)zone(s,h,'storm',point,240,4.8,{delay:.8,damage:65*p,slow:.5,slowAmount:.2});
  break;
 case'briar':
  if(index===0)projectile(s,h,input,{damage:85*p,speed:780,range:560,radius:10,color:col,type:'thorn',pierce:true,stopHero:true,root:.8});
  if(index===1){for(const ally of [...s.heroes,...s.units])if(ally.team===h.team&&dist2(h,ally)<260**2)heal(s,ally,(ally.type==='hero'?120:45)*p);effect(s,'heal',h.x,h.y,260,col,{life:.7});}
  if(index===2)zone(s,h,'brambles',point,160,4,{damage:18*p,slow:.5,slowAmount:.4});
  if(index===3)zone(s,h,'sanctuary',point,270,6,{heal:50*p});
  break;
 case'shade':
  if(index===0){for(const off of[-.18,0,.18]){const angle=h.angle+off;projectile(s,h,{ax:Math.cos(angle),ay:Math.sin(angle)},{damage:48*p,speed:900,range:420,radius:7,color:col,type:'knife'});}}
  if(index===1){moveDash(s,h,input.ax,input.ay,260,'blink');area(s,h,h.x,h.y,95,75*p);effect(s,'explosion',h.x,h.y,95,col);}
  if(index===2){h.stealth=1.4;effect(s,'ring',h.x,h.y,100,'#837aa8',{life:1.1});}
  if(index===3){const old=moveDash(s,h,input.ax,input.ay,520,'execute');for(const t of allTargets(s))if(enemy(h,t)&&!['tower','core'].includes(t.type)&&lineDistance(t.x,t.y,old.x,old.y,h.x,h.y)<t.radius+40)damage(s,t,200*p+(t.type==='hero'?(t.maxHp-t.hp)*.15:0),h);effect(s,'beam',old.x,old.y,45,col,{x2:h.x,y2:h.y,life:.6});}
  break;
 case'forge':
  if(index===0){for(const off of[-.3,-.15,0,.15,.3]){const a=h.angle+off;projectile(s,h,{ax:Math.cos(a),ay:Math.sin(a)},{damage:23*p,speed:750,range:290,radius:8,color:col,type:'scrap'});}}
  if(index===1)deployTurret(s,h,point,false);
  if(index===2){heal(s,h,100*p);for(const u of s.units)if(u.type==='turret'&&u.ownerId===h.id)heal(s,u,120*p);for(const ally of s.heroes)if(ally.team===h.team&&dist2(h,ally)<240**2)shield(ally,60*p,4);effect(s,'heal',h.x,h.y,240,col,{life:.7});}
  if(index===3){const t=s.units.find(u=>u.type==='turret'&&u.ownerId===h.id&&alive(u));deployTurret(s,h,t||point,true);}
  break;
 }
 return true;
}

function attack(s,h,input){if(h.attackCd>0||h.stun>0||h.recall>0)return;h.stealth=0;const d=def(h),boost=h.heroId==='vesper'&&h.buff>0;h.attackCd=h.attackInterval*(boost?.65:1);const range=h.range*(boost?1.25:1),amount=h.damage+(h.heroId==='volt'&&h.buff>0?22*power(h):0);
 if(range<160){const ts=allTargets(s).filter(t=>enemy(h,t)&&dist2(t,h)<(range+t.radius)**2&&((t.x-h.x)*input.ax+(t.y-h.y)*input.ay)>-10);ts.sort((a,b)=>dist2(h,a)-dist2(h,b));if(ts[0])damage(s,ts[0],amount,h);effect(s,'beam',h.x,h.y,35,d.color,{x2:h.x+input.ax*range,y2:h.y+input.ay*range,life:.14});}
 else projectile(s,h,input,{damage:amount,speed:900,range,radius:6,color:d.color,type:'basic',pierce:boost});
}

function buy(s,h,index){if(!Number.isInteger(index)||index<0||index>2||h.items[index]>=3||dist2(h,MAP.bases[h.team])>230**2||!alive(h))return false;const cost=ITEMS[index].costs[h.items[index]];if(h.gold<cost)return false;h.gold-=cost;h.items[index]++;const old=h.maxHp;refreshStats(h);h.hp+=h.maxHp-old;effect(s,'level',h.x,h.y,45,'#f3cf74',{life:.4});return true;}
function statusTick(e,dt){for(const k of['slow','root','stun','stealth','buff','shieldTime','attackCd','aggroTime'])if(e[k]>0)e[k]=Math.max(0,e[k]-dt);if(!e.slow)e.slowAmount=0;if(!e.shieldTime&&e.shield)e.shield=0;}
function botInput(s,h){
 h.ai.timer-=s.dt;if(h.ai.timer>0)return h.input;
 const difficulty=h.team===1?s.difficulty:'standard';
 h.ai.timer=difficulty==='relaxed'?.42:difficulty==='veteran'?.15:.23;const input={mx:0,my:0,ax:Math.cos(h.angle),ay:Math.sin(h.angle),attack:false,cast:[],dash:false,recall:false,buy:-1},base=MAP.bases[h.team];
 if(h.hp<h.maxHp*.28)h.ai.retreat=true;if(h.hp>h.maxHp*.85)h.ai.retreat=false;
 if(dist2(h,base)<230**2){for(const slot of[h.heroId==='briar'||h.heroId==='volt'?1:0,2,1,0])if(h.items[slot]<3&&h.gold>=ITEMS[slot].costs[h.items[slot]]){input.buy=slot;break;}}
 const nearby=allTargets(s).filter(t=>enemy(h,t)&&t.team!==-1&&!(t.type==='hero'&&t.stealth>0)&&dist2(h,t)<650**2&&!(t.protected));
 let target;
 if(h.ai.retreat){const v=vector(base.x-h.x,base.y-h.y);input.mx=v.x;input.my=v.y;if(dist2(h,base)<140**2){input.mx=0;input.my=0;}else if(s.time-h.lastHit>3&&nearby.every(t=>dist2(h,t)>430**2)){input.recall=true;input.mx=0;input.my=0;}if(h.heroId==='briar')input.cast.push(1);if(h.heroId==='rook')input.cast.push(2);if(h.heroId==='shade')input.cast.push(2);if(h.heroId==='forge')input.cast.push(2);return(h.input=input);}
 const ownCore=s.structures.find(t=>t.team===h.team&&t.type==='core'),defend=ownCore&&!ownCore.protected&&s.heroes.some(t=>t.team!==h.team&&alive(t)&&dist2(t,ownCore)<500**2);
 const enemies=nearby.filter(t=>!['tower','core'].includes(t.type));
 enemies.sort((a,b)=>{const pa=dist(h,a)+(a.type==='hero'?40:0),pb=dist(h,b)+(b.type==='hero'?40:0);return pa-pb;});target=enemies[0];
 if(!target){const structs=nearby.filter(t=>['tower','core'].includes(t.type));target=structs.find(t=>t.type==='core'||s.units.some(u=>u.team===h.team&&alive(u)&&dist2(u,t)<(t.range+50)**2)||t.hp<350);}
 if(!target&&h.level>=2&&h.hp>h.maxHp*.65){const camp=s.units.find(t=>t.team===-1&&t.type!=='boss'&&alive(t)&&dist2(h,t)<300**2);if(camp&&nearby.length===0&&s.time%80<25)target=camp;}
 const enemyCore=s.structures.find(t=>t.team!==h.team&&t.type==='core');
 // Finish a vulnerable objective instead of endlessly chasing defenders at its door.
 if(enemyCore&&!enemyCore.protected&&enemyCore.hp<enemyCore.maxHp*.35&&h.hp>h.maxHp*.4&&dist2(h,enemyCore)<900**2)target=enemyCore;
 const warden=s.units.find(u=>u.type==='boss'&&alive(u));
 if(!target&&warden&&h.level>=4&&h.hp>h.maxHp*.7&&dist2(h,warden)<850**2&&s.heroes.filter(a=>a.team===h.team&&alive(a)&&a.hp>a.maxHp*.6&&dist2(a,warden)<900**2).length>=2)target=warden;
 if(target){const v=vector(target.x-h.x,target.y-h.y),d=dist(h,target);input.ax=v.x;input.ay=v.y;input.attack=d<h.range+target.radius+20;if(d>h.range*.8+target.radius){input.mx=v.x;input.my=v.y;}else if(h.range>250&&d<h.range*.42&&target.type==='hero'){input.mx=-v.x*.7;input.my=-v.y*.7;}
  const heroesNear=s.heroes.filter(t=>t.team!==h.team&&alive(t)&&dist2(t,h)<480**2).length;
  if(d<550&&h.mana>35&&(difficulty!=='relaxed'||random(s)>.35)){input.cast.push(0);if(h.heroId==='rook'&&d>120&&d<330&&target.type==='hero')input.cast.push(1);if(h.heroId==='volt'||h.heroId==='forge')input.cast.push(1,2);if(h.heroId==='briar'){input.cast.push(2);if(s.heroes.some(a=>a.team===h.team&&a.hp<a.maxHp*.8&&dist2(a,h)<260**2))input.cast.push(1);}if(h.heroId==='vesper')input.cast.push(2);if(h.heroId==='shade'&&d>100&&d<350&&target.type==='hero')input.cast.push(1);if(h.heroId==='rook'&&h.hp<h.maxHp*.7)input.cast.push(2);if(h.level>=4&&(heroesNear>=1||target.type==='boss')&&h.mana>100)input.cast.push(3);}
  const aimError=(difficulty==='relaxed'?.12:difficulty==='veteran'?.012:.045)*Math.sin(s.time*2.7+Number(h.id.slice(1))*1.9),aim=Math.atan2(input.ay,input.ax)+aimError;input.ax=Math.cos(aim);input.ay=Math.sin(aim);
 }else{
  let goal;if(defend)goal=ownCore;else{const towers=s.structures.filter(t=>t.team!==h.team&&alive(t)&&t.type==='tower');const tower=towers.find(t=>t.lane===h.ai.lane);if(tower){const points=MAP.lanes[h.ai.lane].points;const route=h.team===0?points:[...points].reverse();let nearest=0,best=Infinity;for(let i=0;i<route.length-1;i++){const d=dist2(h,route[i]);if(d<best){best=d;nearest=i;}}goal=route[Math.min(nearest+1,route.length-1)];if(dist2(h,tower)<650**2)goal=tower;}else goal=s.structures.find(t=>t.type==='core'&&t.team!==h.team);}
  if(goal){const v=vector(goal.x-h.x,goal.y-h.y);input.mx=v.x;input.my=v.y;input.ax=v.x;input.ay=v.y;const dangerous=s.structures.find(t=>t.team!==h.team&&alive(t)&&t.type==='tower'&&dist2(h,t)<(t.range+80)**2&&!s.units.some(u=>u.team===h.team&&alive(u)&&dist2(u,t)<(t.range+30)**2));if(dangerous){input.mx=-vector(dangerous.x-h.x,dangerous.y-h.y).x*.45;input.my=-vector(dangerous.x-h.x,dangerous.y-h.y).y*.45;}}
 }
 h.ai.target=target?.id||null;h.input=input;return input;
}

function heroStep(s,h,dt,input){
 statusTick(h,dt);h.damageReduction=0;h.dashCd=Math.max(0,h.dashCd-dt);h.cd=h.cd.map(c=>Math.max(0,c-dt));h.gold+=dt*2;
 if(h.respawn>0){h.respawn=Math.max(0,h.respawn-dt);if(!h.respawn){const b=MAP.bases[h.team];h.x=b.x+(Number(h.id.slice(1))%3-1)*45;h.y=b.y;h.hp=h.maxHp;h.mana=h.maxMana;h.dead=false;h.slow=h.root=h.stun=0;h.recall=0;effect(s,'heal',h.x,h.y,90,def(h).color);}return;}
 h.mana=Math.min(h.maxMana,h.mana+dt*3.5);const inBase=dist2(h,MAP.bases[h.team])<200**2;if(inBase){heal(s,h,dt*h.maxHp*.17);h.mana=Math.min(h.maxMana,h.mana+dt*70);}
 input=h.bot?botInput(s,h):sanitizeInput(input);if(input.buy>=0)buy(s,h,input.buy);h.angle=Math.atan2(input.ay,input.ax);
 if(input.recall&&h.recall<=0&&!inBase)h.recall=4;
 const moving=Math.hypot(input.mx,input.my)>.05;
 if(h.recall>0){if(moving||input.attack||input.cast.length)h.recall=0;else{h.recall=Math.max(0,h.recall-dt);if(h.recall===0){const b=MAP.bases[h.team];h.x=b.x;h.y=b.y;effect(s,'heal',h.x,h.y,100,def(h).color);}return;}}
 if(h.stun>0)return;
 if(input.dash&&h.dashCd<=0&&h.root<=0){const v=moving?vector(input.mx,input.my):{x:input.ax,y:input.ay};moveDash(s,h,v.x,v.y,165);h.dashCd=7;}
 if(h.root<=0){let speed=h.speed*(h.slow>0?1-h.slowAmount:1);if(h.stealth>0)speed*=1.25;if(h.heroId==='volt'&&h.buff>0)speed*=1.2;if(h.heroId==='vesper'&&h.buff>0)speed*=.8;h.x+=input.mx*speed*dt;h.y+=input.my*speed*dt;bounded(h);}
 for(const index of input.cast)castAbility(s,h,index,input);
 if(input.attack)attack(s,h,input);
 // Bots retain only held input between their decisions; actions remain one-shot.
 if(h.bot){h.input.cast=[];h.input.dash=false;h.input.recall=false;h.input.buy=-1;}
}

function chooseTarget(s,u,range,includeStructures=true){let best=null,score=Infinity;for(const t of allTargets(s)){if(!enemy(u,t)||t.team===-1||(t.type==='hero'&&t.stealth>0)||t.protected||(!includeStructures&&['tower','core'].includes(t.type)))continue;const d=dist(u,t);if(d>range+t.radius)continue;const n=d+(t.type==='hero'?20:0);if(n<score){score=n;best=t;}}return best;}
function unitAttack(s,u,t){if(u.attackCd>0||u.stun>0)return;u.attackCd=u.attackInterval;u.angle=Math.atan2(t.y-u.y,t.x-u.x);if(u.range<150){damage(s,t,u.damage,u);effect(s,'hit',t.x,t.y,18,u.team===0?'#62d5df':u.team===1?'#ec777d':'#d4be79');}else{const v=vector(t.x-u.x,t.y-u.y);projectile(s,u,{ax:v.x,ay:v.y},{damage:u.damage,speed:u.type==='siege'?440:600,range:u.range+80,radius:u.type==='siege'?9:5,color:u.team===0?'#66d5da':'#ee8585',type:u.type==='siege'||u.ultimate?'shell':'creep',targetId:t.id,homing:true,splash:u.ultimate?70:0,creditOwnerId:u.ownerId});}}
function unitStep(s,u,dt){
 if(!alive(u))return;statusTick(u,dt);if(u.life!==undefined){u.life-=dt;if(u.life<=0){u.hp=0;return;}}if(u.stun>0)return;
 let target,goal;
 if(u.team===-1){const source=findEntity(s,u.aggro);if(source&&alive(source)&&u.aggroTime>0&&dist2(u,{x:u.homeX,y:u.homeY})<430**2)target=source;else{u.aggro=null;u.aggroTime=0;goal={x:u.homeX,y:u.homeY};if(dist2(u,goal)<20**2)u.hp=Math.min(u.maxHp,u.hp+dt*u.maxHp*.07);}if(target&&dist2(target,{x:u.homeX,y:u.homeY})>500**2){target=null;goal={x:u.homeX,y:u.homeY};u.aggro=null;}}
 else if(u.type==='turret')target=chooseTarget(s,u,u.range,false);
 else {target=chooseTarget(s,u,Math.max(u.range+35,210));if(!target){const points=MAP.lanes[u.lane].points;goal=points[u.pathIndex];if(goal&&dist2(u,goal)<55**2){u.pathIndex=clamp(u.pathIndex+(u.team===0?1:-1),0,points.length-1);goal=points[u.pathIndex];}}}
 if(target){const d=dist(u,target);if(d<=u.range+target.radius)unitAttack(s,u,target);else goal=target;}
 if(goal&&u.speed>0&&u.root<=0&&dist2(u,goal)>12**2){const v=vector(goal.x-u.x,goal.y-u.y),speed=u.speed*(u.slow>0?1-u.slowAmount:1);u.x+=v.x*speed*dt;u.y+=v.y*speed*dt;u.angle=Math.atan2(v.y,v.x);bounded(u);}
}
function structureStep(s,t,dt){if(!alive(t))return;t.attackCd=Math.max(0,t.attackCd-dt);t.aggroTime=Math.max(0,(t.aggroTime||0)-dt);if(t.attackCd>0)return;let target=findEntity(s,t.aggro);if(!target||!alive(target)||t.aggroTime<=0||dist2(t,target)>(t.range+target.radius)**2)target=null;
 if(!target){const ts=[...s.units,...s.heroes].filter(u=>u.team!==t.team&&u.team>=0&&alive(u)&&dist2(u,t)<(t.range+u.radius)**2);ts.sort((a,b)=>(a.type==='hero'?1000:0)+dist2(a,t)/100-(b.type==='hero'?1000:0)-dist2(b,t)/100);target=ts[0];}
 t.targetId=target?.id||null;if(target){t.attackCd=t.type==='tower'?.9:1.1;const v=vector(target.x-t.x,target.y-t.y);t.angle=Math.atan2(v.y,v.x);projectile(s,t,{ax:v.x,ay:v.y},{damage:t.damage,speed:650,range:t.range+100,radius:10,color:t.team===0?'#84e2ef':'#fc8f85',type:'tower',targetId:target.id,homing:true});}}
function separateUnits(s,dt){
 // Local crowd spacing keeps three melee creeps visible without a global pair scan.
 const grid=new Map(),size=80;
 for(const u of s.units){if(!alive(u)||u.speed===0)continue;const gx=Math.floor(u.x/size),gy=Math.floor(u.y/size);
  for(let ix=gx-1;ix<=gx+1;ix++)for(let iy=gy-1;iy<=gy+1;iy++)for(const v of grid.get(ix+','+iy)||[]){
   const min=(u.radius+v.radius)*.82,dx=u.x-v.x,dy=u.y-v.y,d=Math.hypot(dx,dy);if(d>=min)continue;
   const n=d>.01?{x:dx/d,y:dy/d}:{x:Math.sin(u.id.length+u.x),y:Math.cos(v.id.length+v.y)},push=Math.min((min-d)*.5,55*dt);
   u.x+=n.x*push;u.y+=n.y*push;v.x-=n.x*push;v.y-=n.y*push;
  }
  const key=gx+','+gy;if(!grid.has(key))grid.set(key,[]);grid.get(key).push(u);bounded(u);
 }
}
function projectileStep(s,p,dt){
 p.life-=dt;if(p.life<=0)return;p.px=p.x;p.py=p.y;
 if(p.homing&&p.targetId){const target=findEntity(s,p.targetId);if(!alive(target)){p.life=0;return;}const speed=Math.hypot(p.vx,p.vy),v=vector(target.x-p.x,target.y-p.y);p.vx=v.x*speed;p.vy=v.y*speed;}
 p.x+=p.vx*dt;p.y+=p.vy*dt;const source=findEntity(s,p.creditOwnerId)||findEntity(s,p.ownerId)||{id:p.ownerId,team:p.team,type:'projectile'};
 const candidates=allTargets(s).filter(t=>t.team!==p.team&&alive(t)&&!p.hit.includes(t.id)&&(!p.targetId||t.id===p.targetId)&&lineDistance(t.x,t.y,p.px,p.py,p.x,p.y)<t.radius+p.radius);
 candidates.sort((a,b)=>dist2(a,{x:p.px,y:p.py})-dist2(b,{x:p.px,y:p.py}));
 for(const t of candidates){p.hit.push(t.id);damage(s,t,p.damage,source,{root:p.root&&t.type==='hero'?p.root:0,color:p.color});if(p.splash)area(s,source,t.x,t.y,p.splash,p.damage*.4);
  if(p.chain){let prev=t;const hit=[t.id];for(let i=0;i<p.chain;i++){const ts=allTargets(s).filter(n=>n.team!==p.team&&alive(n)&&!hit.includes(n.id)&&dist2(n,prev)<220**2&&!['tower','core'].includes(n.type));ts.sort((a,b)=>dist2(a,prev)-dist2(b,prev));if(!ts[0])break;const next=ts[0];effect(s,'beam',prev.x,prev.y,8,p.color,{x2:next.x,y2:next.y,life:.25});damage(s,next,p.chainDamage,source);hit.push(next.id);prev=next;}}
  if(!p.pierce||(p.stopHero&&t.type==='hero')){p.life=0;break;}
 }
}
function zoneStep(s,z,dt){
 z.life-=dt;if(z.life<=0)return;const source=findEntity(s,z.ownerId)||{id:z.ownerId,team:z.team,type:'zone'};
 if(z.delay>0){z.delay=Math.max(0,z.delay-dt);if(z.delay>0)return;}
 if(z.type==='trap'){const ts=targetsIn(s,source,z.x,z.y,z.radius);if(ts.length){area(s,source,z.x,z.y,z.radius,z.damage,{slow:z.slow,slowAmount:z.slowAmount});effect(s,'explosion',z.x,z.y,z.radius,z.color);z.life=0;}return;}
 if(z.burst){area(s,source,z.x,z.y,z.radius,z.damage,{stun:z.stun});effect(s,'explosion',z.x,z.y,z.radius,z.color,{life:.6});z.life=0;return;}
 if(z.type==='sanctuary'){for(const h of s.heroes)if(h.team===z.team&&alive(h)&&dist2(h,z)<z.radius**2){h.damageReduction=.2;heal(s,h,z.heal*dt);}return;}
 for(const t of targetsIn(s,source,z.x,z.y,z.radius)){damage(s,t,z.damage*dt,source,{slow:z.slow,slowAmount:z.slowAmount});}
}

export function step(s,dt,inputs={}){
 if(!s||s.phase!=='playing')return s;dt=clamp(finite(dt),0,.1);if(!dt)return s;s.dt=dt;s.time+=dt;
 s.teamBuff=s.teamBuff.map(t=>Math.max(0,t-dt));s.waveTimer-=dt;if(s.waveTimer<=0){spawnWave(s);s.waveTimer+=18;}
 for(const camp of s.camps){if(camp.active&&!s.units.some(u=>u.campId===camp.id&&alive(u))){camp.active=false;camp.spawnTimer=camp.type==='boss'?120:40;}if(!camp.active){camp.spawnTimer=Math.max(0,camp.spawnTimer-dt);if(camp.spawnTimer===0)spawnCamp(s,camp);}}
 for(const h of s.heroes)heroStep(s,h,dt,inputs[h.id]);
 for(const z of s.zones)zoneStep(s,z,dt);
 for(const u of s.units)unitStep(s,u,dt);
 separateUnits(s,dt);
 for(const t of s.structures)structureStep(s,t,dt);
 for(const p of s.projectiles)projectileStep(s,p,dt);
 for(const e of s.effects)e.life-=dt;
 s.units=s.units.filter(alive).slice(-230);s.projectiles=s.projectiles.filter(p=>p.life>0).slice(-250);s.zones=s.zones.filter(z=>z.life>0).slice(-60);s.effects=s.effects.filter(e=>e.life>0).slice(-180);
 return s;
}

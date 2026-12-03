import test from 'node:test';
import assert from 'node:assert/strict';
import {createMatch,step,sanitizeInput} from '../public/sim.mjs';
import {HEROES,MAP} from '../public/data.mjs';

function arena(heroId='rook'){
 const roster=Array.from({length:6},(_,i)=>({heroId:i===0?heroId:HEROES[i].id,bot:false,name:'Player '+i}));
 const s=createMatch({roster});s.units=[];s.camps=[];s.waveTimer=9999;
 for(let i=0;i<6;i++){const h=s.heroes[i];h.x=300+i*100;h.y=1900;h.mana=1000;h.maxMana=1000;}
 const h=s.heroes[0];h.x=1200;h.y=1100;
 return s;
}
function run(s,seconds,inputs={}){for(let i=0;i<Math.ceil(seconds/.05);i++)step(s,.05,inputs);return s;}
const aim={mx:0,my:0,ax:1,ay:0};

test('complete, JSON-safe match state has six slots, six towers and protected cores',()=>{
 const s=createMatch();assert.equal(s.heroes.length,6);assert.deepEqual(s.heroes.map(h=>h.id),['h0','h1','h2','h3','h4','h5']);
 assert.equal(s.structures.filter(t=>t.type==='tower').length,6);
 assert.ok(s.structures.filter(t=>t.type==='core').every(t=>t.protected));
 assert.equal(s.units.filter(u=>u.type==='monster').length,12);
 assert.equal(JSON.parse(JSON.stringify(s)).heroes[0].heroId,'rook');
});

test('untrusted input is finite, normalized and bounded',()=>{
 const input=sanitizeInput({mx:99,my:99,ax:Infinity,ay:NaN,attack:'yes',cast:[3,3,-1,1.2,0,1,2,999],buy:88});
 assert.ok(Math.abs(Math.hypot(input.mx,input.my)-1)<1e-8);assert.equal(input.ax,1);assert.equal(input.ay,0);
 assert.equal(input.attack,false);assert.equal(input.buy,-1);assert.deepEqual(input.cast,[3,0,1,2]);
 assert.doesNotThrow(()=>sanitizeInput(null));
});

test('diagonal movement has no speed boost; dash is bounded and cooldown enforced',()=>{
 const s=arena(),h=s.heroes[0],start={x:h.x,y:h.y};
 run(s,1,{h0:{...aim,mx:1,my:1}});assert.ok(Math.abs(Math.hypot(h.x-start.x,h.y-start.y)-h.speed)<.001);
 const before=h.x;step(s,.05,{h0:{...aim,dash:true}});assert.equal(h.x-before,165);
 const dashX=h.x;step(s,.05,{h0:{...aim,dash:true}});assert.equal(h.x,dashX);
 h.x=MAP.width-56;run(s,.2,{h0:{...aim,mx:1}});assert.equal(h.x,MAP.width-55);
});

test('all 24 abilities consume mana and start their own cooldown at level four',()=>{
 for(const hero of HEROES)for(let i=0;i<4;i++){
  const s=arena(hero.id),h=s.heroes[0];h.level=4;const mana=h.mana;
  step(s,.05,{h0:{...aim,cast:[i]}});
  assert.ok(h.cd[i]>0,hero.id+' ability '+i+' cooldown');
  assert.ok(h.mana<mana,hero.id+' ability '+i+' mana');
 }
});

test('ultimate stays locked before level four, then obeys cooldown',()=>{
 const s=arena('volt'),h=s.heroes[0];step(s,.05,{h0:{...aim,cast:[3]}});assert.equal(h.cd[3],0);assert.equal(s.zones.length,0);
 h.level=4;step(s,.05,{h0:{...aim,cast:[3]}});assert.equal(s.zones.length,1);
 const mana=h.mana;step(s,.05,{h0:{...aim,cast:[3]}});assert.equal(s.zones.length,1);assert.ok(h.mana>=mana);
});

test('Rook shield protects nearby allies and quake respects its warning delay',()=>{
 const s=arena(),h=s.heroes[0],ally=s.heroes[1],foe=s.heroes[3];ally.x=1250;ally.y=1100;foe.x=1370;foe.y=1100;
 step(s,.05,{h0:{...aim,cast:[2]}});assert.ok(h.shield>=180);assert.ok(ally.shield>=90);
 h.level=4;const hp=foe.hp;step(s,.05,{h0:{...aim,cast:[3]}});assert.equal(foe.hp,hp);
 run(s,.8);assert.ok(foe.hp<hp);assert.ok(foe.stun>0);
});

test('Vesper railshot pierces two enemies and Volt chains to an off-axis enemy',()=>{
 const s=arena('vesper');for(const [i,x]of[[3,1340],[4,1450]]){s.heroes[i].x=x;s.heroes[i].y=1100;}
 const hp=s.heroes.slice(3,5).map(h=>h.hp);step(s,.05,{h0:{...aim,cast:[0]}});run(s,.4);
 assert.ok(s.heroes[3].hp<hp[0]);assert.ok(s.heroes[4].hp<hp[1]);
 const v=arena('volt');v.heroes[3].x=1340;v.heroes[3].y=1100;v.heroes[4].x=1360;v.heroes[4].y=1230;const second=v.heroes[4].hp;
 step(v,.05,{h0:{...aim,cast:[0]}});run(v,.3);assert.ok(v.heroes[4].hp<second);
});

test('Briar heals allies, Shade gains veil, Forge replaces and upgrades its attackable sentry',()=>{
 const b=arena('briar');b.heroes[1].x=1250;b.heroes[1].y=1100;b.heroes[1].hp=100;
 step(b,.05,{h0:{...aim,cast:[1]}});assert.ok(b.heroes[1].hp>=220);
 const sh=arena('shade');step(sh,.05,{h0:{...aim,cast:[2]}});assert.ok(sh.heroes[0].stealth>0);
 step(sh,.05,{h0:{...aim,attack:true}});assert.equal(sh.heroes[0].stealth,0);
 const f=arena('forge');step(f,.05,{h0:{...aim,cast:[1]}});assert.equal(f.units.filter(u=>u.type==='turret').length,1);
 f.heroes[0].level=4;step(f,.05,{h0:{...aim,cast:[3]}});const turrets=f.units.filter(u=>u.type==='turret');assert.equal(turrets.length,1);assert.ok(turrets[0].ultimate);assert.equal(turrets[0].maxHp,400);
});

test('gear requires the fountain, sufficient gold, and stops at three ranks',()=>{
 const s=arena(),h=s.heroes[0];h.gold=5000;step(s,.05,{h0:{...aim,buy:2}});assert.equal(h.items[2],0);
 h.x=MAP.bases[0].x;h.y=MAP.bases[0].y;const hp=h.maxHp;
 for(let i=0;i<4;i++)step(s,.05,{h0:{...aim,buy:2}});
 assert.equal(h.items[2],3);assert.equal(h.maxHp,hp+450);assert.ok(h.gold<5000);
});

test('core is immune until a tower falls; kills reward and respawn heroes',()=>{
 const s=arena(),h=s.heroes[0],core=s.structures.find(t=>t.id==='core1'),tower=s.structures.find(t=>t.id==='t10');
 h.x=core.x-100;h.y=core.y;h.damage=99999;step(s,.05,{h0:{...aim,attack:true}});assert.equal(core.hp,core.maxHp);
 h.x=tower.x-100;h.y=tower.y;h.attackCd=0;step(s,.05,{h0:{...aim,attack:true}});assert.equal(tower.hp,0);assert.equal(core.protected,false);
 const foe=s.heroes[3];h.x=1200;h.y=1100;foe.x=1280;foe.y=1100;foe.hp=1;h.attackCd=0;
 step(s,.05,{h0:{...aim,attack:true}});assert.equal(foe.hp,0);assert.ok(foe.respawn>0);assert.equal(h.kills,1);
 run(s,9);assert.ok(foe.hp>0);assert.equal(foe.respawn,0);assert.equal(foe.x,MAP.bases[1].x-45);
});

test('recall channels, cancels on movement, and returns to the fountain',()=>{
 const s=arena(),h=s.heroes[0];step(s,.05,{h0:{...aim,recall:true}});assert.ok(h.recall>0);
 step(s,.05,{h0:{...aim,mx:1}});assert.equal(h.recall,0);
 step(s,.05,{h0:{...aim,recall:true}});run(s,4.1);assert.equal(h.x,MAP.bases[0].x);assert.equal(h.y,MAP.bases[0].y);
});

test('camps respawn and the major objective appears at ninety seconds',()=>{
 const s=createMatch({roster:HEROES.map(h=>({heroId:h.id,bot:false}))});s.waveTimer=9999;
 for(const u of s.units)if(u.campId==='c0')u.hp=0;step(s,.05);assert.ok(s.camps.find(c=>c.id==='c0').spawnTimer>39);
 run(s,40.1);assert.equal(s.units.filter(u=>u.campId==='c0').length,3);
 run(s,50);assert.equal(s.units.filter(u=>u.type==='boss').length,1);
});

test('six bots finish a full standard match with bounded serializable state',()=>{
 const s=createMatch();for(let i=0;i<15000&&s.phase==='playing';i++)step(s,.1);
 assert.equal(s.phase,'ended');assert.ok(s.time>60&&s.time<1500);assert.ok(s.winner===0||s.winner===1);
 assert.ok(s.heroes.some(h=>h.level>=4));assert.ok(s.heroes.some(h=>h.items.some(rank=>rank>0)));
 assert.ok(s.units.length<=230&&s.projectiles.length<=250&&s.effects.length<=180);assert.ok(JSON.stringify(s).length<180000);
 const time=s.time;step(s,.1);assert.equal(s.time,time);
});

test('difficulty aliases resolve and change bot reaction timing without damage cheats',()=>{
 const relaxed=createMatch({difficulty:'easy'}),veteran=createMatch({difficulty:'hard'});
 assert.equal(relaxed.difficulty,'relaxed');assert.equal(veteran.difficulty,'veteran');
 step(relaxed,.05);step(veteran,.05);assert.ok(relaxed.heroes[3].ai.timer>veteran.heroes[3].ai.timer);
 assert.equal(relaxed.heroes[3].damage,veteran.heroes[3].damage);
});

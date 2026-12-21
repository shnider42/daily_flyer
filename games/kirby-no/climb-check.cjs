'use strict';
// Run node climb-check.cjs from games/kirby-no. Use --trace for landing details.
// Check each route from its floor, then get all three fish from the true spawn
// in a single unmodified run. The opponent stays active in both tests.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const source = ['levels.js','game.js'].map(file => fs.readFileSync(path.join(__dirname,'site',file),'utf8')).join('\n');
const math = Object.create(Math);
math.random = () => .5;
const apartment = vm.runInNewContext(source+';Apartment',{Math:math});
const dt = 1/120;
const sprint = process.argv.includes('--sprint'); // Default to automatic sprint, like touchscreen play.

// Reverse when estimated stopping distance would overshoot a target.
function steer(p,x) {
  const stop = p.x+p.vx*Math.abs(p.vx)/4600;
  return Math.abs(x-stop)>5 ? Math.sign(x-stop) : 0;
}
function route(g,room) {
  const here = g.platforms.filter(v => apartment.room(v.mid)===room);
  const shelves = here.filter(v => v.kind==='shelf').sort((a,b) => b.homeY-a.homeY);
  return [here.find(v => v.kind!=='shelf'),...shelves];
}
function climb(g,room,landings) {
  const p=g.p, fish=g.fish[room];
  let i=0;
  for(let k=0;k<3600&&!fish.taken&&!g.ended;k++) {
    if(p.on) {
      i=landings.indexOf(p.on)+1;
      if(process.argv.includes('--trace')) console.log(g.level,room,p.cat,g.h.name,p.on.kind,Math.round(p.x),Math.round(p.y));
      if(i<landings.length) g.input('jump');
    } else if(p.jumps===1&&p.vy>=-25) {
      g.input('jump');
    }
    const target=landings[i], vy=p.vy;
    const tx=i>=landings.length-1 ? fish.x : (target.x+target.right)/2;
    g.step(dt,steer(p,tx),sprint);
    if(vy>0 && p.vy<=-1200 && target?.motion==='spring') i++;
  }
  return fish.taken;
}
function fromFloor(g,room) {
  const landings=route(g,room);
  g.input('drop');
  while(!g.p.on&&g.t<1) g.step(dt);
  assert.equal(g.p.on.kind,'floor');
  g.p.x=landings[0].mid; // Start directly below the first landing of this room.
  return climb(g,room,landings);
}
function allFish(g,crossing) {
  for(let room=0;room<3;room++) {
    const landings=route(g,room), p=g.p, x=landings[0].mid;
    if(room>0) {
      if(crossing!=='drop'&&p.on) g.input('jump');
      for(let k=0;k<1440&&!g.ended;k++) {
        if(p.on&&(Math.abs(p.x-x)<80||landings.indexOf(p.on)>0)) break;
        if(p.on&&(p.on.kind!=='floor'||crossing==='hop')) g.input(crossing==='drop'?'drop':'jump');
        if(crossing==='hop'&&p.jumps===1&&p.vy>0&&x>p.x+200) g.input('jump');
        g.step(dt,steer(p,x),sprint);
      }
    }
    if(!climb(g,room,landings)) return 0;
  }
  assert.equal(g.caughtFish,3);
  return g.t;
}
let longestClimb=0,longestRun=0;
for(const cat of ['Kirby','Panda']) for(const human of ['Tom','Krista']) for(let level=1;level<=7;level++) {
  const create=()=>apartment.game(level,()=>{},cat,human);
  for(let room=0;room<3;room++) {
    const g=create();
    assert(fromFloor(g,room),[level,room,cat,human].join(' '));
    longestClimb=Math.max(longestClimb,g.t);
  }
  const time=allFish(create(),'drop')||allFish(create(),'jump')||allFish(create(),'hop');
  assert(time>0,'Three fish in one run, '+[level,cat,human].join(' '));
  longestRun=Math.max(longestRun,time);
}
console.log('84 floor climbs and 28 continuous runs passed. Longest climb',longestClimb.toFixed(2),'s, longest three-fish run',longestRun.toFixed(2),'s.');

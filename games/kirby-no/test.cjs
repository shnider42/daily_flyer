// Run with node test.cjs from games/kirby-no. No browser packages required.
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const assert=require('node:assert/strict');
const site=path.join(__dirname,'site');
for(const name of fs.readdirSync(site))if(name.endsWith('.js'))new vm.Script(fs.readFileSync(path.join(site,name),'utf8'),{filename:name});
const sim=vm.runInNewContext(fs.readFileSync(path.join(site,'levels.js'),'utf8')+'\n'+fs.readFileSync(path.join(site,'game.js'),'utf8')+';Apartment');
function make(night=1){
 const g=sim.game(night,()=>{});
 g.wait=(s,dir=0)=>{for(let t=0;t<Math.round(120*s);t++)g.step(1/120,dir)};
 return g
}
// Tapping Zzz during the first animation must not erase the next paw tap.
for(const gap of [0,.02,.06,.13,.19,.26]){
 const g=make();g.input('swat');g.wait(gap);g.input('swat');g.input('nap');g.wait(1.5);
 assert.ok(g.p.nap);assert.equal(g.broken,1);assert.equal(g.score,15);
 g.wait(13);assert.equal(g.fooled,1);assert.equal(g.score,40)
}
{
 const g=make();g.input('swat');g.input('nap');g.wait(1);
 assert.ok(g.p.nap);assert.equal(g.broken,0)
}
for (let d of [.02,.06,.13,.2,.3,.5]){
 const g=make();g.input('swat');g.wait(d);assert.equal(g.broken,0);assert.ok(g.items[1].x>378);
 g.input('swat');g.wait(1.5);assert.equal(g.broken,1);assert.equal(g.score,15);
 assert.notEqual(g.h.state,'sleep');
 g.wait(12);assert.equal(g.catches,1);assert(!g.ended&&g.capture);
}
{
 const g=make();g.input('swat');g.wait(.26);g.input('swat');g.wait(1);g.input('nap');g.wait(10);
 assert.equal(g.h.state,'doubt');g.wait(3);
 assert.equal(g.fooled,1);assert.equal(g.score,40);g.wait(85);assert.equal(g.ended,'dawn')
}
{
 const g=make();g.wait(4.92,1);g.input('jump');g.wait(1.03,1);
 assert.equal(g.p.on.kind,'bed');assert.equal(g.zoom,1);assert.equal(g.score,150);
}
{
 const g=make();g.wait(.90,1);g.wait(.22);
 assert.equal(g.p.y,570);g.input('jump');g.wait(.083);g.input('jump');g.wait(.96);
 assert.equal(g.p.on.kind,'shelf');g.input('swat');g.wait(.28);g.input('swat');g.wait(1.2);
 assert.ok(g.broken>=1)
}
{
 const g=make(2);g.wait(1.26,1);assert.ok(g.trapTimer>0);assert.equal(g.h.state,'rise');
 const late=make(3);assert.ok(late.items.find(o=>o.kind==='laptop').putty);
 const bright=make(4);bright.wait(.02);assert.ok(bright.h.range>late.h.range)
}
{
 const g=make();g.wait(91);assert.equal(g.ended,'quiet')
}
{
 const page=fs.readFileSync(path.join(site,'index.html'),'utf8');
 const events={},root=new Set(),viewport={scale:1,addEventListener:(name,fn)=>events[name]=fn};
 const document={
   addEventListener:(name,fn)=>events[name]=fn,
   documentElement:{toggleAttribute:(key,on)=>on?root.add(key):root.delete(key)}
 };
 assert.doesNotMatch(page,/maximum-scale|user-scalable=no/);
 const gestures=page.match(/<script>\s*(\/\/ DFE page gestures[\s\S]*?)<\/script>/)[1];
 vm.runInNewContext(gestures,{document,window:{visualViewport:viewport,ontouchstart:null,addEventListener(){}},performance:{now:()=>42}});
 function touch(act){
   let canceled=false;
   const target={closest:selector=>selector==='#touch button[data-act]'&&act};
   events.touchstart({cancelable:true,target,preventDefault:()=>canceled=true});
   return canceled
 }
 assert(!touch(false));
 assert(touch(true)&&touch(true));
 viewport.scale=2;events.resize();assert(root.has('data-dfe-enlarged'));assert(!touch(true));
 viewport.scale=1;events.resize();assert(!root.size);assert(touch(true))
}
console.log('Kirby, NO. — syntax, gameplay and touch guard checks passed.')
// Pranks, detection and escape routes. All inputs run against the 120 Hz simulation.
{
  function run(night=1,cat='Kirby',human='Tom'){
    const g=sim.game(night,()=>{},cat,human);
    g.wait=(s,dir=0)=>{for(let t=0;t<Math.round(120*s);t++)g.step(1/120,dir)};
    return g
  }
  for(const cat of ['Kirby','Panda'])for(const human of ['Tom','Krista']){
    const game=()=>run(1,cat,human);
    for(let i=1;i<=7;i++){
      const g=run(i,cat,human);g.input('meow');g.input('meow');g.input('nap');
      assert.equal(g.pranks,1);assert.equal(g.score,35);assert.equal(g.h.state,'rise');
      g.wait(20);assert.equal(g.fooled,1);assert.equal(g.prankPoints,110);
      assert.equal(g.score,135);assert(!g.bait);assert(!g.ended)
    }
    const decoy=game();
    decoy.wait(2.3,1);decoy.input('meow');decoy.wait(2.9,-1);decoy.wait(11);
    assert.equal(decoy.score,110);assert(!decoy.bait);assert.equal(decoy.fooled,0);
    decoy.wait(90);assert.equal(decoy.ended,'dawn');

    const tug=game(),bed=tug.platforms.find(p=>p.kind==='bed');
    Object.assign(tug.p,{on:bed,x:bed.mid,y:bed.y});
    tug.input('swat');tug.input('nap');tug.wait(5);
    assert.equal(tug.prankPoints,125);assert.equal(tug.pranks,1);assert.equal(tug.fooled,1);

    for(const hop of [false,true]){
      const g=game();
      g.input('drop');g.wait(.64);assert.equal(g.p.on.kind,'floor');
      g.input('meow');
      for(let t=0;t<350&&g.h.x-g.p.x>(hop?170:65);t++)g.wait(.05);
      if(hop){
        g.input('jump');g.wait(.85);assert(g.p.vy<0);assert.equal(g.prankPoints,145)
      }else{
        assert(g.swatHuman);g.input('swat');g.wait(.25);assert(!g.swatHuman);
        g.input('nap');g.wait(5);assert.equal(g.fooled,1);assert.equal(g.prankPoints,200)
      }
      assert.equal(g.pranks,2);assert(!g.ended)
    }
    const seen=game();seen.input('meow');seen.wait(20);
    assert.equal(seen.catches,1);assert.equal(seen.capture.stage,'snuggle');assert.equal(seen.prankPoints,35)
  }
  // The same hiding spot fools Tom, but Krista looks high enough to see it.
  for(const human of ['Tom','Krista']){
    const g=run(1,'Panda',human),b=g.platforms.find(a=>a.y===g.highShelf);
    Object.assign(g.p,{on:b,x:b.mid,y:b.y});g.input('meow');g.wait(15);
    assert.equal(g.catches===1,human==='Krista');
    assert.equal(g.prankPoints,human==='Tom'?110:35)
  }
  // A sleeping cat can let a sensor pass. Dropping down moves below the beam.
  for(const n of [5,7])for(const hide of [true,false]){
    const g=run(n),laser=g.lasers[0],b=laser.base;
    Object.assign(g.p,{x:b.mid,y:b.y,on:b});laser.phase=-.5;
    if(hide)g.input('nap');
    g.wait(.5);assert.equal(laser.cool>0,!hide);assert.equal(g.h.state,hide?'sleep':'rise');
    g.input('drop');g.wait(.23);assert(g.p.y>b.y+51);assert(!g.p.nap)
  }
  const foil=run(2);foil.input('drop');foil.wait(1,1);
  assert(foil.trapTimer>0);assert.equal(foil.h.state,'rise')
}
console.log('Pranks and hazards passed.');
{
 const g=make();g.input('meow');g.input('nap');g.wait(25);assert.equal(g.score,135);
 g.input('meow');g.input('nap');g.wait(25);assert.equal(g.score,135);assert.equal(g.pranks,1);
 g.input('swat');g.wait(.22);g.input('swat');g.wait(1.5);assert.equal(g.broken,1);
 g.input('meow');assert.equal(g.pranks,2)
}
// Even a double jump received between frames should use both leaps.
for (let gap of [0,.02,.08,.13,.22]){
  const g=make();
  g.input('jump');g.wait(gap);g.input('jump');g.wait(.33);
  assert.equal(g.p.jumps,2);g.wait(.8);assert.equal(g.p.on?.y,70)
}
require('./climb-check.cjs');
// Play the first challenge from spawn using only inputs. Fake sleep on the
// window ledge must not count, even after the duck squeaks.
for(const cat of ['Kirby','Panda'])for(const human of ['Tom','Krista']){
  const sounds=[],g=sim.game(1,s=>sounds.push(s),cat,human),{p,duck,bed}=g;
  function advance(seconds,x=0){
    for(let t=0;t<Math.round(seconds*120);t++)g.step(1/120,p.x<x?1:0,true)
  }
  advance(4,1380);
  g.input('jump');advance(1,1460);assert.equal(p.on.kind,'sofa');
  g.input('jump');advance(1,1580);assert.equal(p.on.kind,'shelf');
  g.input('jump');advance(1,1750);assert.equal(p.on,duck.base);assert.equal(g.target,duck);
  g.input('swat');advance(1.05);
  assert(duck.broken&&sounds.includes('squeak'));assert.notEqual(g.h.state,'sleep');
  g.input('nap');advance(1.25);assert(p.nap);assert.equal(g.goals,0);
  // A running double jump clears the approaching human.
  g.input('jump');advance(.5,2430);g.input('jump');advance(1.5,2430);
  assert.equal(p.on,bed);
  g.input('nap');advance(1);assert.equal(g.goals,0);
  advance(.15);assert.equal(g.goals,1);
  advance(g.limit);assert.equal(g.ended,'dawn');assert.equal(g.catches,0)
}
console.log('Duck & Cover passed with both cats and both humans.');
// Exercise each reaction, even when a human is out of view in the game.
{
  const pen=new Proxy({},{get:(target,key)=>target[key]||((...args)=>{
    for(const x of args) if(typeof x==='number')assert(Number.isFinite(x),String(key));
  })});
  const window={};
  vm.runInNewContext(fs.readFileSync(path.join(site,'human.js'),'utf8'),{window,Path2D:class{constructor(){return pen}}});
  for(const name of ['Tom','Krista'])for(const [state,reaction,stun] of [
    ['sleep'],['rise','blanket',.15],['walk','ankle',.35],['walk','pounce',.35],
    ['portrait'],['walk'],['search'],['doubt'],['caught'],['return']
  ])window.drawHuman(pen,{name,state,reaction,stun,time:1,progress:.31,lookUp:true});
}
for(const cat of ['Kirby','Panda'])for(const human of ['Tom','Krista']){
  for(const level of [2,3,5,7]){
    const g=sim.game(level,()=>{},cat,human),goal=g.items.find(o=>o.kind===g.stage.goal);
    const b=goal.base;
    Object.assign(g.p,{x:b.mid,y:b.y,on:b});
    for(let t=0;t<480;t++){
      if(t<120&&t%30===0)g.input('swat');
      g.step(1/120);
    }
    assert.ok(goal.broken);assert.equal(g.goals,1)
  }
  // Play the theatre challenge from spawn, including the human's investigation.
  const g=sim.game(6,()=>{},cat,human),p=g.p;
  const wait=s=>{for(let i=0;i<Math.round(120*s);i++)g.step(1/120)};
  const taps=()=>{for(let i=0;i<3;i++){g.input('swat');wait(.23)}};
  function move(x){
    for(let i=0;i<180;i++){
      const distance=x-(p.x+p.vx*Math.abs(p.vx)/4600),dir=Math.abs(distance)<3?0:Math.sign(distance);
      if(!dir&&Math.abs(p.vx)<5)break;
      g.step(1/120,dir)
    }
  }
  move(202);taps();move(283);taps();g.input('jump');move(582);wait(.6);taps();wait(1.4);
  g.input('nap');wait(116);
  assert.equal(g.topChain,3);assert.equal(g.goals,1);assert.equal(g.ended,'dawn')
}
console.log('Character reactions and stage targets passed.');
// The human needs to lean close enough to get pranked during a fake nap.
for(const cat of ['Kirby','Panda'])for(const human of ['Tom','Krista']){
  const g=sim.game(4,()=>{},cat,human);
  g.input('drop');g.input('meow');g.input('nap');
  for(let i=0;i<2000&&g.h.state!=='doubt';i++)g.step(1/120);
  assert.equal(g.h.state,'doubt');assert(g.swatHuman);
  g.input('swat');
  for(let i=0;i<25;i++)g.step(1/120);
  g.input('nap');
  for(let i=0;i<13000;i++)g.step(1/120);
  assert.equal(g.ended,'dawn');assert.equal(g.goals,1);assert.equal(g.pranks,2);
  assert.equal(g.prankPoints,200);assert.equal(g.score,225)
}
console.log('Aquarium prank challenge passed.');
require('./capture-check.cjs');
// Personality differences affect stealth, speed, target reach and running swats.
{
  const pair=level=>['Kirby','Panda'].map(cat=>sim.game(level,()=>{},cat));
  function walk(g,steps,dir=0,sprint=false,slow=false){
    for(let i=0;i<steps;i++)g.step(1/120,dir,sprint,slow)
  }
  const [sneak,bold]=pair(2);
  for(const g of [sneak,bold]){
    g.input('drop');walk(g,70);
    for(let i=0;i<480&&g.p.x<615;i++)walk(g,1,1,false,true);
    assert(g.p.x>=615)
  }
  assert.equal(sneak.h.state,'sleep');assert.equal(sneak.p.pose,'prowl');
  assert.equal(bold.h.state,'rise');
  const [k,p]=pair(1);
  for(const g of [k,p]){walk(g,40,1,true);assert(g.p.run)}
  assert(p.p.vx>k.p.vx&&p.p.x>k.p.x);
  const [a,b]=pair(3);
  for(const g of [a,b]){
    walk(g,6,1,true);g.input('swat');walk(g,120)
  }
  assert.equal(a.broken,0);assert.equal(b.broken,1);
  const [quiet,fast]=pair(1);
  for(const g of [quiet,fast]){
    g.input('meow');
    for(let i=0;i<1800&&!g.h.notice;i++)g.step(1/120);
    walk(g,80)
  }
  assert(quiet.h.notice>0&&quiet.h.notice<fast.h.notice);
  for(const g of [quiet,fast]){
    g.h.x=g.p.x+125;g.p.y=570;g.p.on=null;
    walk(g,1);assert.equal(g.swatHuman,g===fast)
  }
}
console.log('Stealth, foil, speed, power and paw reach passed.');

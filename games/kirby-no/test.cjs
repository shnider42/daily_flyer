// Run with node test.cjs from games/kirby-no. No browser packages required.
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const assert=require('node:assert/strict');
const site=path.join(__dirname,'site');
for(const name of fs.readdirSync(site))if(name.endsWith('.js'))new vm.Script(fs.readFileSync(path.join(site,name),'utf8'),{filename:name});
const sim=vm.runInNewContext(fs.readFileSync(path.join(site,'game.js'),'utf8')+';Apartment');
function make(night=1){
 const g=sim.game(night,()=>{});
 g.wait=(s,dir=0)=>{for(let t=0;t<Math.round(120*s);t++)g.step(1/120,dir)};
 return g
}
for (let d of [.02,.06,.13,.2,.3,.5]){
 const g=make();g.input('swat');g.wait(d);assert.equal(g.broken,0);assert.ok(g.items[1].x>378);
 g.input('swat');g.wait(1.5);assert.equal(g.broken,1);assert.equal(g.score,15);
 assert.notEqual(g.h.state,'sleep');
 g.wait(12);assert.equal(g.ended,'caught');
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
 const g=make(2);g.wait(1.1,1);assert.ok(g.trapTimer>0);assert.equal(g.h.state,'rise');
 const late=make(3);assert.ok(late.items.find(o=>o.kind==='laptop').putty);
 const bright=make(4);bright.wait(.02);assert.ok(bright.h.range>late.h.range)
}
{
 const g=make();g.wait(91);assert.equal(g.ended,'quiet')
}
console.log('Kirby, NO. — syntax and gameplay checks passed.')

import assert from 'node:assert/strict';
import {Pacing} from '../site/pacing.js';
const pacing=new Pacing();
for(let i=0;i<360;i++)assert.equal(pacing.observe(i%8===0?.4:1/50,true),false);
for(let i=0;i<120;i++)assert.equal(pacing.observe(.28,false),false);
for(let i=0;i<30;i++)assert.equal(pacing.observe(i%6===0?2:.28,true),false);
assert.equal(pacing.observe(0,true),false);
for(let i=0;i<9;i++)assert.equal(pacing.observe(.46,true),false);
assert.equal(pacing.observe(.46,true),true);
for(let i=0;i<160;i++)assert.equal(pacing.observe(1/30,true),false);
console.log('Verified sustained slowdown detection, foreground gaps, manual override and isolated stalls.');

// The lightweight renderer must keep sampling through recurring slow frames.
// In particular, a .5 s stall every second used to prevent any downshift.
const {Compat}=await import('../site/compat.js');
const view={budget:900000,quality:'auto',ratio:.5,dpr:1,frames:0,time:0,lastMode:'play',scale(){}};
for(let i=0;i<140;i++)Compat.prototype.adapt.call(view,i%20===0?.55:.033,'play','auto');
assert.ok(view.budget<900000);
view.budget=900000;
for(let i=0;i<180;i++)Compat.prototype.adapt.call(view,i===10?.55:1/60,'play','auto');
assert.ok(view.budget>=900000);

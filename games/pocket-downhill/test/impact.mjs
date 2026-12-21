import assert from 'node:assert/strict';
import {courses,start,laneAt,bail} from '../site/physics.js';
import {Rider,launch} from '../site/rider.js';

const c=courses[0], r=new Rider();
const base={...start(c),s:304,x:c.width/2+.61,v:31,vx:9,heading:.29,tuck:.86,lean:.5};
const rail={...base,impact:{speed:31,side:1,normal:9,kind:'rail'}};
const opts=launch(rail,c);
assert.ok(opts.vx<0&&opts.vy>2&&opts.vz<-18);
assert.ok(launch({...base,x:-base.x,vx:-9},c).vx>0);
assert.ok(launch({...base,impact:{kind:'rider',speed:31,normal:9,side:1}},c).heat<opts.heat);
assert.ok(launch({...base,v:6,vx:.65},c).vy<opts.vy*.5);
assert.ok(launch({...base,vx:1},c).heat<opts.heat);

function spill(state,course,hz,seconds,stance){
  r.reset();
  r.update(1/60,{...state,speed:state.v,stance});
  const settings=launch(state,course);
  r.crash(settings);
  const f=r.fall;
  let height=0,inverted=0,strike=0,deck=0,grind=0;
  for(let i=0;i<seconds*hz;i++){
    const focus=r.tumble(1/hz);
    height=Math.max(height,focus.y);
    inverted=Math.max(inverted,f.points.hip.y-f.points.head.y);
    strike=Math.max(strike,f.bodyStrike);
    deck=Math.max(deck,f.boardStrike);
    grind=Math.max(grind,f.scrape);
    assert.ok(f.strike>=0&&f.strike<=1);
    assert.ok(focus.y>0&&focus.y<4);
    for(const {p,r:radiusM} of f.particles){
      assert.ok(p.y>=radiusM-1e-6&&p.x>=f.left+radiusM-1e-6&&p.x<=f.right-radiusM+1e-6);
    }
    // Neither body nor deck should stretch out on a hard bounce.
    for(const {p,q,low,high} of f.links){
      const d=p.distanceTo(q);
      assert.ok(d>low-.05&&d<high+.05);
    }
    assert.ok(Math.abs(f.points.nose.distanceTo(f.points.tail)-1.018)<.019);
  }
  return {height,inverted,strike,deck,grind,pose:f.particles.flatMap(({p})=>p.toArray())};
}

// The same impact should end in the same pose on different displays.
const a=spill(rail,c,60,3,'regular');
assert.ok(a.height>1.2&&a.inverted>.24&&a.strike>.35&&a.deck>.2&&a.grind>.4);
for(const hz of [24,30,120,144]){
  const b=spill(rail,c,hz,3,'regular');
  b.pose.forEach((n,i)=>assert.ok(Math.abs(a.pose[i]-n)<1e-6));
}
const forkCourse=courses.find(c=>c.forks?.length);
if(forkCourse){
  const {from,to,cut:lane}=forkCourse.forks[0],s=(from+to)/2;
  const {center,width}=laneAt(forkCourse,s,lane);
  const x=center-lane*(width/2+.62);
  const divider={...base,s,x,lane,slide:-lane*.8,impact:{kind:'divider',speed:29,normal:8,side:-lane}};
  const option=launch(divider,forkCourse);
  assert.ok(option.vx*lane>0&&Math.abs(option.right-option.left-width-1.48)<1e-6);
  spill(divider,forkCourse,60,3,'goofy');
}

// A slow hit on a flat street settles. Holding the crash view should never
// produce a fresh impact pulse, and resetting must restore normal animation.
const slow={...base,v:5,vx:.83,heading:.16,tuck:0,lean:-.2};
const b=spill(slow,{width:10},60,8,'goofy');
assert.ok(b.height<a.height);
assert.ok(r.fall.sleeping);
r.tumble(1/30);
assert.ok(!r.fall.strike&&!r.fall.scrape);
r.reset();r.update(1/60,{});
assert.equal(r.fall,null);
assert.ok(r.bones.board.position.y<.09);

// A voluntary jump separates from the deck even at a standstill. Bounds,
// rotation and gear are properties of the takeoff and survive a redraw.
for(const v of [0,35]){
  const rider={...start(c),v,wreckOverride:{}};
  assert.ok(bail(rider,c,()=>.78));
  const initial=launch(rider,c);
  const {pose,height,inverted,strike}=spill(rider,c,24,3,'goofy');
  assert.equal(r.fall.kind,'bail');
  assert.ok(initial.vy>3&&initial.vz<=0&&height>1.5&&inverted>.2&&strike>.35);
  assert.deepEqual(spill(rider,c,120,3,'goofy').pose,pose);
  const other={...start(c),v,wreckOverride:{}};
  bail(other,c,()=>.1);
  const alternative=launch(other,c);
  assert.ok(initial.vx*alternative.vx<0&&initial.jump.pitch*alternative.jump.pitch<0);
  assert.ok(initial.vy>alternative.vy);
}
console.log('Verified bail takeoff, varied rotations and repeatable landings at rest and at speed.');
console.log('Verified launch, wheel and body impacts, rail bounds, fixed-time tumbling and settling.');

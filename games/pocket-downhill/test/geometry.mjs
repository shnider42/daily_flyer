import assert from 'node:assert/strict';
import * as T from '../site/three.module.min.js';
import {courses} from '../site/physics.js';
import {survey,buildChunk,rideLens} from '../site/pass.js';
import {Rider} from '../site/rider.js';
for(const c of courses){
  const path=survey(c);
  const fixed=new T.MeshBasicMaterial();
  for(let i=0;i<=Math.floor((c.length+96)/96);i++){
    const group=buildChunk(c,path,i===0?-16:i*96,(i+1)*96,{pave:fixed,solid:fixed});
    assert.ok(group.children.length<10);
    for(const child of group.children){
      const g=child.geometry;
      assert.ok(g.attributes.position.array.every(Number.isFinite));
      assert.ok(g.index.array.every(k=>k<g.attributes.position.count));
    }
  }
  const pos=path.point(0,0);
  assert.ok(Math.abs(pos.y-path.point(c.length,0).y-c.drop)<.51);
}
const rider=new Rider();
for (const stance of ['regular','goofy'])for(const slide of [-.95,0,.95]){
  rider.reset();
  rider.update(1/60,{stance,slide,lean:slide*.8,speed:21});
  rider.crash({vx:slide*2,vy:3,vz:-18});
  for(let i=0;i<180;i++){
    const focus=rider.tumble(1/60);
    assert.ok(focus.toArray().every(Number.isFinite));
    assert.ok(focus.y>-.1 && focus.y<4);
  }
  assert.ok(rider.bones.board.position.distanceTo(rider.bones.jersey.position)>.3);
}
console.log('Checked continuous road geometry, scenery and independent rider and board falls.');

assert.deepEqual(rideLens(20,0),{focal:1,height:1});
for (const motion of [.6,1]){
  const slow=rideLens(3,motion), fast=rideLens(20,motion);
  assert.ok(fast.height<slow.height && fast.focal<slow.focal);
  assert.deepEqual(rideLens(22,motion),rideLens(40,motion));
}

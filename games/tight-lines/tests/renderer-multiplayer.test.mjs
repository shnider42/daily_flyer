import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer, layoutAnglerLabels } from '../public/renderer.mjs';

// Geometry tests cover crowded rooms. Actual art, camera framing, and touch
// controls still need the browser check with two connected clients.
for (const [width,height] of [[320,568],[390,844],[844,390],[1440,900]]) {
  test(`${width}×${height}: six overlapping anglers keep separate nameplates`, () => {
    for (const [anchorX,anchorY] of [[width/2,height/2],[0,0],[width,height]]) {
      const items=Array.from({length:6},(_,id)=>({id,anchorX,anchorY,width:210}));
      const labels=layoutAnglerLabels(items,width,height);
      assert.equal(labels.length,6);
      for (let i=0;i<labels.length;i++) {
        const a=labels[i];
        assert.ok([a.x,a.y,a.width,a.height].every(Number.isFinite));
        assert.ok(a.x>=8&&a.y>=8&&a.x+a.width<=width-8&&a.y+a.height<=height-8);
        assert.equal(a.height,24);
        for (let j=i+1;j<labels.length;j++) {
          const b=labels[j];
          const overlapWidth=Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
          const overlapHeight=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
          assert.ok(overlapWidth<=0||overlapHeight<=0,`players ${i} and ${j} have separate labels`);
        }
      }
      assert.deepEqual(items,Array.from({length:6},(_,id)=>({id,anchorX,anchorY,width:210})),
        'placing labels must not change network player data');
    }
  });
}

function createRenderer(width=390,height=844) {
  const text=[],stack=[];
  let properties={globalAlpha:1,font:'10px sans-serif',scaleX:1,scaleY:1};
  const methods={
    save(){stack.push({...properties});},
    restore(){properties=stack.pop();},
    setTransform(a,b,c,d){properties.scaleX=a;properties.scaleY=d;},
    scale(x,y){properties.scaleX*=x;properties.scaleY*=y;},
    measureText(value){return {width:Array.from(value).length*7.5};},
    fillText(value,x,y,...rest){text.push({value,x,y,maxWidth:rest[0],...properties});},
    createRadialGradient(){return {addColorStop(){}};},
  };
  const ctx=new Proxy({}, {
    get(_target,key){return methods[key]||properties[key]||(()=>{});},
    set(_target,key,value){properties[key]=value;return true;},
  });
  const renderer=new Renderer({
    getContext(){return ctx;},
    getBoundingClientRect(){return {width,height,left:0,top:0};},
  });
  // Skip static world generation; this test exercises snapshot presentation.
  renderer.locationId='lake';renderer.world={};renderer.fade=0;
  return {renderer,text};
}

function state(overrides={}) {
  return {
    locationId:'lake',player:{x:600,y:800,angle:-1,boat:false},
    phase:'ready',castTarget:{x:650,y:650},castPower:.55,
    ...overrides,
  };
}

function peer(overrides={}) {
  return {
    ...state(),id:'alice',name:'Alice',color:'#e9b879',connected:true,
    player:{x:650,y:780,angle:-1.5,boat:false},...overrides,
  };
}

test('room snapshots show only other anglers at the current venue, with full-size labels', () => {
  const {renderer,text}=createRenderer();
  const local=state({multiplayer:{playerId:'own',name:'You',color:'#a6bdee'}});
  renderer.render(local,1/60,[
    peer(),
    peer({id:'wrong-venue',name:'Bob',locationId:'river'}),
    peer({id:'own',name:'Duplicate self'}),
    peer({id:'bad-position',name:'Invalid',player:{x:NaN,y:780}}),
    null,
  ]);
  assert.deepEqual(text.map(item=>item.value),['YOU','Alice']);
  for (const item of text) {
    assert.match(item.font,/14px/);
    assert.equal(item.scaleX,renderer.dpr);
    assert.equal(item.scaleY,renderer.dpr);
    assert.equal(item.maxWidth,undefined,'names must not be squeezed smaller by canvas');
  }
});

test('state.peers works without a third argument and reconnecting anglers remain identified', () => {
  const {renderer,text}=createRenderer();
  const name='AlexandriaLongSurname';
  renderer.render(state({peers:[peer({name,connected:false})]}));
  const label=text.find(item=>item.value.endsWith(' · away'));
  assert.ok(label);
  assert.ok(label.value.includes('…'),'long names truncate while retaining connection state');
  assert.ok(label.globalAlpha<1,'disconnected anglers have a subdued nameplate');
  assert.equal(label.maxWidth,undefined);
});

test('other casts and fish fights never take control of the local camera', () => {
  const solo=createRenderer().renderer;
  const room=createRenderer().renderer;
  const local=state();
  const others=['casting','waiting','bite','fighting','landed'].map((phase,i)=>peer({
    id:`angler-${i}`,name:`Angler ${i}`,phase,
    player:{x:640+i*8,y:780-i*10,angle:0,boat:i===2},
    bobber:{x:1700,y:40},fish:{x:1720,y:40,weight:9,speciesId:'rainbow-trout'},
  }));
  for (let frame=0;frame<3;frame++) {
    solo.render(local,1/60);
    room.render(local,1/60,others);
    assert.deepEqual(room.camera,solo.camera);
    assert.deepEqual(room.worldToScreen(local.player.x,local.player.y),solo.worldToScreen(local.player.x,local.player.y));
  }
});

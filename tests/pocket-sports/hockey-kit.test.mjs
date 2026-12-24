import test from "node:test";
import assert from "node:assert/strict";
import { drawSkaters, skaterPose } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-skaters.js";
import { kitFor } from "../../daily_flyer/themes/pocket_sports_assets/sports/hockey-kit.js";

const team = { id:"bos", colors:["#171717","#FFB81C"] };
const player = { id:0, number:88, side:0, x:50, y:50, vx:97, vy:-200, fx:0, fy:-1 };

test("enlarging a skater in the overview still puts the stick toe on the puck",()=>{
  for (const size of [1,1.25,1.52]) for (const hand of ["L","R"]) {
    for (const rotated of [true,false]) for (let a=0;a<6.28;a+=.35) {
      const p={...player, fx:Math.cos(a), fy:Math.sin(a), hand};
      const {dx,dy,toe}=skaterPose(p,1,rotated,true,false,false,size);
      assert.ok(Math.abs(toe[0]*size-16*dx)<.001);
      assert.ok(Math.abs(toe[1]*size-16*dy)<1.25);
    }
  }
});

function context() {
  const count = {depth:0,faces:0,numbers:[],sprites:[]};
  return {
    count,
    save(){count.depth++}, restore(){count.depth--},
    setTransform(){}, transform(){}, beginPath(){}, moveTo(){}, lineTo(){}, closePath(){},
    translate(){}, rotate(){}, scale(){}, ellipse(){}, stroke(){}, strokeText(){},
    fill(){count.faces++}, fillText(text){count.numbers.push(text)},
    drawImage(sheet,x,y){count.sprites.push([x,y])},
  };
}

test("front, rear and shoulder views keep the number, share a kit and reuse the shaded mesh",t=>{
  const previous=globalThis.document;
  t.after(()=>{
    if (previous===undefined) delete globalThis.document;
    else globalThis.document=previous;
  });
  const sheet=context();
  globalThis.document={createElement(){return sheet.canvas={getContext:()=>sheet}}};
  const rink=context();
  const draw=(fx,fy,number)=>{
    const state={players:[{...player,fx,fy,number}],time:.25,ball:{owner:null}};
    drawSkaters(rink,state,[team],{scale:1});
    assert.equal(sheet.count.depth,0);
    assert.equal(rink.count.depth,0);
  };
  draw(0,-1,88);
  const rear=sheet.count.faces;
  assert.ok(rear>0);
  draw(0,-1,93);
  assert.equal(sheet.count.faces,rear);
  draw(0,1,45);
  draw(1,0,73);
  assert.deepEqual(rink.count.numbers,["88","93","45","73"]);
  assert.deepEqual(rink.count.sprites.slice(0,2),rink.count.sprites.slice(2,4));
  assert.notDeepEqual(rink.count.sprites.slice(0,2),rink.count.sprites.slice(4,6));
  assert.equal(kitFor(team,0),kitFor({...team},0));
  assert.notEqual(kitFor(team,0),kitFor(team,1));
  for(let i=0;i<4;i++) kitFor({...team,id:"club"+i},0);
  assert.equal(sheet.canvas.width,0);
});

test("a far-end wraparound keeps the nameplate clear of the crossbar",()=>{
  const rink=context();
  const labels=[];
  rink.roundRect=(x,y,w,h)=>labels.push([y,y+h]);
  rink.measureText=()=>({width:45});
  const selected={...player,x:440,y:60,name:"David Pastrnak"};
  const state={players:[selected],controlled:0,time:.25,ball:{owner:0}};
  drawSkaters(rink,state,[team],{scale:1});
  assert.ok(labels[0][1]<0);
  selected.y=700;
  drawSkaters(rink,state,[team],{scale:1});
  assert.ok(labels[1][0]>0);
});

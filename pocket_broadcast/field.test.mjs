import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {render} from './public/field.js';

const game=id=>JSON.parse(readFileSync(new URL('./public/classics/'+id+'.json',import.meta.url)));
const play=(g,id)=>g.plays.find(p=>p.id===String(id));

// Read the rotation and curved seams of the ball, independently of where
// the camera places its shadow. No canvas library is needed to run the tests.
function draw(g,p,t){
  const ball={seams:[]};
  let shadow=false;
  const c=new Proxy({
    ellipse(x,y,w,h){if(x===0&&y===10&&w===10&&h===5)shadow=true},
    rotate(angle){if(shadow){ball.angle=angle;shadow=false}},
    bezierCurveTo(...points){ball.seams.push(points)},
    createRadialGradient(){return this},
    createLinearGradient(){return this},
  },{get:(o,k)=>o[k]??(()=>{})});
  render(c,960,540,p,g,t);
  assert(Number.isFinite(ball.angle));
  return ball;
}

test('Live passes roll around the projected route for either offense and replay exactly',()=>{
  const g={...game('sb36'),classic:false};
  for(const [team,dir] of [['NE',1],['STL',-1]]){
    for(const kind of ['pass','incomplete','interception']){
      const p={team,kind,start:31,end:46,distance:15,yac:0,side:'left'};
      const target=kind==='interception'?20:15;
      const bearing=Math.atan2(dir*8.5*(-18-1.3),dir*15.5*(target+6));
      const middle=draw(g,p,2.8);
      assert(Math.abs(middle.angle-bearing)<1e-8);
      for(const t of [2.16,2.49,2.72,2.96,3.21,3.44]){
        const frame=draw(g,p,t);
        assert(Math.abs(frame.angle-bearing)<.19);
        assert(frame.seams.length>0);
        assert.notDeepEqual(frame.seams,middle.seams);
      }
      assert.deepEqual(draw(g,p,2.8),middle);
      assert.deepEqual(draw(g,p,3.5).seams,[]);
    }
  }
});

test('Kicks still tumble. Spirals stop at contact on deflections, picks and fumbles',()=>{
  const g=game('sb36');
  for(const kind of ['kickoff','punt','fieldgoal','extra']){
    const p={team:'NE',kind,start:71,end:95,yards:39,good:true};
    assert.deepEqual(draw(g,p,2.4),{angle:2.4*13,seams:[]});
  }
  for(const [id,n,air,after] of [['sb36',1614,2,3.6],['sb39',908,2,3.6],
    ['sb49',4138,3,3.7],['sb51',3901,3,3.7],['sb36',1160,1.9,2.6]]){
    const replay=game(id),p=play(replay,n);
    assert(draw(replay,p,air).seams.length>0);
    assert.deepEqual(draw(replay,p,after).seams,[]);
  }
  const tuck=game('tuck');
  assert.deepEqual(draw(tuck,play(tuck,3670),2.43).seams,[]);
  assert.deepEqual(draw(g,play(g,3773),1.35).seams,[]);
});

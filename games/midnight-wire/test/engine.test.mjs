import test from 'node:test';
import assert from 'node:assert/strict';
import {startShift, nextTurn, respond, consult, clockAt, TALKS} from '../public/engine.mjs';
import {dispatch} from '../public/stories.mjs';

test('desk calls are limited, independent of answer, and never change a later offer',()=>{
  const a=startShift(1091), b=startShift(1091);
  assert.equal(consult(a,0),true);
  assert.equal(consult(a,0),false);
  assert.equal(consult(a,1),true);
  assert.equal(consult(a,2),false);
  assert.deepEqual(a.calls,[2,0,2]);
  for(const g of [a,b]){
    assert.equal(respond(g,2),true);
    assert.equal(respond(g,2),false);
    assert.equal(consult(g,0),false);
    nextTurn(g);
  }
  assert.deepEqual(a.turn,b.turn);
  assert.equal(consult(a,1),false);
  assert.equal(consult(b,1),true);
});
test('8 unique offers, matching epilogues, no consecutive walkouts and a route to peace',()=>{
  for(let seed=0;seed<300;seed++){
    const g=startShift(seed);
    for(let i=0;i<8;i++){
      const {truth,quote,topic}=g.turn;
      assert.ok(TALKS[topic].lines.flat().includes(quote));
      assert.ok(truth!==2||g.history.at(-1)?.truth!==2);
      respond(g,2);
      for(const seals of [0,1]) assert.ok(dispatch({topic,seals}).length>25);
      nextTurn(g);
    }
    assert.equal(g.status,'midnight');
    assert.equal(new Set(g.history.map(a=>a.topic)).size,8);
    const perfect=startShift(seed);
    while(perfect.status==='play'){
      respond(perfect,perfect.turn.truth);
      nextTurn(perfect);
    }
    assert.equal(perfect.status,'accord');
    assert.equal(perfect.signed,4);
  }
});
test('silence advances the clock and a failed negotiation cannot continue',()=>{
  const g=startShift(13,true,true);
  assert.equal(clockAt(0),'23:52');
  assert.equal(clockAt(8),'00:00');
  assert.equal(g.turn.topic,0);
  while(g.status==='play'){
    respond(g,3);nextTurn(g);
  }
  assert.equal(g.status,'war');
  assert.equal(g.tension,100);
  assert.equal(respond(g,1),false);
});

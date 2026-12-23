'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Duel = require('../public/duel.js');
const WX = require('../public/weather.js');

test('comparison skips missing forecasts and outcomes while keeping actual zeros',()=>{
  const records=[
    {date:'2026-12-01',obs:{hi:20},pred:{a:{hi:18},b:{hi:21}}},
    {date:'2026-12-02',obs:{hi:0},pred:{a:{hi:0},b:{hi:5}}},
    {date:'2026-12-03',obs:{hi:21},pred:{a:{hi:24},b:{hi:18}}},
    {date:'2026-12-04',obs:{hi:21},pred:{a:{hi:21}}},
    {date:'2026-12-05',obs:{hi:21},pred:{a:{hi:null},b:{hi:24}}},
    {date:'2026-12-06',pred:{a:{hi:20},b:{hi:27}}},
    {date:'2026-12-07',obs:{hi:null},pred:{a:{hi:20},b:{hi:27}}}
  ];
  const result=Duel.compare(records,'hi','a','b');
  assert.deepEqual(result.days.map(d=>d.winner),[1,0,null]);
  assert.deepEqual(result.wins,[1,1]);
  assert.equal(result.ties,1);
  assert.deepEqual(result.mae,[5/3,3]);
  assert.deepEqual(Duel.compare(records,'lo','a','b'),{days:[],wins:[0,0],ties:0,mae:[null,null]});
});

test('decimal discrepancies and dry days correctly count as rain ties',()=>{
  const records=[{obs:{precip:.2},pred:{a:{precip:.1},median:{precip:.3}}},
    {obs:{precip:0},pred:{a:{precip:0},median:{precip:0}}}];
  const result=Duel.compare(records,'precip','a','median');
  assert.equal(result.ties,2);
  assert.equal(Duel.value(1,'precip','C',true),'25.4 mm');
});

test('temperature deltas use a different offset than actuals',()=>{
  assert.equal(Duel.value(32,'lo','C'),'0°C');
  assert.equal(Duel.value(9,'hi','C',true),'5°C');
  assert.equal(Duel.value(-1,'lo','F'),'-1°F');
});

test('selections persist when available, otherwise fall back to distinct models',()=>{
  const keys=['median','a','b'];
  assert.deepEqual(Duel.choose(keys),['median','a']);
  assert.deepEqual(Duel.choose(keys,['b','a']),['b','a']);
  assert.deepEqual(Duel.choose(keys,['x','median']),['a','median']);
  assert.deepEqual(Duel.choose(keys,['b','x']),['b','median']);
});

test('published and reconstructed predictions remain separate',()=>{
  const archive={
    issued:{'2026-12-12':{at:'2026-12-12T15:00Z',targets:{
      '2026-12-13':{median:{lo:39},b:{lo:41}},
      '2026-12-14':{median:{lo:45},b:{lo:40}}
    }}},
    observed:{'2026-12-13':{lo:39},'2026-12-14':{lo:40}},
    replay:{'2026-12-13':{median:{lo:39},b:{lo:39}}}
  };
  const match = (replay,lead)=>Duel.compare(WX.rows(archive,replay,lead),'lo','median','b');
  assert.deepEqual(match(false,1).wins,[1,0]);
  assert.deepEqual(match(false,2).wins,[0,1]);
  assert.equal(match(true,1).ties,1);
});

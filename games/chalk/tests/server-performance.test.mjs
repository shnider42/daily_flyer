import test from 'node:test';
import assert from 'node:assert/strict';
import {ServerPerformance} from '../server/performance.mjs';

test('server timing distinguishes simulation cost, cadence and queued time',()=>{
  const meter=new ServerPerformance();
  for(let i=0;i<90;i++)meter.record(i<9?45:3,i*1000/30);
  const report=meter.sample(3000,18);
  assert.equal(report.samples,90);assert.equal(report.tickP95Ms,45);
  assert.equal(report.tickMeanMs,7.2);assert.equal(report.observedHz,30);
  assert.equal(report.overBudgetPercent,10);assert.equal(report.backlogMs,18);
  assert.equal(report.budgetMs,33.33);
});

test('stale and invalid timing data do not present a misleading server rate',()=>{
  const meter=new ServerPerformance({capacity:4});
  for(let i=0;i<10;i++)meter.record(i,i*100);
  meter.record(Infinity,1000);meter.record(-1,1000);meter.record(1,NaN);
  const current=meter.sample(1000,-5);
  assert.equal(current.samples,4);assert.equal(current.tickMeanMs,7.5);
  assert.equal(current.observedHz,null);assert.equal(current.backlogMs,0);
  const stale=meter.sample(7000);assert.equal(stale.samples,0);
  assert.equal(stale.tickP95Ms,0);assert.equal(stale.observedHz,null);
});

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
require('../public/calendar.js');
require('../public/model.js');
require('../public/forward.js');
const {advance,rows,summarize} = globalThis.Forward;
const {offset} = globalThis.MarketCalendar;
const origin = '2026-12-22';
const blank = {version:1,batches:[]};
const stamp = new Date('2026-12-22T22:00:00Z');

function snapshot(...later) {
  const dates = Array.from({length:127+later.length},(_,i)=>offset(origin,i-126));
  const prices = Array.from({length:127},(_,i)=>100+i/10).concat(later);
  return {dates,stocks:[{symbol:'TEST',prices}]};
}

test('issuance requires a completed close before the next opening auction', () => {
  const run = iso => advance(blank,snapshot(),new Date(iso));
  assert.throws(()=>run('2026-12-22T20:59:59Z'), /future close/);
  assert.equal(run('2026-12-22T21:00:00Z').batches.length,1);
  assert.equal(run('2026-12-23T14:29:59Z').batches.length,1);
  assert.deepEqual(run('2026-12-23T14:30:00Z'),blank);
  assert.deepEqual(run('2026-12-23T23:00:00Z'),blank);
  assert.throws(()=>advance(blank,snapshot(130),stamp), /future close/);
});

test('reruns cannot refit issued forecasts even if other training prices changed', () => {
  const book = advance(blank,snapshot(),stamp);
  const changed = snapshot();
  changed.stocks[0].prices[0] *= 1.5;
  const retry = new Date('2026-12-23T13:30:00Z');
  assert.notDeepEqual(advance(blank,changed,stamp),book);
  assert.deepEqual(advance(book,changed,retry),book);
  assert.deepEqual(blank.batches,[]);
  const pending = rows(book);
  assert.deepEqual(pending.map(p=>p.h),[1,5,21,63]);
  assert.deepEqual(summarize(pending),{count:0,pending:4,coverage:null,error:null,flatError:null});
});

test('a partial trading day never settles or creates a forecast', () => {
  const book = advance(blank,snapshot(),stamp);
  const beforeClose = new Date('2026-12-23T20:59:59Z');
  assert.deepEqual(advance(book,snapshot(),beforeClose),book);
  assert.throws(()=>advance(book,snapshot(121),beforeClose), /future close/);
  const close = new Date('2026-12-23T21:00:00Z');
  const next = advance(book,snapshot(121),close);
  const [resolved,pending] = rows(next,1,['TEST']);
  assert.equal(resolved.actual,121);
  assert.equal(resolved.target,'2026-12-23');
  assert.equal(resolved.recordedAt,close.toISOString());
  assert.equal(pending.actual,undefined);
  assert.equal(rows(book,1)[0].actual,undefined);
  assert.equal(summarize(rows(next)).count,1);
  assert.deepEqual(advance(next,snapshot(121),new Date('2026-12-23T23:00:00Z')),next);
});

test('a missed run settles at each exact target close and never invents skipped forecasts', () => {
  const book = advance(blank,snapshot(),stamp);
  const data = snapshot(101,102,103,104,105,106);
  const after = advance(book,data,new Date('2026-12-31T22:00:00Z'));
  assert.deepEqual(after.batches.map(b=>b.origin),[origin,'2026-12-31']);
  const initial = rows(after).filter(p=>p.origin===origin);
  assert.deepEqual(initial.map(p=>p.actual),[101,105,undefined,undefined]);
  assert.equal(initial[1].target,'2026-12-30');
  assert.deepEqual(after.batches[0].points.map(p=>p.predictions),book.batches[0].points.map(p=>p.predictions));
  assert.deepEqual(rows(after,1,['OTHER']),[]);
  // Late source data may settle existing calls but cannot issue a stale one.
  const late = advance(book,data,new Date('2027-01-04T21:30:00Z'));
  assert.equal(late.batches.length,1);
  assert.equal(rows(late,5)[0].actual,105);
});

test('gaps, lost symbols, revised starting prices and tampered issue details stop publication', () => {
  const book = advance(blank,snapshot(),stamp);
  const now = new Date('2026-12-24T18:30:00Z');
  const data = snapshot(121,124);
  const gap = structuredClone(data);
  gap.dates.splice(-2,1);
  gap.stocks[0].prices.splice(-2,1);
  assert.throws(()=>advance(book,gap,now), /session/i);
  const revised = structuredClone(data);
  revised.stocks[0].prices[126] /= 2;
  assert.throws(()=>advance(book,revised,now), /revision/);
  revised.stocks[0].symbol='OTHER';
  assert.throws(()=>advance(book,revised,now));
  const altered = structuredClone(book);
  altered.batches[0].points[0].target='2026-12-24';
  assert.throws(()=>advance(altered,data,now), /horizon/);
  const backdated = structuredClone(book);
  backdated.batches[0].issuedAt='2026-12-23T14:30:00Z';
  assert.throws(()=>advance(backdated,data,now), /issue time/);
  assert.deepEqual(book,advance(blank,snapshot(),stamp));
});

test('coverage includes both boundaries and averages exclude pending rows', () => {
  const predictions = Object.fromEntries(['ABC','DEF','XYZ'].map(k=>[k,{close:100,low:90,mid:105,high:120}]));
  const actual = {ABC:90,DEF:120,XYZ:150};
  const scored = rows({batches:[{points:[{h:1,predictions,result:{actual}},{h:5,predictions}]}]});
  assert.deepEqual(scored.slice(0,3).map(p=>p.hit),[true,true,false]);
  const stats = summarize(scored);
  assert.equal(stats.count,3);
  assert.equal(stats.pending,3);
  assert.equal(stats.coverage,2/3);
  assert.equal(stats.error,(15/90+15/120+45/150)/3);
  assert.equal(stats.flatError,(10/90+20/120+50/150)/3);
});

test('the initial public forecasts remain fixed as outcomes and later cohorts accumulate', () => {
  const {batches:[first]} = require('../public/forecasts.json');
  const {origin,issuedAt,model,points} = first;
  assert.equal(origin,'2026-12-22');
  assert.ok(new Date(issuedAt)<new Date('2026-12-23T14:30:00Z'));
  assert.deepEqual(points.map(p=>p.target),['2026-12-23','2026-12-30','2027-01-25','2027-03-25']);
  assert.equal(rows({batches:[first]}).length,76);
  // Only the frozen fields, deliberately excluding later result objects.
  const locked = {origin,issuedAt,model,points:points.map(({h,target,predictions})=>({h,target,predictions}))};
  assert.equal(createHash('sha256').update(JSON.stringify(locked)).digest('hex'),
    'bc5fe2e3b2886ad15aebed75047957b988ab584e04a4946312d33082dc24b4ce');
});

test('last morning retry may use one delayed close and a longer, fully prospective projection',()=>{
  const first=advance(blank,snapshot(),stamp);
  const beforeOpen=new Date('2026-12-24T13:35:00Z');
  const late=advance(first,snapshot(),beforeOpen,true);
  const second=late.batches[1];
  assert.equal(second.origin,'2026-12-23');
  assert.equal(second.through,'2026-12-22');
  assert.equal(second.points[0].target,'2026-12-24');
  // Independent of the subsequent actual, and includes both missing and future steps.
  assert.equal(second.points[0].predictions.TEST.mid,StockModel.forecast(snapshot().stocks[0].prices,5)[2].mid);
  const scored=advance(late,snapshot(128,129),new Date('2026-12-24T19:00:00Z'));
  assert.deepEqual(rows(scored,1).map(r=>r.actual),[128,129,undefined]);
  assert.deepEqual(rows(scored,1).slice(0,2).map(r=>r.close),[112.6,112.6]);
  assert.deepEqual(advance(late,snapshot(128),beforeOpen,true),lateWithFirstOutcome(late,128,beforeOpen));
  assert.deepEqual(advance(first,snapshot(),new Date('2026-12-24T14:30:00Z'),true),first);
  assert.deepEqual(advance(first,snapshot(),new Date('2026-12-28T13:30:00Z'),true),first);
});
function lateWithFirstOutcome(late,price,at){
  const historical=structuredClone(late);
  historical.batches[0].points[0].result={actual:{TEST:price},recordedAt:at.toISOString()};
  return historical;
}

test('published scores use all 19 symbols, the stated inputs and the exact target daily close',()=>{
  const book=require('../public/forecasts.json');
  const {dates,stocks}=require('../public/closes.json');
  const symbols=stocks.map(s=>s.symbol).sort();
  assert.equal(symbols.length,19);
  for(const b of book.batches){
    assert.deepEqual(b.points.map(p=>p.h),[1,5,21,63]);
    const input=dates.indexOf(b.through||b.origin);
    assert.ok(input>=126);
    for(const p of b.points){
      assert.deepEqual(Object.keys(p.predictions).sort(),symbols);
      assert.equal(p.target,offset(b.origin,p.h));
      const target=dates.indexOf(p.target);
      if(target<0){
        assert.ok(p.target>dates.at(-1));
        assert.ok(!p.result);
      }else{
        assert.deepEqual(Object.keys(p.result.actual).sort(),symbols);
        assert.ok(Date.parse(p.result.recordedAt)>=MarketCalendar.closeTime(p.target).getTime());
      }
      for(const s of stocks){
        const prediction=p.predictions[s.symbol];
        assert.equal(prediction.close,s.prices[input]);
        if(target>=0)assert.equal(p.result.actual[s.symbol],s.prices[target]);
        if(b.model==='trend-126-v1'){
          const expected=StockModel.forecast(s.prices.slice(input-126,input+1),p.h,'trend',b.through?1:0).at(-1);
          for(const field of ['low','mid','high'])assert.ok(Math.abs(expected[field]-prediction[field])<1e-7);
        }
      }
    }
  }
});

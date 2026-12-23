import {test} from 'node:test';
import assert from 'node:assert/strict';
import {samples,evaluate,logVisit,snapshot,changes,checkBackup,ordered} from '../public/journal.mjs';
const p=samples().plots[0];
test('late plots stay visible even after a weather shift',()=>{
 const wet={days:['2026-12-23','2026-12-24'].map((date,i)=>({date,rain:i?0:12,high:57,low:49,prob:i?0:80,wind:4,code:i?0:61}))};
 const r=evaluate({...p,visits:[],anchor:'2026-12-21'},wet,'2026-12-23');
 assert.equal(r.state,'late');assert.equal(r.suggested,'2026-12-24');
 assert.equal(ordered([evaluate({...p,override:'2026-12-22'},null,'2026-12-23'),r])[0],r);
});
test('new matching work clears manual dates, incidental or old work does not',()=>{
 const q={...p,override:'2027-02-01'};
 assert.equal(logVisit(q,{task:'Watering',date:'2026-12-25'}).override,q.override);
 assert.equal(logVisit(q,{task:q.task,date:'1999-12-25'}).override,q.override);
 assert.equal(logVisit(q,{task:q.task,date:p.visits[0].date}).override,undefined);
});
test('checkpoint records suggestions and detects changes',()=>{
 const row=evaluate(p,null),c=snapshot([row]);
 assert.deepEqual(changes([row],c),[]);
 assert.equal(changes([{...row,suggested:'2028-03-21'}],c)[0].past.date,row.suggested);
});
test('JSON round trip checks locations, tasks, dates and identifiers',()=>{
 const d=samples(); d.caught=snapshot(d.plots.map(p=>evaluate(p,null)));
 assert.deepEqual(checkBackup(JSON.parse(JSON.stringify(d))),d);
 for(const caught of [0,false,''])assert.throws(()=>checkBackup({...d,caught}));
 for(const patch of [{lat:120},{task:'__proto__'},{id:'" onmouseover="'},{anchor:'2026-02-30'},{interval:-1}]){
   assert.throws(()=>checkBackup({...d,plots:[{...p,...patch}]}));
 }
});
test('a reviewed weather suggestion is compared only with the first matching visit',()=>{
 const q={...p,visits:[],anchor:'2026-03-04'};
 const row={...evaluate(q,null,'2026-03-01'),basis:'Weather',suggested:'2026-03-05'};
 const c=snapshot([row],1);
 const v={task:q.task,date:'2026-03-04',logged:2};
 const result=logVisit(q,v,c);
 assert.equal(result.visits[0].expected,'2026-03-05');
 assert.equal(logVisit(result,{...v,logged:3},c).visits[0].expected,undefined);
 assert.equal(logVisit(q,{...v,date:'2026-02-28'},c).visits[0].expected,undefined);
 assert.equal(logVisit(q,{...v,task:'Watering'},c).visits[0].expected,undefined);
});

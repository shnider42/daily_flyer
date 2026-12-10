import test from 'node:test';
import assert from 'node:assert/strict';
import { connectorCatalog } from '../dist/connections.mjs';
import { createPracticeAccount, practiceExample, previewPractice, applyPractice } from '../dist/source-practice.mjs';
import { renderSourceReview, reviewSourceEdits } from '../dist/source-review.mjs';

test('every source has a usable offline practice flow using real record validation', async()=>{
  const noNetwork=()=>{throw Error('A sample must not make a network request.');};
  for(const source of connectorCatalog){
    const account=createPracticeAccount(), input=practiceExample(source.id);
    const result=await previewPractice(source.id,input,{account,request:noNetwork});
    assert.ok(result.rows.some(r=>r.record&&!r.reason),source.id);
    const selected=result.rows.map((r,i)=>r.record&&!r.reason?i:-1).filter(i=>i>=0);
    const saved=applyPractice(account,result.rows,selected);
    assert.equal(saved.length,selected.length,source.id);
    const again=await previewPractice(source.id,input,{account,request:noNetwork});
    assert.ok(again.rows.every(r=>r.duplicate||r.reason),source.id+' recognizes existing practice records');
    assert.throws(()=>applyPractice(account,again.rows,selected),/Select at least one/);
  }
});
test('practice preserves meaningful zero, unknown metrics, authorship and original message dates',async()=>{
  const account=createPracticeAccount();
  const ads=await previewPractice('meta-ads',practiceExample('meta-ads'),{account});
  assert.equal(ads.rows[1].record.leads,0);assert.equal(ads.rows[1].record.sales,null);
  const teams=await previewPractice('teams',practiceExample('teams'),{account});
  assert.equal(teams.rows[0].record.date,'2026-12-11');
  assert.equal(teams.rows[0].selected,false);
  assert.match(teams.rows[0].record.body,/Alex/);
  assert.equal(teams.rows[1].record.status,'waiting');
  const noDate=await previewPractice('teams',{...practiceExample('teams'),referenceDate:''},{account});
  assert.equal(noDate.rows[0].record.date,'');
  assert.ok(noDate.rows[0].warnings.length);
});
test('practice input errors and task edits validate before any practice records change',async()=>{
  const account=createPracticeAccount(), result=await previewPractice('slack',practiceExample('slack'),{account});
  const data=new FormData();data.set('title-0','Approved wording');data.set('date-0','2026-02-31');data.set('status-0','next');
  const reviewed=reviewSourceEdits(result.rows,data);
  assert.equal(reviewed[0].record.title,'Approved wording');
  assert.throws(()=>applyPractice(account,reviewed,[0]),/valid date/);
  assert.equal(account.records.length,0);
  await assert.rejects(()=>previewPractice('slack',{...practiceExample('slack'),text:'https://example.slack.com/archives/C123/p123'},{account}),/message text/i);
  await assert.rejects(()=>previewPractice('github',{url:'https://github.com/owner/repository'},{sample:false,account}),/repository/i);
});
test('task review escapes untrusted content and displays dates, original context and skipped records',()=>{
  const row={record:{kind:'task',title:'<img src=x onerror=alert(1)>',body:'<script>bad()</script>',url:'https://example.test/<tag>',status:'waiting',date:'2026-12-15'},selected:false,warnings:['Check <owner>'],context:'<quoted context>'};
  const html=renderSourceReview([row],{editable:true});
  assert.doesNotMatch(html,/<script>|<img src=x/);
  assert.match(html,/Due 2026-12-15/);assert.match(html,/Waiting/);
  assert.match(html,/Original text and context/);assert.match(html,/Adjust task wording/);
  assert.match(renderSourceReview([{...row,duplicate:true,reason:'Already included'}]),/disabled/);
});
test('report practice creates no records before approval and honors the chosen campaign name',async()=>{
  const account=createPracticeAccount();
  await assert.rejects(()=>previewPractice('meta-ads',{scope:'Failed report',text:'invalid'},{account}));
  assert.equal(account.records.length,0);
  const first=await previewPractice('meta-ads',{...practiceExample('meta-ads'),scope:'First report'},{account});
  assert.equal(account.records.length,0);
  const changed=await previewPractice('meta-ads',{...practiceExample('meta-ads'),scope:'Correct report'},{account});
  assert.match(changed.rows[0].record.title,/Correct report/);
  applyPractice(account,changed.rows,[0]);
  assert.equal(account.records.find(r=>r.kind==='campaign').title,'Correct report');
  assert.equal(account.records.filter(r=>r.kind==='result').length,1);
  assert.match(first.rows[0].record.title,/First report/);
});

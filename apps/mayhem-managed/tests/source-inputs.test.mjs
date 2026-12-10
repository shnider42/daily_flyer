import test from 'node:test';
import assert from 'node:assert/strict';
import {parseTaskSource} from '../dist/source-inputs.mjs';

const slackLink='https://launch.slack.com/archives/C123/p1790000000000000';
const message={provider:'slack',scope:'December launch',text:'Task: Review the budget'};

test('task CSV imports keep identifiers, statuses, dates and legacy duplicate keys',()=>{
  const text='Task ID,Task Name,Status,Due Date,Task Link\n42,Review the launch,In progress,2026-12-15,https://app.clickup.com/t/42';
  const result=parseTaskSource({provider:'clickup',scope:' December launch ',text});
  const row=result.candidates[0];
  assert.equal(row.status,'doing');assert.equal(row.due,'2026-12-15');assert.equal(row.selected,true);
  assert.equal(row.url,'https://app.clickup.com/t/42');assert.equal(row.source.itemId,'42');
  assert.equal(row.importKey,JSON.stringify(['clickup','December launch','42']));assert.equal(row.duplicate,false);
  const repeated=parseTaskSource({provider:'clickup',scope:'December launch',text,existingKeys:[row.importKey]});
  assert.equal(repeated.candidates[0].duplicate,true);
});

test('SmartRead uses the existing generic CSV namespace and records without IDs retain old keys',()=>{
  const input={scope:'Launch',text:'Title,Notes\nReview report,Bring brief'};
  const csv=parseTaskSource({...input,provider:'csv'}).candidates[0];
  assert.equal(csv.importKey,JSON.stringify(['csv','Launch','Review report||Bring brief']));
  const smartread=parseTaskSource({...input,provider:'smartread',existingKeys:new Set([csv.importKey])}).candidates[0];
  assert.equal(smartread.importKey,csv.importKey);assert.equal(smartread.duplicate,true);
  assert.equal(smartread.source.provider,'csv');
});

test('sparse task tables preserve cautious selection and expose row and parser warnings',()=>{
  const text='Task ID,Task Name,Status,Due Date\n,Creative work,,\n17,Make final image,Custom status,12/11/2026\n18,,Done,';
  const {candidates,warnings}=parseTaskSource({provider:'clickup',scope:'Creative',text});
  assert.equal(candidates.length,2);
  assert.equal(candidates[0].kind,'reference');assert.equal(candidates[0].selected,false);
  assert.match(candidates[0].warnings.join(' '),/only a name/);
  assert.equal(candidates[1].status,'inbox');assert.equal(candidates[1].due,'2026-12-11');
  assert.match(candidates[1].warnings.join(' '),/needs a mapping/);assert.match(candidates[1].warnings.join(' '),/verify the date order/);
  assert.match(warnings.join(' '),/no task name and was skipped/);assert.match(warnings.join(' '),/2 proposed items have details to review/);
});

test('message imports preserve requests, canceled replies, authors and surrounding context',()=>{
  const text='Alex: Can you send the draft tomorrow?\nJamie: Already handled.\n\nTask: Update the landing page\nThanks\nMaybe refresh the brand colors';
  const {candidates,warnings}=parseTaskSource({...message,text,referenceDate:'2026-12-10'});
  const request=candidates.find(row=>row.title.startsWith('Can you'));
  assert.equal(request.selected,false);assert.equal(request.due,'2026-12-11');
  assert.match(request.warnings.join(' '),/later reply may resolve or cancel/);
  assert.match(request.notes,/Source author: Alex/);assert.match(request.notes,/Jamie: Already handled/);
  assert.match(request.notes,/Original message date: 2026-12-10/);
  assert.equal(request.notes.split('Alex: Can you send').length-1,1);
  assert.equal(candidates.find(row=>row.title==='Update the landing page').selected,true);
  assert.equal(candidates.find(row=>row.title==='Already handled.').kind,'reference');
  assert.equal(candidates.find(row=>row.title.startsWith('Maybe')).selected,false);
  assert.match(warnings.join(' '),/acknowledgment line was skipped/);
});

test('relative message dates use supplied source dates and are never guessed from today',()=>{
  const without=parseTaskSource({...message,text:'Task: Send the brief tomorrow'}).candidates[0];
  assert.equal(without.due,'');assert.match(without.warnings.join(' '),/original message date/);
  const withDate=parseTaskSource({...message,text:'Task: Send the brief tomorrow',referenceDate:'2026-12-31'}).candidates[0];
  assert.equal(withDate.due,'2027-01-01');assert.match(withDate.notes,/2026-12-31/);
  for(const referenceDate of ['2026-02-30','12/10/2026','today',{}]){
    assert.throws(()=>parseTaskSource({...message,referenceDate}),/original message date/);
  }
});

test('several messages sharing one source link stay distinct while repeats deduplicate',()=>{
  const text='Task: Review the budget\nTask: Send the brief\nTask: Review the budget';
  const {candidates}=parseTaskSource({...message,text,sourceUrl:slackLink});
  assert.deepEqual(candidates.map(row=>row.duplicate),[false,false,true]);
  assert.notEqual(candidates[0].importKey,candidates[1].importKey);
  assert.equal(candidates[0].importKey,candidates[2].importKey);
  assert.ok(candidates.every(row=>row.url===slackLink && row.source.url===slackLink));
  const shorter=parseTaskSource({...message,sourceUrl:slackLink,existingKeys:[candidates[0].importKey]}).candidates[0];
  assert.equal(shorter.importKey,candidates[0].importKey);assert.equal(shorter.duplicate,true);
  const elsewhere=parseTaskSource({...message,sourceUrl:slackLink.replace('C123','C456')}).candidates[0];
  assert.notEqual(elsewhere.importKey,shorter.importKey);
  const legacy=parseTaskSource(message).candidates[0];
  assert.equal(legacy.importKey,JSON.stringify(['slack','December launch','Review the budget||Original passage:\nTask: Review the budget']));
});

test('URL-only messages and task tables get instructions for the right input',()=>{
  for(const text of [slackLink,'<'+slackLink+'|Open thread>','[Thread]('+slackLink+')',slackLink+'\n'+slackLink]){
    assert.throws(()=>parseTaskSource({...message,text}),/Paste the Slack messages here/);
  }
  assert.throws(()=>parseTaskSource({...message,text:'Task Name,Status\nReview report,Open'}),/looks like a task table/);
  assert.throws(()=>parseTaskSource({...message,text:'User,Message,Timestamp\nAlex,Review the draft,2026-12-10'}),/looks like a task table/);
  const prose=parseTaskSource({...message,text:'Alex: Please review the draft, especially the opening.\nThanks'});
  assert.equal(prose.candidates.length,1);assert.match(prose.candidates[0].title,/especially the opening/);
});

test('optional message links accept current provider hosts and reject spoofed or executable URLs',()=>{
  const links=[
    ['slack',slackLink],['slack','https://app.slack.com/client/T123/C123'],
    ['teams','https://teams.microsoft.com/l/message/19:chat/123?context=%7B%7D'],
    ['teams','https://teams.live.com/l/message/19:chat/123'],
    ['teams','https://teams.cloud.microsoft/l/message/19:chat/123']
  ];
  for(const [provider,sourceUrl] of links)assert.equal(parseTaskSource({...message,provider,sourceUrl}).candidates[0].url,new URL(sourceUrl).href);
  for(const sourceUrl of ['javascript:alert(1)','http://launch.slack.com/archives/C123/p1','https://launch.slack.com.evil.invalid/p1',
    'https://launch.slack.com@evil.invalid/p1','https://user:password@launch.slack.com/p1','https://launch.slack.com:444/p1',
    'https://launch.slack.com/\narchives/C123/p1','https://launch.slack.com\\@evil.invalid/p1']){
    assert.throws(()=>parseTaskSource({...message,sourceUrl}),/link|https/);
  }
  for(const sourceUrl of ['https://microsoft.com','https://teams.microsoft.com.evil.invalid/p1','https://teams.cloud.microsoft.com/p1']){
    assert.throws(()=>parseTaskSource({...message,provider:'teams',sourceUrl}),/Copy link on the Teams message/);
  }
  assert.throws(()=>parseTaskSource({provider:'csv',scope:'Launch',text:'Title\nReview report',sourceUrl:slackLink}),/put each task link in a URL column/);
});

test('untrusted task text stays inert and invalid CSV links never become clickable URLs',()=>{
  const text='Title,URL\n"Review <img src=x onerror=alert(1)>",javascript:alert(1)';
  const {candidates}=parseTaskSource({provider:'csv',scope:'Launch',text});
  assert.equal(candidates[0].title,'Review <img src=x onerror=alert(1)>');
  assert.equal(candidates[0].url,'');assert.match(candidates[0].warnings.join(' '),/source link is invalid/);
  assert.equal(candidates[0].source.original.URL,'javascript:alert(1)');
  const originalFetch=globalThis.fetch;
  globalThis.fetch=()=>assert.fail('Local source parsing must not open URLs.');
  try { assert.equal(parseTaskSource({...message,sourceUrl:slackLink}).candidates.length,1); }
  finally {globalThis.fetch=originalFetch;}
});

test('missing fields, unsupported sources and bad duplicate context fail with useful guidance',()=>{
  for(const provider of ['auto','monday','__proto__',null])assert.throws(()=>parseTaskSource({...message,provider}),/Choose ClickUp CSV/);
  assert.throws(()=>parseTaskSource({...message,scope:' '}),/Name the project or conversation/);
  assert.throws(()=>parseTaskSource({...message,scope:'One\nTwo'}),/one line/);
  assert.throws(()=>parseTaskSource({...message,text:' '}),/Paste the Slack message text/);
  assert.throws(()=>parseTaskSource({...message,text:null}),/Paste the Slack message text/);
  assert.throws(()=>parseTaskSource({...message,text:'a'.repeat(100001)}),/shorter conversation/);
  assert.throws(()=>parseTaskSource({...message,existingKeys:'a-key'}),/Reload the workspace/);
  assert.throws(()=>parseTaskSource({...message,existingKeys:[{}]}),/Reload the workspace/);
});

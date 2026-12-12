import test from 'node:test';
import assert from 'node:assert/strict';
import {blank, editRecord, validateBackup} from '../dist/account.mjs';
import {readPublicIssue,normalizeGitHubIssue} from '../dist/github-issue.mjs';
import {loadHolidays} from '../dist/holidays.mjs';
import {applySpend,spendPreview,readGoogleConnection,readGoogleSpend} from '../dist/google-spend.mjs';
import {handleReport} from '../supabase/functions/mm-google-ads/report.mjs';

test('public holiday preview retains identity after an edit and backup restore', async()=>{
  const day={date:'2026-07-03',name:'Independence Day',countryCode:'US',nationalHoliday:true,holidayTypes:['Public']};
  const rows=await loadHolidays('US',2026,async(url,options)=>{
    assert.equal(url,'https://nagerholidays.com/api/v4/Holidays/US/2026');
    assert.equal(options.credentials,'omit');
    return Response.json([day,day,{...day,name:'Optional',holidayTypes:['Observance']}]);
  });
  assert.equal(rows.length,1);
  const a=blank('Holidays');const event=editRecord(a,rows[0]);
  editRecord(a,{...event,title:'Plan for July 4'});
  assert.equal(validateBackup(a).records[0].importKey,rows[0].importKey);
});

test('public issue lookup targets GitHub, imports closed tasks and declines PRs', async()=>{
  const publicUrl='https://github.com/example/test/issues/23';
  const issue={id:30,title:'Publish the brief',state:'closed',body:'Review the brief.',html_url:publicUrl};
  const row=await readPublicIssue(publicUrl+'?irrelevant=1',async(url,options)=>{
    assert.equal(url,'https://api.github.com/repos/example/test/issues/23');assert.equal(options.credentials,'omit');
    return Response.json(issue);
  });
  assert.equal(row.status,'done');assert.equal(row.importKey,'github:issue:30');
  const a=blank('Tasks');editRecord(a,row);assert.equal(validateBackup(a).records[0].provider,'GitHub');
  await assert.rejects(()=>readPublicIssue(publicUrl,async()=>Response.json({...issue,pull_request:{}})),/Choose an issue/);
  await assert.rejects(()=>readPublicIssue(publicUrl.replace('github.com','example.org'),()=>assert.fail()),/public GitHub/);
});

test('public issue lookup reports provider-format failures without native errors or response text',async()=>{
  const url='https://github.com/example/test/issues/23';
  const issue={id:30,title:'Publish the brief',state:'open',body:null,html_url:url};
  assert.equal((await readPublicIssue(url,async()=>Response.json(issue))).body,'');
  for(const value of [null,'unexpected',[],{...issue,title:42},{...issue,body:{}},{...issue,html_url:{}},{...issue,id:-1}]){
    await assert.rejects(()=>readPublicIssue(url,async()=>Response.json(value)),error=>{
      assert.equal(error.constructor,Error);assert.match(error.message,/GitHub returned an unreadable issue/);return true;
    });
  }
  await assert.rejects(()=>readPublicIssue(url,async()=>new Response('<html>private upstream text</html>')),error=>{
    assert.match(error.message,/unreadable issue/);assert.doesNotMatch(error.message,/private upstream text/);return true;
  });
});

test('GitHub input guidance distinguishes repository, issue list, pull request and inaccessible issue',async()=>{
  for(const [url,pattern] of [
    ['https://github.com/example/test',/repository link/],
    ['https://github.com/example/test/issues',/issue list/],
    ['https://github.com/example/test/pull/23',/pull request/]
  ])await assert.rejects(()=>readPublicIssue(url,()=>assert.fail('Invalid input must not fetch.')),pattern);
  await assert.rejects(()=>readPublicIssue('https://github.com/example/test/issues/23',async()=>new Response('',{status:404})),/cannot read private repositories/);
  const fixture={id:30,title:'Sample task',state:'open',body:'Review this example.',html_url:'https://github.com/example/test/issues/23'};
  assert.deepEqual(normalizeGitHubIssue(fixture),await readPublicIssue(fixture.html_url,async()=>Response.json(fixture)));
});

test('holiday lookups reject malformed dates and regional metadata before offering a preview',async()=>{
  const day={date:'2026-07-03',name:'Independence Day',countryCode:'US',nationalHoliday:true,holidayTypes:['Public']};
  const region={...day,nationalHoliday:false,subdivisionCodes:['US-MA','US-CA']};
  assert.equal((await loadHolidays('US',2026,async()=>Response.json([region])))[0].scope,'US-MA, US-CA');
  for(const value of [null,'unexpected',{},[null],[{...day,date:'2026-02-30'}],[{...day,name:42}],
    [{...day,nationalHoliday:'false'}],[{...day,subdivisionCodes:'US-MA'}],[{...day,subdivisionCodes:[null]}],[{...day,holidayTypes:['Public',{}]}]]){
    await assert.rejects(()=>loadHolidays('US',2026,async()=>Response.json(value)),error=>{
      assert.equal(error.constructor,Error);assert.match(error.message,/holiday provider returned/);return true;
    });
  }
  await assert.rejects(()=>loadHolidays('US',2026,async()=>new Response('<html>private upstream text</html>')),error=>{
    assert.match(error.message,/unreadable calendar/);assert.doesNotMatch(error.message,/private upstream text/);return true;
  });
});

test('public API rate-limit failures use safe provider retry hints',async()=>{
  const limit=async()=>new Response('ignored upstream content',{status:429,headers:{'retry-after':'90'}});
  await assert.rejects(()=>readPublicIssue('https://github.com/example/test/issues/23',limit),/Retry in 90 seconds/);
  await assert.rejects(()=>loadHolidays('US',2026,limit),/Retry in 90 seconds/);
  const malformed=async()=>new Response('ignored',{status:429,headers:{'retry-after':'unexpected-private-text'}});
  for(const read of [()=>readPublicIssue('https://github.com/example/test/issues/23',malformed),()=>loadHolidays('US',2026,malformed)]){
    await assert.rejects(read,error=>{
      assert.match(error.message,/Wait before retrying/);assert.doesNotMatch(error.message,/unexpected-private-text/);return true;
    });
  }
});

const report={customerId:'1234567890',campaignId:'789',rows:[{date:'2026-11-30',spend:4.321001},{date:'2026-12-01',spend:0}]};
test('reviewed Ads spend survives restore, preserves manual metrics and safely replays',()=>{
  const a=blank('Pilot');
  editRecord(a,{kind:'campaign',id:'local',title:'Campaign',channel:'Google Ads'});
  editRecord(a,{kind:'result',campaign:'local',title:'Manual row',date:'2026-11-30',spend:2,sales:4,body:'operator note'});
  assert.deepEqual(spendPreview(a,'local',report).map(r=>r.status),['changed','new']);
  applySpend(a,'local',report,new Set(['2026-12-01']));
  assert.equal(a.records[1].spend,2);
  applySpend(a,'local',report,new Set(['2026-11-30']));
  const restored=validateBackup(a);
  assert.deepEqual(spendPreview(restored,'local',report).map(r=>r.status),['same','same']);
  assert.throws(()=>applySpend(restored,'local',report,new Set(['2026-12-01'])),/Select a new/);
  assert.equal(restored.records[1].sales,4);assert.equal(restored.records[1].body,'operator note');
  assert.equal(restored.records[2].sales,null);assert.equal(restored.records[2].spend,0);
  assert.equal(restored.records[1].googleSpend.amount,4.321001);
  const manuallyChanged=editRecord(restored,{...restored.records[1],spend:10});
  assert.equal(manuallyChanged.googleSpend,undefined);
  editRecord(restored,{kind:'campaign',id:'other',title:'Other',channel:'Google Ads'});
  assert.throws(()=>spendPreview(restored,'other',report),/mapping/);
});

function harness({user={id:'owner',email_confirmed_at:'confirmed'},metadata,results,status=200,envChanges={},responseHeaders={},metadataStatus=200}={}){
  const calls=[];let tokenCalls=0;
  const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_ANON_KEY:'example',
    MM_ADS_OWNER_ID:'owner',MM_ADS_CUSTOMER_ID:'1234567890',
    MM_ADS_SERVICE_ACCOUNT:JSON.stringify({client_email:'service@example.invalid',private_key:'private-test-secret'}),...envChanges};
  const deps={env:k=>env[k],accessToken:async()=>{tokenCalls++;return 'test';},request:async(url,init)=>{
    calls.push(url);
    if(url.endsWith('/auth/v1/user'))return Response.json(user);
    assert.match(url,/^https:\/\/googleads.googleapis.com\/v26\/customers\/1234567890\/googleAds:search$/);
    assert.equal(init.headers['developer-token'],undefined);
    const query=JSON.parse(init.body).query;
    if(query.startsWith('SELECT customer.id'))return Response.json(metadata??{results:[{customer:{id:'1234567890',timeZone:'America/New_York',currencyCode:'USD'},campaign:{id:'789',name:'Fall'}}]},{status:metadataStatus,headers:responseHeaders});
    assert.match(query,/campaign.id = 789 AND segments.date DURING LAST_7_DAYS/);
    return Response.json(results??{results:[{segments:{date:'2026-12-01'},metrics:{costMicros:'3210001'}}]},{status,headers:responseHeaders});
  }};
  const run=(authenticated=true,body={campaignId:'789'})=>handleReport(new Request('https://example.invalid',{method:'POST',
    headers:authenticated?{authorization:'Bearer test'}:{},body:JSON.stringify(body)}),deps);
  return {run,calls,get tokenCalls(){return tokenCalls;}};
}
test('report requires a confirmed operator and the configured workspace identity',async()=>{
  const unsigned=harness();assert.equal((await unsigned.run(false)).status,401);assert.equal(unsigned.calls.length,0);
  for(const [user,status] of [[{id:'second',email_confirmed_at:'yes'},403],[{id:'owner',is_anonymous:true},401]]){
    const h=harness({user});assert.equal((await h.run()).status,status);assert.equal(h.calls.length,1);
  }
});
test('Google report preserves cost micros and distinguishes empty data, currency and quota failures',async()=>{
  const valid=await (await harness().run()).json();assert.deepEqual(valid.rows,[{date:'2026-12-01',spend:3.210001}]);
  const empty=await (await harness({results:{}}).run()).json();assert.deepEqual(empty.rows,[]);
  const noMetrics=await harness({results:{results:[{segments:{date:'2026-12-01'},metrics:{}}]}}).run();
  assert.equal(noMetrics.status,502);
  assert.equal((await harness({metadata:{results:[{customer:{currencyCode:'EUR'}}]}}).run()).status,422);
  assert.equal((await harness({status:429}).run()).status,429);
});

test('Google setup check reports configuration without minting tokens or claiming API access',async()=>{
  const h=harness();
  const response=await h.run(true,{action:'status'}),status=await response.json();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(status.status,'configured');assert.equal(status.accessVerified,false);
  assert.equal(status.customerId,'1234567890');assert.deepEqual(status.missing,[]);
  assert.equal(status.checks.find(c=>c.key==='MM_ADS_LOGIN_CUSTOMER_ID').state,'not_required');
  assert.equal(h.calls.length,1);assert.equal(h.tokenCalls,0);
  assert.doesNotMatch(JSON.stringify(status),/private-test-secret|service@example|client_email|private_key|Bearer|MM_ADS_DEVELOPER_TOKEN/);
});

test('Google configuration details stay behind confirmed identity and configured owner checks',async()=>{
  const cases=[
    {authenticated:false,code:'signin',http:401,calls:0},
    {user:{id:'owner'},code:'signin',http:401,calls:1},
    {user:{id:'owner',is_anonymous:true,email_confirmed_at:'yes'},code:'signin',http:401,calls:1},
    {user:{id:'second',email_confirmed_at:'yes'},code:'operator',http:403,calls:1},
    {envChanges:{MM_ADS_OWNER_ID:undefined},code:'setup',http:503,calls:1}
  ];
  for(const item of cases){
    const h=harness(item),response=await h.run(item.authenticated!==false,{action:'status'});
    assert.equal(response.status,item.http);assert.deepEqual(await response.json(),{code:item.code});
    assert.equal(h.calls.length,item.calls);assert.equal(h.tokenCalls,0);
  }
});

test('Google setup check distinguishes missing and malformed operator configuration',async()=>{
  const h=harness({envChanges:{MM_ADS_CUSTOMER_ID:'invalid',MM_ADS_SERVICE_ACCOUNT:undefined,MM_ADS_LOGIN_CUSTOMER_ID:'bad'}});
  const response=await h.run(true,{action:'status'}),status=await response.json();
  assert.equal(status.status,'setup_required');assert.equal(status.accessVerified,false);
  assert.equal(status.customerId,undefined);
  assert.deepEqual(status.missing,['MM_ADS_CUSTOMER_ID','MM_ADS_SERVICE_ACCOUNT','MM_ADS_LOGIN_CUSTOMER_ID']);
  assert.deepEqual(status.checks.map(c=>c.state),['invalid','missing','invalid']);
  assert.equal(h.tokenCalls,0);assert.equal(h.calls.length,1);
  const malformed=harness({envChanges:{MM_ADS_SERVICE_ACCOUNT:'{malformed-private-secret'}});
  const setup=await (await malformed.run(true,{action:'status'})).json();
  assert.equal(setup.checks[1].state,'invalid');assert.doesNotMatch(JSON.stringify(setup),/malformed-private-secret/);
  const rejected=await malformed.run();assert.deepEqual(await rejected.json(),{code:'setup'});
  assert.equal(malformed.tokenCalls,0);
});

test('Google requests work without a developer token and retain safe quota recovery details',async()=>{
  const h=harness({status:429,responseHeaders:{'retry-after':'90'}}),response=await h.run();
  assert.equal(response.status,429);assert.equal(response.headers.get('retry-after'),'90');
  assert.deepEqual(await response.json(),{code:'quota',retryAfter:90});assert.equal(h.tokenCalls,1);
  assert.equal((await harness({envChanges:{MM_ADS_DEVELOPER_TOKEN:'obsolete-do-not-send'}}).run()).status,200);
});

test('Google access errors provide a safe action without leaking provider text',async()=>{
  const error={error:{message:'private-test-secret in upstream message',details:[{errors:[{
    errorCode:{authorizationError:'CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION'},message:'service@example.invalid'}]}]}};
  const project=await harness({metadataStatus:403,metadata:error}).run();
  assert.deepEqual(await project.json(),{code:'project_access'});
  const denied=await harness({metadataStatus:401,metadata:{error:{message:'private-test-secret'}}}).run();
  assert.deepEqual(await denied.json(),{code:'provider_access'});
  const failure=await harness({metadataStatus:503,metadata:{error:{message:'private-test-secret'}}}).run();
  assert.deepEqual(await failure.json(),{code:'unavailable'});
});

test('Google client exposes typed recovery information and rejects misleading readiness responses',async()=>{
  const ready=await (await harness().run(true,{action:'status'})).json();
  const client={functions:{invoke:async(name,{body})=>{
    assert.equal(name,'mm-google-ads');assert.deepEqual(body,{action:'status'});return {data:ready};
  }}};
  assert.deepEqual(await readGoogleConnection(client),ready);
  const failure={functions:{invoke:async()=>({error:{context:Response.json({code:'quota',retryAfter:90,message:'private-test-secret'},{status:429})}})}};
  await assert.rejects(()=>readGoogleSpend(failure,'789'),error=>{
    assert.equal(error.code,'quota');assert.equal(error.state,'rate_limited');assert.equal(error.retryAfter,90);
    assert.doesNotMatch(error.message,/private-test-secret/);return true;
  });
  for(const response of [{...ready,accessVerified:true},{...ready,status:'connected'},null,
    {...ready,checks:[]},{...ready,checks:[null,...ready.checks.slice(1)]},
    {...ready,checks:[ready.checks[0],ready.checks[0],ready.checks[2]]},
    {...ready,checks:[{...ready.checks[0],label:{}},...ready.checks.slice(1)]},
    {...ready,checks:[{...ready.checks[0],state:'not_required'},...ready.checks.slice(1)]},
    {...ready,missing:['MM_ADS_SERVICE_ACCOUNT']},{...ready,status:'setup_required'},
    {...ready,customerId:'invalid'},{...ready,missing:[{}]}]){
    await assert.rejects(()=>readGoogleConnection({functions:{invoke:async()=>({data:response})}}),error=>error.code==='unavailable');
  }
  const extra={functions:{invoke:async()=>({data:{...ready,private_key:'unexpected-private-secret',message:'unexpected message'}})}};
  assert.deepEqual(await readGoogleConnection(extra),ready);
  const setup=await (await harness({envChanges:{MM_ADS_CUSTOMER_ID:undefined}}).run(true,{action:'status'})).json();
  assert.deepEqual(await readGoogleConnection({functions:{invoke:async()=>({data:setup})}}),setup);
  for(const code of ['campaign','request']){
    const legacy={functions:{invoke:async()=>({error:{context:Response.json({code},{status:400})}})}};
    await assert.rejects(()=>readGoogleConnection(legacy),error=>{
      assert.equal(error.code,'status_unavailable');assert.match(error.message,/operator to update the connector/);return true;
    });
  }
});

test('malformed Google rows cannot partially change campaign mappings or ledger totals',()=>{
  const a=blank('Pilot');editRecord(a,{kind:'campaign',id:'local',title:'Campaign',channel:'Google Ads'});
  const before=structuredClone(a);
  for(const rows of [[...report.rows,report.rows[0]],[{date:'2026-02-30',spend:1}],[{date:'2026-12-01',spend:NaN}],[{date:'2026-12-01',spend:-1}],null]){
    assert.throws(()=>applySpend(a,'local',{...report,rows},new Set(['2026-12-01'])),/unreadable/);
    assert.deepEqual(a,before);
  }
});

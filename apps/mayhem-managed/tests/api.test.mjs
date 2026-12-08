import test from 'node:test';
import assert from 'node:assert/strict';
import {blank, editRecord, validateBackup} from '../dist/account.mjs';
import {readPublicIssue} from '../dist/github-issue.mjs';
import {loadHolidays} from '../dist/holidays.mjs';
import {applySpend,spendPreview} from '../dist/google-spend.mjs';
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

function harness({user={id:'owner',email_confirmed_at:'confirmed'},metadata,results,status=200}={}){
  const calls=[];
  const env={SUPABASE_URL:'https://example.supabase.co',SUPABASE_ANON_KEY:'example',
    MM_ADS_OWNER_ID:'owner',MM_ADS_CUSTOMER_ID:'1234567890',MM_ADS_DEVELOPER_TOKEN:'test',
    MM_ADS_SERVICE_ACCOUNT:JSON.stringify({client_email:'service@example.invalid',private_key:'test'})};
  const deps={env:k=>env[k],accessToken:async()=>'test',request:async(url,init)=>{
    calls.push(url);
    if(url.endsWith('/auth/v1/user'))return Response.json(user);
    assert.match(url,/^https:\/\/googleads.googleapis.com\/v26\/customers\/1234567890\/googleAds:search$/);
    const query=JSON.parse(init.body).query;
    if(query.startsWith('SELECT customer.id'))return Response.json(metadata??{results:[{customer:{id:'1234567890',timeZone:'America/New_York',currencyCode:'USD'},campaign:{id:'789',name:'Fall'}}]});
    assert.match(query,/campaign.id = 789 AND segments.date DURING LAST_7_DAYS/);
    return Response.json(results??{results:[{segments:{date:'2026-12-01'},metrics:{costMicros:'3210001'}}]},{status});
  }};
  const run=(authenticated=true)=>handleReport(new Request('https://example.invalid',{method:'POST',
    headers:authenticated?{authorization:'Bearer test'}:{},body:JSON.stringify({campaignId:'789'})}),deps);
  return {run,calls};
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

/* Public guide QA. Account services are stubbed and all network writes blocked. */
'use strict';
const {chromium,webkit,expect}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright/test' : '@playwright/test');
const assert=require('node:assert/strict'),fs=require('node:fs');
const guideSpec=JSON.parse(fs.readFileSync('.github/hllv-catch-up/topics.json','utf8'));
const featureLedger=JSON.parse(fs.readFileSync('hllv_tracker/data/features.json','utf8'));
const sourceDates=Object.fromEntries(featureLedger.sources.map(s=>[s.id,s.published_at.slice(0,10)]));
const allTopicCount=guideSpec.topics.length;
const engineerTopicCount=guideSpec.topics.filter(t=>t.roles.includes('all')||t.roles.includes('engineer')).length;
const latestReleaseTopicCount=guideSpec.topics.filter(t=>t.changes.some(c=>sourceDates[c.source_id]>=guideSpec.coverage_through)).length;
const afterCoverage=new Date(Date.parse(guideSpec.coverage_through+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const engine=process.env.HLLV_BROWSER_ENGINE||'chromium',base=process.env.HLLV_TEST_URL||'http://127.0.0.1:8765/';
const output='artifacts/catch-up-qa';
let browser,page;
(async()=>{
  browser=await ({chromium,webkit}[engine]).launch({headless:true,...(process.env.HLLV_BROWSER_EXECUTABLE ? {executablePath:process.env.HLLV_BROWSER_EXECUTABLE} : {}),args:JSON.parse(process.env.HLLV_CHROMIUM_ARGS_JSON || '[]')});
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const errors=[],writes=[];fs.mkdirSync(output,{recursive:true});
  const sdk='export function createClient(){return {auth:{onAuthStateChange:()=>({}),getSession:async()=>({data:{session:null}})},rpc:async()=>({data:{enabled:true,rows:[],total:0}})}}';
  await context.route('**/*',route=>{const r=route.request();if(r.method()!=='GET'){writes.push(r.url());return route.abort();}if(new URL(r.url()).origin!==new URL(base).origin)return route.abort();return route.continue();});
  await context.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:sdk,contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'}}));
  page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));
  // A selected day past coverage must be a valid day even on release day.
  const tomorrow=new Date(afterCoverage+'T12:00:00Z');
  if(tomorrow.getTime()>Date.now())await page.clock.setFixedTime(tomorrow);
  const go=async(hash='#catch-up')=>{await page.goto(base+hash,{waitUntil:'networkidle'});await expect(page.locator('#catchUpCount')).toBeVisible();};
  await page.goto(base,{waitUntil:'networkidle'});
  await page.locator('#catchUpStart').click();
  await expect(page.locator('[data-page="catch-up"]')).toHaveAttribute('aria-current','page');
  await expect(page.locator('#catchUpCount')).toContainText(allTopicCount+' topics');
  await expect(page.locator('.cu-topic')).toHaveCount(3);
  await page.locator('#catchUpMore').click();await expect(page.locator('.cu-topic')).toHaveCount(allTopicCount);
  await page.locator('[data-topic="engineer-defenses"]>summary').click();
  await expect(page.locator('[data-topic="engineer-defenses"]')).toContainText('three per Engineer');
  await page.locator('#catchUpRole').selectOption('engineer');
  await expect(page.locator('#catchUpCount')).toContainText(engineerTopicCount+' topics');
  await expect(page.locator('.cu-topic').first()).toHaveAttribute('data-topic','engineer-defenses');
  await page.locator('#catchUpWhen').selectOption('custom');
  await page.locator('#catchUpDate').fill('2026-10-15');await page.locator('#catchUpDate').dispatchEvent('change');
  await page.locator('[data-topic="engineer-defenses"]>summary').click();
  await expect(page.locator('[data-topic="engineer-defenses"] .cu-changes')).not.toContainText('Oct 7');
  await expect(page.locator('[data-topic="engineer-defenses"] .cu-topic-body')).toContainText('Level 1 construction remains free');
  await expect(page).toHaveURL(/since=2026-10-15&role=engineer&topic=engineer-defenses/);
  const shareURL=page.url();await page.reload({waitUntil:'networkidle'});
  await expect(page.locator('[data-topic="engineer-defenses"]')).toHaveAttribute('open','');
  await expect(page.locator('#catchUpRole')).toHaveValue('engineer');
  // The current guide and content dossier share the same baseline; back retains context.
  await page.locator('[data-topic="engineer-defenses"] a[href="#feature/HLLV-F001"]').click();
  await expect(page.locator('#featuresPage')).toBeVisible();await expect(page.locator('#catchUpPage')).toBeHidden();
  await page.goBack();await expect(page.locator('#catchUpRole')).toHaveValue('engineer');
  await expect(page.locator('[data-topic="engineer-defenses"]')).toHaveAttribute('open','');
  // Exercise copy success and the permission-denied fallback without using a real clipboard.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__copied=value;}}}));
  await page.locator('#catchUpShare').click();await expect(page.locator('#catchUpMessage')).toContainText('copied');
  assert.equal(await page.evaluate(()=>window.__copied),shareURL);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Unavailable');}}}));
  await page.locator('#catchUpShare').click();await expect(page.locator('#catchUpShareFallback input')).toHaveValue(shareURL);
  await go();
  await page.locator('#catchUpWhen').selectOption('latest');
  await expect(page.locator('#catchUpCount')).toContainText(latestReleaseTopicCount+' topic');
  await expect(page.locator('.cu-topic')).toHaveCount(latestReleaseTopicCount);
  assert.equal(new URL(page.url()).hash,'#catch-up?since='+guideSpec.coverage_through);
  await page.reload({waitUntil:'networkidle'});
  await expect(page.locator('#catchUpWhen')).toHaveValue('latest');
  await expect(page.locator('#catchUpDate')).toBeHidden();
  await expect(page.locator('.cu-edition')).toContainText(guideSpec.release);
  for(const depth of ['overview','refresher','detailed']){
    await page.locator('#catchUpDepth').selectOption(depth);
    await expect(page.locator('.cu-topic')).toHaveCount(latestReleaseTopicCount);
    const dates=await page.locator('.cu-changes time').evaluateAll(nodes=>nodes.map(n=>n.dateTime));
    assert.deepEqual([...new Set(dates)],[guideSpec.coverage_through]);
  }
  await go('#catch-up?since=2026-12-15&depth=detailed');
  const servers=page.locator('[data-topic="server-browser"]');
  await servers.locator(':scope > summary').click();
  await expect(servers.locator('.cu-caution')).toContainText('temporary');
  await expect(servers.locator('.cu-takeaway')).toContainText('kick');
  for(const id of ['hotfix202','hotfix202_steam']){
    const {url}=featureLedger.sources.find(s=>s.id===id);
    await expect(servers.locator('a[href="'+url+'"]')).toBeVisible();
  }
  await expect(servers.locator('a[href="#feature/HLLV-F081"]')).toBeVisible();
  await expect(servers.locator('a[href="#HLLV-059"]')).toBeVisible();
  await expect(page.locator('[data-topic="hard-capture-points"] a[href="#HLLV-158"]')).toHaveCount(1);
  await expect(page.locator('[data-topic="helicopter-effects"] a[href="#HLLV-144"]')).toHaveCount(1);
  await expect(page.locator('[data-topic="console-stability-vegetation"] a[href="#HLLV-157"]')).toHaveCount(1);
  // The two differently worded publications share a release day. A later
  // publication time on Steam should not trigger a second editorial review.
  const publications=featureLedger.sources.filter(s=>['hotfix202','hotfix202_steam'].includes(s.id))
    .map(s=>({id:s.feed_id||s.announcement_id,content_sha256:s.content_sha256,published_at:s.published_at}));
  const checkPublications=items=>page.evaluate(items=>window.HLLVCatchUp.receiveFeed({state:'ok',last_success_at:new Date().toISOString(),items}),items);
  await checkPublications(publications);
  await expect(page.locator('#catchUpFreshness')).toHaveText('');
  for(const post of publications){
    await checkPublications(publications.map(p=>p.id===post.id?{...p,content_sha256:'edited'}:p));
    await expect(page.locator('#catchUpFreshness')).toContainText('awaits guide review');
    await expect(servers.locator('.cu-review-flag')).toBeVisible();
  }
  await checkPublications(publications);
  await go('#catch-up?since='+afterCoverage);await expect(page.locator('#catchUpCoverage')).toContainText('does not establish that nothing changed');
  await expect(page.locator('.cu-topic')).toHaveCount(0);await page.locator('#catchUpReset').click();await expect(page.locator('#catchUpCount')).toContainText(allTopicCount+' topics');
  await go('#catch-up?since=2026-09-01');await expect(page.locator('#catchUpCoverage')).toContainText('Earlier changes are not covered');
  await go('#catch-up?since=9999-12-31');await expect(page.locator('#catchUpMessage')).toContainText('not valid');
  await go('#catch-up?role=%3Cscript%3E&topic=missing');await expect(page.locator('#catchUpMessage')).toContainText('not in this edition');
  await go('#catch-up?role=infantry');await page.locator('#brandHome').click();await page.locator('[data-page="catch-up"]').click();await expect(page.locator('#catchUpRole')).toHaveValue('infantry');
  // Familiarity changes presentation, while every reviewed topic and source remains available.
  let expectedTopics;
  for(const depth of ['overview','refresher','detailed']){
    await go('#catch-up?depth='+depth);await expect(page.locator('#catchUpDepth')).toHaveValue(depth);
    if(depth!=='detailed')await page.locator('#catchUpMore').click();
    const ids=await page.locator('.cu-topic').evaluateAll(nodes=>nodes.map(n=>n.dataset.topic).sort());
    if(expectedTopics)assert.deepEqual(ids,expectedTopics);else expectedTopics=ids;
    await page.locator('[data-topic="engineer-defenses"]>summary').click();
    const topic=page.locator('[data-topic="engineer-defenses"]');
    if(depth==='overview'){
      await expect(topic.locator('.cu-takeaway')).toContainText('free basic construction');
      await expect(topic.locator('.cu-changes')).toBeHidden();
      await topic.locator('.cu-comparison-disclosure>summary').click();
    }
    await expect(topic.locator('.cu-before-after').first()).toBeVisible();
    const wireComparison=topic.locator('.cu-before-after').filter({hasText:'Two Barbed Wire'});
    await expect(wireComparison).toContainText('Three per Engineer');
    await expect(topic.locator('.cu-before-after').last()).toContainText('four-person Bunker');
    if(depth==='detailed')await expect(topic.locator('.cu-record-detail')).toHaveAttribute('open','');
    else await expect(topic.locator('.cu-record-detail')).not.toHaveAttribute('open','');
    if(depth!=='detailed')await topic.locator('.cu-record-detail>summary').click();
    await expect(topic.locator('.cu-current')).toContainText('Level 1 construction remains free');
    await expect(topic.locator('a[href="#feature/HLLV-F001"]')).toBeVisible();
    await expect(page.locator('#catchUpPage')).not.toContainText('What that means for you');
    await expect(page.locator('.cu-guidance')).toHaveCount(0);
  }
  await go('#catch-up?since=2026-10-15&role=engineer&topic=engineer-defenses&depth=overview');
  await page.locator('#catchUpDepth').selectOption('detailed');
  await expect(page.locator('#catchUpDate')).toHaveValue('2026-10-15');
  await expect(page.locator('#catchUpRole')).toHaveValue('engineer');
  await expect(page.locator('[data-topic="engineer-defenses"]')).toHaveAttribute('open','');
  await expect(page.locator('[data-topic="engineer-defenses"] .cu-changes')).not.toContainText('Oct 7');
  await expect(page).toHaveURL(/since=2026-10-15&role=engineer&topic=engineer-defenses&depth=detailed/);
  await page.reload({waitUntil:'networkidle'});await expect(page.locator('#catchUpDepth')).toHaveValue('detailed');
  await page.locator('[data-topic="engineer-defenses"] a[href="#feature/HLLV-F001"]').click();await page.goBack();
  await expect(page.locator('#catchUpDepth')).toHaveValue('detailed');
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__copied=value;}}}));
  await page.locator('#catchUpShare').click();await expect(page.locator('#catchUpMessage')).toContainText('familiarity');
  assert.equal(new URL(await page.evaluate(()=>window.__copied)).hash, new URL(page.url()).hash);
  await go('#catch-up?depth=unknown');await expect(page.locator('#catchUpDepth')).toHaveValue('refresher');await expect(page.locator('#catchUpMessage')).toContainText('reading level');
  await go('#catch-up?since='+afterCoverage+'&depth=overview');await page.locator('#catchUpReset').click();await expect(page.locator('#catchUpDepth')).toHaveValue('overview');
  await go();
  const before=await page.locator('[data-topic="boat-spawning"]>summary').boundingBox();
  await page.locator('[data-topic="boat-spawning"]>summary').hover();
  const after=await page.locator('[data-topic="boat-spawning"]>summary').boundingBox();assert.deepEqual(after,before,'Hover must not move the briefing');
  await page.locator('[data-topic="boat-spawning"]>summary').focus();await page.keyboard.press('Enter');
  await expect(page.locator('[data-topic="boat-spawning"]')).toHaveAttribute('open','');
  await page.locator('[data-topic="boat-spawning"] .cu-record-detail>summary').click();
  await page.locator('[data-topic="boat-spawning"] a[href="#HLLV-046"]').click();await expect(page.locator('#dossier h1')).toContainText('Spawn choices');
  await page.goBack();await expect(page.locator('[data-topic="boat-spawning"]')).toHaveAttribute('open','');
  // Collected source changes flag the guide; they must never rewrite its advice.
  const takeaway=await page.locator('.cu-takeaway').first().textContent();
  const reviewedPost=featureLedger.sources.find(s=>s.id==='cf9');
  await page.evaluate(p=>window.HLLVCatchUp.receiveFeed({state:'ok',last_success_at:new Date().toISOString(),items:[{id:p.announcement_id,content_sha256:p.content_sha256,published_at:p.published_at}]}),reviewedPost);
  await expect(page.locator('#catchUpFreshness')).toHaveText('');
  await page.evaluate(p=>window.HLLVCatchUp.receiveFeed({state:'ok',last_success_at:new Date().toISOString(),items:[{id:p.announcement_id,content_sha256:'edited-after-review',published_at:p.published_at}]}),reviewedPost);
  await expect(page.locator('#catchUpFreshness')).toContainText('awaits guide review');
  assert.equal(await page.locator('.cu-takeaway').first().textContent(),takeaway);
  await page.evaluate(()=>window.HLLVCatchUp.receiveFeed({state:'ok',last_success_at:new Date().toISOString(),items:[{id:'1847286114028257',content_sha256:'changed',published_at:'2026-10-21T10:00:57Z',candidate_feature_ids:['HLLV-F008']}]}));
  await expect(page.locator('#catchUpFreshness')).toContainText('awaits guide review');
  await expect(page.locator('[data-cu-review="boat-spawning"]')).toBeVisible();
  assert.equal(await page.locator('.cu-takeaway').first().textContent(),takeaway);
  await page.evaluate(()=>window.HLLVCatchUp.receiveFeed(null));await expect(page.locator('#catchUpFreshness')).toContainText('could not be checked');
  for(const {width,height} of [{width:320,height:740},{width:390,height:844},{width:768,height:1024},{width:1024,height:768},{width:1280,height:720},{width:1440,height:900},{width:2560,height:1440}])for(const theme of ['dark','light'])for(const depth of ['overview','refresher','detailed']){
    await page.setViewportSize({width,height});await go('#catch-up?depth='+depth);
    if(await page.locator('html').getAttribute('data-theme')!==theme)await page.locator('#themeToggle').click();
    await page.evaluate(()=>document.fonts.ready);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${engine}/${width}/${theme}: horizontal overflow`);
    const brand=await page.locator('#brandHome small').boundingBox(),tools=await page.locator('.nav-tools').boundingBox();
    assert(brand.x+brand.width<=tools.x,`${engine}/${width}/${theme}: brand subtitle overlaps header controls`);
    for(const selector of ['.cu-heading h1','#catchUpWhen','#catchUpDepth','#catchUpRole','#catchUpShare','.cu-topic:first-child h2']){
      const b=await page.locator(selector).boundingBox();assert(b&&b.y>=0&&b.y+b.height<=height,`${engine}/${width}/${theme}: opening cut off ${selector}: ${JSON.stringify(b)}`);
    }
    for(const nav of await page.locator('.top-links [data-page]').all()){const b=await nav.boundingBox();assert(b.width>=44&&b.height>=44&&b.x>=0&&b.x+b.width<=width+1,'Nav fit and touch targets');}
    await page.screenshot({path:`${output}/${engine}-${width}-${theme}-${depth}-opening.png`});
    if(depth==='overview')await page.locator('#catchUpMore').click();
    await page.locator('[data-topic="engineer-defenses"]>summary').click();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Expanded guide overflow');
    if(width===390||width===1440)await page.locator('[data-topic="engineer-defenses"]').screenshot({path:`${output}/${engine}-${width}-${theme}-${depth}-expanded.png`});
  }
  // Failed data loads recover via the visible retry action and preserve route filters.
  let fail=true;
  await page.route('**/data/catch-up.*.json',r=>fail?r.fulfill({status:503,body:'Unavailable'}):r.continue());
  await page.goto(base+'#catch-up?role=boats&depth=overview',{waitUntil:'networkidle'});
  // Fragment navigation retains the loaded module; reload to exercise the data request.
  await page.reload({waitUntil:'networkidle'});await expect(page.locator('#catchUpRetry')).toBeVisible();
  fail=false;await page.locator('#catchUpRetry').click();await expect(page.locator('#catchUpRole')).toHaveValue('boats');
  await expect(page.locator('#catchUpDepth')).toHaveValue('overview');
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  console.log(`CATCH_UP_BROWSER_PASS ${engine}: three familiarity levels preserve every topic; factual comparisons, date/role/depth links and back, share and fallback, coverage, review flags, keyboard, retry, seven widths and both themes; no writes.`);
  await browser.close();
})().catch(async error=>{console.error(error);if(page)await page.screenshot({path:`${output}/${engine}-failure.png`,fullPage:true}).catch(()=>{});if(browser)await browser.close().catch(()=>{});process.exit(1);});

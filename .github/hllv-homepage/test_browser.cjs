/* First-visit UX and existing routes. Account APIs are isolated; no real writes. */
const {chromium,webkit,expect}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/playwright/test' : '@playwright/test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const engine=process.env.HLLV_BROWSER_ENGINE||'chromium';
const url=process.env.HLLV_TEST_URL||'http://127.0.0.1:8765/';
const ledger=JSON.parse(fs.readFileSync('hllv_tracker/data/issues.json'));
const featureLedger=JSON.parse(fs.readFileSync('hllv_tracker/data/features.json'));
const catchUpLedger=JSON.parse(fs.readFileSync('.github/hllv-catch-up/topics.json'));
const sourceFeed=JSON.parse(fs.readFileSync('hllv_tracker/official-feed.json'));
const latestPatch=[...ledger.patch_notes].sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id))[0];
const issue=id=>{const value=ledger.issues.find(item=>item.id===id);assert(value,'Reviewed dossier missing: '+id);return value;};
const spawnIssue=issue('HLLV-046'),dllIssue=issue('HLLV-083');
assert(latestPatch&&latestPatch.related_issues.length,'Latest reviewed release needs a related dossier for this navigation check');
(async()=>{
 const browser=await ({chromium,webkit}[engine]).launch({headless:true,...(process.env.HLLV_BROWSER_EXECUTABLE ? {executablePath:process.env.HLLV_BROWSER_EXECUTABLE} : {}),args:JSON.parse(process.env.HLLV_CHROMIUM_ARGS_JSON || '[]')});
 const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});
 const sdk='export function createClient(){return {auth:{onAuthStateChange:()=>({}),getSession:async()=>({data:{session:null}})},rpc:async()=>({data:{enabled:true,rows:[],total:0}})}}';
 await context.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:sdk,contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'}}));
 await context.route('https://*.supabase.co/**',r=>r.abort());
 const page=await context.newPage(),errors=[],writes=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('request',r=>{if(r.method()!=='GET')writes.push(r.url())});
 const noOverflow=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Horizontal overflow');
 const expectDossier=async(record)=>{
  await expect(page.locator('#dossier h1')).toHaveText(record.title);
  await expect(page.locator('#dossier .stamp')).toHaveText(record.status_label);
  await expect(page.locator('#dossier .stamp')).toHaveClass('stamp '+record.status_key);
  await expect(page.locator('#summary .bottom-line')).toHaveText(record.bottom_line);
  await expect(page.locator('#summary .fact').filter({has:page.locator('.fact-label',{hasText:'Official status'})}).locator('.fact-value')).toHaveText(record.official_short);
  await expect(page.locator('#summary .fact').filter({has:page.locator('.fact-label',{hasText:'Fix status'})}).locator('.fact-value')).toHaveText(record.fix_short);
 };
 await page.goto(url,{waitUntil:'networkidle'});
 await expect(page.locator('#featureHighlights .ft-row')).toHaveCount(3);
 await page.evaluate(()=>document.fonts.ready);
 assert(await page.evaluate(()=>document.fonts.check('900 80px "Barlow Condensed"')),'Homepage title font must load');
 await expect(page.getByRole('heading',{name:'Infierno Liberado',exact:true})).toBeVisible();
 await expect(page.locator('.landing-companion')).toHaveText('A Hell Let Loose: Vietnam community companion.');
 await expect(page.locator('.landing-support')).toContainText('community bug tracker, suggestion box, and content tracker');
 await expect(page.locator('.community-paths>a')).toHaveCount(3);
 assert.deepEqual(await page.locator('.top-links [data-page]').evaluateAll(links=>links.map(link=>link.dataset.page)),['issues','features','catch-up','suggestions']);
 await expect(page.locator('.top-links [data-page="landing"]')).toHaveCount(0);
 await expect(page.locator('#brandHome')).toHaveAttribute('aria-current','page');
 await expect(page.locator('#hllvAccountBar')).toBeHidden();
 await expect(page.locator('#staffResponses')).toBeHidden();
 fs.mkdirSync('artifacts/homepage-qa',{recursive:true});
 const viewports=[{width:320,height:740},{width:390,height:844},{width:768,height:1024},{width:1280,height:720},{width:1920,height:1080},{width:2560,height:1440}];
 for(const {width,height} of viewports){
  await page.setViewportSize({width,height});await noOverflow();
  for(const link of await page.locator('.community-path').all()){
   const bounds=await link.boundingBox();assert(bounds.width>=44&&bounds.height>=44,'Main routes must be touch friendly');
  }
  await page.locator('#accountMenu>summary').click();
  await expect(page.locator('#hllvAccountBar')).toBeVisible();await noOverflow();
  await page.keyboard.press('Escape');await expect(page.locator('#hllvAccountBar')).toBeHidden();
  await expect(page.locator('#accountMenu>summary')).toBeFocused();
 }
 for(const {width,height} of viewports){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>document.fonts.ready);
  await expect.poll(()=>page.locator('.site-scene img').evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
  await expect.poll(()=>page.locator('.site-scene img').evaluate(img=>img.currentSrc)).toContain(width<=600?'river-valley-mobile-':'river-valley-10064');
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  if(width===390||width===1280)await page.screenshot({path:`artifacts/homepage-qa/${engine}-${width}-dark.png`,fullPage:true});
  await page.screenshot({path:`artifacts/homepage-qa/${engine}-${width}-dark-opening.png`});
  await page.locator('#themeToggle').click();await noOverflow();
  if(width===390||width===1280)await page.screenshot({path:`artifacts/homepage-qa/${engine}-${width}-light.png`,fullPage:true});
  await page.screenshot({path:`artifacts/homepage-qa/${engine}-${width}-light-opening.png`});
  await page.reload({waitUntil:'networkidle'});await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.locator('#themeToggle').click();
 }
 await page.setViewportSize({width:390,height:844});
 await page.locator('#browseIssues').click();await expect(page.locator('#home')).toBeVisible();
 await expect(page.locator('[data-page="issues"]')).toHaveAttribute('aria-current','page');
 await page.locator('#homeSearch').fill('Spawn choices');await page.locator('#homeList [data-home-id="HLLV-046"]').click();
 await expectDossier(spawnIssue);
 await page.locator('#brandHome').click();await page.locator('#browseIssues').click();
 // Returning to the list restores the prior row's focus on the next frame.
 // Wait for that navigation to finish before starting the next keyboard action.
 await expect(page.locator('#homeList [data-home-id="HLLV-046"]')).toBeFocused();
 await page.locator('#homeSearch').fill('Startup DLL');await page.locator('#homeList [data-home-id="HLLV-083"]').click();
 await expect(page.locator('#dossier')).toContainText('0xc0e90002');
 await page.locator('#dossier .tabs [data-tab="sources"]').click();
 await expect(page.locator('#sources .evidence-source')).toHaveCount(dllIssue.sources.length);
 await expect(page.locator('#dossier')).toContainText('Support acknowledgment');await noOverflow();
 await page.locator('#brandHome').click();await expect(page.locator('#landing')).toBeVisible();
 await page.locator('.path-content').click();await expect(page.locator('#featuresPage h1')).toHaveText('Content tracker.');
 await page.locator('#featureSearch').fill('boat');await page.locator('#featureResults .ft-row[href="#feature/HLLV-F008"]').click();
 await expect(page.locator('.ft-history')).toBeVisible();await noOverflow();
 await page.locator('#brandHome').click();await page.locator('.path-ideas').click();
 await expect(page.locator('#suggestionBox')).toBeVisible();
 await expect(page.locator('#suggestionBox')).toContainText('Private first. Public after moderator approval.');
 await page.locator('#brandHome').click();
 await page.locator('#accountMenu>summary').click();await page.locator('#hllvAccountBar [data-account="sign-in"]').click();
 await expect(page.locator('#suggestionBox')).toBeVisible();await expect(page.locator('#accountMenu')).not.toHaveAttribute('open','');
 await expect(page.locator('#sgLoginEmail')).toBeVisible();
 await page.locator('#brandHome').click();await page.locator('#accountMenu>summary').click();
 await page.locator('#hllvAccountBar [data-account="create-account"]').click();await expect(page.locator('#sgSignupEmail')).toBeVisible();
 // Existing signed-in and moderator controls still fit inside the same account panel.
 await page.evaluate(()=>window.HLLVPassword.status({profile:{role:'moderator'},email:'layout-test@example.invalid'}));
 await page.locator('#accountMenu>summary').click();await expect(page.locator('[data-account="review"]')).toBeVisible();await noOverflow();
 await page.locator('#brandHome').click();
 await page.locator('#patchNotesJump').click();await expect(page.locator('#patchNotesHeading')).toBeFocused();
 await expect(page.locator('.patch-entry')).toHaveCount(ledger.patch_notes.length);
 await expect(page.locator('.patch-entry').first()).toHaveAttribute('id',latestPatch.id);
 const latestEntry=page.locator('#'+latestPatch.id);
 await expect(latestEntry.locator('.patch-latest')).toHaveText('Latest reviewed');
 await latestEntry.locator(':scope > summary').click();
 await expect(latestEntry).toHaveAttribute('open','');
 await expect(latestEntry.locator('.patch-title')).toHaveText(latestPatch.title);
 await expect(latestEntry.locator('.patch-date time')).toHaveAttribute('datetime',latestPatch.date);
 await expect(latestEntry.locator('.patch-headline')).toHaveText(latestPatch.headline);
 await expect(latestEntry.locator('.patch-highlights li')).toHaveText(latestPatch.highlights);
 await expect(latestEntry.locator('.patch-caution')).toContainText(latestPatch.caution);
 await expect(latestEntry.locator('.patch-official')).toHaveAttribute('href',latestPatch.source_url);
 await latestEntry.locator('.patch-provenance > summary').click();
 await expect(latestEntry.locator('.patch-provenance')).toContainText(latestPatch.review_basis);
 await expect(latestEntry.locator('.patch-provenance')).toContainText('Summary reviewed '+latestPatch.reviewed_at);
 await noOverflow();
 await page.screenshot({path:`artifacts/homepage-qa/${engine}-latest-patch-mobile.png`,fullPage:true});
 const linkedIssue=issue(latestPatch.related_issues[0]);
 await latestEntry.locator('[data-patch-issue="'+linkedIssue.id+'"]').click();
 await expectDossier(linkedIssue);
 await page.locator('#brandHome').click();
 await page.locator('#trackerEvidence>summary').click();await expect(page.locator('#pageLastUpdated')).toBeVisible();
 await expect(page.locator('#staffResponses')).toBeVisible();await noOverflow();
 // Saved editorial reviews and runtime collection coverage stay distinct at both
 // phone and desktop widths. Counts are tied to the published ledgers, not an era.
 const reviews=[
  ['bugs',ledger.generated_at,ledger.issues.length+' dossiers'],
  ['features',featureLedger.reviewed_at,featureLedger.features.length+' selected topics'],
  ['catch-up',catchUpLedger.reviewed_at,catchUpLedger.topics.length+' briefings'],
  ['patches',ledger.patch_notes_reviewed_at,ledger.patch_notes.length+' releases']
 ];
 for(const width of [390,1280]){
  await page.setViewportSize({width,height:900});
  const table=page.getByRole('table',{name:'Resource review dates and collection coverage'});
  await expect(table).toBeVisible();await expect(table.getByRole('rowheader')).toHaveCount(10);
  for(const [key,date,count] of reviews){
   const row=page.locator('[data-reviewed-resource="'+key+'"]');
   await expect(row.locator('time')).toHaveAttribute('datetime',date);
   await expect(row.locator('[data-label="Coverage"]')).toContainText(count);
  }
  await expect(page.locator('[data-reviewed-resource="patches"]')).toContainText(latestPatch.title);
  await expect(page.locator('#pageLastUpdated')).toHaveAttribute('datetime',ledger.page_updated_at);
  await expect(page.locator('#freshness-announcements-coverage')).toContainText(sourceFeed.items.length+' publisher posts retained');
  await expect(page.locator('#freshness-announcements-date')).not.toContainText('Loading');
  await expect(page.locator('#freshness-announcements-date')).toContainText(/E[SD]T/);
  if(sourceFeed.response_monitor){
   const monitor=sourceFeed.response_monitor;
   await expect(page.locator('#freshness-staff-coverage')).toContainText(monitor.threads_complete+' / '+monitor.threads_total+' tracked threads fully checked');
   if(monitor.state!=='complete')await expect(page.locator('[data-source-resource="staff"]')).toHaveAttribute('data-coverage','partial');
   if(monitor.affiliate_monitor?.content_collection_enabled===false){
    await expect(page.locator('#freshness-affiliate-content-date')).toHaveText('Never collected');
    await expect(page.locator('#freshness-affiliate-content-coverage')).toContainText('Not connected');
   }
  }
  await noOverflow();
 }
 // An unavailable live collection must not erase or renew the static reviews.
 const unavailable=await context.newPage();
 await unavailable.route('**/official-feed.json',r=>r.fulfill({status:503,body:'unavailable'}));
 await unavailable.goto(url,{waitUntil:'networkidle'});
 await unavailable.locator('#trackerEvidence>summary').click();
 await expect(unavailable.locator('#freshness-announcements-date')).toHaveText('Unavailable');
 await expect(unavailable.locator('#freshness-announcements-coverage')).toContainText('no new check is established');
 for(const [key,date] of reviews)await expect(unavailable.locator('[data-reviewed-resource="'+key+'"] time')).toHaveAttribute('datetime',date);
 await unavailable.close();
 await page.locator('#brandHome').click();await page.locator('#officialSourceList .feed-entry').first().locator('summary').click();
 await expect(page.locator('#officialSourceList .feed-entry').first().locator('.ft-feed-links')).toBeVisible();
 assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
 console.log('HOMEPAGE_BROWSER_PASS '+engine+': clear identity, all three routes, mobile widths, both themes, sign-in/registration entry, moderator controls, keyboard dismissal, current release/dossier evidence, desktop/mobile resource coverage and failed-collection boundaries; no writes.');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});

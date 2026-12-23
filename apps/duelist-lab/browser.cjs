// Render build smoke tests. All data is constructed in a disposable browser.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const {chromium}=require('./.qa/node_modules/playwright-core');
const chrome=require('./.qa/node_modules/@sparticuz/chromium');
const files={'/':'text/html','/style.css':'text/css','/data.js':'text/javascript','/model.js':'text/javascript','/app.js':'text/javascript','/mark.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
  const path=req.url.split('?')[0];
  if(!Object.hasOwn(files,path)){res.writeHead(404).end();return}
  res.setHeader('Content-Type',files[path]+'; charset=utf-8');
  res.end(fs.readFileSync('./public'+(path==='/'?'/index.html':path)));
});
// Optional check of the currently public release. Keep the application's own
// local test gate independent of connectivity to other services.
async function smoke(context){
  const paths=['/index.html','/app.js','/data.js','/model.js','/style.css','/mark.svg'];
  const checked=await Promise.allSettled(paths.map(async path=>{
    const res=await fetch('https://dfe-duelist-lab.onrender.com'+path,{signal:AbortSignal.timeout(10000)});
    if(res.status!==200)throw Error(path+' returned '+res.status);
    return (await res.text())===fs.readFileSync('./public'+path,'utf8');
  }));
  console.log('Live files identical to this build:',checked.filter(r=>r.value===true).length,'of',paths.length,checked.find(r=>r.reason)?.reason?.message||'');
  const user=await context.newPage();
  await user.setViewportSize({width:430,height:932});
  const directory='https://dfe-directory.onrender.com/',app='https://dfe-duelist-lab.onrender.com/';
  user.setDefaultTimeout(12000);
  try{
    const resp=await user.goto(directory+'?type=tools&q=Rogue%20Duelist',{waitUntil:'domcontentloaded'});
    assert.equal(resp.status(),200);
    const selector='[data-project="duelist-lab"] .card-heading a';
    const link=await user.locator(selector).first().getAttribute('href');
    assert.equal(link,app);
    console.log('Public DFE directory HTTP 200. Rogue Duelist search resolves to',link);
    const res=await user.goto(link,{waitUntil:'load'});
    assert.equal(res.status(),200);
    await user.waitForSelector('h1');
    assert.equal(await user.locator('.person').count(),36);
    await user.locator('[data-act=demo]').first().click();
    await user.waitForSelector('svg.chart');
    assert.equal(await user.locator('.survive button').count(),9);
    console.log('Public Duelist Lab HTTP 200, roster and example projection chart render.');
    for(const page of ['history','cards','sources']){
      await user.locator('nav a[href="#'+page+'"]').click();
      await user.waitForSelector(({history:'#status',cards:'#browse',sources:'a[href*="character_variants.py"]'})[page]);
    }
    console.log('Public History, Cards and Sources verified.');
  }finally{await user.close()}
}
async function test(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const host='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({args:chrome.args,executablePath:await chrome.executablePath(),headless:true});
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
    const p=await context.newPage();
    p.setDefaultTimeout(5500);
    const errors=[];
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    p.on('request',req=>{if(!req.url().startsWith(host))errors.push('External request')});
    const click=sel=>p.locator(sel).first().click();
    const action=a=>click('[data-act="'+a+'"]');
    async function size(w){
      await p.setViewportSize({width:w,height:w>800?960:860});
      await p.waitForTimeout(70);
      const geom=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,...[...document.querySelectorAll('dialog[open]')].flatMap(d=>[d.scrollWidth,d.clientWidth])]);
      console.log('Layout',p.url().split('#')[1]||'overview',w,geom);
      assert.ok(geom[0]<=w+1&&geom[1]<=w+1,'Page overflow at '+w);
      if(geom.length>2)assert.ok(geom[2]<=geom[3]+1,'Dialog overflow');
    }
    const upload=async()=>p.setInputFiles('#import',{name:'YGO-Rogue-save-backup.json',mimeType:'application/json',
      buffer:Buffer.from(JSON.stringify({'profile.json':JSON.stringify({schema:1,payload:{run_history:[
        {id:'backup-run:0',character:0,started_at:1731100000,finished_at:1731105000,challenge_level:1,result:'complete',round:9,loop:0,deck:[46986420,46986414],timeline:[{won:true,opponent:1,turns:8}]}
      ]}}),'ignored':'DO-NOT-STORE'}))});
    await p.goto(host);
    await p.waitForSelector('.tile');
    await size(320);await size(430);await size(1440);
    await click('[data-act=kit][data-v="1"]');await size(375);await click('.tile');await action('close');
    await action('demo');await p.waitForSelector('.chart');
    await size(390);await click('.survive button:nth-child(3)');await action('close');await click('.point');await click('#plot [data-act="detail"]');await action('close');
    await click('#files');assert.equal(await p.locator('.chart').count(),0);
    await click('#files');await upload();await action('confirm');
    await p.waitForSelector('.kpis');
    assert.ok((await p.innerText('.kpis')).includes('67%'));
    await click('#files');await upload();await p.getByText(/1 duplicates ignored/).waitFor();await action('close');
    await action('new');await size(375);
    await p.fill('#search','Blue-Eyes White Dragon');
    await click('#suggest button');await action('save');await p.waitForSelector('.history');
    await p.reload();await click('.history');await action('edit');
    await p.selectOption('#result','lost');await p.selectOption('#wins','4');await action('save');
    await p.waitForSelector('.kpis');assert.ok((await p.innerText('.kpis')).includes('50%'));
    const saved=await p.evaluate(()=>localStorage.getItem('dfe-duelist-lab-v1'));
    assert.ok(!saved.includes('DO-NOT-STORE'));
    const events=JSON.parse(saved);
    assert.equal(events.length,2);assert.equal(events[1].lock.p,2/3);assert.equal(events[1].wins,4);
    assert.equal(events[1].picks[0],'Blue-Eyes White Dragon');
    await click('nav [href="#cards"]');await p.waitForSelector('.cards-table');await size(320);
    await click('[data-act=field][data-v=deck]');await p.getByText('Dark Magician',{exact:true}).first().waitFor();
    await click('nav [href="#history"]');await p.waitForSelector('#status');await size(360);await size(1440);
    await click('nav [href="#sources"]');await p.getByText('Where the data comes from').waitFor();await size(360);
    await click('nav [href="#duelists"]');await p.waitForSelector('#find');await p.fill('#find','Kaiba');await click('#results .person');await p.waitForSelector('h1');
    assert.equal(await p.innerText('h1'),'Seto Kaiba');
    await click('#files');
    const savedFile=p.waitForEvent('download');
    await action('backup');
    const file=await savedFile;
    const journal=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
    assert.equal(journal.rows.length,2);assert.equal(journal.format,'dfe-duelist-v1');
    await p.setInputFiles('#import',await file.path());
    await p.getByText(/2 duplicates ignored/).waitFor();
    await action('close');
    console.log('JSON download matched saved rows. Journal re-import ignored both duplicates.');
    assert.deepEqual(errors,[]);
    if(process.env.RENDER || process.env.CHECK_PUBLIC)await smoke(p.context()).catch(e=>console.warn('Public release check unavailable:',e.message));
    console.log('Passed mobile and desktop workflow, import, no duplicate, card log, reload, forecast lock, history, sources and search.');
  }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());

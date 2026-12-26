// Optional browser regression suite. Run after build.mjs with Playwright installed.
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PACKAGES} from './packages.js';
const require=createRequire(import.meta.url);
let chromium;
try { ({chromium}=require('playwright')); }
catch(error){ if(error.code!=='MODULE_NOT_FOUND')throw error; }
const types={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',webp:'image/webp'};

test('phone launcher, package navigation and legacy links',{skip:!chromium&&'Install Playwright for browser checks'},async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const root='https://directory.test/';
  await page.route(root+'**',async route=>{
    const file=new URL(route.request().url()).pathname.slice(1)||'index.html';
    if(!/^[\w.-]+$/.test(file))return route.abort();
    const body=await readFile(new URL('./dist/'+file,import.meta.url));
    return route.fulfill({contentType:types[file.split('.').at(-1)],body});
  });
  await page.goto(root);
  await page.locator('#search:enabled').waitFor();
  assert.equal(await page.locator('.pack-option').count(),PACKAGES.length);
  assert.equal(await page.locator('.pack-poster').count(),4);
  assert.equal(await page.locator('.featured-card').count(),3);
  for(const [width,height] of [[320,568],[360,640],[375,667],[390,710],[390,844],[428,926],[430,932],
      [568,320],[667,375],[812,375],[844,390],[926,428]]){
    await page.setViewportSize({width,height});
    const report=await page.evaluate(()=>{
      const clipped=[...document.querySelectorAll('#search,#open-filters,.type-filters button,.pack-poster,.featured-card,.header-browse')].filter(el=>{
        const box=el.getBoundingClientRect();
        return !box.width||!box.height||box.left<0||box.right>innerWidth||box.top<0||box.bottom>innerHeight;
      }).map(el=>el.id||el.textContent.trim());
      return {clipped,width:document.documentElement.scrollWidth,library:Math.round(document.querySelector('#library').getBoundingClientRect().top)};
    });
    assert.deepEqual(report.clipped,[],`${width}×${height}`);
    assert.equal(report.width,width,`${width}×${height}`);
    assert.ok(report.library>=height-1,`${width}×${height}`);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('.header-browse').click();
  const position=await page.locator('#page-title').boundingBox();
  assert.ok(position.y>=(await page.locator('.app-header').boundingBox()).height&&position.y<250);
  await page.locator('.packages-link').click();
  await page.locator('.pack-option[data-pack=coverage]').click();
  assert.equal(new URL(page.url()).searchParams.get('pack'),'coverage');
  await page.locator('[data-favorite=pocket-broadcast]').click();
  await page.locator('#favorites-filter').click();
  assert.equal(await page.locator('#collection [data-project]').count(),1);
  await page.locator('#collection summary').click();
  await page.locator('#collection [data-pack=sports]').click();
  assert.equal(await page.locator('[data-favorite=pocket-broadcast]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-type=games]').click();
  assert.equal(await page.locator('[data-project=pocket-broadcast]').count(),0);
  await page.goto(root+'?type=pocket&group=racing&series=stock');
  const start=page.locator('#collection [data-project=pocket-racing] .card-heading a');
  await start.waitFor();
  assert.equal(new URL(await start.getAttribute('href')).searchParams.get('series'),'stock');
  assert.deepEqual(errors,[]);
});

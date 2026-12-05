/** DownSight mobile browser regression checks.
 * Uses an installed Playwright/Chromium; no dependencies are downloaded.
 * Serves QA routes from tests/ without copying them into the published tree.
 * --legacy-only runs the established input and geometry harness.
 * --public DIR selects a baseline; --output FILE saves the evidence.
 * Chromium touch/viewport emulation does not establish physical Safari comfort.
 */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createReadStream, existsSync} from 'node:fs';
import {stat, writeFile} from 'node:fs/promises';
import {resolve, extname, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = name => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
const publicRoot = resolve(option('--public') || resolve(here, '../public'));
const require = createRequire(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES ? `${process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES}/` : import.meta.url);
const {chromium} = require('playwright');
const mime = {'.html':'text/html', '.mjs':'text/javascript', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.wav':'audio/wav', '.json':'application/json', '.txt':'text/plain'};
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/__qa') { res.writeHead(200, {'Content-Type':'text/html'}); res.end('<!doctype html><title>Mobile QA seed</title>'); return; }
  const isHarness = ['/mobile-qa.html', '/mobile-qa.mjs'].includes(path);
  const root = isHarness ? here : publicRoot;
  const file = resolve(root, `.${decodeURIComponent(path === '/' ? '/index.html' : path)}`);
  if (!file.startsWith(`${root}/`)) { res.writeHead(403); res.end(); return; }
  try {
    if (!(await stat(file)).isFile()) throw Error();
    res.writeHead(200, {'Content-Type':mime[extname(file)] || 'application/octet-stream', 'Cache-Control':'no-store'});
    createReadStream(file).pipe(res);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
// /usr/bin/chromium can exist as a shell wrapper without its browser binary.
const executablePath = option('--chromium') || ['/usr/lib/chromium/chromium', chromium.executablePath()].find(existsSync);
if (!executablePath) { await new Promise(resolve => server.close(resolve)); throw Error('An installed Chromium is required.'); }
const browser = await chromium.launch({headless:true, executablePath, args:['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
const results = {browser:browser.version(), publicRoot, conditions:'Headless Chromium, ANGLE/SwiftShader software rendering, DPR 1. Synthetic PointerEvents plus CDP touch/visual-viewport emulation; not physical Safari or GPU performance.', checks:[], errors:[]};
const check = async (name, task) => {
  try { const evidence = await task(); results.checks.push({name, pass:true, evidence}); console.log(`PASS ${name}`); }
  catch (error) { results.checks.push({name, pass:false, error:error.stack || String(error)}); console.error(`FAIL ${name}: ${error.message}`); }
};
const ready = page => page.waitForFunction(() => Boolean(window.downsight?.state), undefined, {timeout:30000});
const state = page => page.evaluate(() => window.downsight.state);
const setField = (page, id, value) => page.evaluate(({id, value}) => {
  const input = document.getElementById(id);
  if (!input) throw Error(`Missing field ${id}`);
  if (input.type === 'checkbox') input.checked = value; else input.value = String(value);
  input.dispatchEvent(new Event(input.type === 'range' ? 'input' : 'change', {bubbles:true}));
}, {id, value});
const click = (page, id) => page.evaluate(id => document.getElementById(id).click(), id);
const desk = async page => {
  await page.evaluate(() => {
    if (!document.getElementById('touch-sheet').hidden) document.getElementById('touch-sheet-close').click();
    if (window.downsight.state.playing) document.getElementById('pause-button').click();
    document.querySelector('[data-tab="settings"]').click();
  });
};
const play = async page => {
  if ((await state(page)).playing) return;
  await page.evaluate(() => { document.querySelector('[data-tab="range"]').click(); document.getElementById('start-button').click(); });
  await page.waitForFunction(() => window.downsight.state.playing, undefined, {timeout:5000});
};
const pointer = (page, id, type, pointerId, dx = 0, dy = 0) => page.evaluate(({id, type, pointerId, dx, dy}) => {
  const el = document.getElementById(id), r = el.getBoundingClientRect();
  const ending = ['pointerup', 'pointercancel', 'lostpointercapture'].includes(type);
  el.dispatchEvent(new PointerEvent(type, {bubbles:true, cancelable:true, pointerType:'touch', pointerId,
    clientX:r.left + r.width / 2 + dx, clientY:r.top + r.height / 2 + dy, button:0, buttons:ending ? 0 : 1, pressure:ending ? 0 : .5}));
}, {id, type, pointerId, dx, dy});
const tapControl = async (page, id, pointerId = 400) => { await pointer(page, id, 'pointerdown', pointerId); await pointer(page, id, 'pointerup', pointerId); };
const bounds = (page, ids) => page.evaluate(ids => ids.map(id => {
  const el = document.getElementById(id), r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return {id, visible:!!el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden', x:r.x, y:r.y, width:r.width, height:r.height, right:r.right, bottom:r.bottom, hit:hit === el || el.contains(hit), intercepted:hit?.id || hit?.tagName};
}), ids);
const assertTargets = (items, width, height) => {
  for (const r of items) {
    assert(r.visible, `${r.id} is hidden`);
    assert(r.width >= 43.9 && r.height >= 43.9, `${r.id} is ${r.width}×${r.height}`);
    assert(r.x >= -.5 && r.y >= -.5 && r.right <= width + .5 && r.bottom <= height + .5, `${r.id} is outside ${width}×${height}: ${JSON.stringify(r)}`);
    assert(r.hit, `${r.id} is intercepted by ${r.intercepted}`);
  }
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    assert(Math.min(a.right,b.right) - Math.max(a.x,b.x) <= .5 || Math.min(a.bottom,b.bottom) - Math.max(a.y,b.y) <= .5, `${a.id} overlaps ${b.id}`);
  }
};
const assertNeutral = s => {
  assert.equal(s.input.movePointer, null); assert.equal(s.input.lookPointer, null);
  assert(!s.input.fireHeld && !s.input.firing && !s.input.actions.length);
  assert(Math.hypot(s.input.move.x, s.input.move.y, s.input.look.x, s.input.look.y) < .00001);
};
async function app(seed, viewport = {width:390, height:844}) {
  const context = await browser.newContext({viewport, isMobile:true, hasTouch:true, deviceScaleFactor:1});
  const page = await context.newPage();
  page.on('pageerror', error => results.errors.push(error.message));
  await page.goto(`${base}/__qa`);
  if (seed) await page.evaluate(seed => localStorage.setItem('downsight.settings.v1', JSON.stringify(seed)), seed);
  await page.goto(base, {waitUntil:'load'}); await ready(page);
  return {context, page};
}

try {
  if (!args.includes('--new-only')) {
    const page = await browser.newPage({viewport:{width:1440, height:1000}, deviceScaleFactor:1});
    page.on('pageerror', error => results.errors.push(error.message));
    await page.goto(`${base}/mobile-qa.html`, {waitUntil:'load'});
    await page.waitForFunction(() => window.mobileQA && document.getElementById('qa-app').contentWindow.downsight, undefined, {timeout:30000});
    const suites = [['run-touch', 'Existing touch gestures', 11], ['run-layouts', 'Existing viewport/size matrix', 21]];
    if (!args.includes('--legacy-only')) suites.push(['run-rack', 'Whole firearm collection scrolling and selection', 15]);
    for (const [id, label, expected] of suites) {
      await check(label, async () => {
        await page.locator(`#${id}`).click();
        await page.waitForFunction(() => !window.mobileQA.running && window.mobileQA.results.length > 0, undefined, {timeout:120000});
        const rows = await page.evaluate(() => window.mobileQA.results);
        const cases = rows.filter(row => row.kind === 'pass' || row.kind === 'fail');
        assert.equal(cases.length, expected, `Expected ${expected} completed checks; ${JSON.stringify(rows)}`);
        for (const row of cases) {
          results.checks.push({name:`${label}: ${row.title}`, pass:row.kind === 'pass', evidence:row.detail, viewport:row.viewport});
          assert.equal(row.kind, 'pass', `${row.title}: ${row.detail}`);
        }
        return {passed:cases.length};
      });
    }
    await page.close();
  }

  if (!args.includes('--legacy-only')) {
    await check('Fresh mobile defaults are lower and independent of mouse settings', async () => {
      const {context, page} = await app();
      try {
        const s = await state(page);
        assert.equal(s.settings.touchMode, true);
        assert.equal(s.settings.touchSensitivity, .30); assert.equal(s.settings.touchAdsSensitivity, .30);
        assert.equal(s.settings.sensitivity, .85); assert.equal(s.settings.adsSensitivity, .42);
        return {version:await page.evaluate(() => window.downsight.version), touch:s.settings.touchSensitivity, aimed:s.settings.touchAdsSensitivity, graphics:s.graphics};
      } finally { await context.close(); }
    });
    for (const [label, seed, expected] of [
      ['Legacy default migrates', {touchSensitivity:.85, opacity:.31, lookSize:138, adsSensitivity:.57, volume:.27, touchMode:true}, .30],
      ['Custom sensitivity survives', {touchSensitivity:.65, opacity:.31, lookSize:138, adsSensitivity:.57, volume:.27, touchMode:true}, .65],
    ]) await check(label, async () => {
      const {context, page} = await app(seed);
      try {
        let s = await state(page);
        assert.equal(s.settings.touchSensitivity, expected); assert.equal(s.settings.opacity, .31); assert.equal(s.settings.lookSize, 138);
        assert.equal(s.settings.adsSensitivity, .57); assert.equal(s.settings.volume, .27);
        await page.reload(); await ready(page); s = await state(page); assert.equal(s.settings.touchSensitivity, expected);
        return {touchSensitivity:s.settings.touchSensitivity, touchAdsSensitivity:s.settings.touchAdsSensitivity, preserved:['opacity', 'lookSize', 'adsSensitivity', 'volume'], reload:true};
      } finally { await context.close(); }
    });

    const {context, page} = await app({touchMode:true, volume:0, jams:false});
    try {
      await check('Native sliders persist and the precision preset changes only aim settings', async () => {
        await desk(page);
        await setField(page, 'touchSensitivity', .6); await setField(page, 'touchAdsSensitivity', .51);
        await setField(page, 'opacity', .37); await setField(page, 'lookSize', 138);
        const slider = page.locator('#touchAdsSensitivity');
        await slider.scrollIntoViewIfNeeded(); await slider.focus(); await page.keyboard.press('ArrowRight');
        assert.equal((await state(page)).settings.touchAdsSensitivity, .52);
        const before = (await state(page)).settings;
        await click(page, 'touch-precision-preset');
        const after = (await state(page)).settings;
        assert.equal(after.touchSensitivity, .30); assert.equal(after.touchAdsSensitivity, .30);
        for (const key of Object.keys(before)) if (!['touchSensitivity', 'touchAdsSensitivity'].includes(key)) assert.deepEqual(after[key], before[key], `Preset changed ${key}`);
        await page.reload(); await ready(page);
        assert.equal((await state(page)).settings.opacity, .37); assert.equal((await state(page)).settings.touchAdsSensitivity, .30);
        return {nativeArrowInput:true, presetPreservedOtherSettings:true, reload:true};
      });

      await check('Menus permit pinch through ancestors; canvas and sticks own gameplay gestures', async () => {
        await desk(page);
        const evidence = await page.evaluate(() => {
          const chain = id => { const rows=[]; let e=document.getElementById(id); while(e){rows.push({id:e.id || e.tagName, touchAction:getComputedStyle(e).touchAction});e=e.parentElement;} return rows; };
          return {menu:chain('touchAdsSensitivity'), rack:chain('weapon-search'), canvas:getComputedStyle(document.getElementById('scene')).touchAction, move:getComputedStyle(document.getElementById('move-pad')).touchAction, viewport:document.querySelector('meta[name="viewport"]').content};
        });
        for (const row of [...evidence.menu, ...evidence.rack]) assert(/^(auto|manipulation)$|pinch-zoom/.test(row.touchAction), `${row.id} blocks menu pinch: ${row.touchAction}`);
        assert.equal(evidence.canvas, 'none'); assert.equal(evidence.move, 'none');
        assert(!/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(?:\D|$)/i.test(evidence.viewport));
        return evidence;
      });

      await check('Trusted CDP simultaneous move and fire-drag retain pointer capture', async () => {
        await play(page);
        const client = await context.newCDPSession(page);
        const boxes = await bounds(page, ['move-pad', 'touch-fire']);
        const [move, fire] = boxes.map((r, i) => ({id:i + 1, x:r.x + r.width / 2, y:r.y + r.height / 2, radiusX:3, radiusY:3, force:.5}));
        try {
          await client.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[move]});
          move.x += 24; move.y -= 12;
          await client.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[move]});
          await client.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[move, fire]});
          const before = await state(page);
          fire.x += 30;
          await client.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[move, fire]});
          const s = await state(page);
          assert(s.input.movePointer != null && s.input.lookPointer != null && s.input.movePointer !== s.input.lookPointer);
          assert(s.input.fireHeld && s.input.firing); assert(Math.hypot(s.input.move.x, s.input.move.y) > .1);
          assert(Math.abs(s.camera.yaw - before.camera.yaw) > .0001);
          await client.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[move]});
          const one = await state(page); assert(!one.input.fireHeld); assert(one.input.movePointer != null);
          await client.send('Input.dispatchTouchEvent', {type:'touchCancel', touchPoints:[]}); assertNeutral(await state(page));
          return {trustedTouchDispatch:true, distinctOwners:true, fireDragCamera:true, independentRelease:true};
        } finally { await client.send('Input.dispatchTouchEvent', {type:'touchCancel', touchPoints:[]}); await client.detach(); }
      });

      await check('Mobile aimed response is independent of mouse aimed sensitivity', async () => {
        const measure = async mouseAds => {
          await desk(page); await setField(page, 'adsSensitivity', mouseAds); await play(page);
          if (!(await state(page)).firearm.aiming) await tapControl(page, 'touch-aim');
          const before = (await state(page)).camera.yaw;
          await pointer(page, 'touch-fire', 'pointerdown', 610); await pointer(page, 'touch-fire', 'pointermove', 610, 30, 0); await pointer(page, 'touch-fire', 'pointerup', 610, 30, 0);
          return Math.abs((await state(page)).camera.yaw - before);
        };
        const low = await measure(.1), high = await measure(1);
        assert(low > .00001); assert(Math.abs(low - high) < .000001, `Mouse ADS changed touch response: ${low} vs ${high}`);
        return {mouseAdsLow:.1, mouseAdsHigh:1, yawLow:low, yawHigh:high};
      });

      await check('Optics can be adjusted and lowered without reopening Actions', async () => {
        await play(page);
        if (!(await state(page)).firearm.aiming) await tapControl(page, 'touch-aim');
        await page.waitForFunction(() => !document.getElementById('touch-optics').hidden);
        const scopeBefore = await page.locator('#touch-optics-value').textContent();
        await page.locator('#touch-optics-in').tap();
        const scopeAfter = await page.locator('#touch-optics-value').textContent();
        assert.notEqual(scopeAfter, scopeBefore); assert(!(await state(page)).toolsOpen);
        await page.locator('#touch-optics-close').tap();
        assert(!(await state(page)).firearm.aiming);
        await tapControl(page, 'touch-tools'); await click(page, 'touch-binoculars');
        await page.waitForFunction(() => window.downsight.state.equipment.binoculars && !document.getElementById('touch-optics').hidden);
        const before = (await state(page)).equipment.binocularZoom;
        await page.locator('#touch-optics-in').tap();
        const after = (await state(page)).equipment.binocularZoom; assert(after > before);
        await page.locator('#touch-optics-out').tap(); assert((await state(page)).equipment.binocularZoom < after);
        assert(!(await state(page)).toolsOpen);
        await page.locator('#touch-optics-close').tap(); assert(!(await state(page)).equipment.binoculars);
        return {scopeBefore, scopeAfter, binocularBefore:before, binocularAfter:after, actionsStayedClosed:true};
      });

      const primaryIds = ['move-pad', 'look-pad', 'touch-fire', 'touch-aim', 'touch-cycle', 'touch-tools'];
      for (const [width, height] of [[320,568], [390,844], [428,746], [844,390]]) {
        await page.setViewportSize({width,height});
        for (const preset of ['default', 'maximum']) await check(`Optics and menu reachability ${width}×${height} ${preset}`, async () => {
          await desk(page);
          if (preset === 'default') await click(page, 'reset-touch-settings');
          else for (const [id, value] of Object.entries({moveSize:160,lookSize:168,buttonSize:80,rightInset:64,rightLift:120})) await setField(page, id, value);
          for (const id of ['touchSensitivity', 'touchAdsSensitivity', 'touch-precision-preset', 'touch-settings-done']) {
            await page.locator(`#${id}`).scrollIntoViewIfNeeded(); assertTargets(await bounds(page, [id]), width, height);
          }
          const overflow = await page.evaluate(() => ({body:document.body.scrollWidth, doc:document.documentElement.scrollWidth, width:innerWidth, input:parseFloat(getComputedStyle(document.getElementById('weapon-search')).fontSize)}));
          assert(overflow.body <= width + 1 && overflow.doc <= width + 1, `Horizontal overflow ${JSON.stringify(overflow)}`);
          assert(overflow.input >= 16, 'Mobile search can trigger focus zoom');
          await play(page);
          if ((await state(page)).equipment.binoculars) await click(page, 'touch-optics-close');
          if (!(await state(page)).firearm.aiming) await tapControl(page, 'touch-aim');
          await page.waitForFunction(() => !document.getElementById('touch-optics').hidden);
          const scope = await bounds(page, [...primaryIds, 'touch-optics-out', 'touch-optics-in', 'touch-optics-close']);
          assertTargets(scope, width, height);
          await click(page, 'touch-optics-close');
          await tapControl(page, 'touch-tools'); await click(page, 'touch-binoculars');
          const binocular = await bounds(page, [...primaryIds, 'touch-optics-out', 'touch-optics-in', 'touch-optics-close']);
          assertTargets(binocular, width, height);
          await click(page, 'touch-optics-close');
          return {scopeTargets:scope, binocularTargets:binocular, settingsReachable:true, overflow};
        });
      }

      await check('Magnified page remains zoomable and cannot resume into trapped controls', async () => {
        await page.setViewportSize({width:390,height:844}); await desk(page);
        const client = await context.newCDPSession(page);
        try {
          await client.send('Emulation.setPageScaleFactor', {pageScaleFactor:1.6});
          await page.waitForFunction(() => visualViewport.scale > 1.5);
          await click(page, 'start-button');
          assert(!(await state(page)).playing, 'Play resumed with cropped page controls');
          assert(await page.locator('#page-zoom-notice').isVisible());
          const zoom = await page.evaluate(() => ({scale:visualViewport.scale, text:document.getElementById('page-zoom-notice').textContent, deskTouch:getComputedStyle(document.getElementById('desk')).touchAction}));
          assert(/^(auto|manipulation)$|pinch-zoom/.test(zoom.deskTouch));
          await client.send('Emulation.setPageScaleFactor', {pageScaleFactor:1});
          await page.waitForFunction(() => visualViewport.scale <= 1.05); await play(page); assertNeutral(await state(page));
          return {...zoom, recoveredWithFreshInput:true, method:'CDP visualViewport scale emulation, not a physical Safari pinch'};
        } finally { await client.send('Emulation.setPageScaleFactor', {pageScaleFactor:1}); await client.detach(); }
      });
    } finally { await context.close(); }
  }
  await check('No uncaught browser exceptions', () => { assert.deepEqual(results.errors, []); return {uncaught:0}; });
} finally {
  await browser.close(); await new Promise(resolve => server.close(resolve));
  results.failed = results.checks.filter(row => !row.pass).map(row => row.name);
  if (option('--output')) await writeFile(resolve(option('--output')), `${JSON.stringify(results, null, 2)}\n`);
  console.log(JSON.stringify({checks:results.checks.length, failed:results.failed}, null, 2));
}
if (results.failed.length) process.exitCode = 1;
